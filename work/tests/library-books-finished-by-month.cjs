// Tests for window.booksFinishedByMonth: the monthly spread of finishes
// for one calendar year (count per month, in calendar order, plus the
// year's total and the best month when finishes span more than one month).
// Node only.
'use strict';
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const assert = require('node:assert/strict');

const source = fs.readFileSync(path.join(__dirname, '../../outputs/ThingsBook/app.js'), 'utf8').replace(/\r\n/g, '\n');
assert(source.includes('window.booksFinishedByMonth = booksFinishedByMonth;'), 'booksFinishedByMonth is exported to window');

const spokenLine = source.split('\n').find(l => l.startsWith('const spokenBy = '));
const pluralLine = source.split('\n').find(l => l.startsWith('const plural = '));
const start = source.indexOf('\nfunction booksFinishedByMonth(');
const end = source.indexOf('\nwindow.booksFinishedByMonth = booksFinishedByMonth;');
assert(start > 0 && end > start, 'booksFinishedByMonth is in app.js');
const code = spokenLine + '\n' + pluralLine + '\n' + source.slice(start, end);

const ask = (books, call) => { const context = {books}; vm.createContext(context); vm.runInContext(code, context); return vm.runInContext(call, context); };

// Pinned "now": Jan 15 2027 noon UTC (mid-January in every local timezone,
// so the default year is 2027). Finish dates are mid-month noon UTC, so
// they land in the same local month in every timezone.
const jan15 = Date.UTC(2027, 0, 15, 12, 0, 0);
const library = [
  {title: 'Dune', author: 'Frank Herbert', status: 'finished', finishedAt: Date.UTC(2026, 2, 10), lastRead: Date.UTC(2026, 2, 10), progress: {percent: 100}, rating: 5},
  {title: 'Neuromancer', author: 'William Gibson', status: 'unread', progress: {percent: 0}, rating: 4},
  {title: 'The Left Hand of Darkness', author: 'Ursula K. Le Guin', status: 'finished', lastRead: Date.UTC(2026, 0, 3), progress: {percent: 100}, rating: 3},
  {title: 'Foundation', author: 'Isaac Asimov', status: 'finished', finishedAt: Date.UTC(2026, 2, 20), lastRead: Date.UTC(2026, 2, 20), progress: {percent: 100}, rating: 4},
  {title: 'Rendezvous with Rama', author: 'Arthur C. Clarke', status: 'finished', finishedAt: Date.UTC(2026, 8, 14), lastRead: Date.UTC(2026, 8, 14), progress: {percent: 100}, rating: 5},
  {title: 'Finished No Date', author: 'Someone', status: 'finished', progress: {percent: 100}, rating: 5},
  {title: 'Old Finish', author: 'Someone Else', status: 'finished', finishedAt: Date.UTC(2025, 11, 28), lastRead: Date.UTC(2025, 11, 28), progress: {percent: 100}, rating: 4},
  {title: 'This Year Finish', author: 'Someone Else', status: 'finished', finishedAt: Date.UTC(2027, 0, 5), lastRead: Date.UTC(2027, 0, 5), progress: {percent: 100}, rating: 4},
  {title: 'Still Reading', author: 'Someone Else', status: 'reading', lastRead: Date.UTC(2026, 2, 12), progress: {percent: 50}, rating: 4},
];

// Months in calendar order with counts; best month named when finishes
// span more than one month; finish date is finishedAt when stamped, else
// lastRead; a finished book with neither date cannot be placed in a month,
// so it is not counted; finishes from other years and unfinished books
// with a lastRead in the year are excluded.
assert.equal(ask(library, 'booksFinishedByMonth(2026)'),
  'In 2026 you finished 4 books: January 1, March 2, September 1. Your best month was March with 2 books.');

// Default year is the current local year; a single month means no
// best-month clause.
assert.equal(ask(library, `booksFinishedByMonth(undefined, ${jan15})`),
  'In 2027 you finished 1 book: January 1.');

// A year with no finishes says so; a finished book dated by lastRead
// only still counts.
assert.equal(ask(library, 'booksFinishedByMonth(2025)'),
  'In 2025 you finished 1 book: December 1.');
assert.equal(ask([{title: 'Only', author: 'A', status: 'finished', lastRead: Date.UTC(2024, 4, 5), progress: {percent: 100}}], 'booksFinishedByMonth(2024)'),
  'In 2024 you finished 1 book: May 1.');

// A year with finishes in no month at all, an invalid year, and an empty
// library each get their honest answer.
assert.equal(ask(library, 'booksFinishedByMonth(2023)'),
  'You did not finish any books in 2023.');
assert.equal(ask(library, 'booksFinishedByMonth("next")'),
  'Tell me a year between 1900 and 2100.');
assert.equal(ask([], 'booksFinishedByMonth(2026)'), 'Your library is empty.');

console.log('library books-finished-by-month checks passed.');
