'use strict';
/* #290: OPML + writing-course exports (and every same-class export found
 * in the scan) save through the app save path. On Android that is the
 * native picker awaited to an actual save: success wording only after
 * the save resolves, honest "Not saved" on cancel/failure. In a browser
 * the same helper keeps the anchor download. Device UNVERIFIED. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.resolve(__dirname, '../..');
const app = path.join(root, 'outputs/ThingsBook');
const read = name => fs.readFileSync(path.join(app, name), 'utf8');

// --- Mime normalisation: OPML/HTML by type and by extension, both maps ---
const { saveMime } = require(path.join(app, 'vendor/save-transfer.js'));
assert.equal(saveMime('anf-books-reading-sources.opml', 'text/x-opml'), 'text/x-opml');
assert.equal(saveMime('feeds.opml', ''), 'text/x-opml');
assert.equal(saveMime('feeds.opml', 'application/octet-stream'), 'text/x-opml');
assert.equal(saveMime('writing-course-journal.md', 'text/markdown'), 'text/markdown');
assert.equal(saveMime('book-print.html', ''), 'text/html');
const tools = require(path.join(app, 'vendor/pdf-photo-tools.js'));
assert.equal(tools.saveType('feeds.opml', ''), 'text/x-opml');
assert.equal(tools.saveType('feeds.opml', 'text/x-opml'), 'text/x-opml');
assert.equal(tools.saveType('book-print.html', ''), 'text/html');
// A known extension wins over a wrong clean type, in both normalisers.
for (const [name, wrong, want] of [
    ['feeds.opml', 'text/xml', 'text/x-opml'],
    ['journal.md', 'text/plain', 'text/markdown'],
    ['notes.csv', 'text/plain', 'text/csv'],
    ['book-print.html', 'text/plain', 'text/html'],
    ['book.epub', 'text/html', 'application/epub+zip'],
    ['book.txt', 'text/html', 'text/plain']]) {
  assert.equal(saveMime(name, wrong), want, 'saveMime ' + name);
  assert.equal(tools.saveType(name, wrong), want, 'saveType ' + name);
}
// Unknown extension still trusts a clean type / alias.
assert.equal(saveMime('backup.thingsbook', 'application/json'), 'application/json');
assert.equal(tools.saveType('photo.unknownext', 'image/jpg'), 'image/jpeg');
// The Android shell picker allowlist accepts what the normalisers emit.
const java = read('android/java/com/thingsbook/library/MainActivity.java');
for (const mime of ['"text/x-opml"', '"text/html"', '"text/markdown"'])
  assert.ok(java.includes(mime), 'MainActivity allowlist missing ' + mime);

// --- Scan pin: no user-facing export uses a raw blob anchor any more.
// Scanner counts four raw-anchor shapes in .js, .mjs AND .html: `.download =`,
// setAttribute('download', ...), an HTML <a ... download ...> tag, and
// createObjectURL with an anchor created + clicked nearby (the shape
// that saves/navigates a blob even without a download attribute).
// Playback/preview object URLs (audio/img, no anchor nearby) count 0.
// The only anchors left are the guarded browser fallbacks in the save
// helpers; each exempt file is pinned to its EXACT count per shape, so
// a second raw anchor in an exempt file fails too. Vendored minified
// libraries and the dictionary data are excluded by name, nothing else.
function scanAnchors(src) {
  const count = re => (src.match(re) || []).length;
  let objectUrlAnchor = 0;
  for (const m of src.matchAll(/createObjectURL/g)) {
    const near = src.slice(Math.max(0, m.index - 500), m.index + 500);
    if (/(?:createElement|el)\(\s*['"]a['"]\s*\)/.test(near) && /\.click\s*\(/.test(near))
      objectUrlAnchor++;
  }
  return {
    downloadAssign: count(/\.download\s*=(?!=)/g),
    setAttrDownload: count(/setAttribute\(\s*['"`]download['"`]/g),
    htmlDownloadAttr: count(/<a\b[^>]*\bdownload\b[^>]*>/gi),
    objectUrlAnchor,
  };
}
const ZERO = { downloadAssign: 0, setAttrDownload: 0, htmlDownloadAttr: 0, objectUrlAnchor: 0 };
// The scanner itself is pinned against synthetic violations of each
// shape, and against playback/preview shapes it must NOT flag.
assert.deepEqual(scanAnchors("const a=document.createElement('a');a.download='x.md';a.click();"),
  { ...ZERO, downloadAssign: 1 });
assert.deepEqual(scanAnchors("a.setAttribute('download', 'x.md');"),
  { ...ZERO, setAttrDownload: 1 });
assert.deepEqual(scanAnchors('<a href="blob:x" download="x.md">save</a>'),
  { ...ZERO, htmlDownloadAttr: 1 });
assert.deepEqual(scanAnchors(
  "const u=URL.createObjectURL(b),a=document.createElement('a');a.href=u;a.click();"),
  { ...ZERO, objectUrlAnchor: 1 });
assert.deepEqual(scanAnchors(
  "audio.src=URL.createObjectURL(blob);audio.play();img.src=URL.createObjectURL(p.blob);"),
  ZERO, 'playback/preview object URLs are not anchors');
assert.equal(scanAnchors("a.download='1';b.download='2';").downloadAssign, 2,
  'count pin sees a second anchor in an exempt file');
const anchorPinned = {
  'app.js': { ...ZERO, downloadAssign: 1, objectUrlAnchor: 1 },
  'reader.js': { ...ZERO, downloadAssign: 1, objectUrlAnchor: 1 },
  'vendor/pdf-photo-tools.js': { ...ZERO, downloadAssign: 1, objectUrlAnchor: 1 },
  'vendor/reading-proof.js': { ...ZERO, downloadAssign: 1, objectUrlAnchor: 1 },
  'vendor/voice-generate.js': { ...ZERO, downloadAssign: 1, objectUrlAnchor: 1 },
};
const scanFiles = [];
(function walk(dir, rel) {
  for (const name of fs.readdirSync(dir)) {
    const full = path.join(dir, name), r = rel ? rel + '/' + name : name;
    if (fs.statSync(full).isDirectory()) { if (name !== 'dictionary') walk(full, r); }
    else if (name.endsWith('.js') || name.endsWith('.mjs') ||
      name.endsWith('.html')) scanFiles.push(r);
  }
})(app, '');
// Exclusions are exact vendored paths, never substrings: a future
// vendor/marked-export.js (or any file merely containing a library
// name) is app code and must be scanned.
const vendoredExact = new Set([
  'pdf.worker.mjs',
  'vendor/archive-libs.js',
  'vendor/foliate-fb2.js',
  'vendor/foliate-mobi.js',
  'vendor/mammoth.browser.min.js',
  'vendor/marked.umd.js',
  'vendor/ocr/tesseract-core-lstm.wasm.js',
  'vendor/ocr/tesseract-core-relaxedsimd-lstm.wasm.js',
  'vendor/ocr/tesseract-core-simd-lstm.wasm.js',
  'vendor/ocr/tesseract.min.js',
  'vendor/pdf-main-thread.js',
  'vendor/reader-libs.js',
]);
const isVendored = rel => vendoredExact.has(rel);
assert.ok(isVendored('vendor/marked.umd.js') && isVendored('pdf.worker.mjs'),
  'exact vendored files excluded');
assert.ok(!isVendored('vendor/marked-export.js') &&
  !isVendored('vendor/foliate-export.js') &&
  !isVendored('vendor/pdf.worker.mjs'),
  'lookalike names are scanned, not excluded');
assert.ok(scanFiles.includes('index.html') && scanFiles.includes('tools.html'),
  'scan covers the HTML pages');
assert.ok(scanFiles.some(rel => rel.endsWith('.mjs') && !isVendored(rel)),
  'scan covers app .mjs modules');
for (const rel of scanFiles) {
  if (isVendored(rel)) continue;
  assert.deepEqual(scanAnchors(read(rel)), anchorPinned[rel] || ZERO,
    rel + ' raw-anchor counts drifted: route exports through ThingsDownloadBlob');
}
// Every fixed caller really calls the helper (not just lost its anchor).
for (const rel of ['vendor/reading-sources.js', 'vendor/writing-course.js',
    'vendor/book-studio.js', 'vendor/paved-paths.js', 'vendor/fresh-probe.js',
    'vendor/radar-books.js', 'vendor/offline-library-ui.js',
    'vendor/link-audiobook.js', 'vendor/voice-studio.js', 'vendor/free-shelf.js',
    'vendor/account-sync.js', 'vendor/cut-by-words.js', 'reader.js'])
  assert.match(read(rel), /ThingsDownloadBlob\(/, rel + ' does not use the app save path');

// --- Behaviour: both named callers, Android saved vs cancelled ---
class FakeEl {
  constructor(tag) { this.tagName = tag; this.children = []; this.dataset = {};
    this.style = {}; this.listeners = {}; this._text = ''; this.value = '';
    this.open = false; this.attrs = {}; }
  set textContent(v) { this._text = String(v); if (!v) this.children = []; }
  get textContent() { return this._text + this.children.map(c => c.textContent || '').join(''); }
  append(...nodes) { for (const n of nodes) this.appendChild(n); }
  appendChild(n) { if (n && typeof n === 'object') { n.parent = this; this.children.push(n); } return n; }
  appendChildText(t) { this._text += t; }
  addEventListener(t, fn) { (this.listeners[t] = this.listeners[t] || []).push(fn); }
  dispatch(t) { return Promise.all((this.listeners[t] || []).map(fn => fn())); }
  setAttribute(k, v) { this.attrs[k] = v; }
  remove() { if (this.parent) this.parent.children = this.parent.children.filter(c => c !== this); }
  focus() { this.focused = true; }
  showModal() { if (this.open) throw new Error('InvalidStateError'); this.open = true; }
  close() { this.open = false; }
  replaceChildren(...nodes) { this.children = []; this._text = ''; this.append(...nodes); }
  querySelector(sel) {
    const mm = sel.match(/\[data-status="([^"]+)"\]/);
    const walk = n => { for (const c of n.children || []) {
      if (mm && c.dataset && c.dataset.status === mm[1]) return c;
      const r = walk(c); if (r) return r; } return null; };
    return walk(this);
  }
}
const findAll = (node, pred, out = []) => {
  for (const c of node.children || []) { if (pred(c)) out.push(c); findAll(c, pred, out); }
  return out;
};
const tick = async () => { for (let i = 0; i < 8; i++) await new Promise(r => setImmediate(r)); };

// Reading sources: load the module in a vm with a fake DOM, click export.
async function readingSourcesExport(saveImpl) {
  const made = [];
  const el = (tag, cls, text) => { const n = new FakeEl(tag);
    if (cls) n.className = cls; if (text != null) n._text = String(text); made.push(n); return n; };
  const calls = [];
  const sandbox = {
    console, URL, Blob, setTimeout, clearTimeout,
    document: { body: new FakeEl('body'), getElementById: () => null,
      createElement: tag => new FakeEl(tag) },
    el,
    ThingsBookAndroid: {},
    ThingsDownloadBlob: async (blob, name) => { calls.push([blob, name]); return saveImpl(); },
  };
  sandbox.window = sandbox; sandbox.globalThis = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(read('vendor/reading-sources.js'), sandbox);
  const btn = made.find(n => n._text === 'Export feeds (OPML)');
  assert.ok(btn && typeof btn.onclick === 'function', 'OPML export button wired');
  await btn.onclick();
  const status = made.find(n => n.attrs.role === 'status');
  return { calls, status: status.textContent };
}

async function writingCourseExport(saveImpl) {
  const course = require(path.join(app, 'vendor/writing-course.js'));
  const panel = new FakeEl('div'), dialog = new FakeEl('dialog');
  const byId = { 'writing-course-panel': panel, 'writing-course-dialog': dialog };
  const doc = { panel, dialog, body: new FakeEl('body'),
    getElementById: id => byId[id] || null,
    createElement: tag => new FakeEl(tag),
    createTextNode: text => ({ textContent: text, children: [] }) };
  const calls = [];
  global.ThingsBookAndroid = {};
  global.ThingsDownloadBlob = async (blob, name) => { calls.push([blob, name]); return saveImpl(); };
  try {
    const store = { owner: () => 'o', load: async () => ({}), save: async () => {} };
    course.mount(doc, { store, legacy: { getItem: () => null, removeItem() {} } });
    await tick();
    const btn = findAll(panel, n => n.id === 'writing-course-export')[0];
    assert.ok(btn, 'writing-course export button rendered');
    await btn.dispatch('click'); await tick();
    const status = findAll(panel, n => n.id === 'writing-course-save-status')[0];
    return { calls, status: status ? status.textContent : '' };
  } finally {
    course.reset();
    delete global.ThingsBookAndroid; delete global.ThingsDownloadBlob;
  }
}

// --- Behaviour: book-studio export includes the just-typed draft ---
// Regression: exp(name, toEpub(current), type) evaluated the generator
// before readChapter(), exporting the stale draft while claiming Saved.
class El2 {
  constructor(tag) { this.tagName = tag; this.children = []; this.dataset = {};
    this.style = {}; this.listeners = {}; this._text = ''; this.value = '';
    this.attrs = {}; this.className = ''; this.id = ''; }
  set textContent(v) { this._text = String(v); this.children = []; }
  get textContent() { return this._text +
    this.children.map(c => c.textContent || '').join(''); }
  append(...nodes) { for (const n of nodes) this.appendChild(n); }
  appendChild(n) { const node = typeof n === 'string'
      ? { textContent: n, children: [] } : n;
    if (node && typeof node === 'object') node.parent = this;
    // A real <select> defaults to its first option's value.
    if (this.tagName === 'select' && !this.value && node.value !== undefined)
      this.value = node.value;
    this.children.push(node); return node; }
  replaceChildren(...nodes) { this.children = []; this._text = ''; this.append(...nodes); }
  addEventListener(t, fn) { (this.listeners[t] = this.listeners[t] || []).push(fn); }
  setAttribute(k, v) { this.attrs[k] = v; }
  getAttribute(k) { return this.attrs[k]; }
  removeAttribute(k) { delete this.attrs[k]; if (k === 'id') this.id = ''; }
  remove() { if (this.parent) this.parent.children =
    this.parent.children.filter(c => c !== this); }
  focus() {}
  showModal() { this.open = true; }
  close() { this.open = false; }
  getContext() { return { fillRect() {}, fillText() {},
    measureText: () => ({ width: 10 }) }; }
  toBlob(cb) { cb(new Blob(['png-bytes'], { type: 'image/png' })); }
  querySelector(sel) { return this.querySelectorAll(sel)[0] || null; }
  querySelectorAll(sel) {
    const out = [];
    const match = n => sel.startsWith('#') ? n.id === sel.slice(1)
      : sel === '[data-restore]' ? !!(n.dataset && n.dataset.restore)
      : n.tagName === sel;
    const walk = n => { for (const c of n.children || []) {
      if (match(c)) out.push(c); walk(c); } };
    walk(this); return out;
  }
}
function fakeDom() {
  const made = [];
  const document = { body: new El2('body'),
    createElement: tag => { const n = new El2(tag); made.push(n); return n; },
    createTextNode: text => ({ textContent: text, children: [] }),
    getElementById: () => null };
  return { document, made };
}
const fakeStorage = () => { const m = new Map(); return {
  getItem: k => (m.has(k) ? m.get(k) : null),
  setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k) }; };

async function bookStudioExport() {
  const { document } = fakeDom();
  const calls = [];
  const sandbox = { console, URL, Blob, TextEncoder, setTimeout, clearTimeout,
    crypto, document, localStorage: fakeStorage(), ThingsBookAndroid: {},
    ThingsDownloadBlob: async (blob, name) => { calls.push([blob, name]); } };
  sandbox.window = sandbox; sandbox.globalThis = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(read('vendor/book-studio.js'), sandbox);
  const project = sandbox.BookStudio.newProject(
    { title: 'Draft Book', idea: 'An idea', structure: 'memoir', goalWords: 40000 });
  project.chapters[0].draft = 'OLD STALE DRAFT';
  sandbox.localStorage.setItem(sandbox.BookStudio.STORE_KEY, JSON.stringify([project]));
  sandbox.BookStudio.open();
  const dlg = document.body.children.find(n => n.tagName === 'dialog');
  assert.ok(dlg, 'book-studio dialog opened');
  dlg.isConnected = true;
  dlg.querySelector('#bs-draft').value = 'FRESH TYPED DRAFT alpha';
  dlg.querySelector('#bs-md').onclick();
  await tick();
  assert.equal(calls.length, 1);
  assert.match(calls[0][1], /\.md$/);
  const md = await calls[0][0].text();
  assert.ok(md.includes('FRESH TYPED DRAFT alpha'), 'md export has typed draft');
  assert.ok(!md.includes('OLD STALE DRAFT'), 'md export is not stale');
  dlg.querySelector('#bs-draft').value = 'EVEN FRESHER DRAFT beta';
  dlg.querySelector('#bs-epub').onclick();
  await tick();
  assert.equal(calls.length, 2);
  assert.match(calls[1][1], /\.epub$/);
  const epub = await calls[1][0].text();
  assert.ok(epub.includes('EVEN FRESHER DRAFT beta'), 'epub export has typed draft');
  assert.ok(!epub.includes('FRESH TYPED DRAFT alpha'), 'epub export is not stale');
}

// --- Behaviour: radar share-card cancel is not "ready" ---
async function radarShare(navigator, withSaver) {
  const { document, made } = fakeDom();
  const sandbox = { console, URL, Blob, File, setTimeout, clearTimeout,
    document, navigator };
  if (withSaver) sandbox.ThingsDownloadBlob = async () => {};
  sandbox.window = sandbox; sandbox.globalThis = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(read('vendor/radar-books.js'), sandbox);
  const panel = new El2('section');
  sandbox.ThingsRadar.renderPanel(panel, {
    books: [{ title: 'T', finishedAt: Date.now(), pages: 10, highlights: 1 }],
    storage: fakeStorage() });
  const btn = made.find(n => n._text === 'Download share card (PNG)');
  assert.ok(btn, 'radar share-card button rendered');
  btn.onclick();
  await tick();
  return made.map(n => n._text).filter(Boolean);
}

// --- Behaviour: free-shelf pinned EPUB type forced, HTML refused ---
async function freeShelfDownload(blob) {
  const { document, made } = fakeDom();
  const calls = [];
  const sandbox = { console, URL, Blob, setTimeout, clearTimeout, document,
    ThingsBookAndroid: {},
    ThingsDownloadBlob: async (b, name) => { calls.push([b, name]); } };
  sandbox.window = sandbox; sandbox.globalThis = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(read('vendor/free-shelf.js'), sandbox);
  const panel = new El2('section'); panel.ownerDocument = document;
  sandbox.FreeShelf.renderPanel(panel, fakeStorage(), {
    now: new Date(),
    fetch: async () => ({ ok: true, status: 200, blob: async () => blob }) });
  // Catalogue sorts A-Z; search to the pinned Gutenberg card first.
  const search = made.find(n => n.type === 'search');
  search.value = 'Project Gutenberg';
  (search.listeners.input || []).forEach(fn => fn());
  await new Promise(r => setTimeout(r, 300));
  const btn = made.find(n => n._text.startsWith('Download in app'));
  assert.ok(btn, 'free-shelf pinned download button rendered');
  btn.onclick();
  await tick(); await tick();
  return { calls, texts: made.map(n => n._text).filter(Boolean) };
}

(async () => {
  // Android, picker confirms the write: saved wording, right file/type.
  let r = await readingSourcesExport(async () => {});
  assert.equal(r.calls.length, 1);
  assert.equal(r.calls[0][1], 'anf-books-reading-sources.opml');
  assert.equal(r.calls[0][0].type, 'text/x-opml');
  assert.match(await r.calls[0][0].text(), /<opml/);
  assert.match(r.status, /saved as OPML to your chosen location/);

  // Android, picker cancelled: honest not-saved, no success wording.
  r = await readingSourcesExport(async () => {
    throw new Error('Save cancelled. Nothing was saved.'); });
  assert.match(r.status, /Not saved: Save cancelled/);
  assert.ok(!/saved as OPML/.test(r.status));

  let w = await writingCourseExport(async () => {});
  assert.equal(w.calls.length, 1);
  assert.equal(w.calls[0][1], 'writing-course-journal.md');
  assert.equal(w.calls[0][0].type, 'text/markdown');
  assert.match(w.status, /Journal saved to your chosen location/);

  w = await writingCourseExport(async () => {
    throw new Error('Save cancelled. Nothing was saved.'); });
  assert.match(w.status, /Not saved: Save cancelled/);
  assert.ok(!/Journal saved/.test(w.status));

  await bookStudioExport();

  const abort = new Error('cancelled'); abort.name = 'AbortError';
  let texts = await radarShare(
    { canShare: () => true, share: async () => { throw abort; } }, true);
  assert.ok(texts.includes('Share cancelled. Nothing was saved.'),
    'share cancel wording: ' + texts.join(' | '));
  assert.ok(!texts.includes('Share card ready.'), 'cancel must not say ready');
  texts = await radarShare({ canShare: () => true, share: async () => {} }, true);
  assert.ok(texts.includes('Share card ready.'), 'share success still ready');
  texts = await radarShare({}, false);
  assert.ok(texts.includes(
    'Saving the share card is unavailable here. Nothing was saved.'),
    'missing saver guarded: ' + texts.join(' | '));

  // The Android catalog proxy retypes fetched files
  // application/octet-stream whatever the source sent, so an HTML
  // error body arrives octet-stream on device: the byte sniff, not
  // blob.type, must refuse it, and the saver must never be called.
  for (const type of ['application/octet-stream', 'text/html']) {
    const shelf = await freeShelfDownload(
      new Blob(['<html><body>error</body></html>'], { type }));
    assert.equal(shelf.calls.length, 0,
      'HTML error body (' + type + ') must not save as .epub');
    assert.ok(shelf.texts.some(t => /did not return an EPUB/.test(t)),
      'HTML refusal wording: ' + shelf.texts.join(' | '));
    assert.ok(!shelf.texts.some(t => /^Saved /.test(t)),
      'refusal must not claim Saved');
  }
  // Real zip magic bytes (PK 03 04 as bytes, not literal text).
  const shelf = await freeShelfDownload(new Blob(
    [new Uint8Array([0x50, 0x4b, 0x03, 0x04]), 'epub-bytes'],
    { type: 'application/octet-stream' }));
  assert.equal(shelf.calls.length, 1);
  assert.match(shelf.calls[0][1], /\.epub$/);
  assert.equal(shelf.calls[0][0].type, 'application/epub+zip',
    'pinned EPUB mime forced by filename');
  const savedHead = new Uint8Array(
    await shelf.calls[0][0].slice(0, 4).arrayBuffer());
  assert.deepEqual([...savedHead], [0x50, 0x4b, 0x03, 0x04],
    'saved EPUB keeps its real zip bytes');

  console.log('export-save-290: ok');
})().catch(e => { console.error(e); process.exit(1); });
