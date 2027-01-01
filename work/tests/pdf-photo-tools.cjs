'use strict';
const assert = require('node:assert');
const T = require('../../outputs/ThingsBook/vendor/pdf-photo-tools.js');
// page ranges: order, reverse, dedupe, hostile inputs
assert.deepStrictEqual(T.parsePageRange('1-3,5', 6), [1, 2, 3, 5]);
assert.deepStrictEqual(T.parsePageRange('3-1,2', 6), [3, 2, 1]);
assert.throws(() => T.parsePageRange('0', 6), /out of range/);
assert.throws(() => T.parsePageRange('7', 6), /out of range/);
assert.throws(() => T.parsePageRange('1;drop', 6), /Bad page range/);
assert.throws(() => T.parsePageRange('', 6), /at least one/);
// PDF writer: header, page count, xref offsets point at objects, EOF
const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 0xff, 0xd9]);
const pdf = T.pdfFromJpegs([{ jpeg, width: 100, height: 50 }, { jpeg, width: 50, height: 100 }]);
const text = new TextDecoder('latin1').decode(pdf);
assert.ok(text.startsWith('%PDF-1.4') && text.trimEnd().endsWith('%%EOF'));
assert.strictEqual(T.inspectPdf(pdf).pages, 2);
for (const m of text.matchAll(/^(\d{10}) 00000 n/gm))
  assert.match(text.slice(+m[1], +m[1] + 12), /^\d+ 0 obj/);
assert.throws(() => T.pdfFromJpegs([{ jpeg: new Uint8Array([1, 2]), width: 1, height: 1 }]), /not a JPEG/);
assert.throws(() => T.inspectPdf(new TextEncoder().encode('nope')), /Not a PDF/);
// text PDF: real text, escaping cannot break out of the string
const tp = T.textToPdf('Hello (world) \\ test\n' + 'word '.repeat(60));
assert.strictEqual(T.inspectPdf(tp.bytes).pages, tp.pages);
assert.ok(new TextDecoder('latin1').decode(tp.bytes).includes('Hello \\(world\\)'));
// photos: dedupe, search, albums, hostile entries
const a = { hash: 'aa', name: 'Beach.jpg', takenAt: 2, tags: ['sea'] };
const b = { hash: 'bb', name: 'Hill.png', takenAt: 3, album: 'Trip' };
let r = T.addPhotos([], [a, b, { ...a }]);
assert.deepStrictEqual([r.added, r.duplicates], [2, 1]);
assert.throws(() => T.addPhotos([], [{ name: 'x.jpg' }]), /fingerprint/);
assert.deepStrictEqual(T.searchPhotos(r.photos, 'sea').map(p => p.hash), ['aa']);
assert.deepStrictEqual(T.searchPhotos(r.photos, '', 'Trip').map(p => p.hash), ['bb']);
assert.deepStrictEqual(T.albumsOf(r.photos), ['Trip']);
// EXIF: garbage never throws, non-JPEG is 0
assert.strictEqual(T.exifTakenAt(new Uint8Array([0, 1, 2])), 0);
assert.strictEqual(T.exifTakenAt(new Uint8Array([0xff, 0xd8, 0xff, 0xda])), 0);
console.log('pdf-photo-tools: all assertions passed');

// Download save truth (#279): Android routes through the user-picker export
// and resolves only on the shell's saved callback; cancel/fail reject.
// Browser keeps the blob anchor.
(async () => {
  const bytes = new Uint8Array([37, 80, 68, 70, 45, 49]); // %PDF-1
  let anchorClicks = 0;
  global.document = { createElement: () => ({ click() { anchorClicks++; } }) };
  for (const [state, pattern] of [['saved', null], ['cancelled', /Save cancelled\. Nothing was saved\./],
      ['failed', /Could not save this file/]]) {
    const calls = [];
    global.ThingsBookAndroid = {
      beginTransfer(name, mime, mode) { calls.push(['begin', name, mime, mode]); return true; },
      writeChunk(chunk) { calls.push(['chunk', Buffer.from(chunk, 'base64')]); return true; },
      finishTransfer() { calls.push(['finish']); global.ThingsTransferResult(state); return true; },
      cancelTransfer() { calls.push(['cancel']); },
    };
    const run = T.download(bytes, 'anfbooks-text.pdf', 'application/pdf');
    if (pattern) await assert.rejects(run, pattern, state + ' must not claim a save');
    else await run;
    assert.deepStrictEqual(calls[0], ['begin', 'anfbooks-text.pdf', 'application/pdf', 'export'],
      'Android path uses the bridge, not an anchor');
    assert.deepStrictEqual([...calls[1][1]], [...bytes], 'exact bytes staged');
    assert.strictEqual(anchorClicks, 0, 'no blob anchor in the Android shell');
  }
  // Photo export carries its image type to the picker.
  let photoMime = '';
  global.ThingsBookAndroid.beginTransfer = (name, mime) => { photoMime = mime; return true; };
  global.ThingsBookAndroid.finishTransfer = () => { global.ThingsTransferResult('saved'); return true; };
  await T.download(new Uint8Array([1, 2, 3]), 'Beach.jpg', 'image/jpeg');
  assert.strictEqual(photoMime, 'image/jpeg');
  // Browser: blob anchor, no bridge.
  delete global.ThingsBookAndroid;
  let anchor = null;
  global.document = { createElement: () => (anchor = { click() { anchorClicks++; } }) };
  const realSetTimeout = global.setTimeout;
  global.setTimeout = () => 0; // do not hold the test open for the revoke timer
  try { await T.download(bytes, 'anfbooks-text.pdf', 'application/pdf'); }
  finally { global.setTimeout = realSetTimeout; }
  assert.strictEqual(anchorClicks, 1, 'browser blob download preserved');
  assert.strictEqual(anchor.download, 'anfbooks-text.pdf');
  delete global.document;
  console.log('pdf-photo-tools download: Android saved/cancelled/failed + browser anchor passed');
})().catch(e => { console.error(e); process.exitCode = 1; });
