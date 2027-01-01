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
assert.match(app, /async function openDb\(\)\{/, 'one database opener');
assert.match(app, /db\.onclose=\(\)=>\{db=null;\}/, 'a closed connection drops the stale handle (#280)');
assert.match(app, /catch \(e\) \{ if \(e\?\.name !== 'InvalidStateError'\) throw e; await openDb\(\); source = await readSource\(\); \}/,
  'unlock reopens a closing connection and retries once (#280)');
assert.match(app, /async function transaction\(stores, action\) \{ await liveDb\(\); let tx; try \{ tx = db\.transaction/,
  'writes reopen a closing connection and retry once (#280)');
assert.match(app, /await openDb\(\); config = await request/, 'init uses the same opener');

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
assert.match(read('outputs/ThingsBook/vendor/fb2.js'), /subjects:meta\.subject/, 'FB2 genre passes through');
assert.match(read('outputs/ThingsBook/vendor/cbz.js'), /value\('Genre'\)/, 'CBZ ComicInfo Genre passes through');
assert.match(read('outputs/ThingsBook/vendor/cbz.js'), /subjects:meta\.subjects/, 'CBZ subjects reach the writer');
assert.match(read('outputs/ThingsBook/vendor/kindle.js'), /<dc:subject>/, 'Kindle subject passes through');

// #279 save truth: every tools download is awaited before Done/saved, the
// Android shell reports saved/cancelled/failed, and its picker allowlist
// covers PDFs, the backup manifest, photo image types, voice audio and zip.
assert.equal((tools.match(/await T\.download/g) || []).length, 5,
  'all five tools downloads (3 PDF, photo, manifest) await actual save');
assert.doesNotMatch(tools, /(?<!await )T\.download\(/, 'no un-awaited tools download claims Done');
for (const state of ['"saved"', '"cancelled"', '"failed"'])
  assert.ok(main.includes('transferResult(' + state + ')'), 'shell reports transfer ' + state);
assert.match(main, /window\.ThingsTransferResult && window\.ThingsTransferResult\(/,
  'shell calls the page save-result callback');
for (const mime of ['application/pdf', 'application/json', 'image/jpeg', 'image/png',
    'image/webp', 'image/heic', 'audio/wav', 'audio/mpeg', 'application/zip'])
  assert.ok(main.includes('"' + mime + '"'), 'Android save allowlist carries ' + mime);
assert.match(app, /window\.ThingsTransferResult = state =>/, 'app download awaits the shell result');
assert.match(app, /window\.ThingsDownloadBlob = downloadBlob;/, 'voice studio can route saves through the app');
assert.match(app, /window\.ThingsVoiceGenerate\?\.reset\?\.\(\);/, 'lock resets voice generate (privacy)');

console.log('tools-page-packaging: ok');
