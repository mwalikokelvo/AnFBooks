// Tests for window.inProgressBooks: books started but not finished, most
// recently read first, with their real progress. Started means progress
// above 0 percent; finished means status finished or 100 percent, as in
// readingStats — so a book with status "reading" but 100 percent progress
// counts as finished, never as in progress.
// Node only.
'use strict';
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const assert = require('node:assert/strict');

const source = fs.readFileSync(path.join(__dirname, '../../outputs/ThingsBook/app.js'), 'utf8').replace(/\r\n/g, '\n');
assert(source.includes('window.inProgressBooks = inProgressBooks;'), 'inProgressBooks is exported to window');

const spokenLine = source.split('\n').find(l => l.startsWith('const spokenBy = '));
const pluralLine = source.split('\n').find(l => l.startsWith('const plural = '));
const start = source.indexOf('\nfunction inProgressBooks(');
const end = source.indexOf('\nwindow.inProgressBooks = inProgressBooks;');
assert(start > 0 && end > start, 'inProgressBooks is in app.js');
const code = spokenLine + '\n' + pluralLine + '\n' + source.slice(start, end);

const ask = (books, call) => { const context = {books}; vm.createContext(context); vm.runInContext(code, context); return vm.runInContext(call, context); };

const library = [
  {title: 'Dune', author: 'Frank Herbert', status: 'reading', lastRead: Date.UTC(2026, 11, 10), progress: {percent: 40}, rating: 5},
  {title: 'Neuromancer', author: 'William Gibson', status: 'reading', lastRead: Date.UTC(2026, 11, 3), progress: {percent: 80}, rating: 5},
  {title: 'Fourth Started', author: 'Someone', status: 'reading', lastRead: Date.UTC(2026, 11, 1), progress: {percent: 20}},
  // No lastRead: sorts after the dated books, so it is the one folded into "and 1 more".
  {title: 'Half Done No Date', author: 'Someone', status: 'reading', added: Date.UTC(2026, 11, 1), progress: {percent: 55}},
  {title: 'The Left Hand of Darkness', author: 'Ursula K. Le Guin', status: 'finished', lastRead: Date.UTC(2026, 11, 12), progress: {percent: 100}, rating: 4},
  // Status "reading" but 100 percent: finished by the app's convention, never in progress.
  {title: 'Reading But Done', author: 'Someone', status: 'reading', lastRead: Date.UTC(2026, 11, 12), progress: {percent: 100}},
  {title: 'Not Started', author: 'Someone', status: 'unread', progress: {percent: 0}},
];

// Most recently read first; the finished, the 100-percent "reading", and
// the never-started books are all excluded; the fourth started book folds
// into "and 1 more".
assert.equal(ask(library, 'inProgressBooks()'),
  'You have 4 books in progress: Dune by Frank Herbert, 40 percent read; Neuromancer by William Gibson, 80 percent read; Fourth Started by Someone, 20 percent read; and 1 more.');
assert.equal(ask([library[0]], 'inProgressBooks()'),
  'You have 1 book in progress: Dune by Frank Herbert, 40 percent read.');
// Progress is capped at 99: 99.6 rounds to 100 but is reported as 99.
assert.equal(ask([{title: 'Almost Done', author: 'A', status: 'reading', lastRead: Date.UTC(2026, 11, 5), progress: {percent: 99.6}}], 'inProgressBooks()'),
  'You have 1 book in progress: Almost Done by A, 99 percent read.');
assert.equal(ask([library[4], library[5], library[6]], 'inProgressBooks()'),
  'You have no books in progress right now.');
assert.equal(ask([library[5]], 'inProgressBooks()'),
  'You have no books in progress right now.');
assert.equal(ask([], 'inProgressBooks()'), 'Your library is empty.');

console.log('library in-progress-books checks passed.');
