// Tests for window.listFinished and window.booksRatedAtLeast: the finished-books
// list shipped listUnfinished never covered, and books rated at least N stars.
// Node only.
'use strict';
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const assert = require('node:assert/strict');

const source = fs.readFileSync(path.join(__dirname, '../../outputs/ThingsBook/app.js'), 'utf8').replace(/\r\n/g, '\n');
for (const name of ['listFinished', 'booksRatedAtLeast']) assert(source.includes(`window.${name} = ${name};`), `${name} is exported to window`);

const spokenLine = source.split('\n').find(l => l.startsWith('const spokenBy = '));
const pluralLine = source.split('\n').find(l => l.startsWith('const plural = '));
const finStart = source.indexOf('\nfunction listFinished(');
const finEnd = source.indexOf('\nwindow.listFinished = listFinished;');
const ratedStart = source.indexOf('\nfunction booksRatedAtLeast(');
const ratedEnd = source.indexOf('\nwindow.booksRatedAtLeast = booksRatedAtLeast;');
assert(finStart > 0 && finEnd > finStart && ratedStart > 0 && ratedEnd > ratedStart, 'listFinished and booksRatedAtLeast are in app.js');
const code = spokenLine + '\n' + pluralLine + '\n' + source.slice(finStart, finEnd) + source.slice(ratedStart, ratedEnd);

const ask = (books, call) => { const context = {books}; vm.createContext(context); vm.runInContext(code, context); return vm.runInContext(call, context); };

const library = [
  {title: 'Dune', author: 'Frank Herbert', status: 'finished', lastRead: 9, finishedAt: 9, progress: {percent: 100}, rating: 5},
  {title: 'Neuromancer', author: 'William Gibson', status: 'unread', progress: {percent: 0}, rating: 4},
  {title: 'The Left Hand of Darkness', author: 'Ursula K. Le Guin', status: 'finished', lastRead: 5, progress: {percent: 100}, rating: 3},
  {title: 'Finished No Date', author: 'Someone', status: 'finished', progress: {percent: 100}, rating: 5},
  {title: 'Unrated', author: 'Someone Else', status: 'finished', lastRead: 7, progress: {percent: 100}},
];

// listFinished: finished by status or by 100 percent, most recently finished first, at most three named.
assert.equal(ask(library, 'listFinished()'),
  'You have finished 4 books: Dune by Frank Herbert; Unrated by Someone Else; The Left Hand of Darkness by Ursula K. Le Guin; and 1 more.');
assert.equal(ask([{title: 'Only', author: 'A', status: 'reading', progress: {percent: 100}, rating: 2}], 'listFinished()'),
  'You have finished 1 book: Only by A.');
assert.equal(ask([{title: 'Only', author: 'A', status: 'reading', progress: {percent: 10}}], 'listFinished()'),
  'You have not finished any books yet.');
assert.equal(ask([], 'listFinished()'), 'Your library is empty.');

// booksRatedAtLeast: best rated first, unrated books never match, at most three named.
assert.equal(ask(library, 'booksRatedAtLeast(4)'),
  'You have 3 books rated 4 stars or more: Dune by Frank Herbert, 5 stars; Finished No Date by Someone, 5 stars; Neuromancer by William Gibson, 4 stars.');
assert.equal(ask(library, 'booksRatedAtLeast(5)'),
  'You have 2 books rated 5 stars or more: Dune by Frank Herbert, 5 stars; Finished No Date by Someone, 5 stars.');
assert.equal(ask(library, 'booksRatedAtLeast("4")'),
  'You have 3 books rated 4 stars or more: Dune by Frank Herbert, 5 stars; Finished No Date by Someone, 5 stars; Neuromancer by William Gibson, 4 stars.');
assert.equal(ask(library, 'booksRatedAtLeast(2)'),
  'You have 4 books rated 2 stars or more: Dune by Frank Herbert, 5 stars; Finished No Date by Someone, 5 stars; Neuromancer by William Gibson, 4 stars; and 1 more.');
assert.equal(ask(library, 'booksRatedAtLeast(1)'), 'You have 4 books rated 1 stars or more: Dune by Frank Herbert, 5 stars; Finished No Date by Someone, 5 stars; Neuromancer by William Gibson, 4 stars; and 1 more.');
assert.equal(ask([], 'booksRatedAtLeast(4)'), 'Your library is empty.');
assert.equal(ask(library, 'booksRatedAtLeast(0)'), 'Ratings run from 1 to 5 stars. Tell me a minimum rating in that range.');
assert.equal(ask(library, 'booksRatedAtLeast(6)'), 'Ratings run from 1 to 5 stars. Tell me a minimum rating in that range.');
assert.equal(ask(library, 'booksRatedAtLeast("abc")'), 'Ratings run from 1 to 5 stars. Tell me a minimum rating in that range.');

console.log('library finished-and-rated checks passed.');
