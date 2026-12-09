// Tests for window.shortestUnreadBook: the unread book (not finished —
// status finished or 100 percent, the same convention
// booksFinishedThisYear uses) with the fewest real book.pages. Only books
// with a known page count are ranked. Node only.
'use strict';
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const assert = require('node:assert/strict');

const source = fs.readFileSync(path.join(__dirname, '../../outputs/ThingsBook/app.js'), 'utf8').replace(/\r\n/g, '\n');
assert(source.includes('window.shortestUnreadBook = shortestUnreadBook;'), 'shortestUnreadBook is exported to window');

const spokenLine = source.split('\n').find(l => l.startsWith('const spokenBy = '));
const pluralLine = source.split('\n').find(l => l.startsWith('const plural = '));
const start = source.indexOf('\nfunction shortestUnreadBook(');
const end = source.indexOf('\nwindow.shortestUnreadBook = shortestUnreadBook;');
assert(start > 0 && end > start, 'shortestUnreadBook is in app.js');
const code = spokenLine + '\n' + pluralLine + '\n' + source.slice(start, end);

const ask = books => { const context = { books }; vm.createContext(context); vm.runInContext(code, context); return vm.runInContext('shortestUnreadBook()', context); };

const library = [
  { title: 'Dune', author: 'Frank Herbert', pages: 896, added: 1000 },
  { title: 'Neuromancer', author: 'William Gibson', pages: 271, added: 2000 },
  { title: 'The Left Hand of Darkness', author: 'Ursula K. Le Guin', pages: 304, progress: { percent: 50 }, added: 3000 },
  { title: 'The Old Man and the Sea', author: 'Ernest Hemingway', pages: 127, status: 'finished', added: 4000 },
  { title: 'No Pages', author: 'Someone', added: 5000 },
  { title: 'Zero Pages', author: 'Someone Else', pages: 0, added: 6000 },
];

// Shortest unread by real pages: the finished 127-page book does not
// count, the halfway-through book does, and books with unknown pages
// are excluded and the answer says how many were left out.
assert.equal(ask(library),
  'Your shortest unread book is Neuromancer by William Gibson, 271 pages. 2 unread books have no known page count and were left out.');

// No books left out when every unread book has a page count.
assert.equal(ask(library.slice(0, 3)),
  'Your shortest unread book is Neuromancer by William Gibson, 271 pages.');

// An in-progress book can be the shortest unread book.
assert.equal(ask([
  { title: 'Long', author: 'A', pages: 500, added: 1000 },
  { title: 'Halfway', author: 'B', pages: 120, progress: { percent: 50 }, added: 2000 },
]), 'Your shortest unread book is Halfway by B, 120 pages.');

// A tie breaks by most recently added, so the pick is deterministic.
assert.equal(ask([
  { title: 'First', author: 'A', pages: 127, added: 1000 },
  { title: 'Second', author: 'B', pages: 127, added: 2000 },
]), 'Your shortest unread book is Second by B, 127 pages.');

// One unread book with a known page count and one unknown: singular note.
assert.equal(ask([{ title: 'Only', author: 'A', pages: 120, added: 1 }, { title: 'Unknown', author: 'B', added: 2 }]),
  'Your shortest unread book is Only by A, 120 pages. 1 unread book has no known page count and was left out.');

// Every book finished, unread books with no known page count, and the
// empty library — each answered honestly.
assert.equal(ask([{ title: 'Done', author: 'A', pages: 300, status: 'finished', added: 1 }]),
  'You have finished every book in your library — there is no unread book.');
assert.equal(ask([{ title: 'No Pages', author: 'Someone', added: 1 }]),
  'No unread book in your library has a known page count, so I cannot say which is shortest.');
assert.equal(ask([]), 'Your library is empty.');

console.log('library shortest-unread-book checks passed.');
