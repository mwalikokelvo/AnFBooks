// Tests for window.assignBookToShelf ("put Dune on the Sci-fi shelf"):
// the named book moves to the named shelf via a real updateBook {shelfId}
// patch — never a mutated copy, never an invented shelf. Node only.
'use strict';
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const assert = require('node:assert/strict');

const source = fs.readFileSync(path.join(__dirname, '../../outputs/ThingsBook/app.js'), 'utf8').replace(/\r\n/g, '\n');
assert(source.includes('window.assignBookToShelf = assignBookToShelf;'), 'assignBookToShelf is exported to window');

const matchStart = source.indexOf('\nfunction booksMatching(');
const spokenStart = source.indexOf('\nconst spokenBy = ');
const spokenLine = source.split('\n').find(l => l.startsWith('const spokenBy = '));
const pluralLine = source.split('\n').find(l => l.startsWith('const plural = '));
const fnStart = source.indexOf('\nfunction assignBookToShelf(');
const fnEnd = source.indexOf('\nwindow.assignBookToShelf = assignBookToShelf;');
assert(matchStart > 0 && spokenStart > matchStart && fnStart > 0 && fnEnd > fnStart, 'assignBookToShelf and its dependencies are in app.js');
const code = source.slice(matchStart, spokenStart) + spokenLine + '\n' + pluralLine + '\n'
  + source.slice(fnStart, fnEnd);

function run(books, shelves) {
  const patches = [];
  const context = {
    books, shelves,
    updateBook: (id, patch) => { patches.push(JSON.parse(JSON.stringify({id, patch}))); return Promise.resolve(); },
  };
  vm.createContext(context);
  vm.runInContext(code, context);
  return {call: (expr) => vm.runInContext(expr, context), patches};
}

const library = () => [
  {id: 'b1', title: 'Dune', author: 'Frank Herbert', status: 'reading', lastRead: 9, shelfId: 's1'},
  {id: 'b2', title: 'Neuromancer', author: 'William Gibson', status: 'unread', shelfId: 's1'},
];
const shelves = () => [
  {id: 's1', name: 'My collection'},
  {id: 's2', name: 'Sci-Fi'},
];

// Move by title substring: persisted as a {shelfId} patch, book untouched in place.
let t = run(library(), shelves());
assert.equal(t.call('assignBookToShelf("dune", "sci-fi")'), 'Moved Dune by Frank Herbert to the Sci-Fi shelf.');
assert.deepEqual(t.patches, [{id: 'b1', patch: {shelfId: 's2'}}]);
assert.equal(t.call('books[0].shelfId'), 's1');

// Already there: no patch.
t = run(library(), shelves());
assert.equal(t.call('assignBookToShelf("Neuromancer", "My collection")'), 'Neuromancer by William Gibson is already on the My collection shelf.');
assert.deepEqual(t.patches, []);

// Guards: unknown book, unknown shelf (no shelf is invented), missing args.
t = run(library(), shelves());
assert.equal(t.call('assignBookToShelf("xyzzy", "sci-fi")'), 'I found no book matching "xyzzy" in your library.');
assert.equal(t.call('assignBookToShelf("dune", "Romance")'), 'No shelf matching "Romance" found.');
assert.equal(t.call('assignBookToShelf("  ", "sci-fi")'), 'Say which book to move.');
assert.equal(t.call('assignBookToShelf("dune", "  ")'), 'Say which shelf to move it to.');
assert.equal(t.call('assignBookToShelf("dune")'), 'Say which shelf to move it to.');
assert.deepEqual(t.patches, []);

console.log('library assign-to-shelf checks passed.');
