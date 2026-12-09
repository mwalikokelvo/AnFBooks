// Tests for window.startReadingSession / window.getReadingTime /
// window.endReadingSession / window.pauseReadingSession ("how long have I
// been reading?"): the session starts when a book is opened, pauses when
// the reader closes, and persists in the vault settings record so a
// reload keeps counting from the original start. Node only.
'use strict';
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const assert = require('node:assert/strict');

const source = fs.readFileSync(path.join(__dirname, '../../outputs/ThingsBook/app.js'), 'utf8').replace(/\r\n/g, '\n');
for (const name of ['startReadingSession', 'getReadingTime', 'endReadingSession', 'pauseReadingSession', 'formatReadingTime']) {
  assert(source.includes(`window.${name} = ${name};`), `${name} is exported to window`);
}
// The pick's module-local state is not landed: the session lives in
// app.js and is persisted, not in work/library-reading-stats.ts.
assert(!fs.existsSync(path.join(__dirname, '../library-reading-stats.ts')), 'no unlanded pick module');
// Wiring: opening a book starts its session, closing the reader pauses it.
assert(source.includes('await ThingsReader.open(book,blob,'), 'readBook opens the reader');
assert(source.includes('startSessionForBook(book);'), 'opening a book starts its session');
assert(source.includes("pauseReadingSession();closeReader()"), 'closing the reader pauses the session');

const line = start => { const found = source.split('\n').find(l => l.startsWith(start)); assert(found, `${start} is in app.js`); return found + '\n'; };
const slice = (fromStart, toStart) => {
  const from = source.indexOf(fromStart), to = source.indexOf(toStart);
  assert(from > 0 && to > from, `${fromStart} .. ${toStart} is in app.js`);
  return source.slice(from, to);
};
const code = line('function lastBookInProgress(') + line('const spokenBy = ') + line('const plural = ')
  + slice('\nfunction booksMatching(', '\nconst spokenBy = ')
  + slice('\nlet readingSession = ', '\n// Mark a book as finished by voice.')
    .replace(/^window\.\w+ = \w+;$/gm, '') // strip whole-line window exports only
  + slice('\nfunction restoreVoiceSettings(', '\n// "Switch to the bedtime style"');

const library = () => [
  {id: 'b1', title: 'Dune', author: 'Frank Herbert', status: 'reading', lastRead: 9, progress: {percent: 10}},
  {id: 'b2', title: 'Neuromancer', author: 'William Gibson', status: 'reading', lastRead: 5, progress: {percent: 40}},
];

function makeRunner(books, withPersistence = true) {
  const saved = [];
  const context = {
    books,
    window: {},
    READ_ALOUD_STYLES: {bedtime: {rate: 0.8, pitch: 0.9}},
    READING_THEMES: {dark: 'dark'},
    ...(withPersistence ? {saveLibrarySettings: patch => { saved.push(JSON.parse(JSON.stringify(patch))); return Promise.resolve(); }} : {}),
  };
  vm.createContext(context);
  vm.runInContext(code, context);
  return {context, saved, call: expr => vm.runInContext(expr, context)};
}
const min = 60000;

// Start by name, elapsed time, already-reading, pause, resume, end.
let t = makeRunner(library());
assert.equal(t.call('startReadingSession("dune", 100000)'), 'Reading session started for Dune by Frank Herbert.');
assert.deepEqual(t.saved, [{readingSession: {bookId: 'b1', startedAt: 100000, accumulatedMs: 0, bankedMs: 0}}]);
assert.equal(t.call('getReadingTime(100000 + 5 * 60000)'), 'You have been reading Dune for 5 minutes.');
assert.equal(t.call('startReadingSession("dune", 100000 + 5 * 60000)'), 'Already reading Dune by Frank Herbert — 5 minutes so far.');
t.call('pauseReadingSession(100000 + 5 * 60000)');
assert.deepEqual(t.saved.at(-1), {readingSession: {bookId: 'b1', startedAt: null, accumulatedMs: 5 * min, bankedMs: 5 * min}});
assert.equal(t.call('getReadingTime(100000 + 50 * 60000)'), 'You have been reading Dune for 5 minutes. The session is paused.');
assert.equal(t.call('startReadingSession("dune", 100000 + 50 * 60000)'), 'Resumed reading Dune by Frank Herbert — 5 minutes so far.');
assert.equal(t.call('getReadingTime(100000 + 51 * 60000)'), 'You have been reading Dune for 6 minutes.');
assert.equal(t.call('endReadingSession(100000 + 51 * 60000)'), 'You have been reading Dune for 6 minutes. Session ended.');
assert.deepEqual(t.saved.at(-1), {readingSession: null});
assert.equal(t.call('getReadingTime()'), 'No reading session is active.');
assert.equal(t.call('endReadingSession()'), 'No reading session is active.');

