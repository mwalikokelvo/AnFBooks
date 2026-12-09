// Tests for window.booksFinishedByAuthor: how many of one named author's
// books are finished, with the finished titles and what is still open.
// Node only.
'use strict';
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const assert = require('node:assert/strict');

const source = fs.readFileSync(path.join(__dirname, '../../outputs/ThingsBook/app.js'), 'utf8').replace(/\r\n/g, '\n');
assert(source.includes('window.booksFinishedByAuthor = booksFinishedByAuthor;'), 'booksFinishedByAuthor is exported to window');

const pluralLine = source.split('\n').find(l => l.startsWith('const plural = '));
const start = source.indexOf('\nfunction booksFinishedByAuthor(');
const end = source.indexOf('\nwindow.booksFinishedByAuthor = booksFinishedByAuthor;');
assert(start > 0 && end > start, 'booksFinishedByAuthor is in app.js');
const code = pluralLine + '\n' + source.slice(start, end);

const ask = (books, call) => { const context = {books}; vm.createContext(context); vm.runInContext(code, context); return vm.runInContext(call, context); };

const library = [
  {title: 'Dune', author: 'Frank Herbert', status: 'finished', progress: {percent: 100}, finishedAt: 1700000000000},
  {title: 'Dune Messiah', author: 'Frank Herbert', status: 'finished', progress: {percent: 100}, finishedAt: 1710000000000},
  {title: 'Children of Dune', author: 'Frank Herbert', status: 'finished', progress: {percent: 100}, finishedAt: 1690000000000},
  {title: 'God Emperor of Dune', author: 'Frank Herbert', status: 'reading', progress: {percent: 40}, lastRead: 1720000000000},
  {title: 'Heretics of Dune', author: 'Frank Herbert', status: 'unread', progress: {percent: 0}},
  {title: 'Foundation', author: 'Isaac Asimov', status: 'finished', progress: {percent: 100}, finishedAt: 1705000000000},
];

// Finished titles most recently finished first, with the still-open split.
assert.equal(ask(library, "booksFinishedByAuthor('Frank Herbert')"),
  'You have finished 3 of 5 by Frank Herbert: Dune Messiah; Dune; Children of Dune. 1 book in progress, 1 not started.');

// Case-insensitive substring match, same as booksByAuthor.
assert.equal(ask(library, "booksFinishedByAuthor('herbert')"),
  'You have finished 3 of 5 by Frank Herbert: Dune Messiah; Dune; Children of Dune. 1 book in progress, 1 not started.');
assert.equal(ask(library, "booksFinishedByAuthor('Asimov')"),
  'You have finished 1 of 1 by Isaac Asimov: Foundation.');

// More than three finished: only three titles, with "and N more".
assert.equal(ask([
  {title: 'A', author: 'X', status: 'finished', progress: {percent: 100}, finishedAt: 1000},
  {title: 'B', author: 'X', status: 'finished', progress: {percent: 100}, finishedAt: 2000},
  {title: 'C', author: 'X', status: 'finished', progress: {percent: 100}, finishedAt: 3000},
  {title: 'D', author: 'X', status: 'finished', progress: {percent: 100}, finishedAt: 4000},
], "booksFinishedByAuthor('X')"),
  'You have finished 4 of 4 by X: D; C; B; and 1 more.');

// A book at 100 percent counts as finished even without the finished status.
assert.equal(ask([
  {title: 'A', author: 'X', status: 'reading', progress: {percent: 100}, lastRead: 1000},
], "booksFinishedByAuthor('X')"),
  'You have finished 1 of 1 by X: A.');

// None finished yet: honest count with the still-open split.
assert.equal(ask([
  {title: 'A', author: 'X', status: 'reading', progress: {percent: 10}, lastRead: 1000},
  {title: 'B', author: 'X', status: 'unread', progress: {percent: 0}},
], "booksFinishedByAuthor('X')"),
  'By X you have 2 books, none finished yet. 1 book in progress, 1 not started.');

// No match, empty query, and 'Unknown author' never counts.
assert.equal(ask(library, "booksFinishedByAuthor('Le Guin')"), 'You have no books by Le Guin in your library.');
assert.equal(ask(library, "booksFinishedByAuthor('')"), 'Say an author to look up.');
assert.equal(ask(library, "booksFinishedByAuthor()"), 'Say an author to look up.');
assert.equal(ask([
  {title: 'A', author: 'Unknown author', status: 'finished', progress: {percent: 100}},
], "booksFinishedByAuthor('Unknown')"), 'You have no books by Unknown in your library.');
assert.equal(ask([], "booksFinishedByAuthor('Herbert')"), 'You have no books by Herbert in your library.');

console.log('booksFinishedByAuthor: all assertions passed');
