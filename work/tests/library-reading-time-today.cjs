// Tests for window.readingTimeToday / window.readingTimeThisWeek /
// window.readingTimeThisMonth / window.readingTimeThisYear ("how long have
// I read today / this week / this month / this year?"): session time is banked into a per-day log when a session
// segment ends (pause, end, or switching to another book), persisted in
// the vault settings record and restored on unlock; the live session's
// unbanked time counts toward the answers so they are right mid-session.
// Node only.
'use strict';
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const assert = require('node:assert/strict');

const source = fs.readFileSync(path.join(__dirname, '../../outputs/ThingsBook/app.js'), 'utf8').replace(/\r\n/g, '\n');
for (const name of ['readingTimeToday', 'readingTimeThisWeek', 'readingTimeThisMonth', 'readingTimeThisYear']) {
  assert(source.includes(`window.${name} = ${name};`), `${name} is exported to window`);
}
// Wiring: every way a session segment ends banks its time, and the log
// restores from the vault settings record.
assert.equal(source.match(/bankReadingTime\(nowMs\);/g)?.length, 3, 'bankReadingTime is called on pause, end, and switching books');
assert(source.includes('config.readingTimeByDay'), 'the per-day log is restored from the vault settings record');
assert(source.includes('let readingTimeByDay = {};'), 'readingTimeByDay state is in app.js');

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

