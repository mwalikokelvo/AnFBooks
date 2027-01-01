// Drag-and-drop intake + every book format in real Chromium: dropping many
// files anywhere in the app (not only the drop zone) shows an overlay,
// opens the import dialog with them selected, and imports PDF, EPUB, MOBI,
// TXT (legacy windows-1252 and UTF-16 without BOM), RTF and FB2 (.fb2.zip)
// into the encrypted library; duplicates are skipped, corrupt files are
// named and retained for retry, the queue can be cancelled, a drop while
// locked adds nothing, and an imported TXT opens with its chapter names,
// is searchable and narrates. Skips without Playwright.
'use strict';
let chromium; try { ({chromium} = require('playwright')); } catch { console.log('SKIP: Playwright is not installed.'); process.exit(0); }
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const assert = require('node:assert/strict');
const {serve, syntheticPdf, cleanup} = require('./browser-helpers.cjs');
const app = path.resolve(process.argv[2] || path.join(__dirname, '../../outputs/ThingsBook'));
const fixtures = path.join(__dirname, 'fixtures');
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'tb-dragdrop-'));
const shots = process.env.TB_SHOTS || '';

const stubVoice = () => {
  window.__spoken = [];
  class Utterance { constructor(text) { this.text = text; } }
  window.SpeechSynthesisUtterance = Utterance;
  const voice = {voiceURI:'fake-voice', name:'Fake offline voice', localService:true, lang:'en-US'};
  let timer = null;
  Object.defineProperty(window, 'speechSynthesis', {configurable:true, value:{
    paused:false, speaking:false, getVoices:() => [voice], addEventListener() {},
    speak(u) { window.__spoken.push(u.text); setTimeout(() => u.onstart?.(), 0); clearTimeout(timer); timer = setTimeout(() => u.onend?.(), 30); },
    cancel() { clearTimeout(timer); }, pause() { this.paused = true; }, resume() { this.paused = false; }
  }});
};

// Drop files on an element that is NOT the drop zone, the way a file
// manager drag lands anywhere in the window.
async function dropFiles(page, files, selector = 'header') {
  await page.evaluate(([items, sel]) => {
    const transfer = new DataTransfer();
    for (const [name, base64] of items) {
      const bytes = Uint8Array.from(atob(base64), c => c.charCodeAt(0));
      transfer.items.add(new File([bytes], name));
    }
    const target = document.querySelector(sel) || document.body;
    for (const type of ['dragenter', 'dragover', 'drop'])
      target.dispatchEvent(new DragEvent(type, {bubbles:true, cancelable:true, dataTransfer:transfer}));
  }, [files.map(([name, buffer]) => [name, buffer.toString('base64')]), selector]);
}
async function dragOver(page) {
  await page.evaluate(() => {
    const transfer = new DataTransfer();
    transfer.items.add(new File(['x'], 'hover.txt'));
    document.querySelector('header').dispatchEvent(new DragEvent('dragenter', {bubbles:true, cancelable:true, dataTransfer:transfer}));
  });
}
const until = async (page, check, arg, timeout = 30000) => {
  const end = Date.now() + timeout;
  for (;;) { const v = await page.evaluate(check, arg); if (v) return v;
    if (Date.now() > end) throw new Error(`Timed out: ${check}`); await new Promise(r => setTimeout(r, 100)); }
};

