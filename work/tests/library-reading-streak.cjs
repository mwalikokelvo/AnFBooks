// Tests for window.readingStreak: consecutive-day reading streak from lastRead dates.
// Node only.
'use strict';
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const assert = require('node:assert/strict');

const source = fs.readFileSync(path.join(__dirname, '../../outputs/ThingsBook/app.js'), 'utf8').replace(/\r\n/g, '\n');
assert(source.includes('window.readingStreak = readingStreak;'), 'readingStreak is exported to window');

const start = source.indexOf('\nfunction readingStreak(');
const end = source.indexOf('\nwindow.readingStreak = readingStreak;');
assert(start > 0 && end > start, 'readingStreak is in app.js');
const pluralLine = source.split('\n').find(l => l.startsWith('const plural = '));
assert(pluralLine, 'plural helper is in app.js');
const code = pluralLine + '\n' + source.slice(start, end);

const ask = (books, nowMs) => {
  const context = { books, window: {} };
  vm.createContext(context);
  vm.runInContext(code, context);
  return vm.runInContext(`readingStreak(${nowMs})`, context);
};

// "now" is local noon today, so day boundaries are unambiguous in any timezone.
const noon = new Date(); noon.setHours(12, 0, 0, 0);
const now = noon.getTime();
const dayMs = 86400000;
const book = (title, lastRead) => ({ title, author: 'Author', status: 'reading', lastRead, progress: { percent: 10 } });

// Three consecutive days (today, yesterday, day before) across three books.
assert.equal(
  ask([book('A', now), book('B', now - dayMs), book('C', now - 2 * dayMs)], now),
  'You have a 3-day reading streak. Keep it going!'
);

// Two books read the same day count as one day.
assert.equal(ask([book('A', now), book('B', now - 3600000)], now), 'You read today. Your reading streak is 1 day. Keep it going!');

// Read yesterday only: streak stands at 1, and the reply says so.
assert.equal(
  ask([book('A', now - dayMs)], now),
  'You read yesterday. Your reading streak is 1 day. Read today to keep it going!'
);

// A gap breaks the streak: today read, nothing yesterday, something 2 days ago.
assert.equal(
  ask([book('A', now), book('B', now - 2 * dayMs)], now),
  'You read today. Your reading streak is 1 day. Keep it going!'
);

// Last read 10 days ago: no current streak.
assert.equal(
  ask([book('A', now - 10 * dayMs)], now),
  'No reading streak yet. Open a book today to start one.'
);

// Books with no lastRead at all: no streak.
assert.equal(
  ask([{ title: 'Unopened', status: 'unread', progress: { percent: 0 } }], now),
  'No reading streak yet. Open a book today to start one.'
);

// Empty library.
assert.equal(ask([], now), 'Your library is empty.');

console.log('library-reading-streak test passed');