function makeRunner(books) {
  const saved = [];
  const context = {
    books,
    window: {},
    config: {},
    READ_ALOUD_STYLES: {bedtime: {rate: 0.8, pitch: 0.9}},
    READING_THEMES: {dark: 'dark'},
    saveLibrarySettings: patch => { saved.push(JSON.parse(JSON.stringify(patch))); return Promise.resolve(); },
  };
  vm.createContext(context);
  vm.runInContext(code, context);
  return {context, saved, call: expr => vm.runInContext(expr, context)};
}
const min = 60000;
// Pinned "now": Wed Dec 9 2026 noon UTC. Day keys are local calendar
// days, so every expected key below is derived from the local date in
// this process (the vm runs in the same timezone), never hard-coded.
const wedNoon = Date.UTC(2026, 11, 9, 12, 0, 0);
const dayKey = ts => { const d = new Date(ts); return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`; };
const mondayOf = (nowMs, offsetWeeks) => { const d = new Date(nowMs); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - ((d.getDay() + 6) % 7) - 7 * offsetWeeks); return d.getTime(); };
const dayMs = 24 * 60 * min;

// Nothing read yet.
let t = makeRunner(library());
assert.equal(t.call(`readingTimeToday(${wedNoon})`), 'You have not read yet today.');
assert.equal(t.call(`readingTimeThisWeek(${wedNoon})`), 'You have not read yet this week.');
assert.equal(t.call(`readingTimeThisMonth(${wedNoon})`), 'You have not read yet this month.');
assert.equal(t.call(`readingTimeThisYear(${wedNoon})`), 'You have not read yet this year.');
assert.deepEqual(t.saved, []);

// The live session counts toward today before anything is banked.
t = makeRunner(library());
assert.equal(t.call(`startReadingSession("dune", ${wedNoon})`), 'Reading session started for Dune by Frank Herbert.');
assert.equal(t.call(`readingTimeToday(${wedNoon + 25 * min})`), 'You have read for 25 minutes today.');
assert.equal(t.call(`readingTimeThisWeek(${wedNoon + 25 * min})`), 'You have read for 25 minutes this week.');
assert.equal(t.call(`readingTimeThisMonth(${wedNoon + 25 * min})`), 'You have read for 25 minutes this month.');
assert.equal(t.call(`readingTimeThisYear(${wedNoon + 25 * min})`), 'You have read for 25 minutes this year.');
assert.deepEqual(t.saved.filter(s => s.readingTimeByDay), [], 'no time is banked while the session is still running');

// Pausing banks the segment; resuming and ending banks only the rest.
t.call(`pauseReadingSession(${wedNoon + 25 * min})`);
assert.deepEqual(t.saved.at(-2), {readingTimeByDay: {[dayKey(wedNoon)]: 25 * min}}, 'pause banks the segment before saving the paused session');
assert.deepEqual(t.saved.at(-1), {readingSession: {bookId: 'b1', startedAt: null, accumulatedMs: 25 * min, bankedMs: 25 * min}});
assert.equal(t.call(`readingTimeToday(${wedNoon + 25 * min})`), 'You have read for 25 minutes today.');
t.call(`pauseReadingSession(${wedNoon + 25 * min})`);
assert.deepEqual(t.saved.filter(s => s.readingTimeByDay), [{readingTimeByDay: {[dayKey(wedNoon)]: 25 * min}}], 'pausing twice does not bank twice');
assert.equal(t.call(`startReadingSession("dune", ${wedNoon + 50 * min})`), 'Resumed reading Dune by Frank Herbert — 25 minutes so far.');
assert.equal(t.call(`endReadingSession(${wedNoon + 60 * min})`), 'You have been reading Dune for 35 minutes. Session ended.');
assert.deepEqual(t.saved.at(-2), {readingTimeByDay: {[dayKey(wedNoon)]: 35 * min}}, 'ending banks only the unbanked 10 minutes on top of the 25');
assert.deepEqual(t.saved.at(-1), {readingSession: null});
assert.equal(t.call(`readingTimeToday(${wedNoon + 60 * min})`), 'You have read for 35 minutes today.');

// Switching books banks the old book's time instead of losing it.
t = makeRunner(library());
t.call(`startReadingSession("dune", ${wedNoon})`);
t.call(`startReadingSession("neuromancer", ${wedNoon + 10 * min})`);
assert.deepEqual(t.saved.find(s => s.readingTimeByDay), {readingTimeByDay: {[dayKey(wedNoon)]: 10 * min}});
assert.equal(t.call(`readingTimeToday(${wedNoon + 10 * min})`), 'You have read for 10 minutes today.');

// A session that runs past local midnight credits its whole segment to
// the day it ends on.
t = makeRunner(library());
const midnight = new Date(wedNoon); midnight.setHours(0, 0, 0, 0);
const midnightMs = midnight.getTime();
t.call(`startReadingSession("dune", ${midnightMs - 30 * min})`);
t.call(`pauseReadingSession(${midnightMs + 30 * min})`);
assert.deepEqual(t.saved.at(-2), {readingTimeByDay: {[dayKey(midnightMs + 30 * min)]: 60 * min}});
assert.equal(t.call(`readingTimeToday(${midnightMs + 30 * min})`), 'You have read for 1 hour today.');
assert.equal(t.call(`readingTimeToday(${midnightMs - 1})`), 'You have not read yet today.');

// This week sums Monday–today from the log; last week is left out.
t = makeRunner(library());
t.context.config = {readingTimeByDay: {
  [dayKey(mondayOf(wedNoon, 0))]: 60 * min,
  [dayKey(mondayOf(wedNoon, 0) + dayMs)]: 30 * min,
  [dayKey(mondayOf(wedNoon, 1))]: 120 * min,
}};
t.call('restoreVoiceSettings()');
assert.equal(t.call(`readingTimeThisWeek(${wedNoon})`), 'You have read for 1 hour 30 minutes this week.');
assert.equal(t.call(`readingTimeThisMonth(${wedNoon})`), 'You have read for 1 hour 30 minutes this month.');
assert.equal(t.call(`readingTimeThisYear(${wedNoon})`), 'You have read for 3 hours 30 minutes this year.'); // last week counts too — it is still this year
assert.equal(t.call(`readingTimeToday(${wedNoon})`), 'You have not read yet today.');

// This month sums the 1st–today from the log; last month is left out.
t = makeRunner(library());
const firstOfMonth = new Date(wedNoon); firstOfMonth.setDate(1); firstOfMonth.setHours(0, 0, 0, 0);
t.context.config = {readingTimeByDay: {
  [dayKey(firstOfMonth.getTime())]: 45 * min,
  [dayKey(wedNoon)]: 20 * min,
  [dayKey(firstOfMonth.getTime() - dayMs)]: 120 * min,
  [dayKey(Date.UTC(2025, 11, 9, 12, 0, 0))]: 120 * min,
}};
t.call('restoreVoiceSettings()');
assert.equal(t.call(`readingTimeThisMonth(${wedNoon})`), 'You have read for 1 hour 5 minutes this month.');
assert.equal(t.call(`readingTimeThisWeek(${wedNoon})`), 'You have read for 20 minutes this week.');
// This year sums Jan 1–today from the log; last month counts (it is
// this year) but last year is left out.
assert.equal(t.call(`readingTimeThisYear(${wedNoon})`), 'You have read for 3 hours 5 minutes this year.');

// Restore: a paused session's banked time is remembered, so its
// already-counted minutes are not counted again; only the unbanked
// remainder counts live.
t = makeRunner(library());
t.context.config = {readingSession: {bookId: 'b1', startedAt: null, accumulatedMs: 12 * min, bankedMs: 12 * min}};
t.call('restoreVoiceSettings()');
assert.equal(t.call(`readingTimeToday(${wedNoon})`), 'You have not read yet today.');
t = makeRunner(library());
t.context.config = {readingSession: {bookId: 'b1', startedAt: null, accumulatedMs: 12 * min, bankedMs: 5 * min}};
t.call('restoreVoiceSettings()');
assert.equal(t.call(`readingTimeToday(${wedNoon})`), 'You have read for 7 minutes today.');

// Restore: a malformed log is dropped and the stale record cleared;
// well-formed entries survive and malformed ones do not.
t = makeRunner(library());
t.context.config = {readingTimeByDay: 'nope'};
t.call('restoreVoiceSettings()');
assert.equal(t.call(`readingTimeToday(${wedNoon})`), 'You have not read yet today.');
assert.deepEqual(t.saved, [{readingTimeByDay: null}]);
t = makeRunner(library());
t.context.config = {readingTimeByDay: {
  [dayKey(wedNoon)]: 10 * min,
  'not-a-day': 5 * min,
  [dayKey(wedNoon - dayMs)]: -1,
  [dayKey(wedNoon - 2 * dayMs)]: 'ten',
}};
t.call('restoreVoiceSettings()');
assert.equal(t.call(`readingTimeToday(${wedNoon})`), 'You have read for 10 minutes today.');
assert.equal(t.call(`readingTimeThisWeek(${wedNoon})`), 'You have read for 10 minutes this week.');
assert.equal(t.call(`readingTimeThisMonth(${wedNoon})`), 'You have read for 10 minutes this month.');
assert.equal(t.call(`readingTimeThisYear(${wedNoon})`), 'You have read for 10 minutes this year.');

console.log('library reading-time-today checks passed.');
