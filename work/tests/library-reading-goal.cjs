// Tests for window.setReadingGoal / window.readingGoalProgress: an annual
// reading goal (count + pace), persisting as one field on the vault
// settings record and restored on unlock. Progress counts books finished
// in the goal's local calendar year on the same finish-date proxy
// booksFinishedThisYear uses (finishedAt when stamped, else lastRead).
// Node only.
'use strict';
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const assert = require('node:assert/strict');

const source = fs.readFileSync(path.join(__dirname, '../../outputs/ThingsBook/app.js'), 'utf8').replace(/\r\n/g, '\n');
for (const name of ['setReadingGoal', 'readingGoalProgress']) {
  assert(source.includes(`window.${name} = ${name};`), `${name} is exported to window`);
}
assert(source.includes('let readingGoal = null;'), 'readingGoal state is in app.js');
assert(source.includes('config.readingGoal'), 'the goal is restored from the vault settings record');

const line = start => { const found = source.split('\n').find(l => l.startsWith(start)); assert(found, `${start} is in app.js`); return found + '\n'; };
const slice = (fromStart, toStart) => {
  const from = source.indexOf(fromStart), to = source.indexOf(toStart);
  assert(from > 0 && to > from, `${fromStart} .. ${toStart} is in app.js`);
  return source.slice(from, to);
};
const code = line('let readingGoal = null;') + line('const spokenBy = ') + line('const plural = ')
  + slice('\nfunction countBooksFinishedInYear(', '\n// "Which books did I finish last month?"')
  + slice('\nfunction restoreVoiceSettings(', '\n// "Switch to the bedtime style"');

function makeRunner(books) {
  const saved = [];
  const context = {
    books,
    window: {},
    config: {},
    READ_ALOUD_STYLES: {},
    READING_THEMES: {},
    saveLibrarySettings: patch => { saved.push(JSON.parse(JSON.stringify(patch))); return Promise.resolve(); },
  };
  vm.createContext(context);
  vm.runInContext(code, context);
  return {context, saved, call: expr => vm.runInContext(expr, context)};
}

// Pinned "now": Jun 15 2026 noon UTC (mid-year in every local timezone, so
// the local year is 2026 and Jan 3 / Mar 10 finishes are in-year while
// the Dec 28 2025 finish is not).
const jun15 = Date.UTC(2026, 5, 15, 12, 0, 0);
const dec15Prev = Date.UTC(2025, 11, 15, 12, 0, 0);
const library = [
  {title: 'Dune', author: 'Frank Herbert', status: 'finished', finishedAt: Date.UTC(2026, 2, 10), lastRead: Date.UTC(2026, 2, 10), progress: {percent: 100}, rating: 5},
  {title: 'Neuromancer', author: 'William Gibson', status: 'unread', progress: {percent: 0}, rating: 4},
  {title: 'The Left Hand of Darkness', author: 'Ursula K. Le Guin', status: 'finished', lastRead: Date.UTC(2026, 0, 3), progress: {percent: 100}, rating: 3},
  {title: 'Finished No Date', author: 'Someone', status: 'finished', progress: {percent: 100}, rating: 5},
  {title: 'Old Finish', author: 'Someone Else', status: 'finished', finishedAt: Date.UTC(2025, 11, 28), lastRead: Date.UTC(2025, 11, 28), progress: {percent: 100}, rating: 4},
];

// Set + progress: 2 finished in-year (the finished book with neither
// finishedAt nor lastRead is not counted, as in booksFinishedThisYear);
// June leaves 7 months, so 22 to go is about 4 books a month.
let t = makeRunner(library);
assert.equal(t.call(`setReadingGoal(24, ${jun15})`),
  'Your reading goal for 2026 is 24 books. You\'ve already finished 2, so 22 to go.');
assert.deepEqual(t.saved, [{readingGoal: {target: 24, year: 2026}}]);
assert.equal(t.call(`readingGoalProgress(${jun15})`),
  'You\'ve finished 2 of your 24 books this year — 8% of your 2026 goal, 22 to go. That\'s about 4 books a month from here.');

