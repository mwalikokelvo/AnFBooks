// Tests for window.setReadingTheme / window.setReadAloudStyle ("switch to
// night theme", "switch to the bedtime style"): themes map onto the
// reader's real themes and change the open reader through its own theme
// control, presets really set the rate and pitch the read-aloud
// utterance speaks at, and both choices persist in the vault settings
// record. Node only.
'use strict';
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const assert = require('node:assert/strict');

const source = fs.readFileSync(path.join(__dirname, '../../outputs/ThingsBook/app.js'), 'utf8').replace(/\r\n/g, '\n');
for (const name of ['setReadingTheme', 'setReadAloudStyle']) {
  assert(source.includes(`window.${name} = ${name};`), `${name} is exported to window`);
}
// The pick's standalone module is not landed: no SHELF_THEMES definition,
// no applyShelfTheme function — only the comment above naming them.
assert(!source.includes('const SHELF_THEMES'), 'no unlanded SHELF_THEMES module');
assert(!source.includes('function applyShelfTheme'), 'no string-only applyShelfTheme');
// The forest theme is a real reader theme: option in the reader, CSS rule.
const indexHtml = fs.readFileSync(path.join(__dirname, '../../outputs/ThingsBook/index.html'), 'utf8');
assert(indexHtml.includes('<option value="forest">Forest</option>'), 'forest is a reader-theme option');
const readerCss = fs.readFileSync(path.join(__dirname, '../../outputs/ThingsBook/reader.css'), 'utf8');
assert(readerCss.includes('#reader-dialog[data-theme=forest]'), 'forest has reader CSS');
// The reader opens with the saved default theme when the book has none.
const readerJs = fs.readFileSync(path.join(__dirname, '../../outputs/ThingsBook/reader.js'), 'utf8');
assert(readerJs.includes("book.progress?.theme||window.ThingsDefaultReadingTheme||'paper'"), 'reader falls back to the saved default theme');

const line = start => { const found = source.split('\n').find(l => l.startsWith(start)); assert(found, `${start} is in app.js`); return found + '\n'; };
const slice = (fromStart, toStart) => {
  const from = source.indexOf(fromStart), to = source.indexOf(toStart);
  assert(from > 0 && to > from, `${fromStart} .. ${toStart} is in app.js`);
  return source.slice(from, to);
};
const code = line('function lastBookInProgress(') + line('const spokenBy = ') + line('const plural = ')
  + slice('\nfunction booksMatching(', '\nconst spokenBy = ')
  + slice('\nlet readAloudRate = ', '\nwindow.setReadingTheme = setReadingTheme;')
    .replace(/^window\.\w+ = \w+;$/gm, ''); // strip whole-line window exports only, not assignments inside functions

class StubUtterance {
  constructor(text) { this.text = text; this.rate = 1; this.pitch = 1; this.onend = null; this.onerror = null; }
}

const library = () => [
  {id: 'b1', title: 'Dune', author: 'Frank Herbert', status: 'reading', lastRead: 9, progress: {percent: 10}},
  {id: 'b2', title: 'Neuromancer', author: 'William Gibson', status: 'unread', progress: {percent: 0}},
];

function makeRunner(books, shelves = []) {
  const spoken = [], calls = [], saved = [], patches = [];
  const synth = {
    speaking: false, paused: false,
    speak(utt) { calls.push('speak'); this.speaking = true; this.paused = false; spoken.push(utt); },
    cancel() { calls.push('cancel'); this.speaking = false; this.paused = false; },
    pause() { calls.push('pause'); this.paused = true; },
    resume() { calls.push('resume'); this.paused = false; },
  };
  const select = {value: 'paper', dispatched: []};
  const dialog = {open: false};
  const context = {
    books, shelves,
    window: {speechSynthesis: synth, SpeechSynthesisUtterance: StubUtterance},
    SpeechSynthesisUtterance: StubUtterance,
    document: {getElementById: id => (id === 'reader-dialog' ? dialog : id === 'reader-theme' ? select : null)},
    Event: class Event { constructor(type) { this.type = type; } },
    setTimeout, clearTimeout,
    updateBook: (id, patch) => { patches.push(JSON.parse(JSON.stringify({id, patch}))); return Promise.resolve(); },
    saveLibrarySettings: patch => { saved.push(JSON.parse(JSON.stringify(patch))); return Promise.resolve(); },
    _select: select, _dialog: dialog,
  };
  // The fake select dispatches change through the reader's own listener in
  // the browser; here record it so the test can see the switch happened.
  const realDispatch = select.dispatchEvent;
  select.dispatchEvent = ev => { select.dispatched.push(ev.type); if (realDispatch) realDispatch(ev); };
  vm.createContext(context);
  vm.runInContext(code, context);
  return {context, synth, spoken, calls, saved, patches, select, dialog, call: expr => vm.runInContext(expr, context)};
}

