// Tests for window.booksFinishedThisWeek: books finished in the current
// local calendar week (Monday–Sunday; count + titles), most recently
// finished first. Same mondayOf() week math as booksFinishedLastWeek and
// the same finish-date proxy as booksFinishedThisMonth (finishedAt when
// stamped, else lastRead). Node only.
'use strict';
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const assert = require('node:assert/strict');

const source = fs.readFileSync(path.join(__dirname, '../../outputs/ThingsBook/app.js'), 'utf8').replace(/\r\n/g, '\n');
assert(source.includes('window.booksFinishedThisWeek = booksFinishedThisWeek;'), 'booksFinishedThisWeek is exported to window');

const spokenLine = source.split('\n').find(l => l.startsWith('const spokenBy = '));
const pluralLine = source.split('\n').find(l => l.startsWith('const plural = '));
const start = source.indexOf('\nfunction booksFinishedThisWeek(');
const end = source.indexOf('\nwindow.booksFinishedThisWeek = booksFinishedThisWeek;');
assert(start > 0 && end > start, 'booksFinishedThisWeek is in app.js');
const code = spokenLine + '\n' + pluralLine + '\n' + source.slice(start, end);

const ask = (books, call) => { const context = {books}; vm.createContext(context); vm.runInContext(code, context); return vm.runInContext(call, context); };

// Pinned "now" values are noon UTC on a Friday, so the current local
// Monday–Sunday week is unambiguous in every timezone: Fri Jan 15 2027
// noon UTC makes this week Mon Jan 11 – Sun Jan 17 2027, Fri Jan 22 2027
// noon UTC makes this week Mon Jan 18 – Sun Jan 24 2027. All finish
// datums are noon UTC, never midnight UTC on a boundary day.
const jan15 = Date.UTC(2027, 0, 15, 12, 0, 0);
const jan22 = Date.UTC(2027, 0, 22, 12, 0, 0);
const library = [
  {title: 'Dune', author: 'Frank Herbert', status: 'finished', finishedAt: Date.UTC(2027, 0, 13, 12, 0, 0), lastRead: Date.UTC(2027, 0, 13, 12, 0, 0), progress: {percent: 100}, rating: 5},
  {title: 'Neuromancer', author: 'William Gibson', status: 'unread', progress: {percent: 0}, rating: 4},
  {title: 'The Left Hand of Darkness', author: 'Ursula K. Le Guin', status: 'finished', lastRead: Date.UTC(2027, 0, 15, 12, 0, 0), progress: {percent: 100}, rating: 3},
  {title: 'Fourth This Week', author: 'Someone', status: 'finished', finishedAt: Date.UTC(2027, 0, 11, 12, 0, 0), lastRead: Date.UTC(2027, 0, 11, 12, 0, 0), progress: {percent: 100}, rating: 4},
  {title: 'Fifth This Week', author: 'Someone', status: 'finished', finishedAt: Date.UTC(2027, 0, 17, 12, 0, 0), lastRead: Date.UTC(2027, 0, 17, 12, 0, 0), progress: {percent: 100}, rating: 4},
  {title: 'Finished No Date', author: 'Someone', status: 'finished', progress: {percent: 100}, rating: 5},
  {title: 'Old Finish', author: 'Someone Else', status: 'finished', finishedAt: Date.UTC(2027, 0, 10, 12, 0, 0), lastRead: Date.UTC(2027, 0, 10, 12, 0, 0), progress: {percent: 100}, rating: 4},
  {title: 'Next Week Finish', author: 'Someone Else', status: 'finished', finishedAt: Date.UTC(2027, 0, 18, 12, 0, 0), lastRead: Date.UTC(2027, 0, 18, 12, 0, 0), progress: {percent: 100}, rating: 4},
];

// Count + titles, most recently finished first; finish date is finishedAt
// when stamped, else lastRead; the Monday-boundary and Sunday-boundary
// finishes are in this week, the Sunday before and the Monday after are
// not, the fourth finish folds into "and 1 more", and a
// finished book with neither date cannot be placed in a week.
assert.equal(ask(library, `booksFinishedThisWeek(${jan15})`),
  'You finished 4 books this week: Fifth This Week by Someone; The Left Hand of Darkness by Ursula K. Le Guin; Dune by Frank Herbert; and 1 more.');
assert.equal(ask(library, `booksFinishedThisWeek(${jan22})`),
  'You finished 1 book this week: Next Week Finish by Someone Else.');
assert.equal(ask([{title: 'Only', author: 'A', status: 'reading', progress: {percent: 100}, finishedAt: Date.UTC(2027, 0, 13, 12, 0, 0)}], `booksFinishedThisWeek(${jan15})`),
  'You finished 1 book this week: Only by A.');
assert.equal(ask([library[5]], `booksFinishedThisWeek(${jan15})`),
  'You have not finished any books this week yet.');
assert.equal(ask([], `booksFinishedThisWeek(${jan15})`), 'Your library is empty.');

console.log('library books-finished-this-week checks passed.');
