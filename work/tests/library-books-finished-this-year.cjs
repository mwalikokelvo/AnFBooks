// Tests for window.booksFinishedThisYear: books finished in the current
// calendar year (count + titles), most recently finished first.
// Node only.
'use strict';
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const assert = require('node:assert/strict');

const source = fs.readFileSync(path.join(__dirname, '../../outputs/ThingsBook/app.js'), 'utf8').replace(/\r\n/g, '\n');
assert(source.includes('window.booksFinishedThisYear = booksFinishedThisYear;'), 'booksFinishedThisYear is exported to window');

const spokenLine = source.split('\n').find(l => l.startsWith('const spokenBy = '));
const pluralLine = source.split('\n').find(l => l.startsWith('const plural = '));
const start = source.indexOf('\nfunction booksFinishedThisYear(');
const end = source.indexOf('\nwindow.booksFinishedThisYear = booksFinishedThisYear;');
assert(start > 0 && end > start, 'booksFinishedThisYear is in app.js');
const code = spokenLine + '\n' + pluralLine + '\n' + source.slice(start, end);

const ask = (books, call) => { const context = {books}; vm.createContext(context); vm.runInContext(code, context); return vm.runInContext(call, context); };

// Pinned "now": Jun 15 2026 noon UTC (mid-year in every local timezone, so
// the local year start is Jan 1 2026 and Jan 3 / Mar 10 finishes are
// in-year while the Dec 28 2025 finish is not).
const jun15 = Date.UTC(2026, 5, 15, 12, 0, 0);
const jan15Next = Date.UTC(2027, 0, 15, 12, 0, 0);
const library = [
  {title: 'Dune', author: 'Frank Herbert', status: 'finished', finishedAt: Date.UTC(2026, 2, 10), lastRead: Date.UTC(2026, 2, 10), progress: {percent: 100}, rating: 5},
  {title: 'Neuromancer', author: 'William Gibson', status: 'unread', progress: {percent: 0}, rating: 4},
  {title: 'The Left Hand of Darkness', author: 'Ursula K. Le Guin', status: 'finished', lastRead: Date.UTC(2026, 0, 3), progress: {percent: 100}, rating: 3},
  {title: 'Finished No Date', author: 'Someone', status: 'finished', progress: {percent: 100}, rating: 5},
  {title: 'Old Finish', author: 'Someone Else', status: 'finished', finishedAt: Date.UTC(2025, 11, 28), lastRead: Date.UTC(2025, 11, 28), progress: {percent: 100}, rating: 4},
];

// Count + titles, most recently finished first; finish date is finishedAt
// when stamped, else lastRead; a finished book with neither date cannot be
// placed in a year, so it is not counted.
assert.equal(ask(library, `booksFinishedThisYear(${jun15})`),
  'You finished 2 books this year: Dune by Frank Herbert; The Left Hand of Darkness by Ursula K. Le Guin.');
assert.equal(ask([{title: 'Only', author: 'A', status: 'reading', progress: {percent: 100}, finishedAt: Date.UTC(2026, 4, 5)}], `booksFinishedThisYear(${jun15})`),
  'You finished 1 book this year: Only by A.');
assert.equal(ask(library, `booksFinishedThisYear(${jan15Next})`),
  'You have not finished any books this year yet.');
assert.equal(ask([], `booksFinishedThisYear(${jun15})`), 'Your library is empty.');

console.log('library books-finished-this-year checks passed.');
