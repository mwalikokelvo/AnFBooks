// Tests for window.booksFinishedLastYear: books finished in the previous
// calendar year (count + titles), most recently finished first.
// Node only.
'use strict';
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const assert = require('node:assert/strict');

const source = fs.readFileSync(path.join(__dirname, '../../outputs/ThingsBook/app.js'), 'utf8').replace(/\r\n/g, '\n');
assert(source.includes('window.booksFinishedLastYear = booksFinishedLastYear;'), 'booksFinishedLastYear is exported to window');

const spokenLine = source.split('\n').find(l => l.startsWith('const spokenBy = '));
const pluralLine = source.split('\n').find(l => l.startsWith('const plural = '));
const start = source.indexOf('\nfunction booksFinishedLastYear(');
const end = source.indexOf('\nwindow.booksFinishedLastYear = booksFinishedLastYear;');
assert(start > 0 && end > start, 'booksFinishedLastYear is in app.js');
const code = spokenLine + '\n' + pluralLine + '\n' + source.slice(start, end);

const ask = (books, call) => { const context = {books}; vm.createContext(context); vm.runInContext(code, context); return vm.runInContext(call, context); };

// Pinned "now": Jan 15 2027 noon UTC (mid-January in every local timezone,
// so last year is the whole of 2026: Jan 1 2026 up to, not including,
// Jan 1 2027 — the January case, where last year is simply the year
// before this one).
const jan15 = Date.UTC(2027, 0, 15, 12, 0, 0);
const library = [
  {title: 'Dune', author: 'Frank Herbert', status: 'finished', finishedAt: Date.UTC(2026, 2, 10), lastRead: Date.UTC(2026, 2, 10), progress: {percent: 100}, rating: 5},
  {title: 'Neuromancer', author: 'William Gibson', status: 'unread', progress: {percent: 0}, rating: 4},
  {title: 'The Left Hand of Darkness', author: 'Ursula K. Le Guin', status: 'finished', lastRead: Date.UTC(2026, 0, 3), progress: {percent: 100}, rating: 3},
  {title: 'Foundation', author: 'Isaac Asimov', status: 'finished', finishedAt: Date.UTC(2026, 5, 20), lastRead: Date.UTC(2026, 5, 20), progress: {percent: 100}, rating: 4},
  {title: 'Rendezvous with Rama', author: 'Arthur C. Clarke', status: 'finished', finishedAt: Date.UTC(2026, 8, 14), lastRead: Date.UTC(2026, 8, 14), progress: {percent: 100}, rating: 5},
  {title: 'Finished No Date', author: 'Someone', status: 'finished', progress: {percent: 100}, rating: 5},
  {title: 'Old Finish', author: 'Someone Else', status: 'finished', finishedAt: Date.UTC(2025, 11, 28), lastRead: Date.UTC(2025, 11, 28), progress: {percent: 100}, rating: 4},
  {title: 'This Year Finish', author: 'Someone Else', status: 'finished', finishedAt: Date.UTC(2027, 0, 5), lastRead: Date.UTC(2027, 0, 5), progress: {percent: 100}, rating: 4},
];

// Count + titles, most recently finished first, up to three with "and N
// more"; finish date is finishedAt when stamped, else lastRead; a finished
// book with neither date cannot be placed in a year, so it is not counted;
// finishes from the year before last and from this year are excluded.
assert.equal(ask(library, `booksFinishedLastYear(${jan15})`),
  'You finished 4 books last year: Rendezvous with Rama by Arthur C. Clarke; Foundation by Isaac Asimov; Dune by Frank Herbert; and 1 more.');
assert.equal(ask([{title: 'Only', author: 'A', status: 'reading', progress: {percent: 100}, finishedAt: Date.UTC(2026, 4, 5)}], `booksFinishedLastYear(${jan15})`),
  'You finished 1 book last year: Only by A.');
assert.equal(ask([{title: 'This Year Only', author: 'A', status: 'finished', finishedAt: Date.UTC(2027, 0, 5), progress: {percent: 100}}], `booksFinishedLastYear(${jan15})`),
  'You did not finish any books last year.');
assert.equal(ask([], `booksFinishedLastYear(${jan15})`), 'Your library is empty.');

console.log('library books-finished-last-year checks passed.');
