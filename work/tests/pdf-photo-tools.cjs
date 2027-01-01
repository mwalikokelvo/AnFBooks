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
// and resolves only on the shell's saved callback for this transfer's id;
// cancel/fail reject, stale ids are ignored, a lost callback times out
// honestly. Browser keeps the blob anchor.
(async () => {
  const bytes = new Uint8Array([37, 80, 68, 70, 45, 49]); // %PDF-1
  let anchorClicks = 0;
  global.document = { createElement: () => ({ click() { anchorClicks++; } }) };
  for (const [state, pattern] of [['saved', null], ['cancelled', /Save cancelled\. Nothing was saved\./],
      ['failed', /Could not save this file/]]) {
    const calls = [];
    global.ThingsBookAndroid = {
      beginTransfer(name, mime, mode, id) { calls.push(['begin', name, mime, mode, id]); return 'ok'; },
      writeChunk(chunk) { calls.push(['chunk', Buffer.from(chunk, 'base64')]); return true; },
      // Async callback, as the shell delivers it, echoing the transfer id.
      finishTransfer() { calls.push(['finish']); const id = calls[0][4];
        setTimeout(() => global.ThingsTransferResult(state, id), 5); return true; },
      cancelTransfer() { calls.push(['cancel']); },
    };
    const run = T.download(bytes, 'anfbooks-text.pdf', 'application/pdf');
    if (pattern) await assert.rejects(run, pattern, state + ' must not claim a save');
    else await run;
    assert.deepStrictEqual(calls[0].slice(0, 4), ['begin', 'anfbooks-text.pdf', 'application/pdf', 'export'],
      'Android path uses the bridge, not an anchor');
    assert.match(calls[0][4], /^[A-Za-z0-9-]{1,64}$/, 'JS-generated transfer id passed to the shell');
    assert.deepStrictEqual([...calls[1][1]], [...bytes], 'exact bytes staged');
    assert.strictEqual(anchorClicks, 0, 'no blob anchor in the Android shell');
    if (pattern) assert.ok(!calls.some(c => c[0] === 'cancel'),
      'no JS cancel after the shell settles ' + state + ' (picker result owns the staged file)');
  }
  // Stale id ignored, double callback settles once.
  {
    let beginId = '', cancels = 0;
    global.ThingsBookAndroid = {
      beginTransfer(name, mime, mode, id) { beginId = id; return 'ok'; },
      writeChunk() { return true; },
      finishTransfer() { return true; },
      cancelTransfer() { cancels++; },
    };
    let settled = false;
    const run = T.download(bytes, 'anfbooks-text.pdf', 'application/pdf')
      .then(() => { settled = true; });
    await new Promise(r => setTimeout(r, 10));
    const handler = global.ThingsTransferResult;
    handler('saved', 'stale-id-from-earlier-save');
    await new Promise(r => setTimeout(r, 10));
    assert.strictEqual(settled, false, 'stale result must not settle this transfer');
    handler('saved', beginId);
    handler('failed', beginId); // second callback: already settled, ignored
    await run;
    assert.strictEqual(settled, true);
    assert.strictEqual(cancels, 0, 'no cancel after a confirmed save');
    assert.strictEqual(global.ThingsTransferResult, null, 'handler cleared after settle');
  }
  // Lost callback after the picker opened: bounded wait, honest wording,
  // and the staged file is NEVER cancelled under the user — the picker
  // result settles it, so a save finished late still writes.
  {
    let cancels = 0;
    global.ThingsBookAndroid = {
      beginTransfer() { return 'ok'; },
      writeChunk() { return true; },
      finishTransfer() { return true; }, // shell never calls back
      cancelTransfer() { cancels++; },
    };
    await assert.rejects(
      T.download(bytes, 'anfbooks-text.pdf', 'application/pdf', { timeoutMs: 30 }),
      /Save result unknown after a long wait\. The save was left open/);
    assert.strictEqual(cancels, 0, 'timeout after finishTransfer must not cancel the staged file');
  }
  // Staging crossing the bound (before the picker) still cancels.
  {
    let cancels = 0, finishes = 0;
    global.ThingsBookAndroid = {
      beginTransfer() { return 'ok'; },
      writeChunk() { return true; },
      finishTransfer() { finishes++; return true; },
      cancelTransfer() { cancels++; },
    };
    const realNow = Date.now; let now = 0;
    Date.now = () => (now += 1000);
    try {
      await assert.rejects(
        T.download(bytes, 'anfbooks-text.pdf', 'application/pdf', { timeoutMs: 30 }),
        /Staging this file took too long\. Nothing was saved/);
    } finally { Date.now = realNow; }
    assert.strictEqual(cancels, 1, 'staging timeout cancels the staged file');
    assert.strictEqual(finishes, 0, 'picker never opened after staging timeout');
  }
  // Busy vs type are distinct messages.
  global.ThingsBookAndroid = { beginTransfer: () => 'busy' };
  await assert.rejects(T.download(bytes, 'a.pdf', 'application/pdf'),
    /Finish the current file save first/);
  global.ThingsBookAndroid = { beginTransfer: () => 'type' };
  await assert.rejects(T.download(bytes, 'a.xyz', 'application/x-xyz'),
    /This file type \(application\/x-xyz\) cannot be saved in the app/);
  // Photo export carries a normalised image type to the picker.
  const seen = [];
  let lastId = '';
  global.ThingsBookAndroid = {
    beginTransfer(name, mime, mode, id) { seen.push([name, mime]); lastId = id; return 'ok'; },
    writeChunk() { return true; },
    finishTransfer() { global.ThingsTransferResult('saved', lastId); return true; },
    cancelTransfer() {},
  };
  await T.download(new Uint8Array([1, 2, 3]), 'Beach.jpg', 'image/jpeg');
  await T.download(new Uint8Array([1, 2, 3]), 'Beach.jpg', 'image/jpg');
  await T.download(new Uint8Array([1, 2, 3]), 'scan.PNG', '');
  await T.download(new Uint8Array([1, 2, 3]), 'new.jxl', 'image/jxl');
  await T.download(new Uint8Array([1, 2, 3]), 'icon.ico', 'image/x-icon');
  await T.download(new Uint8Array([1, 2, 3]), 'shot.heic', 'image/heic');
  assert.deepStrictEqual(seen.map(x => x[1]),
    ['image/jpeg', 'image/jpeg', 'image/png', 'image/jxl', 'image/x-icon', 'image/heic'],
    'photo types normalised, jxl/icon/heic carried through');
  assert.strictEqual(T.saveType('a.svg', 'image/svg'), 'image/svg+xml');
  assert.strictEqual(T.saveType('a.mp3', ''), 'audio/mpeg');
  assert.strictEqual(T.saveType('a.wav', 'audio/x-wav'), 'audio/wav');
  assert.strictEqual(T.saveType('notes.md', 'text/markdown;charset=utf-8'), 'text/markdown');
  assert.strictEqual(T.saveType('notes.md', ''), 'text/markdown');
  assert.strictEqual(T.saveType('a.csv', ''), 'text/csv');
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
  console.log('pdf-photo-tools download: id/async/stale/double/timeout/type + browser anchor passed');
})().catch(e => { console.error(e); process.exitCode = 1; });
