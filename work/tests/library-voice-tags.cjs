// Tests for window.tagBookByVoice ("tag Dune sci-fi"):
// the tag persists as an updateBook patch onto the real book.tags[] field —
// the book object itself is never mutated in place, and tagging a book that
// already has the tag writes nothing. Node only.
'use strict';
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const assert = require('node:assert/strict');

const source = fs.readFileSync(path.join(__dirname, '../../outputs/ThingsBook/app.js'), 'utf8').replace(/\r\n/g, '\n');
assert(source.includes('window.tagBookByVoice = tagBookByVoice;'), 'tagBookByVoice is exported to window');

const matchStart = source.indexOf('\nfunction booksMatching(');
const spokenStart = source.indexOf('\nconst spokenBy = ');
const spokenLine = source.split('\n').find(l => l.startsWith('const spokenBy = '));
const tagStart = source.indexOf('\nfunction tagBookByVoice(');
const tagEnd = source.indexOf('\nwindow.tagBookByVoice = tagBookByVoice;');
assert(matchStart > 0 && spokenStart > matchStart && tagStart > 0 && tagEnd > tagStart, 'tagBookByVoice and its dependencies are in app.js');
const code = source.slice(matchStart, spokenStart) + spokenLine + '\n' + source.slice(tagStart, tagEnd);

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
  {id: 'b1', title: 'Dune', author: 'Frank Herbert', status: 'reading', tags: ['classic']},
  {id: 'b2', title: 'Neuromancer', author: 'William Gibson', status: 'unread', tags: []},
  {id: 'b3', title: 'Short', author: 'Someone', status: 'reading'},
];

// Tagging appends to the existing tags and persists via updateBook.
let t = run(library());
assert.equal(t.call('tagBookByVoice("dune", "sci-fi")'), 'Tagged Dune by Frank Herbert with sci-fi.');
assert.deepEqual(t.patches, [{id: 'b1', patch: {tags: ['classic', 'sci-fi']}}]);
// The patch is the only write: the book object itself is untouched in place.
assert.deepEqual(t.call('books[0].tags'), ['classic']);

// A book with no tags array yet gets one.
t = run(library());
assert.equal(t.call('tagBookByVoice("Short", "quick")'), 'Tagged Short by Someone with quick.');
assert.deepEqual(t.patches, [{id: 'b3', patch: {tags: ['quick']}}]);

// Tagging with a tag the book already has (case-insensitive) writes nothing.
t = run(library());
assert.equal(t.call('tagBookByVoice("dune", "Classic")'), 'Dune by Frank Herbert is already tagged Classic.');
assert.deepEqual(t.patches, []);

// Guards: unknown book, a missing title, a missing tag.
t = run(library());
assert.equal(t.call('tagBookByVoice("xyzzy", "sci-fi")'), 'I found no book matching "xyzzy" in your library.');
assert.equal(t.call('tagBookByVoice("  ", "sci-fi")'), 'Say which book to tag.');
assert.equal(t.call('tagBookByVoice("dune", "  ")'), 'Say the tag to add.');
assert.deepEqual(t.patches, []);

console.log('library voice-tags checks passed.');
