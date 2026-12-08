// Tests for window.recentlyAddedBooks: up to 3 most recently added books,
// from the real book.added date, most recently added first. A book with no
// added date cannot be ranked, so it is not listed (the same exclusion
// booksAddedThisMonth applies).
// Node only.
'use strict';
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const assert = require('node:assert/strict');

const source = fs.readFileSync(path.join(__dirname, '../../outputs/ThingsBook/app.js'), 'utf8').replace(/\r\n/g, '\n');
assert(source.includes('window.recentlyAddedBooks = recentlyAddedBooks;'), 'recentlyAddedBooks is exported to window');

const spokenLine = source.split('\n').find(l => l.startsWith('const spokenBy = '));
const pluralLine = source.split('\n').find(l => l.startsWith('const plural = '));
const start = source.indexOf('\nfunction recentlyAddedBooks(');
const end = source.indexOf('\nwindow.recentlyAddedBooks = recentlyAddedBooks;');
assert(start > 0 && end > start, 'recentlyAddedBooks is in app.js');
const code = spokenLine + '\n' + pluralLine + '\n' + source.slice(start, end);

const ask = (books, call) => { const context = {books}; vm.createContext(context); vm.runInContext(code, context); return vm.runInContext(call, context); };

// All added datums are noon UTC, mid-month where they sit on a month
// boundary, so local-timezone shifts cannot reorder them.
const library = [
  {title: 'Dune', author: 'Frank Herbert', status: 'finished', added: Date.UTC(2026, 11, 10, 12, 0, 0), lastRead: Date.UTC(2026, 11, 10, 12, 0, 0), progress: {percent: 100}, rating: 5},
  {title: 'Neuromancer', author: 'William Gibson', status: 'reading', added: Date.UTC(2026, 11, 3, 12, 0, 0), lastRead: Date.UTC(2026, 11, 3, 12, 0, 0), progress: {percent: 40}, rating: 5},
  {title: 'The Left Hand of Darkness', author: 'Ursula K. Le Guin', status: 'finished', added: Date.UTC(2026, 11, 12, 12, 0, 0), lastRead: Date.UTC(2026, 11, 12, 12, 0, 0), progress: {percent: 100}, rating: 4},
  {title: 'Fourth Added', author: 'Someone', status: 'unread', added: Date.UTC(2026, 11, 1, 12, 0, 0), progress: {percent: 0}},
  // No added date: cannot be ranked, so it is not listed.
  {title: 'Added No Date', author: 'Someone', status: 'unread', progress: {percent: 0}},
];

// Most recently added first; the fourth addition folds into "and 1 more"
// and the no-added-date book is not listed.
assert.equal(ask(library, 'recentlyAddedBooks()'),
  'Your most recently added 4 books: The Left Hand of Darkness by Ursula K. Le Guin; Dune by Frank Herbert; Neuromancer by William Gibson; and 1 more.');
assert.equal(ask([{title: 'Only', author: 'A', status: 'unread', added: Date.UTC(2026, 11, 5, 12, 0, 0), progress: {percent: 0}}], 'recentlyAddedBooks()'),
  'Your most recently added 1 book: Only by A.');
assert.equal(ask([library[4]], 'recentlyAddedBooks()'),
  'Your books have no added dates recorded.');
assert.equal(ask([], 'recentlyAddedBooks()'), 'Your library is empty.');

console.log('library recently-added-books checks passed.');
