// Tests for window.topRatedBooks: the highest-rated books, best rated
// first, ties by most recently read. Ratings are 1–5 stars; 0 or absent
// means unrated and never ranks.
// Node only.
'use strict';
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const assert = require('node:assert/strict');

const source = fs.readFileSync(path.join(__dirname, '../../outputs/ThingsBook/app.js'), 'utf8').replace(/\r\n/g, '\n');
assert(source.includes('window.topRatedBooks = topRatedBooks;'), 'topRatedBooks is exported to window');

const spokenLine = source.split('\n').find(l => l.startsWith('const spokenBy = '));
const pluralLine = source.split('\n').find(l => l.startsWith('const plural = '));
const start = source.indexOf('\nfunction topRatedBooks(');
const end = source.indexOf('\nwindow.topRatedBooks = topRatedBooks;');
assert(start > 0 && end > start, 'topRatedBooks is in app.js');
const code = spokenLine + '\n' + pluralLine + '\n' + source.slice(start, end);

const ask = (books, call) => { const context = {books}; vm.createContext(context); vm.runInContext(code, context); return vm.runInContext(call, context); };

const library = [
  {title: 'Dune', author: 'Frank Herbert', status: 'finished', lastRead: Date.UTC(2026, 11, 10), progress: {percent: 100}, rating: 5},
  {title: 'Neuromancer', author: 'William Gibson', status: 'reading', lastRead: Date.UTC(2026, 11, 3), progress: {percent: 40}, rating: 5},
  {title: 'The Left Hand of Darkness', author: 'Ursula K. Le Guin', status: 'finished', lastRead: Date.UTC(2026, 11, 12), progress: {percent: 100}, rating: 4},
  {title: 'Old Three Star', author: 'Someone Else', status: 'finished', lastRead: Date.UTC(2026, 10, 1), progress: {percent: 100}, rating: 3},
  // 0 means "Not rated" in the editor, so it never ranks; a missing rating is the same.
  {title: 'Zero Rated', author: 'Someone', status: 'reading', lastRead: Date.UTC(2026, 11, 14), progress: {percent: 10}, rating: 0},
  {title: 'Never Rated', author: 'Someone', status: 'unread', progress: {percent: 0}},
];

// Best rated first; the 5-star tie breaks by most recently read, so Dune
// (Dec 10) outranks Neuromancer (Dec 3); unrated books never rank, and the
// fourth rated book is folded into "and 1 more".
assert.equal(ask(library, 'topRatedBooks()'),
  'Your top rated 4 books: Dune by Frank Herbert, 5 stars; Neuromancer by William Gibson, 5 stars; The Left Hand of Darkness by Ursula K. Le Guin, 4 stars; and 1 more.');
assert.equal(ask([library[0]], 'topRatedBooks()'),
  'Your top rated 1 book: Dune by Frank Herbert, 5 stars.');
assert.equal(ask([library[4], library[5]], 'topRatedBooks()'),
  'You have no rated books yet.');
assert.equal(ask([], 'topRatedBooks()'), 'Your library is empty.');

console.log('library top-rated-books checks passed.');