// No goal set yet; empty library with a goal set.
t = makeRunner(library);
assert.equal(t.call(`readingGoalProgress(${jun15})`),
  'You have not set a reading goal yet. Say "set my reading goal to 24 books" to set one.');
t = makeRunner([]);
assert.equal(t.call(`setReadingGoal(24, ${jun15})`), 'Your reading goal for 2026 is 24 books.');
assert.equal(t.call(`readingGoalProgress(${jun15})`), 'You\'ve finished 0 of your 24 books this year — 0% of your 2026 goal, 24 to go. That\'s about 4 books a month from here.');

// Invalid targets are rejected and leave the goal unchanged.
t = makeRunner(library);
assert.equal(t.call(`setReadingGoal(24, ${jun15})`),
  'Your reading goal for 2026 is 24 books. You\'ve already finished 2, so 22 to go.');
for (const bad of ['0', '-3', '2.5', '"abc"', '400']) {
  assert.equal(t.call(`setReadingGoal(${bad}, ${jun15})`), 'Reading goals run from 1 to 365 books a year.');
}
assert.deepEqual(t.saved, [{readingGoal: {target: 24, year: 2026}}]);
assert.equal(t.call(`readingGoalProgress(${jun15})`),
  'You\'ve finished 2 of your 24 books this year — 8% of your 2026 goal, 22 to go. That\'s about 4 books a month from here.');
t = makeRunner(library);
assert.equal(t.call('setReadingGoal(0)'), 'Reading goals run from 1 to 365 books a year.');
assert.equal(t.call(`readingGoalProgress(${jun15})`),
  'You have not set a reading goal yet. Say "set my reading goal to 24 books" to set one.');

// Goal reached and exceeded: over-goal counts, never clamps.
t = makeRunner(library);
assert.equal(t.call(`setReadingGoal(2, ${jun15})`),
  'Your reading goal for 2026 is 2 books. You\'ve already finished 2, so you\'ve already reached it.');
assert.equal(t.call(`readingGoalProgress(${jun15})`), 'You\'ve reached your 2026 reading goal — 2 of 2 books!');
t = makeRunner(library);
t.call(`setReadingGoal(1, ${jun15})`);
assert.equal(t.call(`readingGoalProgress(${jun15})`), 'You\'ve reached your 2026 reading goal — 2 of 1 book!');

// A goal from a previous year reports in the past tense, with no pace.
t = makeRunner(library);
assert.equal(t.call(`setReadingGoal(24, ${dec15Prev})`),
  'Your reading goal for 2025 is 24 books. You\'ve already finished 1, so 23 to go.');
assert.equal(t.call(`readingGoalProgress(${jun15})`), 'Your 2025 goal was 24 books and you finished 1.');

// Restore on unlock: a saved goal keeps counting; a stale year is kept
// and reported in the past tense; an invalid saved value is dropped and
// the stale record cleared.
t = makeRunner(library);
t.context.config = {readingGoal: {target: 12, year: 2026}};
t.call('restoreVoiceSettings()');
assert.equal(t.call(`readingGoalProgress(${jun15})`),
  'You\'ve finished 2 of your 12 books this year — 17% of your 2026 goal, 10 to go. That\'s about 2 books a month from here.');
t = makeRunner(library);
t.context.config = {readingGoal: {target: 10, year: 2025}};
t.call('restoreVoiceSettings()');
assert.equal(t.call(`readingGoalProgress(${jun15})`), 'Your 2025 goal was 10 books and you finished 1.');
t = makeRunner(library);
t.context.config = {readingGoal: {target: 400, year: 2026}};
t.call('restoreVoiceSettings()');
assert.equal(t.call(`readingGoalProgress(${jun15})`),
  'You have not set a reading goal yet. Say "set my reading goal to 24 books" to set one.');
assert.deepEqual(t.saved, [{readingGoal: null}]);

console.log('library reading-goal checks passed.');
