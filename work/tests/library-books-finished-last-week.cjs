// Tests for window.booksFinishedLastWeek: books finished in the previous
// local calendar week (Monday–Sunday; count + titles), most recently
// finished first. Node only.
'use strict';
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const assert = require('node:assert/strict');

const source = fs.readFileSync(path.join(__dirname, '../../outputs/ThingsBook/app.js'), 'utf8').replace(/\r\n/g, '\n');
assert(source.includes('window.booksFinishedLastWeek = booksFinishedLastWeek;'), 'booksFinishedLastWeek is exported to window');

const spokenLine = source.split('\n').find(l => l.startsWith('const spokenBy = '));
const pluralLine = source.split('\n').find(l => l.startsWith('const plural = '));
const start = source.indexOf('\nfunction booksFinishedLastWeek(');
const end = source.indexOf('\nwindow.booksFinishedLastWeek = booksFinishedLastWeek;');
assert(start > 0 && end > start, 'booksFinishedLastWeek is in app.js');
const code = spokenLine + '\n' + pluralLine + '\n' + source.slice(start, end);

const ask = (books, call) => { const context = {books}; vm.createContext(context); vm.runInContext(code, context); return vm.runInContext(call, context); };

// Pinned "now" values are noon UTC on a Friday, so the previous local
// Monday–Sunday week is unambiguous in every timezone: Fri Jan 15 2027
// noon UTC makes last week Mon Jan 4 – Sun Jan 10 2027, Fri Jan 22 2027
// noon UTC makes last week Mon Jan 11 – Sun Jan 17 2027. All finish
// datums are noon UTC, never midnight UTC on a boundary day.
const jan15 = Date.UTC(2027, 0, 15, 12, 0, 0);
const jan22 = Date.UTC(2027, 0, 22, 12, 0, 0);
const library = [
  {title: 'Dune', author: 'Frank Herbert', status: 'finished', finishedAt: Date.UTC(2027, 0, 6, 12, 0, 0), lastRead: Date.UTC(2027, 0, 6, 12, 0, 0), progress: {percent: 100}, rating: 5},
  {title: 'Neuromancer', author: 'William Gibson', status: 'unread', progress: {percent: 0}, rating: 4},
  {title: 'The Left Hand of Darkness', author: 'Ursula K. Le Guin', status: 'finished', lastRead: Date.UTC(2027, 0, 5, 12, 0, 0), progress: {percent: 100}, rating: 3},
  {title: 'Fourth Last Week', author: 'Someone', status: 'finished', finishedAt: Date.UTC(2027, 0, 4, 12, 0, 0), lastRead: Date.UTC(2027, 0, 4, 12, 0, 0), progress: {percent: 100}, rating: 4},
  {title: 'Fifth Last Week', author: 'Someone', status: 'finished', finishedAt: Date.UTC(2027, 0, 10, 12, 0, 0), lastRead: Date.UTC(2027, 0, 10, 12, 0, 0), progress: {percent: 100}, rating: 4},
  {title: 'Finished No Date', author: 'Someone', status: 'finished', progress: {percent: 100}, rating: 5},
  {title: 'Old Finish', author: 'Someone Else', status: 'finished', finishedAt: Date.UTC(2027, 0, 3, 12, 0, 0), lastRead: Date.UTC(2027, 0, 3, 12, 0, 0), progress: {percent: 100}, rating: 4},
  {title: 'This Week Finish', author: 'Someone Else', status: 'finished', finishedAt: Date.UTC(2027, 0, 11, 12, 0, 0), lastRead: Date.UTC(2027, 0, 11, 12, 0, 0), progress: {percent: 100}, rating: 4},
];

// Count + titles, most recently finished first; finish date is finishedAt
// when stamped, else lastRead; the Monday-boundary and Sunday-boundary
// finishes are in last week, the Monday of this week and the Sunday before
// are not, the fourth finish folds into "and 1 more", and a finished book
// with neither date cannot be placed in a week.
assert.equal(ask(library, `booksFinishedLastWeek(${jan15})`),
  'You finished 4 books last week: Fifth Last Week by Someone; Dune by Frank Herbert; The Left Hand of Darkness by Ursula K. Le Guin; and 1 more.');
assert.equal(ask(library, `booksFinishedLastWeek(${jan22})`),
  'You finished 1 book last week: This Week Finish by Someone Else.');
assert.equal(ask([{title: 'Only', author: 'A', status: 'reading', progress: {percent: 100}, finishedAt: Date.UTC(2027, 0, 6, 12, 0, 0)}], `booksFinishedLastWeek(${jan15})`),
  'You finished 1 book last week: Only by A.');
assert.equal(ask([library[5]], `booksFinishedLastWeek(${jan15})`),
  'You did not finish any books last week.');
assert.equal(ask([], `booksFinishedLastWeek(${jan15})`), 'Your library is empty.');

console.log('library books-finished-last-week checks passed.');
