// Tests for window.staleBooks: unfinished books untouched for at least N
// days (default 30), longest untouched first, from the real book.lastRead
// and book.added timestamps; honest no-match. Node only.
'use strict';
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const assert = require('node:assert/strict');

const source = fs.readFileSync(path.join(__dirname, '../../outputs/ThingsBook/app.js'), 'utf8').replace(/\r\n/g, '\n');
assert(source.includes('window.staleBooks = staleBooks;'), 'staleBooks is exported to window');

const start = source.indexOf('\nfunction staleBooks(');
const end = source.indexOf('\nwindow.staleBooks = staleBooks;');
assert(start > 0 && end > start, 'staleBooks is in app.js');
// The voice-answer block: booksMatching and everything up to the library
// search scheduler, with the window exports stripped (as in the Grok
// branch's own test for readingPaceEstimate).
const from = source.indexOf('\nfunction booksMatching(');
const to = source.indexOf('function scheduleLibrarySearch()');
assert(from > 0 && to > from, 'the library answers are in app.js');
const code = source.slice(from, to).replace(/^window\.\w+ = \w+;$/gm, '') // strip whole-line window exports only, not assignments inside functions
  + source.slice(start, end);

const now = 1732428000000; // 2024-11-24, pinned so day boundaries are exact
const dayMs = 86400000;
const ask = (books, days) => {
  const context = { books, window: {} };
  vm.createContext(context);
  vm.runInContext(code, context);
  return vm.runInContext(`staleBooks(${days === undefined ? 'undefined' : JSON.stringify(days)}, ${now})`, context);
};

const book = (title, author, extra = {}) => ({ title, author, status: 'reading', progress: { percent: 0 }, ...extra });

// Longest untouched first; last-opened and never-opened wordings differ.
assert.equal(
  ask([
    book('Dune', 'Frank Herbert', { lastRead: now - 45 * dayMs, progress: { percent: 40 } }),
    book('Neuromancer', 'William Gibson', { added: now - 60 * dayMs }),
    book('Snow Crash', 'Neal Stephenson', { lastRead: now - 10 * dayMs }),
    book('The Hobbit', 'J.R.R. Tolkien', { lastRead: now - 5 * dayMs }),
  ]),
  'Books you have not opened in 30 days: Neuromancer by William Gibson — never opened, added 60 days ago; Dune by Frank Herbert — last opened 45 days ago.'
);

// A custom window narrows the list.
assert.equal(
  ask([
    book('Dune', 'Frank Herbert', { lastRead: now - 45 * dayMs }),
    book('Neuromancer', 'William Gibson', { added: now - 60 * dayMs }),
  ], 50),
  'Books you have not opened in 50 days: Neuromancer by William Gibson — never opened, added 60 days ago.'
);

// A fourth stale book is counted, not listed.
assert.equal(
  ask([
    book('A', 'Author A', { lastRead: now - 90 * dayMs }),
    book('B', 'Author B', { lastRead: now - 80 * dayMs }),
    book('C', 'Author C', { lastRead: now - 70 * dayMs }),
    book('D', 'Author D', { lastRead: now - 60 * dayMs }),
  ]),
  'Books you have not opened in 30 days: A by Author A — last opened 90 days ago; B by Author B — last opened 80 days ago; C by Author C — last opened 70 days ago; and 1 more.'
);

// Finished books are never stale, and a book with no date at all cannot be shown stale.
assert.equal(
  ask([
    book('Dune', 'Frank Herbert', { status: 'finished', lastRead: now - 90 * dayMs, progress: { percent: 100 } }),
    book('Mystery', 'Unknown author', {}),
  ]),
  'No unfinished book has gone untouched for 30 days.'
);

// Nothing stale, empty library, and a bad window.
assert.equal(
  ask([book('Dune', 'Frank Herbert', { lastRead: now - 2 * dayMs })]),
  'No unfinished book has gone untouched for 30 days.'
);
assert.equal(ask([]), 'Your library is empty.');
assert.equal(ask([book('Dune', 'Frank Herbert', {})], 0), 'Tell me how many days back to look, for example 30.');
assert.equal(ask([book('Dune', 'Frank Herbert', {})], 'soon'), 'Tell me how many days back to look, for example 30.');

console.log('library-stale-books: all assertions passed');
