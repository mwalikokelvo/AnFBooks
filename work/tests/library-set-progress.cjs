// Tests for window.setProgress / window.formatProgressUpdate ("I'm on page 42"):
// page -> percent via the real book.pages, persisted as an updateBook patch in
// the real {percent} progress shape — never a mutated copy, never a bare number.
// Node only.
'use strict';
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const assert = require('node:assert/strict');

const source = fs.readFileSync(path.join(__dirname, '../../outputs/ThingsBook/app.js'), 'utf8').replace(/\r\n/g, '\n');
for (const name of ['setProgress', 'formatProgressUpdate']) assert(source.includes(`window.${name} = ${name};`), `${name} is exported to window`);

const matchStart = source.indexOf('\nfunction booksMatching(');
const spokenStart = source.indexOf('\nconst spokenBy = ');
const spokenLine = source.split('\n').find(l => l.startsWith('const spokenBy = '));
const pluralLine = source.split('\n').find(l => l.startsWith('const plural = '));
const fmtStart = source.indexOf('\nfunction formatProgressUpdate(');
const fmtEnd = source.indexOf('\nfunction setProgress(');
const setStart = source.indexOf('\nfunction setProgress(');
const setEnd = source.indexOf('\nwindow.setProgress = setProgress;');
assert(matchStart > 0 && spokenStart > matchStart && fmtStart > 0 && fmtEnd > fmtStart && setEnd > setStart, 'setProgress and its dependencies are in app.js');
const code = source.slice(matchStart, spokenStart) + spokenLine + '\n' + pluralLine + '\n'
  + source.slice(fmtStart, fmtEnd) + source.slice(setStart, setEnd);

function run(books) {
  const patches = [];
  const context = {
    books,
    updateBook: (id, patch) => { patches.push(JSON.parse(JSON.stringify({id, patch}))); return Promise.resolve(); },
  };
  vm.createContext(context);
  vm.runInContext(code, context);
  return {call: (expr) => vm.runInContext(expr, context), patches};
}

const library = () => [
  {id: 'b1', title: 'Dune', author: 'Frank Herbert', status: 'reading', lastRead: 9, pages: 500, progress: {percent: 10, location: 3}},
  {id: 'b2', title: 'Neuromancer', author: 'William Gibson', status: 'unread', pages: 200, progress: {percent: 0}},
  {id: 'b3', title: 'Short', author: 'Someone', status: 'reading', progress: {percent: 20}},
];

// Page 42 of 500 pages = 8 percent, status reading, persisted via updateBook.
let t = run(library());
assert.equal(t.call('setProgress("dune", 42)'), 'Updated Dune by Frank Herbert to 8 percent read (page 42 of 500).');
assert.deepEqual(t.patches, [{id: 'b1', patch: {status: 'reading', progress: {percent: 8, location: 3}}}]);
// The patch is the only write: the book object itself is untouched in place.
assert.equal(t.call('books[0].progress.percent'), 10);
assert.equal(t.call('books[0].status'), 'reading');

// Last page finishes the book (updateBook stamps finishedAt from the patch).
t = run(library());
assert.equal(t.call('setProgress("Neuromancer", 200)'), 'Updated Neuromancer by William Gibson to 100 percent read (page 200 of 200).');
assert.deepEqual(t.patches, [{id: 'b2', patch: {status: 'finished', progress: {percent: 100}}}]);

// No page count: the value is read as a percent.
t = run(library());
assert.equal(t.call('setProgress("Short", 55)'), 'Updated Short by Someone to 55 percent read.');
assert.deepEqual(t.patches, [{id: 'b3', patch: {status: 'reading', progress: {percent: 55}}}]);

// Guards: unknown book, a page past the end, a missing query, a non-number.
t = run(library());
assert.equal(t.call('setProgress("xyzzy", 42)'), 'I found no book matching "xyzzy" in your library.');
assert.equal(t.call('setProgress("dune", 600)'), 'Dune by Frank Herbert has only 500 pages.');
assert.equal(t.call('setProgress("  ", 42)'), 'Say the title or author of a book, and which page you are on.');
assert.equal(t.call('setProgress("dune", "abc")'), 'Say which page you are on, for example "Dune, page 42".');
assert.equal(t.call('setProgress("dune", -1)'), 'Say which page you are on, for example "Dune, page 42".');
assert.deepEqual(t.patches, []);

// formatProgressUpdate on its own, with and without a page count.
t = run(library());
assert.equal(t.call('formatProgressUpdate(books[0], 8, 42)'), 'Updated Dune by Frank Herbert to 8 percent read (page 42 of 500).');
assert.equal(t.call('formatProgressUpdate(books[2], 55, 0)'), 'Updated Short by Someone to 55 percent read.');

console.log('library set-progress checks passed.');
