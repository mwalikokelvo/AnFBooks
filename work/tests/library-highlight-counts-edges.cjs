// Edge tests for window.highlightCounts (5f264bf), run on the real app.js
// code together with the real helpers it sits beside (plural, spokenBy,
// booksMatching, bookHighlights, readingStatsByTag), so the counts are
// checked against the answers they claim to agree with. Read-only. Node only.
// (Grok, Test Writer)
'use strict';
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const assert = require('node:assert/strict');

const source = fs.readFileSync(path.join(__dirname, '../../outputs/ThingsBook/app.js'), 'utf8').replace(/\r\n/g, '\n');
const line = prefix => { const l = source.split('\n').find(x => x.startsWith(prefix)); assert(l, `${prefix} is in app.js`); return l; };
const fn = name => {
  const start = source.indexOf(`\nfunction ${name}(`), end = source.indexOf(`\nwindow.${name} = ${name};`, start);
  assert(start > 0 && end > start, `${name} is in app.js`);
  return source.slice(start, end);
};
const between = (start, end) => {
  const a = source.indexOf(start), b = source.indexOf(end, a);
  assert(a > 0 && b > a, `${start.trim()} is in app.js`);
  return source.slice(a, b);
};
const code = [line('const plural = '), line('const spokenBy = '), between('\nfunction booksMatching(', '\nconst spokenBy = '),
  fn('bookHighlights'), fn('readingStatsByTag'), fn('highlightCounts')].join('\n');

function run(books) {
  const context = {books};
  vm.createContext(context);
  vm.runInContext(code, context);
  return expr => vm.runInContext(expr, context);
}
const hl = (n, extra = {}) => Array.from({length: n}, (_, i) => ({id: `h${i}`, location: i, paragraph: 0, text: `passage ${i}`, note: '', created: i, ...extra}));

// Exactly three books with highlights: no "and N more" tail.
let call = run([
  {id: 'a', title: 'Alpha', tags: [], highlights: hl(1)},
  {id: 'b', title: 'Beta', tags: [], highlights: hl(3)},
  {id: 'c', title: 'Gamma', tags: [], highlights: hl(2)},
]);
assert.equal(call('highlightCounts()'), 'You have 6 highlights across 3 books: Beta (3), Gamma (2), Alpha (1).');

// Six books: the tail counts every book past the third, and the total counts them all.
call = run(Array.from({length: 6}, (_, i) => ({id: `b${i}`, title: `Book ${i}`, tags: ['x'], highlights: hl(i + 1)})));
assert.equal(call('highlightCounts()'), 'You have 21 highlights across 6 books: Book 5 (6), Book 4 (5), Book 3 (4); and 3 more.');
assert.equal(call('highlightCounts("X")'), 'You have 21 highlights in books tagged x across 6 books: Book 5 (6), Book 4 (5), Book 3 (4); and 3 more.');

// Ties sort by title, case and accents handled by localeCompare; a book with no title is "Untitled".
call = run([
  {id: 'z', title: 'zebra', tags: [], highlights: hl(2)},
  {id: 'e', title: 'Émile', tags: [], highlights: hl(2)},
  {id: 'n', tags: [], highlights: hl(2)},
]);
assert.equal(call('highlightCounts()'), 'You have 6 highlights across 3 books: Untitled (2), Émile (2), zebra (2).');

// Damaged or odd entries: numbers count as text, whitespace-only text and notes do not,
// null/undefined entries are skipped, odd tag values (null, numbers) do not throw.
call = run([
  {id: 'd', title: 'Damaged', tags: [null, 7, 'Poetry'], highlights: [
    {text: 42}, {text: '', note: '  \n '}, {text: '\t'}, undefined, null, {}, {note: 'kept'},
  ]},
]);
assert.equal(call('highlightCounts()'), 'You have 2 highlights across 1 book: Damaged (2).');
assert.equal(call('highlightCounts("poetry")'), 'You have 2 highlights in books tagged poetry across 1 book: Damaged (2).');
assert.equal(call('highlightCounts("7")'), 'You have 2 highlights in books tagged 7 across 1 book: Damaged (2).');
assert.equal(call('highlightCounts(null)'), call('highlightCounts()'), 'null tag means the whole library');
assert.equal(call('highlightCounts(undefined)'), call('highlightCounts()'), 'no tag means the whole library');

// Agrees with bookHighlights: the per-book count is the number of passages that answer reads out.
const library = [
  {id: 'b1', title: 'Dune', author: 'Frank Herbert', tags: ['sf'], highlights: [...hl(4), {text: '  ', note: ''}, {text: '', note: 'only a note'}]},
  {id: 'b2', title: 'Emma', author: 'Jane Austen', tags: ['classic'], highlights: [{text: 'It is a truth', note: 'irony'}, null]},
];
call = run(library);
assert.equal(call('highlightCounts()'), 'You have 6 highlights across 2 books: Dune (5), Emma (1).');
assert.match(call('bookHighlights("Dune")'), /you highlighted 5 passages/);
assert.match(call('bookHighlights("Emma")'), /you highlighted 1 passage:/);

// The tag matches the same books readingStatsByTag counts (case-insensitive, exact, not substring).
assert.match(call('readingStatsByTag("SF")'), /^1 book tagged sf/);
assert.match(call('highlightCounts("SF")'), /in books tagged sf across 1 book/);
assert.equal(call('readingStatsByTag("s")'), 'No books tagged s.');
assert.equal(call('highlightCounts("s")'), 'No books tagged s.');

// Read-only, also with damaged entries.
const before = JSON.stringify(library);
call('highlightCounts()'); call('highlightCounts("classic")');
assert.equal(JSON.stringify(library), before, 'highlightCounts does not modify the library');

console.log('library highlight-counts edge checks passed.');
