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
// The Android shell picker allowlist accepts what the normalisers emit.
const java = read('android/java/com/thingsbook/library/MainActivity.java');
for (const mime of ['"text/x-opml"', '"text/html"', '"text/markdown"'])
  assert.ok(java.includes(mime), 'MainActivity allowlist missing ' + mime);

// --- Scan pin: no user-facing export uses a raw blob anchor any more.
// The only anchor downloads left are the guarded browser fallbacks in
// the save helpers themselves (Android branch first / app helper first).
const anchorAllowed = new Set(['app.js', 'reader.js', 'vendor/pdf-photo-tools.js',
  'vendor/reading-proof.js', 'vendor/voice-generate.js']);
const jsFiles = [];
(function walk(dir, rel) {
  for (const name of fs.readdirSync(dir)) {
    const full = path.join(dir, name), r = rel ? rel + '/' + name : name;
    if (fs.statSync(full).isDirectory()) { if (name !== 'dictionary') walk(full, r); }
    else if (name.endsWith('.js')) jsFiles.push(r);
  }
})(app, '');
const minified = /reader-libs|pdf-main-thread|tesseract|mammoth|marked|foliate|archive-libs/;
for (const rel of jsFiles) {
  if (minified.test(rel) || anchorAllowed.has(rel)) continue;
  assert.ok(!/\.download\s*=/.test(read(rel)),
    rel + ' has a raw blob-anchor download: route it through ThingsDownloadBlob');
}
// Every fixed caller really calls the helper (not just lost its anchor).
for (const rel of ['vendor/reading-sources.js', 'vendor/writing-course.js',
    'vendor/book-studio.js', 'vendor/paved-paths.js', 'vendor/fresh-probe.js',
    'vendor/radar-books.js', 'vendor/offline-library-ui.js',
    'vendor/link-audiobook.js', 'vendor/voice-studio.js', 'vendor/free-shelf.js',
    'vendor/account-sync.js', 'reader.js'])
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

  console.log('export-save-290: ok');
})().catch(e => { console.error(e); process.exit(1); });
