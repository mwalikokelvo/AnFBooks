// Tests for window.largestSeries: the series with the most books in the
// library (most books first, runner-up when a second series qualifies).
// Node only.
'use strict';
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const assert = require('node:assert/strict');

const source = fs.readFileSync(path.join(__dirname, '../../outputs/ThingsBook/app.js'), 'utf8').replace(/\r\n/g, '\n');
assert(source.includes('window.largestSeries = largestSeries;'), 'largestSeries is exported to window');

const pluralLine = source.split('\n').find(l => l.startsWith('const plural = '));
const start = source.indexOf('\nfunction largestSeries(');
const end = source.indexOf('\nwindow.largestSeries = largestSeries;');
assert(start > 0 && end > start, 'largestSeries is in app.js');
const code = pluralLine + '\n' + source.slice(start, end);

const ask = (books, call) => { const context = {books}; vm.createContext(context); vm.runInContext(code, context); return vm.runInContext(call, context); };

const library = [
  {title: 'Dune', author: 'Frank Herbert', series: 'Dune', status: 'finished', progress: {percent: 100}},
  {title: 'Dune Messiah', author: 'Frank Herbert', series: 'dune', status: 'finished', progress: {percent: 100}},
  {title: 'Children of Dune', author: 'Frank Herbert', series: 'Dune', status: 'reading', progress: {percent: 40}},
  {title: 'Foundation', author: 'Isaac Asimov', series: 'Foundation', status: 'finished', progress: {percent: 100}},
  {title: 'Foundation and Empire', author: 'Isaac Asimov', series: 'Foundation', status: 'reading', progress: {percent: 10}},
  {title: 'The Hobbit', author: 'J. R. R. Tolkien', status: 'finished', progress: {percent: 100}},
];

// 'dune' groups with 'Dune' (case-insensitive); most books wins, with the
// finished count and the runner-up.
assert.equal(ask(library, 'largestSeries()'),
  'Your largest series is Dune with 3 books — 2 of them finished. Foundation is next with 2 books.');

// All books in the top series finished.
assert.equal(ask([
  {title: 'A', author: 'X', series: 'Done', status: 'finished', progress: {percent: 100}},
  {title: 'B', author: 'X', series: 'Done', status: 'finished', progress: {percent: 100}},
], 'largestSeries()'),
  'Your largest series is Done with 2 books — all of them finished.');

// No runner-up when only one series qualifies.
assert.equal(ask([
  {title: 'A', author: 'X', series: 'Solo', status: 'reading', progress: {percent: 20}},
  {title: 'B', author: 'X', series: 'Solo', status: 'unread', progress: {percent: 0}},
  {title: 'C', author: 'Y', series: 'Lone', status: 'finished', progress: {percent: 100}},
], 'largestSeries()'),
  'Your largest series is Solo with 2 books.');

// Tie on count: more finished books wins; then alphabetical.
assert.equal(ask([
  {title: 'A', author: 'X', series: 'Beta', status: 'finished', progress: {percent: 100}},
  {title: 'B', author: 'X', series: 'Beta', status: 'reading', progress: {percent: 10}},
  {title: 'C', author: 'Y', series: 'Alpha', status: 'reading', progress: {percent: 10}},
  {title: 'D', author: 'Y', series: 'Alpha', status: 'reading', progress: {percent: 20}},
], 'largestSeries()'),
  'Your largest series is Beta with 2 books — 1 of them finished. Alpha is next with 2 books.');
assert.equal(ask([
  {title: 'A', author: 'X', series: 'Beta', status: 'reading', progress: {percent: 10}},
  {title: 'B', author: 'X', series: 'Beta', status: 'reading', progress: {percent: 20}},
  {title: 'C', author: 'Y', series: 'Alpha', status: 'reading', progress: {percent: 10}},
  {title: 'D', author: 'Y', series: 'Alpha', status: 'reading', progress: {percent: 20}},
], 'largestSeries()'),
  'Your largest series is Alpha with 2 books. Beta is next with 2 books.');

// Empty library.
assert.equal(ask([], 'largestSeries()'), 'Your library is empty.');

// No books in a series at all.
assert.equal(ask([
  {title: 'The Hobbit', author: 'J. R. R. Tolkien', status: 'finished', progress: {percent: 100}},
], 'largestSeries()'),
  'You have no books in a series yet.');

// Only lone books carrying a series name: no series has two books yet.
assert.equal(ask([
  {title: 'A', author: 'X', series: 'Lone', status: 'finished', progress: {percent: 100}},
  {title: 'B', author: 'Y', series: 'Other', status: 'finished', progress: {percent: 100}},
], 'largestSeries()'),
  'No series in your library has two books yet, so there is no largest series.');

console.log('PASS: largestSeries ranks series by book count (case-insensitive grouping, finished count, runner-up, deterministic ties), and the empty / no-series / no-two-book-series answers are honest.');
