// Tests for window.booksAddedLastMonth: books added in the previous
// local calendar month (count + titles), most recently added first,
// from the real book.added date. Same month math as
// booksFinishedLastMonth and the same "and N more" listing pattern as
// booksAddedThisMonth; a book with no added date cannot be placed in a
// month, so it is not counted. Node only.
'use strict';
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const assert = require('node:assert/strict');

const source = fs.readFileSync(path.join(__dirname, '../../outputs/ThingsBook/app.js'), 'utf8').replace(/\r\n/g, '\n');
assert(source.includes('window.booksAddedLastMonth = booksAddedLastMonth;'), 'booksAddedLastMonth is exported to window');

const spokenLine = source.split('\n').find(l => l.startsWith('const spokenBy = '));
const pluralLine = source.split('\n').find(l => l.startsWith('const plural = '));
const start = source.indexOf('\nfunction booksAddedLastMonth(');
const end = source.indexOf('\nwindow.booksAddedLastMonth = booksAddedLastMonth;');
assert(start > 0 && end > start, 'booksAddedLastMonth is in app.js');
const code = spokenLine + '\n' + pluralLine + '\n' + source.slice(start, end);

const ask = (books, call) => { const context = {books}; vm.createContext(context); vm.runInContext(code, context); return vm.runInContext(call, context); };

// Pinned "now" values are noon UTC, so the previous local calendar month
// is unambiguous in every timezone: Dec 15 2026 noon UTC makes last
// month Nov 1–30 2026, Jan 15 2027 noon UTC makes last month Dec 1–31
// 2026. All added datums are noon UTC, never midnight UTC on a
// boundary day.
const dec15 = Date.UTC(2026, 11, 15, 12, 0, 0);
const jan15 = Date.UTC(2027, 0, 15, 12, 0, 0);
const library = [
  {title: 'Dune', author: 'Frank Herbert', status: 'finished', added: Date.UTC(2026, 10, 10, 12, 0, 0), lastRead: Date.UTC(2026, 10, 10, 12, 0, 0), progress: {percent: 100}, rating: 5},
  {title: 'Neuromancer', author: 'William Gibson', status: 'reading', added: Date.UTC(2026, 10, 3, 12, 0, 0), lastRead: Date.UTC(2026, 10, 3, 12, 0, 0), progress: {percent: 40}, rating: 5},
  {title: 'The Left Hand of Darkness', author: 'Ursula K. Le Guin', status: 'finished', added: Date.UTC(2026, 10, 28, 12, 0, 0), lastRead: Date.UTC(2026, 10, 28, 12, 0, 0), progress: {percent: 100}, rating: 4},
  {title: 'Fourth Last Month', author: 'Someone', status: 'unread', added: Date.UTC(2026, 10, 30, 12, 0, 0), progress: {percent: 0}},
  // No added date: cannot be placed in a month, so it is not counted.
  {title: 'Added No Date', author: 'Someone', status: 'unread', progress: {percent: 0}},
  {title: 'Old Addition', author: 'Someone Else', status: 'finished', added: Date.UTC(2026, 9, 31, 12, 0, 0), lastRead: Date.UTC(2026, 9, 31, 12, 0, 0), progress: {percent: 100}, rating: 4},
  {title: 'This Month Addition', author: 'Someone Else', status: 'unread', added: Date.UTC(2026, 11, 1, 12, 0, 0), progress: {percent: 0}},
  {title: 'December Addition', author: 'Someone Else', status: 'unread', added: Date.UTC(2026, 11, 10, 12, 0, 0), progress: {percent: 0}},
];

// Count + titles, most recently added first; the Nov 30 boundary addition
// is in last month, the Dec 1 addition and the October addition are not,
// the no-added-date book is not counted, and the fourth in-month book
// folds into "and 1 more".
assert.equal(ask(library, `booksAddedLastMonth(${dec15})`),
  'You added 4 books last month: Fourth Last Month by Someone; The Left Hand of Darkness by Ursula K. Le Guin; Dune by Frank Herbert; and 1 more.');
// The January case reaches back into the previous December.
assert.equal(ask(library, `booksAddedLastMonth(${jan15})`),
  'You added 2 books last month: December Addition by Someone Else; This Month Addition by Someone Else.');
assert.equal(ask([{title: 'Only', author: 'A', status: 'unread', added: Date.UTC(2026, 10, 5, 12, 0, 0), progress: {percent: 0}}], `booksAddedLastMonth(${dec15})`),
  'You added 1 book last month: Only by A.');
assert.equal(ask([library[4]], `booksAddedLastMonth(${dec15})`),
  'You did not add any books last month.');
assert.equal(ask([], `booksAddedLastMonth(${dec15})`), 'Your library is empty.');

console.log('library books-added-last-month checks passed.');
