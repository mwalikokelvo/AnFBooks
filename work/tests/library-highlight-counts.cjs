// Tests for window.highlightCounts ("how many highlights have I made?",
// "how many highlights in my fantasy books?"): highlight counts for reading
// stats, library-wide or for one tag, from the real highlights store
// (book.highlights[]). Total, books with the most highlights first (up to
// three, then "and N more"), empty cases. Read-only. Node only.
'use strict';
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const assert = require('node:assert/strict');

const source = fs.readFileSync(path.join(__dirname, '../../outputs/ThingsBook/app.js'), 'utf8').replace(/\r\n/g, '\n');
assert(source.includes('window.highlightCounts = highlightCounts;'), 'highlightCounts is exported to window');

const pluralLine = source.split('\n').find(l => l.startsWith('const plural = '));
const fnStart = source.indexOf('\nfunction highlightCounts(');
const fnEnd = source.indexOf('\nwindow.highlightCounts = highlightCounts;');
assert(pluralLine && fnStart > 0 && fnEnd > fnStart, 'highlightCounts and plural are in app.js');
const code = pluralLine + '\n' + source.slice(fnStart, fnEnd);

function run(books) {
  const context = {books};
  vm.createContext(context);
  vm.runInContext(code, context);
  return expr => vm.runInContext(expr, context);
}
const h = (n, extra = {}) => Array.from({length: n}, (_, i) => ({id: `h${i}`, location: i, paragraph: 0, text: `passage ${i}`, note: '', created: i, ...extra}));

const library = () => [
  {id: 'b1', title: 'Dune', tags: ['Fantasy', 'classic'], highlights: h(5)},
  {id: 'b2', title: 'Neuromancer', tags: ['scifi'], highlights: h(2)},
  {id: 'b3', title: 'Emma', tags: ['classic'], highlights: [
    {id: 'x1', text: 'It is a truth', note: ''},
    {id: 'x2', text: '', note: 'note only still counts'},
    {id: 'x3', text: '   ', note: ''},          // neither text nor note: not counted
    null,                                       // damaged entry: not counted
  ]},
  {id: 'b4', title: 'Empty Book', tags: ['fantasy'], highlights: []},
  {id: 'b5', title: 'No Field', tags: ['scifi']},
  {id: 'b6', title: 'Arrakis Notes', tags: ['FANTASY'], highlights: h(2)},
];

let call = run(library());
// Library-wide: total, most highlights first, ties by title, books with none left out.
assert.equal(call('highlightCounts()'),
  'You have 11 highlights across 4 books: Dune (5), Arrakis Notes (2), Emma (2); and 1 more.');
assert.equal(call('highlightCounts("   ")'), call('highlightCounts()'), 'a blank tag means the whole library');

// One tag, case-insensitive exact match (not substring).
assert.equal(call('highlightCounts("fantasy")'),
  'You have 7 highlights in books tagged fantasy across 2 books: Dune (5), Arrakis Notes (2).');
assert.equal(call('highlightCounts(" Classic ")'),
  'You have 7 highlights in books tagged classic across 2 books: Dune (5), Emma (2).');
assert.equal(call('highlightCounts("scifi")'),
  'You have 2 highlights in books tagged scifi across 1 book: Neuromancer (2).');
assert.equal(call('highlightCounts("fan")'), 'No books tagged fan.');

// Singular wording.
call = run([{id: 'b1', title: 'Solo', tags: [], highlights: h(1)}]);
assert.equal(call('highlightCounts()'), 'You have 1 highlight across 1 book: Solo (1).');

// Tagged books with no highlights, a library with none, an empty library.
call = run([{id: 'b1', title: 'A', tags: ['poetry'], highlights: []}, {id: 'b2', title: 'B', tags: []}]);
assert.equal(call('highlightCounts("poetry")'), 'No highlights in books tagged poetry yet. Open a book and highlight a passage to save one.');
assert.equal(call('highlightCounts()'), 'No highlights yet. Open a book and highlight a passage to save one.');
assert.equal(run([])('highlightCounts()'), 'Your library is empty.');

// Read-only: the books are not changed.
const books = library();
const before = JSON.stringify(books);
run(books)('highlightCounts("fantasy")');
assert.equal(JSON.stringify(books), before, 'highlightCounts does not modify the library');

console.log('library highlight-counts checks passed.');
