// Tests for window.recentReadingRecap: last few books with a read date,
// most recently read first, with progress and a relative day label.
// Node only.
'use strict';
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const assert = require('node:assert/strict');

const source = fs.readFileSync(path.join(__dirname, '../../outputs/ThingsBook/app.js'), 'utf8').replace(/\r\n/g, '\n');
assert(source.includes('window.recentReadingRecap = recentReadingRecap;'), 'recentReadingRecap is exported to window');

const start = source.indexOf('\nfunction recentReadingRecap(');
const end = source.indexOf('\nwindow.recentReadingRecap = recentReadingRecap;');
assert(start > 0 && end > start, 'recentReadingRecap is in app.js');
const spokenByLine = source.split('\n').find(l => l.startsWith('const spokenBy = '));
const unfinishedPercentLine = source.split('\n').find(l => l.startsWith('const unfinishedPercent = '));
assert(spokenByLine && unfinishedPercentLine, 'helpers are in app.js');
const code = spokenByLine + '\n' + unfinishedPercentLine + '\n' + source.slice(start, end);

const ask = (books, limit, nowMs) => {
  const context = { books, window: {} };
  vm.createContext(context);
  vm.runInContext(code, context);
  return vm.runInContext(`recentReadingRecap(${limit}, ${nowMs})`, context);
};

// "now" is local noon today, so day boundaries are unambiguous in any timezone.
const noon = new Date(); noon.setHours(12, 0, 0, 0);
const now = noon.getTime();
const dayMs = 86400000;
const book = (title, lastRead, extra = {}) => ({ title, author: 'Author', status: 'reading', lastRead, progress: { percent: 10 }, ...extra });

// Most recent first, default limit 3, with relative day labels.
assert.equal(
  ask([
    book('Old', now - 3 * dayMs),
    book('New', now),
    book('Mid', now - dayMs),
    book('Older', now - 5 * dayMs),
  ], undefined, now),
  'Recently you read: New by Author, 10 percent read, today; Mid by Author, 10 percent read, yesterday; Old by Author, 10 percent read, 3 days ago.'
);

// A finished book is labelled finished, not with a percent.
assert.equal(
  ask([book('Done', now - dayMs, { status: 'finished', progress: { percent: 100 } })], undefined, now),
  'Recently you read: Done by Author, finished, yesterday.'
);

// The limit is honoured.
assert.equal(
  ask([book('A', now), book('B', now - dayMs), book('C', now - 2 * dayMs)], 2, now),
  'Recently you read: A by Author, 10 percent read, today; B by Author, 10 percent read, yesterday.'
);

// Books with no lastRead are not recent reading; if none have one, say so.
assert.equal(
  ask([{ title: 'Unopened', author: 'Author', status: 'unread', progress: { percent: 0 } }], undefined, now),
  'No recent reading recorded yet. Open a book to start.'
);

// Empty library.
assert.equal(ask([], undefined, now), 'Your library is empty.');

console.log('library-recent-reading-recap test passed');
