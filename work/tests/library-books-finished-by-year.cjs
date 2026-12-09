// Tests for window.booksFinishedByYear: the yearly spread of finishes
// across the whole library (count per year, in calendar order, plus the
// total, the best year when finishes span more than one year, and an
// honest note for finished books with no finish date, which cannot be
// placed in a year). Node only.
'use strict';
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const assert = require('node:assert/strict');

const source = fs.readFileSync(path.join(__dirname, '../../outputs/ThingsBook/app.js'), 'utf8').replace(/\r\n/g, '\n');
assert(source.includes('window.booksFinishedByYear = booksFinishedByYear;'), 'booksFinishedByYear is exported to window');

const spokenLine = source.split('\n').find(l => l.startsWith('const spokenBy = '));
const pluralLine = source.split('\n').find(l => l.startsWith('const plural = '));
const start = source.indexOf('\nfunction booksFinishedByYear(');
const end = source.indexOf('\nwindow.booksFinishedByYear = booksFinishedByYear;');
assert(start > 0 && end > start, 'booksFinishedByYear is in app.js');
const code = spokenLine + '\n' + pluralLine + '\n' + source.slice(start, end);

const ask = (books, call) => { const context = {books}; vm.createContext(context); vm.runInContext(code, context); return vm.runInContext(call, context); };

// Finish dates are mid-year noon UTC, so they land in the same local
// calendar year in every timezone.
const library = [
  {title: 'Dune', author: 'Frank Herbert', status: 'finished', finishedAt: Date.UTC(2026, 2, 10), lastRead: Date.UTC(2026, 2, 10), progress: {percent: 100}, rating: 5},
  {title: 'Neuromancer', author: 'William Gibson', status: 'unread', progress: {percent: 0}, rating: 4},
  {title: 'The Left Hand of Darkness', author: 'Ursula K. Le Guin', status: 'finished', lastRead: Date.UTC(2026, 0, 3), progress: {percent: 100}, rating: 3},
  {title: 'Foundation', author: 'Isaac Asimov', status: 'finished', finishedAt: Date.UTC(2026, 2, 20), lastRead: Date.UTC(2026, 2, 20), progress: {percent: 100}, rating: 4},
  {title: 'Rendezvous with Rama', author: 'Arthur C. Clarke', status: 'finished', finishedAt: Date.UTC(2026, 8, 14), lastRead: Date.UTC(2026, 8, 14), progress: {percent: 100}, rating: 5},
  {title: 'Finished No Date', author: 'Someone', status: 'finished', progress: {percent: 100}, rating: 5},
  {title: 'Old Finish', author: 'Someone Else', status: 'finished', finishedAt: Date.UTC(2025, 5, 28), lastRead: Date.UTC(2025, 5, 28), progress: {percent: 100}, rating: 4},
  {title: 'This Year Finish', author: 'Someone Else', status: 'finished', finishedAt: Date.UTC(2027, 5, 5), lastRead: Date.UTC(2027, 5, 5), progress: {percent: 100}, rating: 4},
  {title: 'Still Reading', author: 'Someone Else', status: 'reading', lastRead: Date.UTC(2026, 2, 12), progress: {percent: 50}, rating: 4},
];

// Years in calendar order with counts; best year named when finishes
// span more than one year; finish date is finishedAt when stamped, else
// lastRead; a finished book with neither date is not counted in the
// breakdown but is named honestly, so the total and the breakdown never
// silently disagree; unfinished books with a lastRead are excluded.
assert.equal(ask(library, 'booksFinishedByYear()'),
  'You finished 6 books: 2025 1, 2026 4, 2027 1. Your best year was 2026 with 4 books. 1 finished book has no finish date, so it is not counted here.');

// A single year means no best-year clause; a finish dated by lastRead
// only still counts; a book finished by reaching 100 percent counts too.
assert.equal(ask([{title: 'Only', author: 'A', status: 'finished', lastRead: Date.UTC(2024, 4, 5), progress: {percent: 100}}], 'booksFinishedByYear()'),
  'You finished 1 book: 2024 1.');
assert.equal(ask([{title: 'Percent Done', author: 'A', status: 'reading', finishedAt: Date.UTC(2026, 5, 1), lastRead: Date.UTC(2026, 5, 1), progress: {percent: 100}}], 'booksFinishedByYear()'),
  'You finished 1 book: 2026 1.');

// A tie for best year goes to the earliest year.
assert.equal(ask([
  {title: 'A', author: 'A', status: 'finished', finishedAt: Date.UTC(2025, 5, 1), progress: {percent: 100}},
  {title: 'B', author: 'A', status: 'finished', finishedAt: Date.UTC(2026, 5, 1), progress: {percent: 100}},
], 'booksFinishedByYear()'),
  'You finished 2 books: 2025 1, 2026 1. Your best year was 2025 with 1 book.');

// Several undated finished books get the plural honest note.
assert.equal(ask([
  {title: 'A', author: 'A', status: 'finished', finishedAt: Date.UTC(2026, 5, 1), progress: {percent: 100}},
  {title: 'B', author: 'A', status: 'finished', progress: {percent: 100}},
  {title: 'C', author: 'A', status: 'finished', progress: {percent: 100}},
], 'booksFinishedByYear()'),
  'You finished 1 book: 2026 1. 2 finished books have no finish date, so they are not counted here.');

// Only undated finished books, only unfinished books, and an empty
// library each get their honest answer.
assert.equal(ask([{title: 'No Date', author: 'A', status: 'finished', progress: {percent: 100}}], 'booksFinishedByYear()'),
  'You have finished 1 book, but it has no finish date, so I can\'t break it down by year.');
assert.equal(ask([
  {title: 'No Date A', author: 'A', status: 'finished', progress: {percent: 100}},
  {title: 'No Date B', author: 'A', status: 'finished', progress: {percent: 100}},
], 'booksFinishedByYear()'),
  'You have finished 2 books, but they have no finish date, so I can\'t break them down by year.');
assert.equal(ask([{title: 'Still Reading', author: 'A', status: 'reading', lastRead: Date.UTC(2026, 2, 12), progress: {percent: 50}}], 'booksFinishedByYear()'),
  'You have not finished any books yet.');
assert.equal(ask([], 'booksFinishedByYear()'), 'Your library is empty.');

console.log('library books-finished-by-year checks passed.');
