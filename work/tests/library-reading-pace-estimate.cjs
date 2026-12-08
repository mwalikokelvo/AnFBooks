// Tests for window.readingPaceEstimate: time left in a named book (or the
// Continue reading book) from its real page count and progress, at the
// library's established 1.5 minutes a page. Node only.
'use strict';
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const assert = require('node:assert/strict');

const source = fs.readFileSync(path.join(__dirname, '../../outputs/ThingsBook/app.js'), 'utf8').replace(/\r\n/g, '\n');
assert(source.includes('window.readingPaceEstimate = readingPaceEstimate;'), 'readingPaceEstimate is exported to window');

const line = start => { const found = source.split('\n').find(l => l.startsWith(start)); assert(found, `${start} is in app.js`); return found + '\n'; };
const start = source.indexOf('\nfunction readingPaceEstimate(');
const end = source.indexOf('\nwindow.readingPaceEstimate = readingPaceEstimate;');
assert(start > 0 && end > start, 'readingPaceEstimate is in app.js');
// The voice-answer block: booksMatching and everything up to the library
// search scheduler, with the window exports stripped (as in the Grok
// branch's own test for this feature).
const from = source.indexOf('\nfunction booksMatching(');
const to = source.indexOf('function scheduleLibrarySearch()');
assert(from > 0 && to > from, 'the library answers are in app.js');
const code = line('function lastBookInProgress(')
  + line('const timeLeft = ')
  + line('function readingMinutesLeft(')
  + source.slice(from, to).replace(/^window\.\w+ = \w+;$/gm, '') // strip whole-line window exports only, not assignments inside functions
  + source.slice(start, end);

const ask = (books, query) => {
  const context = { books, window: {} };
  vm.createContext(context);
  vm.runInContext(code, context);
  return vm.runInContext(`readingPaceEstimate(${JSON.stringify(query)})`, context);
};

const now = 1732428000000;
const dayMs = 86400000;
const book = (title, extra = {}) => ({ title, author: 'Frank Herbert', status: 'reading', progress: { percent: 0 }, ...extra });

// Named book, half read: 150 pages left at 1.5 min/page is 3 hours 45 minutes.
assert.equal(
  ask([
    book('Dune Messiah', { lastRead: now - 2 * dayMs, pages: 300, progress: { percent: 50 } }),
    book('Dune', { status: 'finished', lastRead: now - 10 * dayMs, pages: 500, progress: { percent: 100 } }),
  ], 'messiah'),
  'At about 1.5 minutes a page, you have about 3 hours 45 minutes left in Dune Messiah by Frank Herbert — 150 pages to go.'
);

// No query: the Continue reading book (most recently read, unfinished).
assert.equal(
  ask([
    book('Dune Messiah', { lastRead: now - 2 * dayMs, pages: 300, progress: { percent: 50 } }),
    book('Neuromancer', { author: 'William Gibson', status: 'unread', progress: { percent: 0 } }),
  ], ''),
  'At about 1.5 minutes a page, you have about 3 hours 45 minutes left in Dune Messiah by Frank Herbert — 150 pages to go.'
);

// A short remainder: 20 pages left is 30 minutes.
assert.equal(
  ask([book('Shorty', { lastRead: now, pages: 100, progress: { percent: 80 } })], 'shorty'),
  'At about 1.5 minutes a page, you have about 30 minutes left in Shorty by Frank Herbert — 20 pages to go.'
);

// Finished book.
assert.equal(
  ask([book('Dune', { status: 'finished', pages: 500, progress: { percent: 100 } })], 'dune'),
  'You have already finished Dune by Frank Herbert.'
);

// Book with no page count: honest unknown, not a made-up number.
assert.equal(
  ask([book('NoPagesBook', { author: 'Unknown', lastRead: now - 3 * dayMs, progress: { percent: 20 } })], 'NoPagesBook'),
  'I cannot estimate the pace for NoPagesBook, because its page count is missing.'
);

// Book not found, and no book in progress for a bare query.
assert.equal(ask([book('Dune', { pages: 500 })], 'Solaris'), 'I found no book matching "Solaris" in your library.');
assert.equal(ask([book('Neuromancer', { author: 'William Gibson', status: 'unread' })], ''), 'You have no books in progress.');
assert.equal(ask([], ''), 'You have no books in progress.');

console.log('library-reading-pace-estimate test passed');
