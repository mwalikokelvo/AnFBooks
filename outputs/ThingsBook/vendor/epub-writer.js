'use strict';
// Packages converted documents as a self-contained EPUB 3 (used by vendor/docx.js).
// Runs in the page (DOMParser, XMLSerializer); zips with fflate (ThingsArchiveLib).
const ThingsEpubWriter = (() => {
  const XHTML = 'http://www.w3.org/1999/xhtml';
  const encoder = new TextEncoder();
  const escape = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'}[c]));

  // --- Untrusted-content sanitizer (shared by every book converter) ---
  // Converted books are stored, backed up and may be opened in other
  // readers, so active content must not survive conversion even though
  // this app's own reader rebuilds chapters from an allowlist. One shared
  // implementation: a converter that grows its own copy will drift.
  // Elements removed with everything inside them. SVG/MathML go too:
  // foreign content is where mutation-XSS lives, and this reader cannot
  // display either, so nothing readable is lost. Media (video/audio/img)
  // stays, with its addresses checked below.
  const ACTIVE = new Set(('script iframe frame frameset object embed applet form input button select ' +
    'textarea keygen meta base link style title noscript noembed noframes template svg math xmp ' +
    'plaintext isindex bgsound foreignobject animate animatetransform animatemotion set handler listener ' +
    'use image portal fencedframe').split(' '));
  const FOREIGN = new Set(['http://www.w3.org/2000/svg', 'http://www.w3.org/1998/Math/MathML']);
  const DROP_ATTRS = new Set(['srcdoc', 'ping', 'action', 'formaction', 'manifest', 'dynsrc', 'lowsrc',
    'code', 'codebase', 'archive', 'classid', 'srcset', 'imagesrcset', 'target', 'data', 'background-image',
    'xml:base', 'attributionsrc', 'icon']);
  const LINK_ATTRS = new Set(['href', 'xlink:href', 'cite', 'longdesc']);
  const RESOURCE_ATTRS = new Set(['src', 'poster', 'background']);

  // The one address rule for book markup. Tabs, newlines and other control
  // characters are removed BEFORE the scheme is judged, because URL parsers
  // strip them too ("java\tscript:" is javascript: to a browser, and a
  // plain prefix check waves it through). Backslashes are refused outright
  // ("/\host" is protocol-relative to a browser; book paths use "/").
  // kind 'link': fragment, relative, http/https/mailto.
  // kind 'resource': relative, http/https, or a raster data: image.
  // Returns the cleaned address, or null when it must not be kept.
  function safeUrl(value, kind) {
    const url = String(value ?? '').replace(/[\u0000-\u001f\u007f]/g, '').trim();
    if (!url || url.includes('\\') || url.startsWith('//')) return null;
    const scheme = url.match(/^([a-z][a-z0-9+.-]*):/i)?.[1].toLowerCase();
    if (!scheme) return url; // fragment or relative path
    if (kind === 'link') return ['http', 'https', 'mailto'].includes(scheme) ? url : null;
    if (scheme === 'http' || scheme === 'https') return url;
    return /^data:image\/(?:png|jpe?g|gif|webp|avif|bmp)(?:;base64)?,/i.test(url) ? url : null;
  }

  // Book CSS (a Kindle stylesheet or head <style>, an inline style="").
  // Comments and backslash escapes are resolved first, so "\75rl(" and
  // "u/**/rl(" cannot hide from the checks that follow. @import goes,
  // url() may only name a file inside the book (or a raster data: image),
  // and the old script-bearing properties go. Ordinary rules — fonts,
  // margins, colours, relative image and font files — pass through.
  function cleanCss(text) {
    let css = String(text ?? '').replace(/\/\*[\s\S]*?\*\//g, '');
    css = css.replace(/\\([0-9a-f]{1,6})[ \t\n\f\r]?/gi, (_m, hex) => {
      const point = parseInt(hex, 16);
      return point && point <= 0x10ffff && !(point >= 0xd800 && point <= 0xdfff) ? String.fromCodePoint(point) : '';
    }).replace(/\\(.)/gs, '$1');
    css = css.replace(/@import[^;{]*(?:;|(?=\{)|$)/gi, ' ');
    // image-set() takes a bare string address, so it never passes a url()
    // check; src() is the same idea arriving in CSS. Neither is book CSS
    // this reader needs, so both go whole.
    css = css.replace(/(?:-webkit-)?(?:image-set|src)\((?:[^()]|\([^()]*\))*\)/gi, 'none');
    // Quoted addresses are read to their closing quote (a ")" inside the
    // quotes is part of the address, not the end of the function), and
    // control characters are removed before the scheme is judged, exactly
    // as in safeUrl: url("h<TAB>ttps://host") is an https fetch to a browser.
    css = css.replace(/url\(\s*(?:(["'])([\s\S]*?)\1|([^)]*?))\s*\)/gi, (whole, _quote, quoted, bare) => {
      const url = (quoted ?? bare ?? '').replace(/[\u0000-\u001f\u007f]/g, '').trim();
      return url && !url.includes('\\') && !url.startsWith('//') &&
        (!/^[a-z][a-z0-9+.-]*:/i.test(url) || /^data:image\/(?:png|jpe?g|gif|webp|avif|bmp)(?:;base64)?,/i.test(url))
        ? whole : 'none';
    });
    return css.replace(/[^;{}]*(?:expression\s*\(|javascript\s*:|vbscript\s*:|behavior\s*:|-moz-binding\s*:)[^;{}]*(?:;|$)/gi, ' ');
  }

  // Cleans a parsed book body in place: active elements and comments out,
  // event handlers out, every address through safeUrl, inline CSS through
  // cleanCss. Reading markup — headings, paragraphs, emphasis, lists,
  // tables, classes, ids, safe images and links — is left as it was.
  function cleanActive(root) {
    // A prefixed name is judged by its bare part too: in HTML <svg:script>
    // is an unknown element whose localName keeps the colon, but serialized
    // into XHTML with its xmlns:svg it is a script again (mutation-XSS).
    const bare = name => (name || '').toLowerCase().split(':').pop();
    const cleanAttrs = el => {
      for (const name of el.getAttributeNames()) {
        const lower = name.toLowerCase(), plain = bare(name);
        if (plain.startsWith('on') || DROP_ATTRS.has(lower) || DROP_ATTRS.has(plain)) { el.removeAttribute(name); continue; }
        if (plain === 'style') { el.setAttribute(name, cleanCss(el.getAttribute(name))); continue; }
        const kind = LINK_ATTRS.has(lower) || LINK_ATTRS.has(plain) ? 'link'
          : RESOURCE_ATTRS.has(plain) ? 'resource' : '';
        if (!kind) continue;
        const url = safeUrl(el.getAttribute(name), kind);
        if (url) el.setAttribute(name, url); else el.removeAttribute(name);
      }
    };
    const walk = node => {
      for (const child of [...node.childNodes]) {
        // Comments (conditional-comment tricks) and processing instructions
        // (<?xml-stylesheet?>) are never reading content.
        if (child.nodeType === 7 || child.nodeType === 8) { child.remove(); continue; }
        if (child.nodeType !== 1) continue;
        if (ACTIVE.has(bare(child.localName)) || FOREIGN.has(child.namespaceURI)) { child.remove(); continue; }
        cleanAttrs(child);
        walk(child);
      }
    };
    // The root's own attributes count: a book body can carry onload, a raw
    // style or xml:base, and an HTML parser merges a nested <body onload=…>
    // onto the real body.
    if (root) { if (root.nodeType === 1) cleanAttrs(root); walk(root); }
    return root;
  }

  // A well-formed XHTML document from an HTML body fragment, with active content removed.
  function xhtml(title, bodyHTML, stylesheets = []) {
    const source = new DOMParser().parseFromString(`<!doctype html><html><body>${bodyHTML}</body></html>`, 'text/html');
    const out = document.implementation.createDocument(XHTML, 'html', null);
    const head = out.createElementNS(XHTML, 'head'), heading = out.createElementNS(XHTML, 'title');
    heading.textContent = title; head.append(heading);
    for (const href of stylesheets) { const link = out.createElementNS(XHTML, 'link'); link.setAttribute('rel', 'stylesheet'); link.setAttribute('type', 'text/css'); link.setAttribute('href', href); head.append(link); }
    out.documentElement.append(head, out.importNode(cleanActive(source.body), true));
    return '<?xml version="1.0" encoding="utf-8"?>\n' + new XMLSerializer().serializeToString(out);
  }

  // Splits an HTML body into EPUB parts: a new part starts at each top-level h1 that follows content,
  // and the table of contents lists h1 and h2. Internal "#id" links are pointed at the part holding
  // the id. Returns {parts:[{path, title, xhtml}], toc}.
  function chapters(body, {fallback = 'Untitled', stylesheets = []} = {}) {
    const doc = body.ownerDocument, chunks = [];
    for (const node of [...body.childNodes]) {
      if ((node.nodeName === 'H1' && chunks.at(-1)?.nodes.some(n => n.textContent.trim() || n.querySelector?.('img'))) || !chunks.length) chunks.push({nodes:[]});
      chunks.at(-1).nodes.push(node);
    }
    let anchor = 0;
    const parts = [], toc = [];
    for (const [index, chunk] of chunks.entries()) {
      const path = `part${index}.xhtml`, container = doc.createElement('div');
      container.append(...chunk.nodes);
      if (!container.textContent.trim() && !container.querySelector('img, table')) continue;
      for (const heading of container.querySelectorAll('h1, h2')) {
        if (!heading.id) heading.id = `tb-h${++anchor}`;
        const entry = {href:`${path}#${heading.id}`, label:heading.textContent.trim() || 'Untitled', children:[]};
        if (heading.nodeName === 'H2' && toc.length) toc.at(-1).children.push(entry); else toc.push(entry);
      }
      const title = container.querySelector('h1, h2')?.textContent.trim() || (parts.length ? `Part ${parts.length + 1}` : fallback);
      parts.push({path, title, xhtml:xhtml(title, container.innerHTML, stylesheets)});
    }
    const located = new Map();
    for (const part of parts) for (const id of part.xhtml.matchAll(/\sid="([^"]+)"/g)) located.set(id[1], part.path);
    for (const part of parts) part.xhtml = part.xhtml.replace(/href="#([^"]+)"/g, (all, id) => located.has(id) ? `href="${located.get(id)}#${id}"` : all);
    return {parts, toc};
  }

  // book: {title, authors[], language, publisher, description, date, identifier,
  //        parts:[{path, title, xhtml}], resources:[{path, type, data, properties}], toc:[{href, label, children}]}
  function build(book, zip = globalThis.ThingsArchiveLib) {
    if (!book.parts?.length) throw new Error('The converted book has no readable text.');
    const items = [], entries = {mimetype:[encoder.encode('application/epub+zip'), {level:0}]};
    const add = (path, type, data, properties) => { const id = `item${items.length}`; items.push({id, path, type, properties}); entries[`OEBPS/${path}`] = data instanceof Uint8Array ? data : encoder.encode(data); return id; };
    for (const resource of book.resources || []) add(resource.path, resource.type, resource.data, resource.properties);
    const spine = book.parts.map(part => add(part.path, 'application/xhtml+xml', part.xhtml));
    const list = nodes => nodes?.length ? `<ol>${nodes.map(n => `<li><a href="${escape(n.href)}">${escape(n.label || 'Untitled')}</a>${list(n.children)}</li>`).join('')}</ol>` : '';
    const toc = list(book.toc?.length ? book.toc : book.parts.map(part => ({href:part.path, label:part.title})));
    add('nav.xhtml', 'application/xhtml+xml', `<?xml version="1.0" encoding="utf-8"?>\n<html xmlns="${XHTML}" xmlns:epub="http://www.idpf.org/2007/ops"><head><title>Contents</title></head><body><nav epub:type="toc"><h1>Contents</h1>${toc}</nav></body></html>`, 'nav');
    const cover = items.find(item => item.properties === 'cover-image');
    const optional = (tag, value) => value ? `<dc:${tag}>${escape(value)}</dc:${tag}>` : '';
    const opf = `<?xml version="1.0" encoding="utf-8"?>
<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="uid"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
<dc:identifier id="uid">${escape(book.identifier || `urn:uuid:${crypto.randomUUID()}`)}</dc:identifier><dc:title>${escape(book.title || 'Untitled')}</dc:title>${(book.authors || []).map(name => optional('creator', name)).join('')}
<dc:language>${escape(book.language || 'und')}</dc:language>${optional('publisher', book.publisher)}${optional('description', book.description)}${optional('date', book.date)}
${cover ? `<meta name="cover" content="${cover.id}"/>` : ''}<meta property="dcterms:modified">${new Date().toISOString().replace(/\.\d+Z$/, 'Z')}</meta></metadata>
<manifest>${items.map(item => `<item id="${item.id}" href="${escape(item.path)}" media-type="${escape(item.type)}"${item.properties ? ` properties="${item.properties}"` : ''}/>`).join('')}</manifest>
<spine>${spine.map(id => `<itemref idref="${id}"/>`).join('')}</spine></package>`;
    entries['META-INF/container.xml'] = encoder.encode('<?xml version="1.0"?><container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles></container>');
    entries['OEBPS/content.opf'] = encoder.encode(opf);
    return zip.zipSync(entries, {level:6});
  }

  return Object.freeze({build, xhtml, escape, chapters, safeUrl, cleanCss, cleanActive});
})();
if (typeof module !== 'undefined') module.exports = ThingsEpubWriter;
