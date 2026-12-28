// Upload/import security, DOM half, in real Chromium: real zip bombs
// through the real comic and Word converters at the shipped caps, a
// script-bearing page/cover renamed as a raster, ENTITY declarations in
// FictionBook and in the EPUB reader (with ordinary EPUB DOCTYPE chapters
// still opening), and nesting budgets. The pure half is
// work/tests/upload-import-security.cjs; ordinary CBZ/DOCX/FB2/HTML
// imports stay covered by their own browser tests.
'use strict';
let chromium; try { ({chromium} = require('playwright')); } catch { console.log('SKIP: Playwright is not installed.'); process.exit(0); }
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const assert = require('node:assert/strict');
const {serve, cleanup, launchOrSkip} = require('./browser-helpers.cjs');
const app = path.resolve(process.argv[2] || path.join(__dirname, '../../outputs/ThingsBook'));
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'tb-upload-'));

async function main() {
  await serve(app);
  const context = await launchOrSkip(chromium, profile, {headless:true});
  try {
    const page = context.pages()[0] || await context.newPage();
    page.on('dialog', d => d.dismiss());
    await page.goto('http://127.0.0.1:8765/');
    await page.waitForFunction(() => typeof ThingsFB2 !== 'undefined' &&
      typeof ReaderCore !== 'undefined' && typeof makeCover !== 'undefined',
      null, {timeout:20000});
    // DOCX/CBZ converters are lazy now (eager-JS budget); load them the
    // way a cold import does before exercising them directly.
    await page.evaluate(async () => { await loadConverter('DOCX'); await loadConverter('CBZ'); });
    const run = body => page.evaluate(body);

    // Word zip bomb first, before mammoth could be loaded by anything:
    // 61 MB of zeroes as the document, refused by the pre-check alone.
    const docx = await run(async () => {
      const enc = t => new TextEncoder().encode(t);
      const bomb = ThingsArchiveLib.zipSync({'[Content_Types].xml':enc('<Types/>'),
        'word/document.xml':new Uint8Array(61 * 1024 * 1024)}, {level:6});
      let error = '';
      try { await ThingsDocx.toEPUB(bomb.buffer, {name:'bomb.docx'}); } catch (e) { error = e.message; }
      return {error, compressed:bomb.length, mammothLoaded:typeof globalThis.mammoth !== 'undefined'};
    });
    assert.match(docx.error, /Word document is too large when unpacked/, JSON.stringify(docx));
    assert.ok(docx.compressed < 1024 * 1024, 'fixture is a real bomb');
    assert.equal(docx.mammothLoaded, false, 'mammoth never even loaded for a bomb');

    // A lying Word header, through the real mammoth: document.xml's
    // deflate stream really holds the valid document plus 64 MB of
    // zeroes, while both headers declare only the valid length. A
    // listing believes the declaration and JSZip would inflate the
    // whole stream (and choke on the zeroes); unpacking through the
    // guard inflates into a buffer of the declared size, so mammoth's
    // re-zipped archive holds exactly the valid document and the book
    // converts. Conversion succeeding is the proof the stream mammoth
    // saw was the honest one.
    const lying = await run(async () => {
      const enc = t => new TextEncoder().encode(t);
      const document_ = enc('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
        '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>' +
        '<w:p><w:r><w:t>Honest harbour words.</w:t></w:r></w:p></w:body></w:document>');
      const padded = new Uint8Array(document_.length + 64 * 1024 * 1024); padded.set(document_);
      const bytes = ThingsArchiveLib.zipSync({
        '[Content_Types].xml':enc('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
          '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
          '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
          '<Default Extension="xml" ContentType="application/xml"/>' +
          '<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>'),
        '_rels/.rels':enc('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
          '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
          '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>'),
        'word/document.xml':padded}, {level:6});
      // Lie in the local and central headers of document.xml alone.
      const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
      let patched = 0;
      for (let i = 0; i + 4 <= bytes.length; i++) {
        const sig = view.getUint32(i, true);
        const at = sig === 0x04034b50 ? [26, 30, 22] : sig === 0x02014b50 ? [28, 46, 24] : null;
        if (!at) continue;
        const name = new TextDecoder().decode(bytes.subarray(i + at[1], i + at[1] + view.getUint16(i + at[0], true)));
        if (name === 'word/document.xml') { view.setUint32(i + at[2], document_.length, true); patched++; }
      }
      const out = {patched, compressed:bytes.length, declared:document_.length};
      try {
        const made = await ThingsDocx.toEPUB(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength),
          {name:'lying.docx'});
        out.parts = made.parts;
        out.text = Object.values(ThingsArchiveLib.unzipSync(made.epub))
          .map(b => new TextDecoder().decode(b)).join('\n').includes('Honest harbour words.');
      } catch (e) { out.error = e.message; }
      return out;
    });
    assert.equal(lying.patched, 2, 'both headers lie: ' + JSON.stringify(lying));
    assert.ok(lying.compressed < 1024 * 1024 && lying.declared < 1024, 'a kilobyte declared over 64 MB');
    assert.equal(lying.error, undefined, JSON.stringify(lying));
    assert.equal(lying.text, true, 'mammoth converted the honest re-zip, not the lying stream');

    // Comics: one 41 MB page of zeroes, an SVG renamed .jpg, and a real
    // two-page comic that still converts.
    const cbz = await run(async () => {
      const enc = t => new TextEncoder().encode(t), out = {};
      const bomb = ThingsArchiveLib.zipSync({'p1.jpg':new Uint8Array(41 * 1024 * 1024)}, {level:6});
      try { ThingsComic.toEPUB(bomb, {name:'bomb.cbz'}); } catch (e) { out.bomb = e.message; }
      const svg = ThingsArchiveLib.zipSync({'p1.jpg':enc('<svg xmlns="http://www.w3.org/2000/svg" onload="window.pwned=1"/>')});
      try { ThingsComic.toEPUB(svg, {name:'svg.cbz'}); } catch (e) { out.svg = e.message; }
      const png = async () => { const c = document.createElement('canvas'); c.width = 20; c.height = 30;
        c.getContext('2d').fillRect(0, 0, 20, 30);
        return new Uint8Array(await (await new Promise(r => c.toBlob(r, 'image/png'))).arrayBuffer()); };
      // A PNG named .jpg is common in comics and must keep working.
      const real = ThingsArchiveLib.zipSync({'p2.jpg':await png(), 'p1.jpg':await png()});
      const made = ThingsComic.toEPUB(real, {name:'harbour.cbz'});
      out.parts = made.parts; out.title = made.title;
      out.chapters = ReaderCore.epub(made.epub).chapters.length;
      return out;
    });
    assert.match(cbz.bomb, /comic is too large when unpacked/, JSON.stringify(cbz));
    assert.match(cbz.svg, /not a readable image/);
    assert.equal(cbz.parts, 2); assert.equal(cbz.chapters, 2, 'ordinary comic still converts and opens');

    // Covers: magic bytes, not the declared type.
    const cover = await run(async () => {
      const out = {};
      try { await makeCover(new File(['<svg onload="window.pwned=1"/>'], 'c.png', {type:'image/png'})); }
      catch (e) { out.svg = e.message; }
      const c = document.createElement('canvas'); c.width = 30; c.height = 40; c.getContext('2d').fillRect(0, 0, 30, 40);
      const blob = await new Promise(r => c.toBlob(r, 'image/png'));
      out.real = (await makeCover(new File([blob], 'c.png', {type:'image/png'}))).slice(0, 22);
      return out;
    });
    assert.match(cover.svg, /JPEG, PNG or WebP/);
    assert.equal(cover.real, 'data:image/jpeg;base64', 'ordinary cover still re-encodes');

    // FictionBook: ENTITY refused; a zipped pair counted before extracting.
    const fb2 = await run(async () => {
      const enc = t => new TextEncoder().encode(t), out = {};
      const evil = enc('<?xml version="1.0"?><!DOCTYPE FictionBook [<!ENTITY a "0123456789">]>' +
        '<FictionBook xmlns="http://www.gribuser.ru/xml/fictionbook/2.0"><body><section><p>&a;</p></section></body></FictionBook>');
      try { await ThingsFB2.toEPUB(evil); } catch (e) { out.entity = e.message; }
      const pair = ThingsArchiveLib.zipSync({'a.fb2':enc('<FictionBook/>'), 'b.fb2':new Uint8Array(5 * 1024 * 1024)}, {level:6});
      try { await ThingsFB2.toEPUB(pair); } catch (e) { out.pair = e.message; }
      return out;
    });
    assert.match(fb2.entity, /unsupported XML declarations/, JSON.stringify(fb2));
    assert.match(fb2.pair, /exactly one FB2/);

    // The EPUB reader: bare DOCTYPE chapters (ordinary EPUB 2/3) open, an
    // ENTITY chapter is skipped without losing the rest, an ENTITY package
    // is refused, and a book of only declaring chapters has nothing to read.
    const epub = await run(() => {
      const enc = t => new TextEncoder().encode(t);
      const chapter = (head, text) => enc(`<?xml version="1.0" encoding="utf-8"?>${head}` +
        `<html xmlns="http://www.w3.org/1999/xhtml"><head><title>T</title></head><body><h1>${text}</h1><p>Reading matter.</p></body></html>`);
      const book = (chapters, opfHead = '') => {
        const items = chapters.map((_, i) => `<item id="c${i}" href="c${i}.xhtml" media-type="application/xhtml+xml"/>`).join('');
        const spine = chapters.map((_, i) => `<itemref idref="c${i}"/>`).join('');
        const files = {'mimetype':enc('application/epub+zip'),
          'META-INF/container.xml':enc('<?xml version="1.0"?><container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="OEBPS/content.opf"/></rootfiles></container>'),
          'OEBPS/content.opf':enc(`<?xml version="1.0"?>${opfHead}<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="u"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:identifier id="u">x</dc:identifier><dc:title>T</dc:title></metadata><manifest>${items}</manifest><spine>${spine}</spine></package>`)};
        chapters.forEach((c, i) => { files[`OEBPS/c${i}.xhtml`] = c; });
        return ThingsArchiveLib.zipSync(files);
      };
      const out = {};
      const good = chapter('<!DOCTYPE html>', 'Harbour');
      const legacy = chapter('<!DOCTYPE html PUBLIC "-//W3C//DTD XHTML 1.1//EN" "http://www.w3.org/TR/xhtml11/DTD/xhtml11.dtd">', 'Legacy');
      const evil = chapter('<!DOCTYPE html [<!ENTITY a "0123456789">]>', 'Evil');
      out.good = ReaderCore.epub(book([good, legacy])).chapters.map(c => c.title);
      const mixed = ReaderCore.epub(book([good, evil]));
      out.mixed = mixed.chapters.map(c => c.title); out.skipped = mixed.skipped;
      try { ReaderCore.epub(book([evil])); } catch (e) { out.onlyEvil = e.message; }
      try { ReaderCore.epub(book([good], '<!DOCTYPE package [<!ENTITY a "x">]>')); } catch (e) { out.package = e.message; }
      return out;
    });
    assert.deepEqual(epub.good, ['Harbour', 'Legacy'], 'ordinary EPUB 3 and EPUB 2 DOCTYPE chapters open');
    assert.deepEqual(epub.mixed, ['Harbour'], 'declaring chapter skipped, book kept');
    assert.equal(epub.skipped, 1, 'and the skip is counted for the reader to say, not silent');
    assert.match(epub.onlyEvil, /No readable chapters.*unsupported XML declarations/);
    assert.match(epub.package, /unsupported XML declarations/);

    // Nesting budgets, built node by node so no parser cap hides them.
    const deep = await run(() => {
      const nested = levels => { const body = document.createElement('body'); let at = body;
        for (let i = 0; i < levels; i++) { const div = document.createElement('div'); at.append(div); at = div; }
        at.textContent = 'the bottom'; return body; };
      const out = {};
      out.normal = ReaderCore.safeChapter({path:'c.xhtml', body:nested(100)}, {}, []).textContent;
      try { ReaderCore.safeChapter({path:'c.xhtml', body:nested(1200)}, {}, []); } catch (e) { out.reader = e.message; }
      try { ThingsEpubWriter.cleanActive(nested(1200)); } catch (e) { out.cleaner = e.message; }
      out.cleaned = ThingsEpubWriter.cleanActive(nested(100)).textContent;
      return out;
    });
    assert.equal(deep.normal, 'the bottom'); assert.equal(deep.cleaned, 'the bottom');
    assert.match(deep.reader, /nested too deeply/); assert.match(deep.cleaner, /nested too deeply/);

    // A saved page: a tab-in-scheme link cannot walk through, text stays.
    const html = await run(async () => {
      const source = new TextEncoder().encode('<!doctype html><title>Notes</title><body><h1>Notes</h1>' +
        '<p><a href="java\tscript:window.pwned=1">bad</a> <a href="https://example.org/a">good</a></p></body>');
      const made = await ThingsWebDoc.toEPUB(source, {name:'notes.html', kind:'HTML'});
      const files = ThingsArchiveLib.unzipSync(made.epub);
      return Object.values(files).map(b => new TextDecoder().decode(b)).join('\n');
    });
    assert.doesNotMatch(html, /javascript:|java\tscript/i);
    assert.match(html, /https:\/\/example\.org\/a/); assert.match(html, /Notes/);

    assert.equal(await page.evaluate(() => window.pwned), undefined, 'no payload ran');
    console.log('upload-import security browser: Word/comic zip bombs refused at the shipped caps ' +
      '(mammoth never loaded), a lying 64 MB Word header converted from the honest re-zip alone, ' +
      'SVG page/cover refused, real comic and cover kept, FB2 and EPUB ' +
      'ENTITY refused with ordinary DOCTYPE chapters opening, nesting budgets, tab-in-scheme link out');
  } finally {
    await context.close().catch(() => {});
    cleanup(profile);
  }
}
main().then(() => process.exit(0), error => { console.error(error); process.exit(1); });
