// Tests for window.booksAddedLastYear: books added in the previous
// local calendar year (count + titles), most recently added first, from
// the real book.added date. Same local-year window rule (January 1 of
// last year up to, not including, January 1 of this year, via the
// setFullYear arithmetic booksFinishedLastYear uses) and "and N more"
// listing pattern as booksAddedThisYear; a book with no added date
// cannot be placed in a year, so it is not counted — but it is named
// honestly in a trailing note, in the pages-read functions' idiom.
// Node only.
'use strict';
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const assert = require('node:assert/strict');

const source = fs.readFileSync(path.join(__dirname, '../../outputs/ThingsBook/app.js'), 'utf8').replace(/\r\n/g, '\n');
assert(source.includes('window.booksAddedLastYear = booksAddedLastYear;'), 'booksAddedLastYear is exported to window');

const spokenLine = source.split('\n').find(l => l.startsWith('const spokenBy = '));
const pluralLine = source.split('\n').find(l => l.startsWith('const plural = '));
const start = source.indexOf('\nfunction booksAddedLastYear(');
const end = source.indexOf('\nwindow.booksAddedLastYear = booksAddedLastYear;');
assert(start > 0 && end > start, 'booksAddedLastYear is in app.js');
const code = spokenLine + '\n' + pluralLine + '\n' + source.slice(start, end);

const ask = (books, call) => { const context = {books}; vm.createContext(context); vm.runInContext(code, context); return vm.runInContext(call, context); };

// Pinned "now": Jun 15 2026 noon UTC (mid-year in every local timezone, so
// last year is 2025: Jan 3 / Feb 1 / Mar 10 / Mar 12 additions are in it,
// while the Dec 28 2024 addition is before it and the Mar 5 2026 addition
// is after it).
const jun15 = Date.UTC(2026, 5, 15, 12, 0, 0);
const jan15Next = Date.UTC(2027, 0, 15, 12, 0, 0);
const library = [
  {title: 'Dune', author: 'Frank Herbert', status: 'finished', added: Date.UTC(2025, 2, 10), lastRead: Date.UTC(2025, 2, 10), progress: {percent: 100}, rating: 5},
  {title: 'Neuromancer', author: 'William Gibson', status: 'reading', added: Date.UTC(2025, 0, 3), lastRead: Date.UTC(2025, 0, 3), progress: {percent: 40}, rating: 5},
  {title: 'The Left Hand of Darkness', author: 'Ursula K. Le Guin', status: 'finished', added: Date.UTC(2025, 2, 12), lastRead: Date.UTC(2025, 2, 12), progress: {percent: 100}, rating: 4},
  {title: 'Fourth Last Year', author: 'Someone', status: 'unread', added: Date.UTC(2025, 1, 1, 12, 0, 0), progress: {percent: 0}},
  // No added date: cannot be placed in a year, so it is not counted, but
  // it is named honestly in the trailing note.
  {title: 'Added No Date', author: 'Someone', status: 'unread', progress: {percent: 0}},
  {title: 'Old Addition', author: 'Someone Else', status: 'finished', added: Date.UTC(2024, 11, 28), lastRead: Date.UTC(2024, 11, 28), progress: {percent: 100}, rating: 4},
  {title: 'This Year Addition', author: 'Someone Else', status: 'unread', added: Date.UTC(2026, 2, 5), progress: {percent: 0}},
];

// Count + titles, most recently added first; the Dec 2024 addition, the
// Mar 2026 addition and the no-added-date book are not counted, and the
// fourth last-year book folds into "and 1 more".
assert.equal(ask(library, `booksAddedLastYear(${jun15})`),
  'You added 4 books last year: The Left Hand of Darkness by Ursula K. Le Guin; Dune by Frank Herbert; Fourth Last Year by Someone; and 1 more. 1 book has no added date and was left out.');
assert.equal(ask([{title: 'Only', author: 'A', status: 'unread', added: Date.UTC(2025, 2, 5), progress: {percent: 0}}], `booksAddedLastYear(${jun15})`),
  'You added 1 book last year: Only by A.');
assert.equal(ask([library[4]], `booksAddedLastYear(${jun15})`),
  'You did not add any books last year. 1 book has no added date and was left out.');
assert.equal(ask([{title: 'Only', author: 'A', status: 'unread', added: Date.UTC(2025, 2, 5), progress: {percent: 0}},
  {title: 'No Date One', author: 'B', status: 'unread', progress: {percent: 0}},
  {title: 'No Date Two', author: 'C', status: 'unread', progress: {percent: 0}}], `booksAddedLastYear(${jun15})`),
  'You added 1 book last year: Only by A. 2 books have no added date and were left out.');
// Next January, last year is 2026: only the Mar 2026 addition counts.
assert.equal(ask(library, `booksAddedLastYear(${jan15Next})`),
  'You added 1 book last year: This Year Addition by Someone Else. 1 book has no added date and was left out.');
assert.equal(ask([], `booksAddedLastYear(${jun15})`), 'Your library is empty.');

console.log('library books-added-last-year checks passed.');
