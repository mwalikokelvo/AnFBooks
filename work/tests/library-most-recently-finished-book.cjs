// Tests for window.mostRecentlyFinishedBook: the single most recently
// finished book and its finish date (finishedAt when stamped, else
// lastRead), with honest answers when nothing is finished or no finish
// date is recorded. Node only.
'use strict';
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const assert = require('node:assert/strict');

const source = fs.readFileSync(path.join(__dirname, '../../outputs/ThingsBook/app.js'), 'utf8').replace(/\r\n/g, '\n');
assert(source.includes('window.mostRecentlyFinishedBook = mostRecentlyFinishedBook;'), 'mostRecentlyFinishedBook is exported to window');

const spokenLine = source.split('\n').find(l => l.startsWith('const spokenBy = '));
const pluralLine = source.split('\n').find(l => l.startsWith('const plural = '));
const start = source.indexOf('\nfunction mostRecentlyFinishedBook(');
const end = source.indexOf('\nwindow.mostRecentlyFinishedBook = mostRecentlyFinishedBook;');
assert(start > 0 && end > start, 'mostRecentlyFinishedBook is in app.js');
const code = spokenLine + '\n' + pluralLine + '\n' + source.slice(start, end);

const ask = books => { const context = {books}; vm.createContext(context); vm.runInContext(code, context); return vm.runInContext('mostRecentlyFinishedBook()', context); };

// All datums are noon UTC, never midnight UTC on a boundary day, so the
// spoken finish date is the same calendar day in every timezone.
const library = [
  {title: 'Dune', author: 'Frank Herbert', status: 'finished', finishedAt: Date.UTC(2027, 0, 6, 12, 0, 0), lastRead: Date.UTC(2027, 0, 6, 12, 0, 0), progress: {percent: 100}},
  {title: 'Neuromancer', author: 'William Gibson', status: 'unread', progress: {percent: 0}},
  {title: 'The Left Hand of Darkness', author: 'Ursula K. Le Guin', status: 'finished', lastRead: Date.UTC(2027, 0, 10, 12, 0, 0), progress: {percent: 100}},
  {title: 'Old Finish', author: 'Someone Else', status: 'finished', finishedAt: Date.UTC(2026, 11, 20, 12, 0, 0), lastRead: Date.UTC(2026, 11, 20, 12, 0, 0), progress: {percent: 100}},
  {title: 'Finished No Date', author: 'Someone', status: 'finished', progress: {percent: 100}},
];

// Most recent by finish date; the finish date is finishedAt when stamped,
// else lastRead; the undated finished book is never the answer.
assert.equal(ask(library),
  'Your most recently finished book is The Left Hand of Darkness by Ursula K. Le Guin, finished on January 10, 2027.');
assert.equal(ask(library.slice(0, 1)),
  'Your most recently finished book is Dune by Frank Herbert, finished on January 6, 2027.');
// A book with status "reading" but 100 percent progress counts as finished.
assert.equal(ask([{title: 'Only', author: 'A', status: 'reading', progress: {percent: 100}, finishedAt: Date.UTC(2027, 0, 3, 12, 0, 0)}]),
  'Your most recently finished book is Only by A, finished on January 3, 2027.');
// A tie on the finish date still names one finished book (either is true).
assert.equal(ask([
  {title: 'First', author: 'A', status: 'finished', finishedAt: Date.UTC(2027, 0, 6, 12, 0, 0), progress: {percent: 100}},
  {title: 'Second', author: 'B', status: 'finished', finishedAt: Date.UTC(2027, 0, 6, 12, 0, 0), progress: {percent: 100}},
]).startsWith('Your most recently finished book is '), true);
// Finished books exist but none has a date: say so instead of guessing.
assert.equal(ask([library[4]]),
  'You have finished books, but none of them has a finish date recorded, so I cannot tell which was most recent.');
assert.equal(ask([library[1]]), 'You have not finished any books yet.');
assert.equal(ask([]), 'Your library is empty.');

console.log('library most-recently-finished-book checks passed.');
