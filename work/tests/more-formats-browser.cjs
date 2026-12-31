// More formats in real Chromium, drop to use: cold lazy converters
// (DOCX/ODT/RTF/CBZ load on first import, not at startup), a ZIP archive
// of books (TXT + DjVu + WAV audiobook + unsupported receipt), DjVu
// page/text reader with search and narration, an image page with OCR,
// audiobook play/chapter/resume, stacked-dialog drop overlay, busy and
// lock-during-import refusals, and a short UTF-16-no-BOM TXT.
// Skips without Playwright. Fixtures are synthetic (see
// more-formats-fixtures.cjs); real-file DjVu and device/ears UNVERIFIED.
'use strict';
let chromium; try { ({chromium} = require('playwright')); } catch { console.log('SKIP: Playwright is not installed.'); process.exit(0); }
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), vm = require('node:vm');
const assert = require('node:assert/strict');
const {serve, cleanup, stopAll} = require('./browser-helpers.cjs');
const {djvuBundled, wavFile, id3Tag} = require('./more-formats-fixtures.cjs');
const app = path.resolve(process.argv[2] || path.join(__dirname, '../../outputs/ThingsBook'));
const fixtures = path.join(__dirname, 'fixtures');
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'tb-more-formats-'));
const shots = process.env.TB_SHOTS || '';
const shot = async (page, name) => { if (!shots) return;
  try { fs.mkdirSync(shots, {recursive: true}); await page.screenshot({path: path.join(shots, name)}); }
  catch (error) { console.log(`(screenshot ${name} failed: ${error.message})`); } };

// Build zips with the shipped fflate, inside a vm for same-realm arrays.
const sandbox = {console, TextEncoder, TextDecoder};
sandbox.window = sandbox; sandbox.globalThis = sandbox;
vm.createContext(sandbox);
vm.runInContext(fs.readFileSync(path.join(app, 'vendor/archive-libs.js'), 'utf8'), sandbox);
const zipSync = entries => {
  sandbox.__entries = Object.entries(entries).map(([k, v]) => [k, Array.from(v)]);
  return Buffer.from(vm.runInContext(
    'ThingsArchiveLib.zipSync(Object.fromEntries(__entries.map(([k, v]) => [k, new Uint8Array(v)])))', sandbox));
};

const stubVoice = () => {
  window.__spoken = [];
  class Utterance { constructor(text) { this.text = text; } }
  window.SpeechSynthesisUtterance = Utterance;
  const voice = {voiceURI: 'fake-voice', name: 'Fake offline voice', localService: true, lang: 'en-US'};
  let timer = null;
  Object.defineProperty(window, 'speechSynthesis', {configurable: true, value: {
    paused: false, speaking: false, getVoices: () => [voice], addEventListener() {},
    speak(u) { window.__spoken.push(u.text); setTimeout(() => u.onstart?.(), 0); clearTimeout(timer); timer = setTimeout(() => u.onend?.(), 30); },
    cancel() { clearTimeout(timer); }, pause() { this.paused = true; }, resume() { this.paused = false; },
  }});
};
async function dropFiles(page, files, selector = 'header') {
  await page.evaluate(([items, sel]) => {
    const transfer = new DataTransfer();
    for (const [name, base64] of items) {
      const bytes = Uint8Array.from(atob(base64), c => c.charCodeAt(0));
      transfer.items.add(new File([bytes], name));
    }
    const target = document.querySelector(sel) || document.body;
    for (const type of ['dragenter', 'dragover', 'drop'])
      target.dispatchEvent(new DragEvent(type, {bubbles: true, cancelable: true, dataTransfer: transfer}));
  }, [files.map(([name, buffer]) => [name, Buffer.from(buffer).toString('base64')]), selector]);
}
const dragOver = page => page.evaluate(() => {
  const transfer = new DataTransfer();
  transfer.items.add(new File(['x'], 'hover.txt'));
  document.querySelector('header').dispatchEvent(new DragEvent('dragenter', {bubbles: true, cancelable: true, dataTransfer: transfer}));
});
const dragLeave = page => page.evaluate(() => {
  const transfer = new DataTransfer();
  transfer.items.add(new File(['x'], 'hover.txt'));
  document.querySelector('header').dispatchEvent(new DragEvent('dragleave', {bubbles: true, cancelable: true, dataTransfer: transfer}));
});
const until = async (page, check, arg, timeout = 60000) => {
  const end = Date.now() + timeout;
  for (;;) { const v = await page.evaluate(check, arg); if (v) return v;
    if (Date.now() > end) throw new Error(`Timed out: ${check}`); await new Promise(r => setTimeout(r, 100)); }
};

