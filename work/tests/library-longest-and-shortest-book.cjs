// Tests for window.longestAndShortestBook: the longest and shortest books
// in the library by the real book.pages (only books with a known page
// count). Node only.
'use strict';
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const assert = require('node:assert/strict');

const source = fs.readFileSync(path.join(__dirname, '../../outputs/ThingsBook/app.js'), 'utf8').replace(/\r\n/g, '\n');
assert(source.includes('window.longestAndShortestBook = longestAndShortestBook;'), 'longestAndShortestBook is exported to window');

const spokenLine = source.split('\n').find(l => l.startsWith('const spokenBy = '));
const pluralLine = source.split('\n').find(l => l.startsWith('const plural = '));
const start = source.indexOf('\nfunction longestAndShortestBook(');
const end = source.indexOf('\nwindow.longestAndShortestBook = longestAndShortestBook;');
assert(start > 0 && end > start, 'longestAndShortestBook is in app.js');
const code = spokenLine + '\n' + pluralLine + '\n' + source.slice(start, end);

const ask = books => { const context = { books }; vm.createContext(context); vm.runInContext(code, context); return vm.runInContext('longestAndShortestBook()', context); };

const library = [
  { title: 'Dune', author: 'Frank Herbert', pages: 896, added: 1000 },
  { title: 'Neuromancer', author: 'William Gibson', pages: 271, added: 2000 },
  { title: 'The Left Hand of Darkness', author: 'Ursula K. Le Guin', pages: 304, added: 3000 },
  { title: 'No Pages', author: 'Someone', added: 4000 },
  { title: 'Zero Pages', author: 'Someone Else', pages: 0, added: 5000 },
];

// Longest and shortest by real pages; books with unknown pages are
// excluded and the answer says how many were left out.
assert.equal(ask(library),
  'The longest book in your library is Dune by Frank Herbert at 896 pages, and the shortest is Neuromancer by William Gibson at 271 pages. 2 books have no known page count and were left out.');

// No books left out when every book has a page count.
assert.equal(ask(library.slice(0, 3)),
  'The longest book in your library is Dune by Frank Herbert at 896 pages, and the shortest is Neuromancer by William Gibson at 271 pages.');

// One book with a known page count: it is both extremes, said honestly.
assert.equal(ask([{ title: 'Only', author: 'A', pages: 120, added: 1 }, { title: 'Unknown', author: 'B', added: 2 }]),
  'Only by A is the only book with a known page count, at 120 pages. 1 other book has no known page count.');

// No known page counts at all, and the empty library.
assert.equal(ask([{ title: 'No Pages', author: 'Someone', added: 1 }]),
  'No book in your library has a known page count, so I cannot say which is longest or shortest.');
assert.equal(ask([]), 'Your library is empty.');

console.log('library longest-and-shortest-book checks passed.');
