// Tests for window.longestUnreadBook: the unread book (not finished —
// status finished or 100 percent, the same convention
// booksFinishedThisYear uses) with the most real book.pages. Only books
// with a known page count are ranked. Node only.
'use strict';
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const assert = require('node:assert/strict');

const source = fs.readFileSync(path.join(__dirname, '../../outputs/ThingsBook/app.js'), 'utf8').replace(/\r\n/g, '\n');
assert(source.includes('window.longestUnreadBook = longestUnreadBook;'), 'longestUnreadBook is exported to window');

const spokenLine = source.split('\n').find(l => l.startsWith('const spokenBy = '));
const pluralLine = source.split('\n').find(l => l.startsWith('const plural = '));
const start = source.indexOf('\nfunction longestUnreadBook(');
const end = source.indexOf('\nwindow.longestUnreadBook = longestUnreadBook;');
assert(start > 0 && end > start, 'longestUnreadBook is in app.js');
const code = spokenLine + '\n' + pluralLine + '\n' + source.slice(start, end);

const ask = books => { const context = { books }; vm.createContext(context); vm.runInContext(code, context); return vm.runInContext('longestUnreadBook()', context); };

const library = [
  { title: 'Dune', author: 'Frank Herbert', pages: 896, added: 1000 },
  { title: 'Neuromancer', author: 'William Gibson', pages: 271, added: 2000 },
  { title: 'The Left Hand of Darkness', author: 'Ursula K. Le Guin', pages: 304, progress: { percent: 50 }, added: 3000 },
  { title: 'War and Peace', author: 'Leo Tolstoy', pages: 1225, status: 'finished', added: 4000 },
  { title: 'No Pages', author: 'Someone', added: 5000 },
  { title: 'Zero Pages', author: 'Someone Else', pages: 0, added: 6000 },
];

// Longest unread by real pages: the finished 1225-page book does not
// count, the halfway-through book does, and books with unknown pages
// are excluded and the answer says how many were left out.
assert.equal(ask(library),
  'Your longest unread book is Dune by Frank Herbert, 896 pages. 2 unread books have no known page count and were left out.');

// No books left out when every unread book has a page count.
assert.equal(ask(library.slice(0, 3)),
  'Your longest unread book is Dune by Frank Herbert, 896 pages.');

// A tie breaks by most recently added, so the pick is deterministic.
assert.equal(ask([
  { title: 'First', author: 'A', pages: 400, added: 1000 },
  { title: 'Second', author: 'B', pages: 400, added: 2000 },
]), 'Your longest unread book is Second by B, 400 pages.');

// One unread book with a known page count and one unknown: singular note.
assert.equal(ask([{ title: 'Only', author: 'A', pages: 120, added: 1 }, { title: 'Unknown', author: 'B', added: 2 }]),
  'Your longest unread book is Only by A, 120 pages. 1 unread book has no known page count and was left out.');

// Every book finished, unread books with no known page count, and the
// empty library — each answered honestly.
assert.equal(ask([{ title: 'Done', author: 'A', pages: 300, status: 'finished', added: 1 }]),
  'You have finished every book in your library — there is no unread book.');
assert.equal(ask([{ title: 'No Pages', author: 'Someone', added: 1 }]),
  'No unread book in your library has a known page count, so I cannot say which is longest.');
assert.equal(ask([]), 'Your library is empty.');

console.log('library longest-unread-book checks passed.');