async function main() {
  await serve(app);
  const context = await chromium.launchPersistentContext(profile, {headless:true, viewport:{width:1280, height:800}});
  const page = context.pages()[0] || await context.newPage();
  await page.addInitScript(stubVoice);
  page.on('dialog', d => d.accept());
  const errors = []; page.on('pageerror', e => errors.push(e.message));
  await page.goto('http://127.0.0.1:8765/');
  await page.waitForFunction(() => typeof db !== 'undefined' && !!db, null, {timeout:20000});
  const report = [];

  // Locked: a drop adds nothing and says so (files are never held for
  // whoever unlocks next), and the page does not navigate away.
  await dropFiles(page, [['locked.txt', Buffer.from('Locked drop\n\nShould not be added.\n')]]);
  assert.match(await page.evaluate(() => $('toast').textContent), /Open the library first/);
  assert.equal(await page.evaluate(() => $('upload-dialog').open), false);
  assert.match(page.url(), /127\.0\.0\.1:8765\/$/);
  report.push('drop while locked: refused out loud, nothing added, no navigation');

  await page.evaluate(() => { $('password').value = $('confirm-password').value = 'Dragdrop test password 1'; return unlock({preventDefault(){}}); });
  await page.waitForFunction(() => !!key);

  // Overlay affordance while dragging over the app, gone after leaving.
  await dragOver(page);
  assert.equal(await page.evaluate(() => $('drop-overlay').hidden), false, 'overlay shows during drag');
  if (shots) { fs.mkdirSync(shots, {recursive:true}); await page.screenshot({path:path.join(shots, 'dragdrop-desktop-overlay.png')}); }
  await page.evaluate(() => {
    const transfer = new DataTransfer(); transfer.items.add(new File(['x'], 'hover.txt'));
    document.querySelector('header').dispatchEvent(new DragEvent('dragleave', {bubbles:true, cancelable:true, dataTransfer:transfer}));
  });
  assert.equal(await page.evaluate(() => $('drop-overlay').hidden), true, 'overlay hides on dragleave');
  report.push('dragging files over the app shows the drop overlay; leaving hides it');

  // One drop, six formats. TXT is legacy windows-1252 (smart quotes, é).
  const legacyTxt = Buffer.concat([
    Buffer.from('The Caf', 'latin1'), Buffer.from([0xe9]), Buffer.from(' Letters\nby Test Author\n\nChapter 1\n\n', 'latin1'),
    Buffer.from([0x93]), Buffer.from('We sail at dawn,', 'latin1'), Buffer.from([0x94]), Buffer.from(' Mara said. The caf', 'latin1'), Buffer.from([0xe9]), Buffer.from(' was still dark.\n\nChapter 2\n\nEvery boat came home before the bell.\n', 'latin1')]);
  const batch = [
    ['cafe-letters.txt', legacyTxt],
    ['sample.epub', fs.readFileSync(path.join(fixtures, 'kindle/sample.epub'))],
    ['sample.mobi', fs.readFileSync(path.join(fixtures, 'kindle/sample.mobi'))],
    ['word.rtf', fs.readFileSync(path.join(fixtures, 'rtf/word.rtf'))],
    ['sample.fb2.zip', fs.readFileSync(path.join(fixtures, 'fb2/sample.fb2.zip'))],
    ['pages.pdf', syntheticPdf(2, 1000)],
  ];
  await dropFiles(page, batch);
  assert.equal(await page.evaluate(() => $('upload-dialog').open), true, 'drop opens the import dialog');
  assert.equal(await page.evaluate(() => $('book-files').files.length), 6, 'all six dropped files selected');
  assert.equal(await page.evaluate(() => $('drop-overlay').hidden), true);
  await page.evaluate(() => upload({preventDefault(){}}));
  await until(page, () => books.length === 6 && !$('upload-dialog').open);
  const metas = await page.evaluate(() => books.map(b => ({title:b.title, author:b.author, format:b.format, sourceFormat:b.sourceFormat || null, filename:b.filename})));
  const txt = metas.find(m => m.format === 'TXT');
  assert.equal(txt.title, 'The Café Letters', JSON.stringify(metas));
  assert.equal(txt.author, 'Test Author');
  assert(metas.some(m => m.format === 'PDF'), 'PDF stored');
  assert(metas.filter(m => m.format === 'EPUB').length >= 4, `EPUB + converted MOBI/RTF/FB2: ${JSON.stringify(metas)}`);
  assert(metas.some(m => m.sourceFormat === 'MOBI' || m.sourceFormat === 'AZW3'), 'MOBI converted');
  assert(metas.some(m => m.sourceFormat === 'FB2'), 'FB2.zip converted');
  report.push(`one drop onto the app header imported 6 books (PDF/EPUB/MOBI/TXT/RTF/FB2.zip); TXT title/author detected: ${JSON.stringify(metas.map(m => m.title))}`);
  if (shots) await page.screenshot({path:path.join(shots, 'dragdrop-desktop-library.png')});

  // Duplicate drop: skipped by content fingerprint, named in the toast.
  await dropFiles(page, [['cafe-letters-again.txt', legacyTxt]]);
  await page.evaluate(() => upload({preventDefault(){}}));
  await until(page, () => !$('upload-dialog').open);
  assert.equal(await page.evaluate(() => books.length), 6, 'duplicate not added twice');
  assert.match(await page.evaluate(() => $('toast').textContent), /Already in your library/);
  report.push('dropping the same book again is skipped as already in the library');

  // UTF-16LE without BOM, with chapters: open, chapter names, search, narrate.
  const utf16 = Buffer.from('Harbour Notes\nby Test Author\n\nChapter 1\n\nThe lantern marker glowed over the water.\n\nChapter 2\n\nEvery boat came home.\n', 'utf16le');
  await dropFiles(page, [['harbour-notes.txt', utf16]]);
  await page.evaluate(() => upload({preventDefault(){}}));
  await until(page, () => books.length === 7 && !$('upload-dialog').open);
  const harbour = await page.evaluate(() => books.find(b => b.title === 'Harbour Notes')?.id);
  assert(harbour, 'UTF-16-no-BOM title detected');
  await page.evaluate(id => readBook(id), harbour);
  await until(page, () => $('reader-location').options.length >= 2);
  const labels = await page.evaluate(() => [...$('reader-location').options].map(o => o.textContent));
  assert(labels.includes('Chapter 1') && labels.includes('Chapter 2'), `TXT parts carry chapter names: ${JSON.stringify(labels)}`);
  await page.evaluate(() => { const sel = $('reader-location'); sel.value = [...sel.options].find(o => o.textContent === 'Chapter 1').value; sel.dispatchEvent(new Event('change')); });
  await until(page, () => /lantern marker/.test($('reader-content')?.textContent || ''));
  await page.evaluate(() => { $('reader-search').value = 'lantern marker'; $('reader-find').click(); });
  await until(page, () => !!document.querySelector('#reader-content .search-match'));
  await page.evaluate(() => { window.__spoken = []; $('narrator-play').click(); });
  await until(page, () => window.__spoken.length > 0);
  const spoken = await page.evaluate(() => window.__spoken.join(' '));
  assert.match(spoken, /Chapter 1|lantern marker|Harbour/);
  await page.evaluate(() => { $('narrator-stop').click(); return closeReader(); });
  report.push('UTF-16 (no BOM) TXT: title/author, Chapter 1/2 parts, in-book search hit, narration spoke the text');

  // Legacy TXT opens decoded, not as replacement characters.
  const cafe = await page.evaluate(() => books.find(b => b.format === 'TXT' && /Caf/.test(b.title))?.id);
  await page.evaluate(id => readBook(id), cafe);
  await until(page, () => $('reader-location').options.length >= 2);
  await page.evaluate(() => { const sel = $('reader-location'); const opt = [...sel.options].find(o => o.textContent === 'Chapter 1'); if (opt) { sel.value = opt.value; sel.dispatchEvent(new Event('change')); } });
  await until(page, () => /We sail at dawn/.test($('reader-content')?.textContent || ''));
  const cafeText = await page.evaluate(() => $('reader-content').textContent);
  assert(cafeText.includes('“We sail at dawn,”'), `smart quotes decoded: ${cafeText.slice(0, 200)}`);
  assert(!cafeText.includes('�'), 'no replacement characters');
  await dragOver(page);
  assert.equal(await page.evaluate(() => $('drop-overlay').hidden), false, 'overlay visible over the open reader');
  assert.equal(await page.evaluate(() => $('drop-overlay').matches(':popover-open') ||
    $('drop-overlay').parentElement.id === 'reader-dialog'), true, 'overlay lives in the modal top layer');
  await page.evaluate(() => {
    const transfer = new DataTransfer(); transfer.items.add(new File(['x'], 'hover.txt'));
    document.querySelector('header').dispatchEvent(new DragEvent('dragleave', {bubbles:true, cancelable:true, dataTransfer:transfer}));
  });
  await page.evaluate(() => { closeReader(); $('reader-dialog').close(); });
  report.push('windows-1252 TXT reads with smart quotes and é intact; drop overlay shows over the open reader');

  // Corrupt/unsupported batch: nothing stored, each failure named, files
  // retained for retry.
  const drm = Buffer.from(fs.readFileSync(path.join(fixtures, 'kindle/sample.azw3')));
  drm.writeUInt16BE(2, drm.readUInt32BE(78) + 12);
  const corrupt = [
    ['fake.pdf', Buffer.from('not a pdf at all'.repeat(20))],
    ['fake.epub', Buffer.from('PK\x03\x04' + 'junk'.repeat(50))],
    ['protected.azw3', drm],
    ['notes.rtf', Buffer.from('plain text wearing an rtf name\n'.repeat(10))],
    ['evil.fb2', Buffer.from('<?xml version="1.0"?><!DOCTYPE FictionBook [<!ENTITY xxe SYSTEM "file:///etc/passwd">]><FictionBook><description><title-info><book-title>&xxe;</book-title></title-info></description><body><section><p>hi</p></section></body></FictionBook>')],
  ];
  await dropFiles(page, corrupt);
  await page.evaluate(() => upload({preventDefault(){}}));
  await until(page, () => $('upload-dialog').open && /Retry remaining/.test($('save-book').textContent));
  assert.equal(await page.evaluate(() => books.length), 7, 'corrupt batch stored nothing');
  const failureText = await page.evaluate(() => $('upload-error').textContent);
  for (const [name] of corrupt) assert(failureText.includes(name), `${name} named: ${failureText}`);
  assert.match(failureText, /DRM-protected/);
  assert.equal(await page.evaluate(() => $('book-files').files.length), corrupt.length, 'failed files retained for retry');
  report.push('corrupt PDF/EPUB/RTF, DRM AZW3 and XXE FB2: nothing stored, each named, retained for retry');
  await page.evaluate(() => $('upload-dialog').close());

  // Cancel the queue: first book may land, the rest are discarded, not
  // retained. A slow first file (large TXT) gives the click time to land.
  const big = Buffer.from('Big Queue Book\nby Test Author\n\n' + 'A long paragraph about the harbour and the boats coming home. '.repeat(400000));
  await dropFiles(page, [['big.txt', big], ['later-1.txt', Buffer.from('Later One\n\nText.\n')], ['later-2.txt', Buffer.from('Later Two\n\nText.\n')]]);
  const before = await page.evaluate(() => books.length);
  await page.evaluate(() => { const done = upload({preventDefault(){}}); window.__uploadDone = done; });
  await until(page, () => !$('cancel-import').hidden);
  await page.evaluate(() => $('cancel-import').click());
  await page.evaluate(() => window.__uploadDone);
  const after = await page.evaluate(() => ({count:books.length, dialog:$('upload-dialog').open, toast:$('toast').textContent, selected:$('book-files').files.length}));
  assert(after.count <= before + 1, `cancel stopped the queue: ${JSON.stringify(after)}`);
  assert.equal(after.dialog, false); assert.equal(after.selected, 0, 'cancelled files are not retained');
  assert.match(after.toast, /Import cancelled/);
  report.push(`cancel during a 3-book queue: ${after.count - before} saved, rest discarded, dialog closed`);

  // Mobile viewport: overlay + library still usable.
  await page.setViewportSize({width:390, height:780});
  await dragOver(page);
  assert.equal(await page.evaluate(() => $('drop-overlay').hidden), false);
  if (shots) await page.screenshot({path:path.join(shots, 'dragdrop-mobile-overlay.png')});
  await page.evaluate(() => {
    const transfer = new DataTransfer(); transfer.items.add(new File(['x'], 'hover.txt'));
    document.querySelector('header').dispatchEvent(new DragEvent('dragleave', {bubbles:true, cancelable:true, dataTransfer:transfer}));
  });
  assert.deepEqual(errors, []);
  report.push('mobile viewport overlay shows; no page errors');
  await context.close();
  console.log(report.map(line => `PASS ${line}`).join('\n'));
}
main().catch(e => { console.error(e); process.exitCode = 1; }).finally(() => { cleanup(profile); setTimeout(() => process.exit(), 500).unref(); });
