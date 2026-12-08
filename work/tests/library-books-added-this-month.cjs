// Tests for window.booksAddedThisMonth: books added in the current
// calendar month (count + titles), most recently added first, from the
// real book.added date. Same local-calendar rule and "and N more" listing
// pattern as booksFinishedThisMonth; a book with no added date cannot be
// placed in a month, so it is not counted.
// Node only.
'use strict';
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const assert = require('node:assert/strict');

const source = fs.readFileSync(path.join(__dirname, '../../outputs/ThingsBook/app.js'), 'utf8').replace(/\r\n/g, '\n');
assert(source.includes('window.booksAddedThisMonth = booksAddedThisMonth;'), 'booksAddedThisMonth is exported to window');

const spokenLine = source.split('\n').find(l => l.startsWith('const spokenBy = '));
const pluralLine = source.split('\n').find(l => l.startsWith('const plural = '));
const start = source.indexOf('\nfunction booksAddedThisMonth(');
const end = source.indexOf('\nwindow.booksAddedThisMonth = booksAddedThisMonth;');
assert(start > 0 && end > start, 'booksAddedThisMonth is in app.js');
const code = spokenLine + '\n' + pluralLine + '\n' + source.slice(start, end);

const ask = (books, call) => { const context = {books}; vm.createContext(context); vm.runInContext(code, context); return vm.runInContext(call, context); };

// Pinned "now": Dec 15 2026 noon UTC (mid-month in every local timezone, so
// the local month start is Dec 1 and Dec 3 / Dec 10 additions are in-month
// while the Nov 28 addition is not).
const dec15 = Date.UTC(2026, 11, 15, 12, 0, 0);
const jan15 = Date.UTC(2027, 0, 15, 12, 0, 0);
const library = [
  {title: 'Dune', author: 'Frank Herbert', status: 'finished', added: Date.UTC(2026, 11, 10), lastRead: Date.UTC(2026, 11, 10), progress: {percent: 100}, rating: 5},
  {title: 'Neuromancer', author: 'William Gibson', status: 'reading', added: Date.UTC(2026, 11, 3), lastRead: Date.UTC(2026, 11, 3), progress: {percent: 40}, rating: 5},
  {title: 'The Left Hand of Darkness', author: 'Ursula K. Le Guin', status: 'finished', added: Date.UTC(2026, 11, 12), lastRead: Date.UTC(2026, 11, 12), progress: {percent: 100}, rating: 4},
  {title: 'Fourth This Month', author: 'Someone', status: 'unread', added: Date.UTC(2026, 11, 1, 12, 0, 0), progress: {percent: 0}},
  // No added date: cannot be placed in a month, so it is not counted.
  {title: 'Added No Date', author: 'Someone', status: 'unread', progress: {percent: 0}},
  {title: 'Old Addition', author: 'Someone Else', status: 'finished', added: Date.UTC(2026, 10, 28), lastRead: Date.UTC(2026, 10, 28), progress: {percent: 100}, rating: 4},
];

// Count + titles, most recently added first; the Nov addition and the
// no-added-date book are not counted, and the fourth in-month book folds
// into "and 1 more".
assert.equal(ask(library, `booksAddedThisMonth(${dec15})`),
  'You added 4 books this month: The Left Hand of Darkness by Ursula K. Le Guin; Dune by Frank Herbert; Neuromancer by William Gibson; and 1 more.');
assert.equal(ask([{title: 'Only', author: 'A', status: 'unread', added: Date.UTC(2026, 11, 5), progress: {percent: 0}}], `booksAddedThisMonth(${dec15})`),
  'You added 1 book this month: Only by A.');
assert.equal(ask([library[4]], `booksAddedThisMonth(${dec15})`),
  'You have not added any books this month yet.');
assert.equal(ask(library, `booksAddedThisMonth(${jan15})`),
  'You have not added any books this month yet.');
assert.equal(ask([], `booksAddedThisMonth(${dec15})`), 'Your library is empty.');

console.log('library books-added-this-month checks passed.');
