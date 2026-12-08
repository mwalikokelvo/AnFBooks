// Tests for window.booksBySeries: books in a named series, in series
// order (real book.seriesNumber when the series has one; most recently
// added first when it has none), up to 3 + "and N more". Node only.
'use strict';
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const assert = require('node:assert/strict');

const source = fs.readFileSync(path.join(__dirname, '../../outputs/ThingsBook/app.js'), 'utf8').replace(/\r\n/g, '\n');
assert(source.includes('window.booksBySeries = booksBySeries;'), 'booksBySeries is exported to window');

const spokenLine = source.split('\n').find(l => l.startsWith('const spokenBy = '));
const pluralLine = source.split('\n').find(l => l.startsWith('const plural = '));
const start = source.indexOf('\nfunction booksBySeries(');
const end = source.indexOf('\nwindow.booksBySeries = booksBySeries;');
assert(start > 0 && end > start, 'booksBySeries is in app.js');
const code = spokenLine + '\n' + pluralLine + '\n' + source.slice(start, end);

const ask = (books, call) => { const context = {books}; vm.createContext(context); vm.runInContext(code, context); return vm.runInContext(call, context); };

// All datums are noon UTC, never midnight UTC on a boundary day.
const dune = [
  {title: 'Dune Messiah', author: 'Frank Herbert', series: 'Dune', seriesNumber: 2, added: Date.UTC(2027, 0, 2, 12, 0, 0), status: 'finished', progress: {percent: 100}},
  {title: 'Dune', author: 'Frank Herbert', series: 'Dune', seriesNumber: 1, added: Date.UTC(2027, 0, 1, 12, 0, 0), status: 'finished', progress: {percent: 100}},
  {title: 'Children of Dune', author: 'Frank Herbert', series: 'Dune', seriesNumber: 3, added: Date.UTC(2027, 0, 3, 12, 0, 0), status: 'unread', progress: {percent: 0}},
  {title: 'God Emperor of Dune', author: 'Frank Herbert', series: 'Dune', seriesNumber: 4, added: Date.UTC(2027, 0, 4, 12, 0, 0), status: 'unread', progress: {percent: 0}},
  {title: 'Heretics of Dune', author: 'Frank Herbert', series: 'Dune', seriesNumber: 5, added: Date.UTC(2027, 0, 5, 12, 0, 0), status: 'unread', progress: {percent: 0}},
];
const unnumbered = [
  {title: 'First Added', author: 'Someone', series: 'Loose', added: Date.UTC(2027, 0, 1, 12, 0, 0), status: 'unread', progress: {percent: 0}},
  {title: 'Last Added', author: 'Someone', series: 'Loose', added: Date.UTC(2027, 0, 9, 12, 0, 0), status: 'unread', progress: {percent: 0}},
  {title: 'Middle Added', author: 'Someone', series: 'Loose', added: Date.UTC(2027, 0, 5, 12, 0, 0), status: 'unread', progress: {percent: 0}},
];
const mixed = [
  {title: 'Numbered Two', author: 'Someone', series: 'Mixed', seriesNumber: 2, added: Date.UTC(2027, 0, 1, 12, 0, 0), status: 'unread', progress: {percent: 0}},
  {title: 'No Number New', author: 'Someone', series: 'Mixed', added: Date.UTC(2027, 0, 9, 12, 0, 0), status: 'unread', progress: {percent: 0}},
  {title: 'Numbered One', author: 'Someone', series: 'Mixed', seriesNumber: 1, added: Date.UTC(2027, 0, 2, 12, 0, 0), status: 'unread', progress: {percent: 0}},
  {title: 'No Number Old', author: 'Someone', series: 'Mixed', added: Date.UTC(2027, 0, 3, 12, 0, 0), status: 'unread', progress: {percent: 0}},
];

// Series order by seriesNumber, up to 3 + "and N more"; the query is
// case-insensitive and matches a substring of the series name.
assert.equal(ask(dune, `booksBySeries('dune')`),
  'The Dune series has 5 books: Dune #1 by Frank Herbert; Dune Messiah #2 by Frank Herbert; Children of Dune #3 by Frank Herbert; and 2 more.');
assert.equal(ask(dune.slice(0, 3), `booksBySeries('Dune')`),
  'The Dune series has 3 books: Dune #1 by Frank Herbert; Dune Messiah #2 by Frank Herbert; Children of Dune #3 by Frank Herbert.');
assert.equal(ask([dune[1]], `booksBySeries('Dune')`),
  'The Dune series has 1 book: Dune #1 by Frank Herbert.');

// No seriesNumber anywhere: most recently added first.
assert.equal(ask(unnumbered, `booksBySeries('Loose')`),
  'The Loose series has 3 books: Last Added by Someone; Middle Added by Someone; First Added by Someone.');

// Numbered books sort first in number order; unnumbered books sort last,
// most recently added first.
assert.equal(ask(mixed, `booksBySeries('Mixed')`),
  'The Mixed series has 4 books: Numbered One #1 by Someone; Numbered Two #2 by Someone; No Number New by Someone; and 1 more.');

// An exact-name match wins over a longer series name that merely contains
// the query; otherwise the series with the most books wins.
const chronicles = [
  {title: 'Dune', author: 'Frank Herbert', series: 'Dune', seriesNumber: 1, added: Date.UTC(2027, 0, 1, 12, 0, 0), status: 'finished', progress: {percent: 100}},
  {title: 'A', author: 'Someone', series: 'Dune Chronicles', added: Date.UTC(2027, 0, 1, 12, 0, 0), status: 'unread', progress: {percent: 0}},
  {title: 'B', author: 'Someone', series: 'Dune Chronicles', added: Date.UTC(2027, 0, 2, 12, 0, 0), status: 'unread', progress: {percent: 0}},
];
assert.equal(ask(chronicles, `booksBySeries('Dune')`),
  'The Dune series has 1 book: Dune #1 by Frank Herbert.');
assert.equal(ask(chronicles.slice(1), `booksBySeries('Dune')`),
  'The Dune Chronicles series has 2 books: B by Someone; A by Someone.');

assert.equal(ask(dune, `booksBySeries('')`), 'Which series? Say a series name, for example Dune.');
assert.equal(ask(dune, `booksBySeries('Foundation')`), 'I found no books in a series matching "Foundation" in your library.');
assert.equal(ask([], `booksBySeries('Dune')`), 'Your library is empty.');

console.log('library books-by-series checks passed.');