// --- Read-aloud presets: rate and pitch really change on the utterance. ---
let t = makeRunner(library());
assert.equal(t.call('setReadAloudStyle("bedtime")'), 'Read-aloud style set to Soft bedtime.');
assert.equal(t.call('speakReadAloudText("hello", "Dune")'), true);
assert.equal(t.spoken[0].rate, 0.8);
assert.equal(t.spoken[0].pitch, 0.9);
assert.deepEqual(t.saved, [{readAloudStyle: 'bedtime'}]);

t = makeRunner(library());
assert.equal(t.call('setReadAloudStyle("expressive")'), 'Read-aloud style set to More expressive.');
assert.equal(t.call('speakReadAloudText("hello", "Dune")'), true);
assert.equal(t.spoken[0].rate, 1.05);
assert.equal(t.spoken[0].pitch, 1.1);
assert.equal(t.call('setReadAloudStyle("slow")'), 'Read-aloud style set to Slow and clear.');
assert.equal(t.call('speakReadAloudText("hello", "Dune")'), true);
assert.equal(t.spoken[1].rate, 0.85);
assert.equal(t.spoken[1].pitch, 0.95);

// Style set while speaking restarts the excerpt at the new style.
t = makeRunner(library());
assert.equal(t.call('speakReadAloudText("hello", "Dune")'), true);
assert.equal(t.spoken[0].rate, 0.9);
assert.equal(t.spoken[0].pitch, 1);
assert.equal(t.call('setReadAloudStyle("bedtime")'), 'Read-aloud style set to Soft bedtime.');
assert.equal(t.spoken.length, 2, 'restarts at the new style');
assert.equal(t.spoken[1].rate, 0.8);
assert.equal(t.spoken[1].pitch, 0.9);

// Unknown style: refused, rate and pitch unchanged.
t = makeRunner(library());
assert.equal(t.call('setReadAloudStyle("robot")'), 'Read-aloud styles are normal, slow, expressive, and bedtime. Say one of those, for example "bedtime".');
assert.equal(t.call('speakReadAloudText("hello", "Dune")'), true);
assert.equal(t.spoken[0].rate, 0.9);
assert.equal(t.spoken[0].pitch, 1);
assert.deepEqual(t.saved, []);

// Restore after unlock: a saved style speaks at that style, a saved theme
// becomes the default for the next book opened.
t = makeRunner(library());
t.context.config = {readAloudStyle: 'bedtime', readingTheme: 'dark'};
t.call('restoreVoiceSettings()');
assert.equal(t.call('speakReadAloudText("hello", "Dune")'), true);
assert.equal(t.spoken[0].rate, 0.8);
assert.equal(t.spoken[0].pitch, 0.9);
assert.equal(t.context.window.ThingsDefaultReadingTheme, 'dark');

// --- Themes: voice names map onto the reader's real themes. ---
// Reader open: the theme control is switched (the reader's own applyTheme
// runs off its change event) and the book's progress.theme persists.
t = makeRunner(library());
t.dialog.open = true;
assert.equal(t.call('setReadingTheme("night")'), 'Switched to the night theme for Dune by Frank Herbert.');
assert.equal(t.select.value, 'dark');
assert.deepEqual(t.select.dispatched, ['change']);
assert.deepEqual(t.patches, [{id: 'b1', patch: {progress: {percent: 10, theme: 'dark'}}}]);
assert.deepEqual(t.saved, [{readingTheme: 'dark'}]);
assert.equal(t.context.window.ThingsDefaultReadingTheme, 'dark');

// Calm is paper, classic is sepia, forest is the new forest theme.
t = makeRunner(library());
assert.equal(t.call('setReadingTheme("calm")'), 'Switched to the calm theme for Dune by Frank Herbert.');
assert.deepEqual(t.patches, [{id: 'b1', patch: {progress: {percent: 10, theme: 'paper'}}}]);
t = makeRunner(library());
assert.equal(t.call('setReadingTheme("classic")'), 'Switched to the classic theme for Dune by Frank Herbert.');
assert.deepEqual(t.patches, [{id: 'b1', patch: {progress: {percent: 10, theme: 'sepia'}}}]);
t = makeRunner(library());
assert.equal(t.call('setReadingTheme("forest")'), 'Switched to the forest theme for Dune by Frank Herbert.');
assert.deepEqual(t.patches, [{id: 'b1', patch: {progress: {percent: 10, theme: 'forest'}}}]);

// No book in progress and none named: the default still changes, honestly.
t = makeRunner([{id: 'b9', title: 'Done', author: 'A', status: 'finished', progress: {percent: 100}}]);
assert.equal(t.call('setReadingTheme("night")'), 'Switched to the night theme. It will apply to the next book you open.');
assert.deepEqual(t.patches, []);
assert.deepEqual(t.saved, [{readingTheme: 'dark'}]);
assert.equal(t.context.window.ThingsDefaultReadingTheme, 'dark');

// Unknown theme: refused, nothing written.
t = makeRunner(library());
assert.equal(t.call('setReadingTheme("neon")'), 'Reading themes are calm, night, classic, forest, paper, sepia, dark, light, and OLED. Say one of those, for example "night".');
assert.deepEqual(t.patches, []);
assert.deepEqual(t.saved, []);

console.log('library reading-themes checks passed.');
