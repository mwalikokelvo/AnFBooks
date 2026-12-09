// Tests for window.longestReadingStreak: the longest run of consecutive
// days with reading activity anywhere in the library's history. Same
// day-counting convention as readingStreak (local calendar day), plus a
// day on which a book was finished where finishedAt is stamped. No nowMs:
// the longest streak is over all history, not relative to today.
// Node only.
'use strict';
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const assert = require('node:assert/strict');

const source = fs.readFileSync(path.join(__dirname, '../../outputs/ThingsBook/app.js'), 'utf8').replace(/\r\n/g, '\n');
assert(source.includes('window.longestReadingStreak = longestReadingStreak;'), 'longestReadingStreak is exported to window');

const start = source.indexOf('\nfunction longestReadingStreak(');
const end = source.indexOf('\nwindow.longestReadingStreak = longestReadingStreak;');
assert(start > 0 && end > start, 'longestReadingStreak is in app.js');
const code = source.slice(start, end);

const ask = books => { const context = {books}; vm.createContext(context); vm.runInContext(code, context); return vm.runInContext('longestReadingStreak()', context); };

// All datums are noon UTC on consecutive January days, so each datum's
// local calendar day is distinct and consecutive in every timezone, and
// a run is the same length wherever the test runs.
const day = n => Date.UTC(2027, 0, n, 12, 0, 0);
const book = (title, lastRead, extra) => ({title, author: 'Author', status: 'reading', lastRead, progress: {percent: 10}, ...(extra || {})});

// A 4-day run beats a 2-day run and a single day, even though the
// 2-day run is more recent.
assert.equal(ask([
  book('A', day(4)), book('B', day(5)), book('C', day(6)), book('D', day(7)),
  book('E', day(10)), book('F', day(11)),
  book('G', day(15)),
]), 'Your longest reading streak is 4 days.');

// Two books read the same day count as one day.
assert.equal(ask([book('A', day(4)), book('B', day(4) + 3600000), book('C', day(5))]),
  'Your longest reading streak is 2 days.');

// A finishedAt-only day extends a run: lastRead on Jan 4 and 5, finished
// on Jan 6 with no lastRead that day.
assert.equal(ask([
  book('A', day(4)),
  {title: 'B', author: 'Author', status: 'finished', finishedAt: day(6), progress: {percent: 100}},
  book('C', day(5)),
]), 'Your longest reading streak is 3 days.');

// A gap breaks a run: Jan 4 and Jan 6 with nothing on Jan 5.
assert.equal(ask([book('A', day(4)), book('B', day(6))]),
  'Your longest reading streak is 1 day.');

// A single read day.
assert.equal(ask([book('A', day(4))]), 'Your longest reading streak is 1 day.');

// Books with no lastRead and no finishedAt at all: honest, no streak.
assert.equal(ask([{title: 'Unopened', author: 'Author', status: 'unread', progress: {percent: 0}}]),
  'No reading activity yet, so there is no longest streak. Open a book today to start one.');

// Empty library.
assert.equal(ask([]), 'Your library is empty.');

console.log('library-longest-reading-streak checks passed.');
