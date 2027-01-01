// Owner bugs #279/#280 + #107 genre pass-through. Node only.
// #279: tools.html existed in the repo but in no package/serve allowlist, so
// PDF & photos opened "Webpage not available" and Android back trapped the
// user. Every list that names index.html must name tools.html too.
// #280: a closing IndexedDB connection trapped the gate forever.
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '../..');
const read = name => fs.readFileSync(path.join(root, name), 'utf8');

const lists = [
  'outputs/ThingsBook/android/java/com/thingsbook/library/MainActivity.java',
  'outputs/ThingsBook/android/Build-Android.ps1',
  'outputs/ThingsBook/windows/Build-Windows.ps1',
  'work/build-apps.py',
  'work/prepare-independent.py',
  'work/thingsbook-desktop/main.cjs',
  'outputs/ThingsBook/server.py',
];
for (const file of lists)
  assert.ok(read(file).includes('tools.html'), `${file} must package/serve tools.html or PDF & photos is a dead link (#279)`);
for (const file of ['outputs/ThingsBook/android/Build-Android.ps1', 'outputs/ThingsBook/windows/Build-Windows.ps1'])
  assert.ok(read(file).includes('thumb-targets.css'), `${file} must package thumb-targets.css (tools.html links it)`);

assert.match(read('outputs/ThingsBook/index.html'), /href="tools\.html"/, 'library links to PDF & photos');
const tools = read('outputs/ThingsBook/tools.html');
assert.match(tools, /class="backbar"><a href="index\.html">← Back to your library<\/a>/, 'tools page has a visible back-to-library bar');
assert.match(tools, /\.backbar a\{[^}]*min-height:48px/, 'back link is a 48px target');
assert.match(tools, /button\{[^}]*min-height:48px/, 'tools buttons are 48px targets');
assert.match(tools, /window\.nativeBack = \(\) => \{ location\.href = 'index\.html'; return true; \}/,
  'shell back on the tools page returns home');

const main = read('outputs/ThingsBook/android/java/com/thingsbook/library/MainActivity.java');
assert.match(main, /onBackPressed\(\)\{[^}]*web\.canGoBack\(\)\)\{web\.goBack\(\);return;\}/,
  'Android back from a non-library page goes back instead of backgrounding (#279)');
