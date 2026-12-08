// Tests for window.booksFinishedLastMonth: books finished in the previous
// local calendar month (count + titles), most recently finished first.
// Node only.
'use strict';
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const assert = require('node:assert/strict');

const source = fs.readFileSync(path.join(__dirname, '../../outputs/ThingsBook/app.js'), 'utf8').replace(/\r\n/g, '\n');
assert(source.includes('window.booksFinishedLastMonth = booksFinishedLastMonth;'), 'booksFinishedLastMonth is exported to window');

const spokenLine = source.split('\n').find(l => l.startsWith('const spokenBy = '));
const pluralLine = source.split('\n').find(l => l.startsWith('const plural = '));
const start = source.indexOf('\nfunction booksFinishedLastMonth(');
const end = source.indexOf('\nwindow.booksFinishedLastMonth = booksFinishedLastMonth;');
assert(start > 0 && end > start, 'booksFinishedLastMonth is in app.js');
const code = spokenLine + '\n' + pluralLine + '\n' + source.slice(start, end);

const ask = (books, call) => { const context = {books}; vm.createContext(context); vm.runInContext(code, context); return vm.runInContext(call, context); };

// Pinned "now" values are noon UTC mid-month, so the local month
// boundaries are unambiguous in every timezone: Jan 15 2027 noon UTC
// makes last month December 2026 (the year-boundary case), Feb 15 2027
// noon UTC makes last month January 2027. All finish datums are mid-month
// or noon UTC, never midnight UTC on the 1st.
const jan15 = Date.UTC(2027, 0, 15, 12, 0, 0);
const feb15 = Date.UTC(2027, 1, 15, 12, 0, 0);
const library = [
  {title: 'Dune', author: 'Frank Herbert', status: 'finished', finishedAt: Date.UTC(2026, 11, 10, 12, 0, 0), lastRead: Date.UTC(2026, 11, 10, 12, 0, 0), progress: {percent: 100}, rating: 5},
  {title: 'Neuromancer', author: 'William Gibson', status: 'unread', progress: {percent: 0}, rating: 4},
  {title: 'The Left Hand of Darkness', author: 'Ursula K. Le Guin', status: 'finished', lastRead: Date.UTC(2026, 11, 3, 12, 0, 0), progress: {percent: 100}, rating: 3},
  {title: 'Fourth Last Month', author: 'Someone', status: 'finished', finishedAt: Date.UTC(2026, 11, 1, 12, 0, 0), lastRead: Date.UTC(2026, 11, 1, 12, 0, 0), progress: {percent: 100}, rating: 4},
  {title: 'Fifth Last Month', author: 'Someone', status: 'finished', finishedAt: Date.UTC(2026, 11, 20, 12, 0, 0), lastRead: Date.UTC(2026, 11, 20, 12, 0, 0), progress: {percent: 100}, rating: 4},
  {title: 'Finished No Date', author: 'Someone', status: 'finished', progress: {percent: 100}, rating: 5},
  {title: 'Old Finish', author: 'Someone Else', status: 'finished', finishedAt: Date.UTC(2026, 10, 28, 12, 0, 0), lastRead: Date.UTC(2026, 10, 28, 12, 0, 0), progress: {percent: 100}, rating: 4},
  {title: 'This Month Finish', author: 'Someone Else', status: 'finished', finishedAt: Date.UTC(2027, 0, 5, 12, 0, 0), lastRead: Date.UTC(2027, 0, 5, 12, 0, 0), progress: {percent: 100}, rating: 4},
];

// Count + titles, most recently finished first; finish date is finishedAt
// when stamped, else lastRead; the January finish and the November finish
// are not last month, the fourth December finish folds into "and 1 more",
// and a finished book with neither date cannot be placed in a month.
assert.equal(ask(library, `booksFinishedLastMonth(${jan15})`),
  'You finished 4 books last month: Fifth Last Month by Someone; Dune by Frank Herbert; The Left Hand of Darkness by Ursula K. Le Guin; and 1 more.');
assert.equal(ask(library, `booksFinishedLastMonth(${feb15})`),
  'You finished 1 book last month: This Month Finish by Someone Else.');
assert.equal(ask([{title: 'Only', author: 'A', status: 'reading', progress: {percent: 100}, finishedAt: Date.UTC(2026, 11, 5, 12, 0, 0)}], `booksFinishedLastMonth(${jan15})`),
  'You finished 1 book last month: Only by A.');
assert.equal(ask([library[5]], `booksFinishedLastMonth(${jan15})`),
  'You did not finish any books last month.');
assert.equal(ask([], `booksFinishedLastMonth(${jan15})`), 'Your library is empty.');

console.log('library books-finished-last-month checks passed.');