// Hours, and the zero-minute start.
t = makeRunner(library());
assert.equal(t.call('startReadingSession("dune", 0)'), 'Reading session started for Dune by Frank Herbert.');
assert.equal(t.call('getReadingTime(0)'), 'You have been reading Dune for 0 minutes.');
assert.equal(t.call('getReadingTime(60 * 60000)'), 'You have been reading Dune for 1 hour.');
assert.equal(t.call('getReadingTime(65 * 60000)'), 'You have been reading Dune for 1 hour 5 minutes.');
assert.equal(t.call('getReadingTime(121 * 60000)'), 'You have been reading Dune for 2 hours 1 minute.');

// No name: the Continue reading book. Switching books ends the old session.
t = makeRunner(library());
assert.equal(t.call('startReadingSession("", 0)'), 'Reading session started for Dune by Frank Herbert.');
assert.equal(t.call('startReadingSession("neuromancer", 10 * 60000)'), 'Reading session started for Neuromancer by William Gibson.');
assert.equal(t.call('getReadingTime(15 * 60000)'), 'You have been reading Neuromancer for 5 minutes.');

// Guards: unknown book, no book in progress.
t = makeRunner(library());
assert.equal(t.call('startReadingSession("xyzzy", 0)'), 'I found no book matching "xyzzy" in your library.');
assert.deepEqual(t.saved, []);
t = makeRunner([{id: 'b9', title: 'Done', author: 'A', status: 'finished', progress: {percent: 100}}]);
assert.equal(t.call('startReadingSession("", 0)'), 'No book is open to start a reading session for.');

// Without a persistence stub the answers still work (in-memory only).
t = makeRunner(library(), false);
assert.equal(t.call('startReadingSession("dune", 0)'), 'Reading session started for Dune by Frank Herbert.');
assert.equal(t.call('getReadingTime(3 * 60000)'), 'You have been reading Dune for 3 minutes.');
assert.equal(t.call('endReadingSession(3 * 60000)'), 'You have been reading Dune for 3 minutes. Session ended.');

// Restore after unlock: a saved session keeps counting from its start.
t = makeRunner(library());
t.context.config = {readingSession: {bookId: 'b1', startedAt: 1000, accumulatedMs: 60000}};
t.call('restoreVoiceSettings()');
assert.equal(t.call('getReadingTime(61000)'), 'You have been reading Dune for 2 minutes.');
// A paused session restores paused.
t = makeRunner(library());
t.context.config = {readingSession: {bookId: 'b1', startedAt: null, accumulatedMs: 12 * min}};
t.call('restoreVoiceSettings()');
assert.equal(t.call('getReadingTime(999999999)'), 'You have been reading Dune for 12 minutes. The session is paused.');
// A session for a deleted book is dropped, and the stale record cleared.
t = makeRunner(library());
t.context.config = {readingSession: {bookId: 'gone', startedAt: 1000, accumulatedMs: 0}};
t.call('restoreVoiceSettings()');
assert.equal(t.call('getReadingTime()'), 'No reading session is active.');
assert.deepEqual(t.saved, [{readingSession: null}]);

console.log('library reading-session checks passed.');
