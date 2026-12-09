// Tests for window.booksAddedThisYear: books added in the current
// calendar year (count + titles), most recently added first, from the
// real book.added date. Same local-year rule (January 1, local midnight,
// via getFullYear()) and "and N more" listing pattern as
// booksAddedThisMonth; a book with no added date cannot be placed in a
// year, so it is not counted — but it is named honestly in a trailing
// note, in the pages-read functions' idiom.
// Node only.
'use strict';
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const assert = require('node:assert/strict');

const source = fs.readFileSync(path.join(__dirname, '../../outputs/ThingsBook/app.js'), 'utf8').replace(/\r\n/g, '\n');
assert(source.includes('window.booksAddedThisYear = booksAddedThisYear;'), 'booksAddedThisYear is exported to window');

const spokenLine = source.split('\n').find(l => l.startsWith('const spokenBy = '));
const pluralLine = source.split('\n').find(l => l.startsWith('const plural = '));
const start = source.indexOf('\nfunction booksAddedThisYear(');
const end = source.indexOf('\nwindow.booksAddedThisYear = booksAddedThisYear;');
assert(start > 0 && end > start, 'booksAddedThisYear is in app.js');
const code = spokenLine + '\n' + pluralLine + '\n' + source.slice(start, end);

const ask = (books, call) => { const context = {books}; vm.createContext(context); vm.runInContext(code, context); return vm.runInContext(call, context); };

// Pinned "now": Jun 15 2026 noon UTC (mid-year in every local timezone, so
// the local year start is Jan 1 2026 and Jan 3 / Mar 10 additions are
// in-year while the Dec 28 2025 addition is not).
const jun15 = Date.UTC(2026, 5, 15, 12, 0, 0);
const jan15Next = Date.UTC(2027, 0, 15, 12, 0, 0);
const library = [
  {title: 'Dune', author: 'Frank Herbert', status: 'finished', added: Date.UTC(2026, 2, 10), lastRead: Date.UTC(2026, 2, 10), progress: {percent: 100}, rating: 5},
  {title: 'Neuromancer', author: 'William Gibson', status: 'reading', added: Date.UTC(2026, 0, 3), lastRead: Date.UTC(2026, 0, 3), progress: {percent: 40}, rating: 5},
  {title: 'The Left Hand of Darkness', author: 'Ursula K. Le Guin', status: 'finished', added: Date.UTC(2026, 2, 12), lastRead: Date.UTC(2026, 2, 12), progress: {percent: 100}, rating: 4},
  {title: 'Fourth This Year', author: 'Someone', status: 'unread', added: Date.UTC(2026, 1, 1, 12, 0, 0), progress: {percent: 0}},
  // No added date: cannot be placed in a year, so it is not counted, but
  // it is named honestly in the trailing note.
  {title: 'Added No Date', author: 'Someone', status: 'unread', progress: {percent: 0}},
  {title: 'Old Addition', author: 'Someone Else', status: 'finished', added: Date.UTC(2025, 11, 28), lastRead: Date.UTC(2025, 11, 28), progress: {percent: 100}, rating: 4},
];

// Count + titles, most recently added first; the Dec 2025 addition and the
// no-added-date book are not counted, and the fourth in-year book folds
// into "and 1 more".
assert.equal(ask(library, `booksAddedThisYear(${jun15})`),
  'You added 4 books this year: The Left Hand of Darkness by Ursula K. Le Guin; Dune by Frank Herbert; Fourth This Year by Someone; and 1 more. 1 book has no added date and was left out.');
assert.equal(ask([{title: 'Only', author: 'A', status: 'unread', added: Date.UTC(2026, 2, 5), progress: {percent: 0}}], `booksAddedThisYear(${jun15})`),
  'You added 1 book this year: Only by A.');
assert.equal(ask([library[4]], `booksAddedThisYear(${jun15})`),
  'You have not added any books this year yet. 1 book has no added date and was left out.');
assert.equal(ask([{title: 'Only', author: 'A', status: 'unread', added: Date.UTC(2026, 2, 5), progress: {percent: 0}},
  {title: 'No Date One', author: 'B', status: 'unread', progress: {percent: 0}},
  {title: 'No Date Two', author: 'C', status: 'unread', progress: {percent: 0}}], `booksAddedThisYear(${jun15})`),
  'You added 1 book this year: Only by A. 2 books have no added date and were left out.');
assert.equal(ask(library, `booksAddedThisYear(${jan15Next})`),
  'You have not added any books this year yet. 1 book has no added date and was left out.');
assert.equal(ask([], `booksAddedThisYear(${jun15})`), 'Your library is empty.');

console.log('library books-added-this-year checks passed.');
