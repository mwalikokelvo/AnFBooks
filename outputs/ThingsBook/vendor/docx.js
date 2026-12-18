'use strict';
// Word (.docx) books are converted to EPUB at import time, so the existing EPUB reader, search,
// narration, notes and backups work unchanged. Conversion uses mammoth.js (BSD-2-Clause,
// github.com/mwilliamson/mammoth.js), loaded only when a .docx is imported. Runs in the page.
const ThingsDocx = (() => {
  const SCRIPT = 'vendor/mammoth.browser.min.js';
  const types = {'image/png':'png', 'image/jpeg':'jpg', 'image/gif':'gif', 'image/bmp':'bmp', 'image/webp':'webp', 'image/svg+xml':'svg', 'image/tiff':'tif', 'image/x-emf':'emf', 'image/x-wmf':'wmf'};
  // No SVG: it can carry script, and this reader cannot show one, so it becomes its alt text.
  const shown = new Set(['image/png', 'image/jpeg', 'image/gif', 'image/bmp', 'image/webp']);
  const STYLE = 'table { border-collapse: collapse; margin: 1em 0; } td, th { border: 1px solid currentColor; padding: 0.25em 0.5em; vertical-align: top; }\nimg { max-width: 100%; height: auto; }\n';
  let loading = null;

  function load() {
    if (globalThis.mammoth) return Promise.resolve(globalThis.mammoth);
    loading ??= new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = SCRIPT;
      script.onload = () => globalThis.mammoth ? resolve(globalThis.mammoth) : reject(new Error('The Word converter could not be loaded.'));
      script.onerror = () => { loading = null; script.remove(); reject(new Error('The Word converter could not be loaded.')); };
      document.head.append(script);
    });
    return loading;
  }

  // Title, authors and language from docProps/core.xml, when present.
  // Reads the files the guard already unpacked — the original archive
  // is never opened a second time, by anyone.
  function properties(files) {
    try {
      if (!files['docProps/core.xml'] || files['docProps/core.xml'].length >= 1024 * 1024) return {};
      const text = new TextDecoder().decode(files['docProps/core.xml']);
      if (/<!\s*(?:DOCTYPE|ENTITY)/i.test(text)) return {};
      const doc = new DOMParser().parseFromString(text, 'application/xml'), value = name => [...doc.getElementsByTagName('*')].filter(n => n.localName === name).map(n => n.textContent.trim()).filter(Boolean);
      return {title:value('title')[0], authors:value('creator').flatMap(name => name.split(/\s*;\s*/)), language:value('language')[0], description:value('description')[0]};
    } catch { return {}; }
  }

  async function toEPUB(data, {zip = globalThis.ThingsArchiveLib, name = ''} = {}) {
    // Mammoth unzips internally (JSZip) with no caps of its own, and
    // JSZip inflates a deflate stream to whatever it really holds — a
    // header declaring a thousand bytes over a stream of gigabytes is
    // believed by a listing and paid for by the phone. So listing is
    // not enough: the archive is UNPACKED through the shared guard
    // (fflate inflates into a buffer of the declared size and copies a
    // stored entry at its stored size, both capped in the filter), then
    // re-zipped from those bytes, and mammoth only ever sees that
    // honest archive, whose headers are true by construction.
    // OpenDocument's numbers, as a Word file is the same kind of
    // document. Stored, not recompressed: the copy lives for one
    // conversion and compression would only buy CPU. What this does
    // not bound is inflate TIME on a lying stream (memory is capped;
    // a hostile stream still takes as long as it takes to walk).
    let files;
    try { ({files} = ThingsEpubWriter.unpack(zip, data, {label:'This Word document', maxEntries:10000,
      maxEntry:60 * 1024 * 1024, maxTotal:300 * 1024 * 1024, paths:true})); }
    catch (e) { // The guard's own refusals stand; a corrupt archive or a
      // compression method Word never writes gets the plain message
      // mammoth's failure used to give, not fflate's wording.
      if (/^This Word document (?:is too large|contains)/.test(e.message)) throw e;
      throw new Error('This Word document could not be read. It may be damaged; try saving it again as .docx.'); }
    const honest = zip.zipSync(files, {level:0});
    const mammoth = await load();
    const resources = [{path:'styles/docx.css', type:'text/css', data:STYLE}];
    const convertImage = mammoth.images.imgElement(async image => {
      const type = (image.contentType || '').toLowerCase();
      if (!shown.has(type)) return {src:'', alt:image.altText || 'Image (format not shown)'};
      const path = `res/img${resources.length}.${types[type]}`;
      resources.push({path, type, data:new Uint8Array(await image.read())});
      return {src:path, ...(image.altText ? {alt:image.altText} : {})};
    });
    let result;
    try { result = await mammoth.convertToHtml({arrayBuffer:honest.buffer.slice(honest.byteOffset, honest.byteOffset + honest.byteLength)}, {convertImage}); }
    catch { throw new Error('This Word document could not be read. It may be damaged; try saving it again as .docx.'); }

    // Chapters start at each top-level heading; the table of contents uses h1 and h2.
    const body = new DOMParser().parseFromString(`<!doctype html><body>${result.value}</body>`, 'text/html').body;
    for (const img of body.querySelectorAll('img[src=""]')) img.replaceWith(Object.assign(body.ownerDocument.createElement('span'), {textContent:`[${img.getAttribute('alt')}]`}));
    for (const a of body.querySelectorAll('a[href]')) if (!/^(?:https?:|mailto:|#)/i.test(a.getAttribute('href'))) a.removeAttribute('href');
    const meta = properties(files);
    const fallback = meta.title || String(name).replace(/\.[^.]+$/, '') || 'Untitled';
    const {parts, toc} = ThingsEpubWriter.chapters(body, {fallback, stylesheets:['styles/docx.css']});
    if (!parts.length) throw new Error('This Word document has no readable text.');
    const epub = ThingsEpubWriter.build({title:fallback, authors:meta.authors?.length ? meta.authors : [], language:meta.language, description:meta.description, parts, resources, toc}, zip);
    return {epub, kind:'DOCX', title:fallback, parts:parts.length, warnings:result.messages.filter(m => m.type === 'warning').length};
  }

  return Object.freeze({toEPUB, load});
})();
if (typeof module !== 'undefined') module.exports = ThingsDocx;