assert.match(main, /onReceivedError\(WebView w,WebResourceRequest r,WebResourceError e\)\{if\(w==web&&r\.isForMainFrame\(\)[^}]*w\.loadUrl\(origin\);/,
  'a failed page load returns home instead of a dead error page (#279)');
assert.doesNotMatch(main, /FLAG_SECURE/, 'screenshots/recording stay allowed (#108)');

const app = read('outputs/ThingsBook/app.js');
assert.match(app, /function openDb\(\)\{/, 'one database opener');
assert.match(app, /conn\.onclose=\(\)=>\{if\(db===conn\)db=null;\}/,
  'only the live connection can drop the handle (#280)');
assert.match(app, /async function dbRead\(read\)/, 'shared reopen-once read helper (#280)');
assert.doesNotMatch(app, /\bdb\.transaction\(/, 'no bare-db reads left; all route through dbRead/transaction');
assert.match(app, /config && await dbGet\('settings','vault'\);/,
  'unlock reopens a closing connection and retries once (#280)');
assert.match(app, /remembered = await dbGet\('settings','device-access'\);/,
  'device-access read reopens instead of dropping access (#280)');
assert.match(app, /await openDb\(\); config = await dbGet\('settings','vault'\);/, 'init uses the same opener');

// #107: converted books keep genre/subjects. The EPUB writer emits dc:subject
// (escaped, capped); FB2/CBZ/Kindle converters pass their genre fields in.
const {build} = require(path.join(root, 'outputs/ThingsBook/vendor/epub-writer.js'));
const entries = build({title:'T', authors:['A'], subjects:['Science Fiction','<b>History</b>',''],
  parts:[{path:'p1.xhtml', title:'P', xhtml:'<p>x</p>'}]},
  {zipSync: e => e});
const opf = new TextDecoder().decode(entries['OEBPS/content.opf']);
assert.ok(opf.includes('<dc:subject>Science Fiction</dc:subject>'), 'subject written to the package');
assert.ok(opf.includes('<dc:subject>&lt;b&gt;History&lt;/b&gt;</dc:subject>'), 'subject is escaped, never markup');
assert.equal((opf.match(/<dc:subject>/g) || []).length, 2, 'empty subjects dropped');
// XML-invalid control characters in genre/title/author cannot invalidate
// the package: they are stripped, the readable text survives.
const dirty = build({title:'Ti\u0001tle', authors:['Au\u000Bthor'],
  subjects:['Sci\u0000ence\u001FFiction', 'Hist\uFFFEory'],
  parts:[{path:'p1.xhtml', title:'P', xhtml:'<p>x</p>'}]}, {zipSync: e => e});
const dirtyOpf = new TextDecoder().decode(dirty['OEBPS/content.opf']);
assert.ok(!/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/.test(dirtyOpf),
  'no XML-invalid characters in the package');
assert.ok(dirtyOpf.includes('<dc:title>Title</dc:title>'), 'title survives stripping');
assert.ok(dirtyOpf.includes('<dc:subject>ScienceFiction</dc:subject>'), 'subject survives stripping');
assert.ok(dirtyOpf.includes('<dc:creator>Author</dc:creator>'), 'author survives stripping');
assert.match(read('outputs/ThingsBook/vendor/fb2.js'), /subjects:meta\.subject/, 'FB2 genre passes through');
assert.match(read('outputs/ThingsBook/vendor/cbz.js'), /value\('Genre'\)/, 'CBZ ComicInfo Genre passes through');
assert.match(read('outputs/ThingsBook/vendor/cbz.js'), /subjects:meta\.subjects/, 'CBZ subjects reach the writer');
assert.match(read('outputs/ThingsBook/vendor/kindle.js'), /<dc:subject>/, 'Kindle subject passes through');
const {escape: xmlEscape} = require(path.join(root, 'outputs/ThingsBook/vendor/epub-writer.js'));
assert.strictEqual(xmlEscape('A\uD800B\uDC00C\uD83D\uDE00\u0001<D>'), 'ABC\uD83D\uDE00&lt;D&gt;',
  'lone surrogates and control characters stripped, valid pairs kept');
for (const file of ['outputs/ThingsBook/vendor/epub-writer.js', 'outputs/ThingsBook/vendor/kindle.js']) {
  assert.ok(!read(file).includes('(?<'), file + ' has no regex lookbehind (older Safari parse risk)');
  assert.ok(read(file).includes('\\uFFFE'), file + ' strips XML-invalid characters');
}

// #279 save truth: every tools download is awaited before Done/saved, the
// Android shell reports saved/cancelled/failed, and its picker allowlist
// covers PDFs, the backup manifest, photo image types, voice audio and zip.
assert.equal((tools.match(/await T\.download/g) || []).length, 5,
  'all five tools downloads (3 PDF, photo, manifest) await actual save');
assert.doesNotMatch(tools, /(?<!await )T\.download\(/, 'no un-awaited tools download claims Done');
for (const state of ['state="saved"', 'state="failed"', 'transferResult("cancelled",id)'])
  assert.ok(main.includes(state), 'shell reports transfer ' + state);
assert.match(main, /window\.ThingsTransferResult && window\.ThingsTransferResult\(/,
  'shell calls the page save-result callback');
for (const mime of ['application/pdf', 'application/json', 'text/markdown', 'text/csv', 'image/jpeg', 'image/png',
    'image/webp', 'image/heic', 'image/jxl', 'image/x-icon', 'audio/wav', 'audio/mpeg', 'application/zip'])
  assert.ok(main.includes('"' + mime + '"'), 'Android save allowlist carries ' + mime);
assert.match(main, /public synchronized String beginTransfer\(String name,String mime,String mode,String id\)/,
  'shell takes the page-generated transfer id');
assert.match(main, /transferResult\(state,id\)/, 'shell echoes the transfer id in its result');
assert.ok(main.indexOf('staged=null;transferId=null;') < main.indexOf('transferResult(state,id)'),
  'staged file cleared before the saved result is reported');
assert.match(main, /if\(staged!=file\)\{transferResult\("failed",id\);return;\}/,
  'picker runnable answers failed with the transfer id instead of hanging the page');
const sanctuary = read('outputs/ThingsBook/vendor/sanctuary.js');
assert.match(sanctuary, /catch\(e\)\{toast\(e\.message\|\|'Highlights and notes could not be saved\./,
  'notes export failure is shown, never an unhandled rejection');
assert.match(sanctuary, /ThingsBookAndroid\?'Highlights and notes saved to your chosen location\.'/,
  'notes export success wording matches the Android picker confirmation');
const saveTransfer = read('outputs/ThingsBook/vendor/save-transfer.js');
assert.match(app, /script\.src='vendor\/save-transfer\.js'/, 'save helper loads on first save');
assert.match(saveTransfer, /global\.ThingsTransferResult = handler;/, 'save awaits the shell result');
assert.match(saveTransfer, /if \(resultId !== id\) return;/, 'stale transfer results ignored');
assert.match(app, /window\.ThingsDownloadBlob = downloadBlob;/, 'voice studio can route saves through the app');
assert.match(app, /window\.ThingsVoiceGenerate\?\.reset\?\.\(\);/, 'lock resets voice generate (privacy)');


// Behaviour, not pins: run the real db-reopen segment from app.js against
// a fake IndexedDB whose connections close under it.
const vm = require('node:vm');
function segment(src, name) {
  const a = src.indexOf('// ' + name + ':start'), b = src.indexOf('// ' + name + ':end');
  assert.ok(a >= 0 && b > a, name + ' segment present');
  return src.slice(a, b);
}
async function idbBehaviour() {
  let opens = 0, reloads = 0;
  const req = result => { const r = {result};
    queueMicrotask(() => r.onsuccess && r.onsuccess()); return r; };
  const makeConn = id => ({ id, closed: false,
    close() { if (!this.closed) { this.closed = true;
      queueMicrotask(() => this.onclose && this.onclose()); } },
    transaction() { if (this.closed) { const e = new Error('closing');
        e.name = 'InvalidStateError'; throw e; }
      return { objectStore: () => ({ get: k => req({id: k, conn: id}),
        getAll: () => req([{id: 'a', conn: id}]), getAllKeys: () => req([]),
        openCursor: () => { const values = [{id: 'a'}, {id: 'b'}]; let at = 0;
          const cursor = {result: null};
          const step = () => { cursor.result = at < values.length
            ? {value: values[at], continue() { at++; queueMicrotask(step); }} : null;
            cursor.onsuccess && cursor.onsuccess(); };
          queueMicrotask(step); return cursor; } }) }; } });
  const context = { console, setTimeout, clearTimeout, queueMicrotask,
    location: { reload() { reloads++; } },
    IDBKeyRange: { bound: (a, b) => [a, b] },
    indexedDB: { open() { const id = ++opens; const r = {};
      setTimeout(() => { r.result = makeConn(id); r.onsuccess && r.onsuccess(); }, 5);
      return r; } } };
  vm.createContext(context);
  const requestLine = app.match(/^function request\(req\).*$/m)[0];
  const api = vm.runInContext(
    "const DB_NAME='t', DB_VERSION=1; let db;\n" + requestLine + "\n" +
    segment(app, 'db-reopen') +
    "\n;({openDb, liveDb, dbRead, dbCursor, getRecord, allRecords, getChunk, transaction," +
    " getDb: () => db, setDb: v => { db = v; }});", context);
  // Concurrent open/live/read share one in-flight open: no leaked conns.
  const [c1, c2, rec] = await Promise.all(
    [api.openDb(), api.openDb(), api.liveDb(), api.getRecord('x')])
    .then(([a, b, , r]) => [a, b, r]);
  assert.strictEqual(opens, 1, 'concurrent opens share one connection');
  assert.strictEqual(c1, c2); assert.strictEqual(rec.conn, 1);
  // Direct read after close reopens (the pre-review bare-db failure).
  api.getDb().close();
  await new Promise(r => setTimeout(r, 10));
  assert.strictEqual(api.getDb(), null, 'onclose drops the live handle');
  const rec2 = await api.getRecord('y');
  assert.strictEqual(opens, 2, 'direct read reopened the database');
  assert.strictEqual(rec2.conn, 2);
  // Closing-but-not-yet-closed connection: InvalidStateError retries once.
  const closing = api.getDb(); closing.closed = true; // no onclose yet
  const rec3 = await api.getRecord('z');
  assert.strictEqual(opens, 3, 'closing connection reopened on read');
  assert.strictEqual(rec3.conn, 3);
  // Stale handlers cannot drop, close or reload over the live connection.
  closing.onclose();
  assert.strictEqual(api.getDb().id, 3, 'stale onclose keeps the live handle');
  closing.onversionchange();
  assert.strictEqual(api.getDb().id, 3, 'stale onversionchange keeps the live handle');
  assert.strictEqual(reloads, 0, 'stale onversionchange does not reload');
  // Concurrent reads after a close share the reopen.
  api.getDb().close();
  await new Promise(r => setTimeout(r, 10));
  const many = await Promise.all([api.getRecord('a'), api.allRecords(), api.getChunk('a', 0)]);
  assert.strictEqual(opens, 4, 'concurrent post-close reads share one reopen');
  assert.ok(many.every(r => (Array.isArray(r) ? r[0].conn : r.conn) === 4));
  // Null-db read opens; non-InvalidState errors propagate without reopen.
  api.setDb(null);
  assert.strictEqual((await api.getRecord('n')).conn, 5, 'null-db read opens');
  await assert.rejects(api.dbRead(() => { throw new TypeError('bug'); }), /bug/);
  assert.strictEqual(opens, 5, 'real errors do not reopen');
  // A throwing cursor visit rejects instead of hanging the promise.
  assert.strictEqual((await api.dbCursor('books', (out, v) => out.push(v.id))).join(','), 'a,b');
  await assert.rejects(api.dbCursor('books', () => { throw new Error('visit boom'); }),
    /visit boom/, 'cursor visit throw rejects, never hangs');
  console.log('tools-page-packaging idb-reopen behaviour: ok');
}

// Behaviour: the real lazy save-transfer module against a fake shell.
async function transferBehaviour() {
  const api = require(path.join(root, 'outputs/ThingsBook/vendor/save-transfer.js'));
  const context = globalThis;
  const blob = new Blob(['hello'], {type: 'text/plain'});
  // Async saved callback for the matching id resolves.
  let seenId = '', cancels = 0;
  context.ThingsBookAndroid = {
    beginTransfer(name, mime, mode, id) { seenId = id; return 'ok'; },
    writeChunk() { return true; },
    finishTransfer() { setTimeout(() => context.ThingsTransferResult('saved', seenId), 5); return true; },
    cancelTransfer() { cancels++; } };
  await api.nativeTransfer(blob, 'a.txt', 'export');
  assert.match(seenId, /^[A-Za-z0-9-]{1,64}$/);
  assert.strictEqual(cancels, 0);
  // Stale id ignored; double callback settles once.
  context.ThingsBookAndroid.finishTransfer = () => true;
  let settled = false;
  const run = api.nativeTransfer(blob, 'a.txt', 'export').then(() => { settled = true; });
  await new Promise(r => setTimeout(r, 10));
  const handler = context.ThingsTransferResult;
  handler('saved', 'stale');
  await new Promise(r => setTimeout(r, 10));
  assert.strictEqual(settled, false, 'stale id cannot settle the save');
  handler('saved', seenId); handler('failed', seenId);
  await run; assert.strictEqual(settled, true);
  // Lost callback after the picker opened: honest wording, and the
  // staged file is NEVER cancelled under the user.
  cancels = 0;
  await assert.rejects(api.nativeTransfer(blob, 'a.txt', 'export', () => true, 30),
    /Save result unknown after a long wait\. The save was left open/);
  assert.strictEqual(cancels, 0, 'timeout after finishTransfer must not cancel staging');
  // Cancelled result rejects; the shell already settled the staged file.
  context.ThingsBookAndroid.finishTransfer =
    () => { context.ThingsTransferResult('cancelled', seenId); return true; };
  await assert.rejects(api.nativeTransfer(blob, 'a.txt', 'export'), /Save cancelled/);
  assert.strictEqual(cancels, 0, 'no JS cancel once the picker result settles the save');
  // Staging that hangs past the bound still cancels (picker never opened).
  let finishes = 0;
  context.ThingsBookAndroid = {
    beginTransfer() { return 'ok'; },
    writeChunk() { return true; },
    finishTransfer() { finishes++; return true; },
    cancelTransfer() { cancels++; } };
  const hanging = {size: 5, type: 'text/plain',
    slice: () => ({arrayBuffer: () => new Promise(() => {})})};
  await assert.rejects(api.nativeTransfer(hanging, 'a.txt', 'export', () => true, 30),
    /Staging this file took too long\. Nothing was saved/);
  assert.strictEqual(cancels, 1, 'staging timeout cancels the staged file');
  assert.strictEqual(finishes, 0, 'picker never opened after staging timeout');
  // A throwing cancelTransfer must not mask the real staging error.
  context.ThingsBookAndroid.writeChunk = () => false;
  context.ThingsBookAndroid.cancelTransfer = () => { throw new Error('cancel boom'); };
  await assert.rejects(api.nativeTransfer(blob, 'a.txt', 'export'),
    /Could not stage this file/, 'real error survives a throwing cancel');
  // Busy vs type messages; mime normalisation.
  context.ThingsBookAndroid.beginTransfer = () => 'busy';
  await assert.rejects(api.nativeTransfer(blob, 'a.txt', 'export'),
    /Finish the current file save first/);
  context.ThingsBookAndroid.beginTransfer = () => 'type';
  await assert.rejects(api.nativeTransfer(new Blob(['x'], {type: 'application/x-xyz'}),
    'a.xyz', 'export'), /This file type \(application\/x-xyz\) cannot be saved/);
  assert.strictEqual(api.saveMime('p.jpg', 'image/jpg'), 'image/jpeg');
  assert.strictEqual(api.saveMime('p.png', 'image/x-png'), 'image/png');
  assert.strictEqual(api.saveMime('v.mp3', ''), 'audio/mpeg');
  assert.strictEqual(api.saveMime('v.wav', 'audio/x-wav'), 'audio/wav');
  assert.strictEqual(api.saveMime('b.thingsbook', 'application/octet-stream'),
    'application/octet-stream', 'streaming backup type preserved');
  assert.strictEqual(api.saveMime('notes.md', 'text/markdown;charset=utf-8'), 'text/markdown');
  assert.strictEqual(api.saveMime('notes.md', ''), 'text/markdown');
  assert.strictEqual(api.saveMime('a.csv', ''), 'text/csv');
  console.log('tools-page-packaging native-transfer behaviour: ok');
}
(async () => { await idbBehaviour(); await transferBehaviour();
  console.log('tools-page-packaging: ok');
})().catch(e => { console.error(e); process.exitCode = 1; });