async function main() {
  await serve(app);
  const context = await chromium.launchPersistentContext(profile, {headless: true, viewport: {width: 1280, height: 800}});
  const page = context.pages()[0] || await context.newPage();
  await page.addInitScript(stubVoice);
  page.on('dialog', d => d.accept());
  const errors = []; page.on('pageerror', e => errors.push(e.message));
  await page.goto('http://127.0.0.1:8765/');
  await page.waitForFunction(() => typeof db !== 'undefined' && !!db, null, {timeout: 20000});
  await page.evaluate(() => { $('password').value = $('confirm-password').value = 'More formats password 1'; return unlock({preventDefault() {}}); });
  await page.waitForFunction(() => !!key);
  const report = [];

  // Cold converters: none eager, each loads on first import needing it.
  const eager = await page.evaluate(() => [...document.scripts].map(s => s.getAttribute('src')));
  for (const name of ['vendor/docx.js', 'vendor/odt.js', 'vendor/rtf.js', 'vendor/cbz.js', 'vendor/more-formats.js'])
    assert(!eager.includes(name), `${name} must not load eagerly`);
  assert.equal(await page.evaluate(() => typeof ThingsDocx), 'undefined', 'DOCX converter cold');
  const cbz = await page.evaluate(async () => {
    const png = async width => { const c = document.createElement('canvas'); c.width = width; c.height = 40;
      c.getContext('2d').fillRect(0, 0, width, 40);
      return new Uint8Array(await (await new Promise(r => c.toBlob(r, 'image/png'))).arrayBuffer()); };
    return Array.from(ThingsArchiveLib.zipSync({'page2.png': await png(20), 'page1.png': await png(10)}));
  });
  await dropFiles(page, [
    ['sample.docx', fs.readFileSync(path.join(fixtures, 'docx/sample.docx'))],
    ['sample.odt', fs.readFileSync(path.join(fixtures, 'odt/sample.odt'))],
    ['word.rtf', fs.readFileSync(path.join(fixtures, 'rtf/word.rtf'))],
    ['cold.cbz', Buffer.from(cbz)],
  ]);
  await page.evaluate(() => upload({preventDefault() {}}));
  await until(page, () => books.length === 4 && !$('upload-dialog').open);
  const cold = await page.evaluate(() => ({
    formats: books.map(b => b.sourceFormat || b.format),
    loaded: [typeof ThingsDocx, typeof ThingsOdt, typeof ThingsRtf, typeof ThingsComic],
  }));
  assert.deepEqual(cold.loaded, ['object', 'object', 'object', 'object'], 'converters loaded on first use');
  report.push(`cold import: DOCX/ODT/RTF/CBZ converted (${cold.formats.join(', ')}), converters were not eager`);

  // ZIP archive of books: TXT + bundled DjVu + WAV audiobook + receipt.
  const djvu = djvuBundled([
    {text: 'Page one. The lantern marker glowed over the harbour water.\n\nMara counted the boats twice.', title: '1'},
    {text: 'Page two. Every boat came home before the bell.', title: '2'},
  ], {annotation: '(metadata (title "Bundled Harbour") (author "Fixture Writer"))',
    outline: [{title: 'Beginning', page: 1, children: 1}, {title: 'Homecoming', page: 2}]});
  const wav = wavFile({seconds: 4, title: 'Harbour Audio', author: 'Fixture Narrator',
    chapters: [{start: 0, title: 'Opening'}, {start: 2, title: 'Homecoming'}]});
  const archive = zipSync({
    'shelf/harbour.txt': Buffer.from('Harbour Txt\nby Test Author\n\nChapter 1\n\nText in a zip.\n'),
    'shelf/bundled.djvu': djvu,
    'shelf/harbour.wav': wav,
    'shelf/notes.xyz': Buffer.from('unsupported'),
    '__MACOSX/._harbour.txt': Buffer.from('junk'),
  });
  await dropFiles(page, [['shelf.zip', archive]]);
  await page.evaluate(() => upload({preventDefault() {}}));
  await until(page, () => books.length === 6 && !$('upload-dialog').open);
  const toast = await page.evaluate(() => $('toast').textContent);
  assert.match(toast, /3 books have found a home/, toast);
  assert.match(toast, /notes\.xyz: not a supported book format/, toast);
  const djvuMeta = await page.evaluate(() => books.find(b => b.sourceFormat === 'DJVU'));
  assert(djvuMeta, 'DjVu converted');
  assert.equal(djvuMeta.title, 'Bundled Harbour');
  assert.equal(djvuMeta.author, 'Fixture Writer');
  report.push('ZIP drop: TXT + DjVu + WAV imported, unsupported entry named in receipt, __MACOSX ignored');

  // DjVu reader: pages, outline labels, search, narration.
  await page.evaluate(id => readBook(id), djvuMeta.id);
  await until(page, () => /lantern marker/.test($('reader-content')?.textContent || ''));
  const pageText = await page.evaluate(() => $('reader-content').textContent);
  assert.match(pageText, /text layer \(2 of 2 pages have text\)/, 'honest text-layer note');
  assert.match(pageText, /scanned page images are not decoded/, 'image layers not claimed');
  const labels = await page.evaluate(() => [...$('reader-location').options].map(o => o.textContent));
  assert(labels.includes('Beginning') && labels.includes('Homecoming'),
    `DjVu outline becomes reader locations: ${JSON.stringify(labels)}`);
  await page.evaluate(() => { const sel = $('reader-location');
    sel.value = [...sel.options].find(o => o.textContent === 'Homecoming').value;
    sel.dispatchEvent(new Event('change')); });
  await until(page, () => /Every boat came home/.test($('reader-content')?.textContent || ''));
  await page.evaluate(() => { const sel = $('reader-location');
    sel.value = [...sel.options].find(o => o.textContent === 'Beginning').value;
    sel.dispatchEvent(new Event('change')); });
  await until(page, () => /lantern marker/.test($('reader-content')?.textContent || ''));
  await page.evaluate(() => { $('reader-search').value = 'lantern marker'; $('reader-find').click(); });
  await until(page, () => !!document.querySelector('#reader-content .search-match'));
  await page.evaluate(() => { window.__spoken = []; $('narrator-play').click(); });
  await until(page, () => window.__spoken.length > 0);
  assert.match(await page.evaluate(() => window.__spoken.join(' ')), /lantern|Page 1|Bundled/);
  await shot(page, 'more-formats-djvu.png');
  await page.evaluate(() => { $('narrator-stop').click(); return closeReader(); });
  await page.evaluate(() => $('reader-dialog').close());
  report.push('DjVu: metadata, page parts, search hit, narration, honest text-layer note');

  // Audiobook from the zip: metadata, chapters, play, resume.
  await page.evaluate(() => window.ThingsPrerendered.open());
  await until(page, () => /Harbour Audio/.test($('audiobook-list')?.textContent || ''));
  const audioList = await page.evaluate(() => $('audiobook-list').textContent);
  assert.match(audioList, /Fixture Narrator/);
  assert.match(audioList, /2 chapters/);
  await page.click('#audiobook-list .audiobook-row button.primary');
  await until(page, () => { const a = $('audiobook-audio'); return a && !a.paused && a.duration > 3; });
  await page.evaluate(() => { $('audiobook-audio').currentTime = 2.5; });
  await until(page, () => $('audiobook-chapter').value === '1');
  await page.evaluate(() => $('audiobook-audio').pause());
  await new Promise(r => setTimeout(r, 300));
  const resumedAt = await page.evaluate(async () => {
    const items = await window.ThingsPrerendered.load();
    return items.find(i => i.title === 'Harbour Audio')?.position;
  });
  assert(resumedAt > 2, `resume position saved: ${resumedAt}`);
  await shot(page, 'more-formats-audiobook.png');
  await page.evaluate(() => $('audiobook-dialog').close());
  report.push(`audiobook WAV: tags, 2 chapters, plays, chapter follows seek, resume at ${resumedAt.toFixed(1)}s`);

  // Other audio kinds import with tags (playback of each codec is the
  // device's decoder; WAV above proves the player journey, M4B is
  // covered by prerendered-browser.cjs).
  const mp3 = Buffer.concat([id3Tag({title: 'Mp3 Harbour', author: 'Mp3 Author',
    chapters: [{start: 0, title: 'Opening'}]}), Buffer.from([0xff, 0xfb, 0x90, 0x00])]);
  await dropFiles(page, [['mp3-harbour.mp3', mp3], ['protected.m4p',
    Buffer.concat([Buffer.from([0, 0, 0, 24]), Buffer.from('ftypM4P ')])],
    ['book.kfx', Buffer.from('kfx junk')], ['comic.cbr', Buffer.from('rar junk')]]);
  await page.evaluate(() => upload({preventDefault() {}}));
  await until(page, () => $('upload-dialog').open && /Retry remaining/.test($('save-book').textContent));
  const failureText = await page.evaluate(() => $('upload-error').textContent);
  assert.match(failureText, /protected\.m4p: This audiobook is DRM-protected/);
  assert.match(failureText, /book\.kfx: Kindle KFX books are DRM-protected/);
  assert.match(failureText, /comic\.cbr: Comic archives in RAR form/);
  await page.evaluate(() => $('upload-dialog').close());
  await page.evaluate(() => window.ThingsPrerendered.open());
  await until(page, () => /Mp3 Harbour/.test($('audiobook-list')?.textContent || ''));
  await page.evaluate(() => $('audiobook-dialog').close());
  report.push('MP3 tags/chapters imported; M4P/KFX/CBR refused by name with honest reasons');

  // Image page: PNG with text, OCR at import, opens as a page.
  const png = await page.evaluate(async () => {
    const c = document.createElement('canvas'); c.width = 900; c.height = 300;
    const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, 900, 300);
    g.fillStyle = '#000'; g.font = '64px sans-serif';
    g.fillText('The lantern marker', 40, 120);
    g.fillText('glowed over the water', 40, 220);
    return Array.from(new Uint8Array(await (await new Promise(r => c.toBlob(r, 'image/png'))).arrayBuffer()));
  });
  await dropFiles(page, [['lantern-page.png', Buffer.from(png)]]);
  await page.evaluate(() => upload({preventDefault() {}}));
  await until(page, () => books.some(b => b.sourceFormat === 'IMAGE') && !$('upload-dialog').open, null, 120000);
  const imageMeta = await page.evaluate(() => books.find(b => b.sourceFormat === 'IMAGE'));
  await page.evaluate(id => readBook(id), imageMeta.id);
  await until(page, () => !!document.querySelector('#reader-content img'));
  const imageText = await page.evaluate(() => $('reader-content').textContent);
  // Only OCR can produce this phrase: the title ("lantern page") must
  // not count as recognition, or an OCR failure asserts success copy.
  const recognized = /glowed over the water/i.test(imageText);
  assert.match(imageText, recognized ? /Text recognized on this device/ : /No text was recognized|recognition could not run/);
  await shot(page, 'more-formats-image.png');
  report.push(`image page imported and opens; OCR ${recognized ? 'recognized the text (searchable/narratable)' : 'found no text, honest image page'}`);

  // F1: stacked dialogs (detail under reader) — overlay in the topmost.
  await page.evaluate(() => { closeReader(); $('reader-dialog').close(); });
  const anyBook = await page.evaluate(() => books[0].id);
  await page.evaluate(id => readBook(id), anyBook);
  await until(page, () => $('reader-dialog').open);
  await page.evaluate(id => { showDetail(id, true); }, anyBook);
  await until(page, () => $('reader-dialog').open && $('detail-dialog').open);
  await dragOver(page);
  assert.equal(await page.evaluate(() => $('drop-overlay').hidden), false, 'overlay visible');
  assert.equal(await page.evaluate(() => $('drop-overlay').matches(':popover-open') ||
    $('drop-overlay').parentElement.id === 'detail-dialog'), true,
    'overlay is in the top layer over the stacked dialogs');
  await dragLeave(page);
  await page.evaluate(() => { closeReader(); $('reader-dialog').close(); $('detail-dialog').close(); });
  report.push('F1: stacked detail+reader dialogs, overlay lands in the reader (topmost)');

  // Short UTF-16-no-BOM TXT (F3).
  const shortUtf16 = Buffer.from('Hi\n\nBye now.\n', 'utf16le');
  await dropFiles(page, [['hi.txt', shortUtf16]]);
  await page.evaluate(() => upload({preventDefault() {}}));
  await until(page, () => books.some(b => b.title === 'Hi') && !$('upload-dialog').open);
  report.push('F3: short UTF-16-no-BOM TXT title detected, no NULs');

  // R4: a zip holding an FB2 and a TXT imports both (archive route),
  // instead of the FB2 route silently dropping the TXT.
  {
    const before = await page.evaluate(() => books.length);
    const mixed = zipSync({
      'keeper.fb2': fs.readFileSync(path.join(fixtures, 'fb2/sample.fb2')),
      'companion.txt': Buffer.from('Companion Notes\nby Test Author\n\nAlongside the FB2.\n'),
    });
    await dropFiles(page, [['mixed.zip', mixed]]);
    await page.evaluate(() => upload({preventDefault() {}}));
    await until(page, n => books.length === n + 2 && !$('upload-dialog').open, before);
    const titles = await page.evaluate(() => books.map(b => b.title));
    assert(titles.includes('The Lantern Keeper') && titles.includes('Companion Notes'),
      `fb2+txt both imported: ${JSON.stringify(titles)}`);
    report.push('R4: FB2+TXT zip imports both books through the archive route');
  }

  // R3: audio duplicate means same content. Same size + same title tag
  // with different samples is a different part and imports; the exact
  // same file again is the duplicate; a legacy item without a stored
  // fingerprint never false-duplicates.
  {
    const harbour = () => page.evaluate(async () =>
      (await window.ThingsPrerendered.load()).filter(i => i.title === 'Harbour Audio'));
    assert.equal((await harbour()).length, 1);
    const part2 = Buffer.from(wav);
    for (let i = 1; i <= 64; i++) part2[part2.length - i] ^= 0xff;
    assert.equal(part2.length, wav.length, 'same size, same title tag, different content');
    await dropFiles(page, [['harbour-part2.wav', part2]]);
    await page.evaluate(() => upload({preventDefault() {}}));
    await until(page, () => !$('upload-dialog').open && /1 book has found a home/.test($('toast').textContent));
    let items = await harbour();
    assert.equal(items.length, 2, 'same size+title, different content: both parts kept');
    assert(items.every(i => /^c1:[0-9a-f]{64}$/.test(i.fingerprint || '')),
      'content fingerprint stored in sealed meta');
    assert.notEqual(items[0].fingerprint, items[1].fingerprint);
    await dropFiles(page, [['harbour-part2-again.wav', part2]]);
    await page.evaluate(() => upload({preventDefault() {}}));
    await until(page, () => !$('upload-dialog').open && /Already in your library/.test($('toast').textContent));
    assert.equal((await harbour()).length, 2, 'exact same content refused as duplicate');
    // Legacy: strip the fingerprint from the original item's sealed
    // meta; re-importing the original must not false-duplicate on it.
    await page.evaluate(async () => {
      const items = await window.ThingsPrerendered.load();
      const legacy = items.filter(i => i.title === 'Harbour Audio')
        .sort((a, b) => a.added - b.added)[0];
      const record = await request(db.transaction('audiobooks').objectStore('audiobooks').get(legacy.id));
      const {chunks, fingerprint, ...meta} = legacy;
      record.meta = await ThingsVault.sealJSON(meta, key);
      await transaction(['audiobooks'], tx => tx.objectStore('audiobooks').put(record));
    });
    await dropFiles(page, [['harbour-original.wav', wav]]);
    await page.evaluate(() => upload({preventDefault() {}}));
    await until(page, () => !$('upload-dialog').open && /1 book has found a home/.test($('toast').textContent));
    items = await harbour();
    assert.equal(items.length, 3, 'legacy item without fingerprint does not block re-import');
    report.push('R3: audio dedupe by content fingerprint; same size+title parts kept, exact copy refused, legacy safe');
  }

  // R1 + R5 refusals: duplicate-offset DjVu and a PNG header declaring
  // 400 MP are refused by name, nothing stored.
  {
    const before = await page.evaluate(() => books.length);
    const dup = Buffer.from(djvuBundled([{text: 'One page.'}, {text: 'Another page.'}]));
    dup.copy(dup, 31, 27, 31); // second directory offset onto the first
    const hugePng = Buffer.alloc(33);
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(hugePng);
    hugePng.writeUInt32BE(13, 8); hugePng.write('IHDR', 12, 'latin1');
    hugePng.writeUInt32BE(20000, 16); hugePng.writeUInt32BE(20000, 20);
    await dropFiles(page, [['dup.djvu', dup], ['huge.png', hugePng]]);
    await page.evaluate(() => upload({preventDefault() {}}));
    await until(page, () => $('upload-dialog').open && /Retry remaining/.test($('save-book').textContent));
    const failureText = await page.evaluate(() => $('upload-error').textContent);
    assert.match(failureText, /dup\.djvu: .*same component more than once/);
    assert.match(failureText, /huge\.png: This image is too large to read safely \(20000 × 20000\)/);
    assert.equal(await page.evaluate(() => books.length), before, 'nothing stored');
    await page.evaluate(() => $('upload-dialog').close());
    report.push('R1/R5: duplicate-offset DjVu and 400 MP image header refused by name, nothing stored');
  }

  // R1 residual: annotation budget spent by oversized/failed
  // annotations too. Page 1 annotation past the 8 MB budget (ANTa
  // form) or expanding past the remainder and failing its capped
  // decode (ANTz form), with no title in it, exhausts the budget, so
  // the later page's title annotation is not picked up and the book
  // keeps its filename title.
  {
    const titlePage = {text: 'Title page text.', compressed: false,
      annotation: '(metadata (title "Late Title"))'};
    const hugeAnta = djvuBundled([
      {text: 'First page text.', compressed: false,
        annotation: `(metadata (note "${'x'.repeat(9 * 1024 * 1024)}"))`},
      titlePage]);
    const failingAntz = djvuBundled([
      {text: 'First page text.', compressed: false,
        annotation: `(metadata (note "${'x'.repeat(8 * 1024 * 1024 - 200)}"))`},
      {text: 'Second page text.',
        annotation: `(metadata (note "${'y'.repeat(5000)}"))`},
      titlePage]);
    await dropFiles(page, [['huge-anta.djvu', hugeAnta],
      ['failing-antz.djvu', failingAntz]]);
    await page.evaluate(() => upload({preventDefault() {}}));
    await until(page, () => !$('upload-dialog').open &&
      /2 books have found a home/.test($('toast').textContent), null, 120000);
    const titles = await page.evaluate(() => books.map(b => b.title));
    assert(titles.includes('huge anta') && titles.includes('failing antz') &&
      !titles.includes('Late Title'),
      `annotation budget exhausted, late title not picked up: ${JSON.stringify(titles)}`);
    report.push('R1 residual: oversized ANTa and failed ANTz spend the annotation budget; late title not picked up');
  }

  // R2 run-level archive budget: two inner archives of 600 books each
  // cannot queue 1,200 books in one run; past 1,000 queued from
  // archives the rest are named in the receipt and never queued.
  // Identical tiny contents keep this fast (one saved, rest duplicates).
  {
    const inner = label => zipSync(Object.fromEntries(Array.from({length: 600},
      (_, i) => [`${label}-${i}.txt`, Buffer.from('Same Tiny Book\n\nText.\n')])));
    const outer = zipSync({'inner-a.zip': inner('a'), 'inner-b.zip': inner('b')});
    await dropFiles(page, [['nested.zip', outer]]);
    await page.evaluate(() => upload({preventDefault() {}}));
    await until(page, () => !$('upload-dialog').open &&
      /archive limit \(300 MB \/ 1,000 books from archives\) was reached/.test($('toast').textContent),
      null, 180000);
    const toast = await page.evaluate(() => $('toast').textContent);
    assert.match(toast, /and 197 more/, `202 over-budget entries in receipt: ${toast}`);
    report.push('R2: nested archives capped at 1,000 queued books per run, 202 named skipped in receipt');
  }

  // T2 busy drop + F2 lock during import discards the remaining queue.
  const big = Buffer.from('Big Queue Book\nby Test Author\n\n' + 'A long paragraph about the harbour. '.repeat(400000));
  await dropFiles(page, [['big.txt', big], ['later-1.txt', Buffer.from('Later One\n\nText.\n')],
    ['later-2.txt', Buffer.from('Later Two\n\nText.\n')]]);
  await page.evaluate(() => { window.__uploadDone = upload({preventDefault() {}}); });
  await until(page, () => !$('cancel-import').hidden);
  await dropFiles(page, [['busy.txt', Buffer.from('Busy\n\nText.\n')]]);
  assert.match(await page.evaluate(() => $('toast').textContent), /Wait for the current save/);
  await page.evaluate(() => { window.__lockDone = lock(); });
  await page.evaluate(() => window.__uploadDone);
  await page.evaluate(() => window.__lockDone);
  await until(page, () => !key && !$('gate').hidden);
  await page.evaluate(() => { $('password').value = 'More formats password 1'; return unlock({preventDefault() {}}); });
  await page.waitForFunction(() => !!key);
  const titles = await page.evaluate(() => books.map(b => b.title));
  assert(!titles.includes('Later One') && !titles.includes('Later Two'),
    `lock discarded remaining queue: ${JSON.stringify(titles)}`);
  assert.equal(await page.evaluate(() => $('book-files').files.length), 0, 'selection cleared, nothing held');
  report.push('T2 busy drop refused; F2 lock during import cancels and discards the remaining queue');

  // Mobile viewport overlay screenshot.
  await page.setViewportSize({width: 390, height: 844});
  await dragOver(page);
  assert.equal(await page.evaluate(() => $('drop-overlay').hidden), false, 'mobile overlay');
  await shot(page, 'more-formats-mobile-overlay.png');
  await dragLeave(page);

  assert.deepEqual(errors, [], `page errors: ${errors.join('; ')}`);
  for (const line of report) console.log('PASS:', line);
  console.log(`more-formats-browser: ${report.length}/${report.length} PASS`);
  await context.close();
}
main().catch(e => { console.error(e); process.exitCode = 1; })
  .finally(() => { stopAll(); cleanup(profile); setTimeout(() => process.exit(), 500).unref(); });
