'use strict';
/* Performance budget for the shipped web app (outputs/ThingsBook).
 *
 * This is a sideloaded offline app, so there is no download to time: what a
 * cheap phone pays for on every start is reading, parsing and running the
 * scripts index.html loads eagerly. Measured 2026-12-17: 60 eager scripts,
 * 1,463,480 bytes, of which pdf.js (vendor/reader-libs.js, 463,581 bytes)
 * was only used when a PDF is opened or inspected. After loading it on
 * first PDF use: 59 scripts, 1,002,501 bytes (-31.5%).
 *
 * The caps below sit a little above the measured numbers, so ordinary
 * feature work passes and another eager engine does not. Raising a cap is
 * a deliberate decision: say in the pull request what grew and why it must
 * load before the library unlocks, instead of on first use like pdf.js,
 * the PDF compatibility engine, mammoth, marked and Tesseract already do.
 */
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const app = path.resolve(__dirname, '..', '..', 'outputs', 'ThingsBook');
const html = fs.readFileSync(path.join(app, 'index.html'), 'utf8');
const size = name => fs.statSync(path.join(app, name)).size;

const scripts = [...html.matchAll(/<script src="([^"]+)"([^>]*)>/g)]
  .map(match => ({ name: match[1], attrs: match[2], bytes: size(match[1]) }));
assert.ok(scripts.length, 'index.html loads no scripts?');
for (const script of scripts) {
  assert.match(script.attrs, /\bdefer\b/, `${script.name} blocks parsing: add defer or load it on first use`);
  assert.ok(!/^https?:/.test(script.name), `${script.name} is a remote script in an offline app`);
}

// Engines that are only needed for one format or one tool load on first use.
const lazyOnly = ['vendor/reader-libs.js', 'vendor/pdf-main-thread.js', 'pdf.worker.mjs',
  'vendor/mammoth.browser.min.js', 'vendor/marked.umd.js', 'vendor/legal-catalogs.js',
  // Import-only converters: loaded by app.js loadConverter() on first use.
  'vendor/docx.js', 'vendor/odt.js', 'vendor/rtf.js', 'vendor/cbz.js', 'vendor/more-formats.js',
  // Reading wiki export: loaded by app.js exportBookWiki() on first use.
  'vendor/book-wiki.js',
  // Book-claim probe: loaded by vendor/tool-openers.js openFreshProbe() on first use.
  'vendor/fresh-probe.js',
  // Book Writing Studio: loaded by vendor/tool-openers.js openBookStudio() on first use.
  'vendor/book-studio.js',
  // Paved Paths panel: loaded by vendor/tool-openers.js openPavedPaths() on first use; only the tiny recorder is eager.
  'vendor/paved-paths.js',
  // AI Reading Path: loaded from the sidebar on first use.
  'vendor/ai-reading-path.js',
  // Offline Library panel/core: loaded on first sidebar click / panel open.
  'vendor/offline-library-ui.js',
  'vendor/offline-library.js',
  // First-run onboarding: loaded only for fresh empty libraries or explicit replay.
  'vendor/onboarding.js',
  // Voice generate panel: loaded by app.js openVoiceGenerate() on first use.
  'vendor/voice-generate.js',
  // Reading tools: loaded by vendor/tool-openers.js on first use.
  'vendor/competitor-watch.js',
  // Reading Radar: loaded by vendor/tool-openers.js on first use.
  'vendor/radar-books.js',
  // Android save transfer: loaded by app.js saveEngine() on first save.
  'vendor/save-transfer.js',
  // Cut by words: loaded by vendor/tool-openers.js when its section first opens.
  'vendor/cut-by-words.js',
  ];
for (const name of lazyOnly) {
  assert.ok(!scripts.some(script => script.name === name),
    `${name} is back in index.html: it must load on first use, not on every start`);
  assert.ok(fs.existsSync(path.join(app, name)), `${name} is missing from the shipped app`);
}
assert.ok(!scripts.some(script => /tesseract|dictionary\//.test(script.name)),
  'OCR cores and dictionary letters load on demand, never eagerly');

const eagerJs = scripts.reduce((total, script) => total + script.bytes, 0);
const largest = scripts.reduce((a, b) => (a.bytes > b.bytes ? a : b));
const css = [...html.matchAll(/href="([^"]+\.css)"/g)].reduce((total, m) => total + size(m[1]), 0);
console.log(`eager JS: ${scripts.length} scripts, ${eagerJs} bytes ` +
  `(largest ${largest.name} ${largest.bytes}); CSS ${css} bytes; index.html ${size('index.html')} bytes`);
assert.ok(eagerJs <= 1_080_000, `eager JS is ${eagerJs} bytes, over the 1,080,000 budget: load the new weight on first use`);
assert.ok(largest.bytes <= 300_000, `${largest.name} is ${largest.bytes} bytes: no single eager script over 300,000`);
assert.ok(css <= 70_000, `CSS is ${css} bytes, over the 70,000 budget`);

// The lazy PDF path must stay wired: reader.js loads the engine itself and
// the packaged smoke test proves it, instead of assuming an eager global.
const reader = fs.readFileSync(path.join(app, 'reader.js'), 'utf8');
assert.match(reader, /script\.src='vendor\/reader-libs\.js'/, 'reader.js no longer loads pdf.js on first PDF use');
assert.match(reader, /await pdfEngine\(\);/, 'loadPdf no longer waits for the PDF engine');

// Every catalog request has a deadline, not just a manual Cancel button:
// a hung catalog on a slow connection must become a plain message.
for (const name of ['vendor/providers.js']) {
  const source = fs.readFileSync(path.join(app, name), 'utf8');
  assert.match(source, /timeoutMs=30000/, `${name} lost its 30 s catalog deadline`);
  assert.match(source, /,300000\);/, `${name} lost its longer download deadline`);
}

// The catalog parser is only loaded from the catalog open button.
const providers=fs.readFileSync(path.join(app,'vendor/providers.js'),'utf8');
assert.match(providers,/open\.onclick=async[\s\S]*script\.src='vendor\/legal-catalogs\.js'/);
// Scroll handling must not recount the chapter: word counts are per node.
assert.match(reader, /wordCounts=new WeakMap\(\)/, 'passage word counts are no longer cached per node');
assert.doesNotMatch(reader, /reduce\(\(n,p\)=>n\+p\.textContent\.trim\(\)\.split/,
  'updateScreen is splitting the remaining chapter on every scroll event again');

// Dictionary letters (up to 3.3 MB of JSON) are parsed once, not per lookup.
const sanctuary = fs.readFileSync(path.join(app, 'vendor', 'sanctuary.js'), 'utf8');
assert.match(sanctuary, /dictionaryLetters=new Map\(\)/, 'dictionary letters are no longer cached');
assert.strictEqual((sanctuary.match(/fetch\('vendor\/dictionary\//g) || []).length, 1,
  'dictionary lookups fetch letters outside the shared cache again');

console.log('performance budget: OK');
