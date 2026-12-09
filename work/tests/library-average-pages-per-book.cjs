// Tests for window.averagePagesPerBook: the average page count across
// books with a known page count, rounded to the nearest whole page, plus
// how many books have a known page count. Only books with a known page
// count are averaged (Number.isFinite and > 0). Node only.
'use strict';
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const assert = require('node:assert/strict');

const source = fs.readFileSync(path.join(__dirname, '../../outputs/ThingsBook/app.js'), 'utf8').replace(/\r\n/g, '\n');
assert(source.includes('window.averagePagesPerBook = averagePagesPerBook;'), 'averagePagesPerBook is exported to window');

const pluralLine = source.split('\n').find(l => l.startsWith('const plural = '));
const start = source.indexOf('\nfunction averagePagesPerBook(');
const end = source.indexOf('\nwindow.averagePagesPerBook = averagePagesPerBook;');
assert(start > 0 && end > start, 'averagePagesPerBook is in app.js');
const code = pluralLine + '\n' + source.slice(start, end);

const ask = books => { const context = { books }; vm.createContext(context); vm.runInContext(code, context); return vm.runInContext('averagePagesPerBook()', context); };

const library = [
  { title: 'Dune', author: 'Frank Herbert', pages: 896, added: 1000 },
  { title: 'Neuromancer', author: 'William Gibson', pages: 271, added: 2000 },
  { title: 'The Left Hand of Darkness', author: 'Ursula K. Le Guin', pages: 304, added: 3000 },
  { title: 'No Pages', author: 'Someone', added: 4000 },
  { title: 'Zero Pages', author: 'Someone Else', pages: 0, added: 5000 },
];

// 896 + 271 + 304 = 1471 across 3 known books, 1471 / 3 = 490.33, so the
// average rounds to 490. Books with unknown pages are excluded and the
// answer says how many were left out.
assert.equal(ask(library),
  'Your books average 490 pages across 3 books with known page counts. 2 books have no known page count and were left out.');

// No note when every book has a page count.
assert.equal(ask(library.slice(0, 3)),
  'Your books average 490 pages across 3 books with known page counts.');

// The average rounds to the nearest whole page: (100 + 101) / 2 = 100.5,
// which rounds up to 101.
assert.equal(ask([
  { title: 'A', author: 'A', pages: 100, added: 1000 },
  { title: 'B', author: 'B', pages: 101, added: 2000 },
]), 'Your books average 101 pages across 2 books with known page counts.');

// One known book and one unknown: singular counts in both places.
assert.equal(ask([{ title: 'Only', author: 'A', pages: 120, added: 1 }, { title: 'Unknown', author: 'B', added: 2 }]),
  'Your books average 120 pages across 1 book with known page counts. 1 book has no known page count and was left out.');

// No books with a known page count, and the empty library — each
// answered honestly, never guessed.
assert.equal(ask([{ title: 'No Pages', author: 'Someone', added: 1 }]),
  'No book in your library has a known page count, so I cannot say how long your books are on average.');
assert.equal(ask([{ title: 'Zero Pages', author: 'Someone Else', pages: 0, added: 1 }]),
  'No book in your library has a known page count, so I cannot say how long your books are on average.');
assert.equal(ask([]), 'Your library is empty.');

console.log('library average-pages-per-book checks passed.');
