// Tests for window.bookHighlights ("what did I highlight in Dune?"):
// lists the named book's own highlights from the real highlights store
// (book.highlights[] text and note), most recent first, up to three, with
// a count and "and N more". Distinct from searchHighlights, which only
// finds highlights by a keyword across the whole library. Read-only; nothing
// is written. Node only.
'use strict';
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const assert = require('node:assert/strict');

const source = fs.readFileSync(path.join(__dirname, '../../outputs/ThingsBook/app.js'), 'utf8').replace(/\r\n/g, '\n');
assert(source.includes('window.bookHighlights = bookHighlights;'), 'bookHighlights is exported to window');

const matchStart = source.indexOf('\nfunction booksMatching(');
const spokenStart = source.indexOf('\nconst spokenBy = ');
const spokenLine = source.split('\n').find(l => l.startsWith('const spokenBy = '));
const pluralLine = source.split('\n').find(l => l.startsWith('const plural = '));
const fnStart = source.indexOf('\nfunction bookHighlights(');
const fnEnd = source.indexOf('\nwindow.bookHighlights = bookHighlights;');
assert(matchStart > 0 && spokenStart > matchStart && fnStart > 0 && fnEnd > fnStart, 'bookHighlights and its dependencies are in app.js');
const code = source.slice(matchStart, spokenStart) + spokenLine + '\n' + pluralLine + '\n'
  + source.slice(fnStart, fnEnd);

function run(books) {
  const context = {books};
  vm.createContext(context);
  vm.runInContext(code, context);
  return {call: (expr) => vm.runInContext(expr, context)};
}

const library = () => [
  {id: 'b1', title: 'Dune', author: 'Frank Herbert', status: 'reading', notes: 'Spice and ecology',
    highlights: [
      {id: 'h1', location: 2, paragraph: 1, text: 'The spice must flow.', note: '', created: 1},
      {id: 'h2', location: 5, paragraph: 0, text: 'Fear is the mind-killer.', note: 'read this twice', created: 2},
      {id: 'h3', location: 9, paragraph: 0, text: '', note: 'a note with no passage', created: 3},
    ]},
  {id: 'b2', title: 'Neuromancer', author: 'William Gibson', status: 'unread',
    highlights: [{id: 'h4', location: 0, paragraph: 0, text: 'The sky above the port was the color of television.', note: '', created: 4}]},
  {id: 'b3', title: 'Short', author: 'Someone', status: 'reading', highlights: []},
];

// Most recent first; a highlight's attached note is read back with it, and
// a note-only highlight is read back as the note.
let t = run(library());
assert.equal(t.call('bookHighlights("dune")'),
  'In Dune by Frank Herbert you highlighted 3 passages: note: "a note with no passage"; "Fear is the mind-killer." — note: "read this twice"; "The spice must flow.".');
assert.equal(t.call('bookHighlights("neuromancer")'),
  'In Neuromancer by William Gibson you highlighted 1 passage: "The sky above the port was the color of television.".');

// No highlights in the named book, no matching book, no query.
assert.equal(t.call('bookHighlights("short")'), 'No highlights in Short by Someone yet. Open the book and highlight a passage to save one.');
assert.equal(t.call('bookHighlights("xyzzy")'), 'I found no book matching "xyzzy" in your library.');
assert.equal(t.call('bookHighlights("  ")'), 'Say the title or author of a book.');

// A highlight with neither text nor a note cannot be spoken, so it is left out.
t = run([{id: 'b1', title: 'Empty', author: 'A', status: 'reading',
  highlights: [{id: 'h1', location: 0, paragraph: 0, text: '', note: '', created: 1}]}]);
assert.equal(t.call('bookHighlights("empty")'), 'No highlights in Empty by A yet. Open the book and highlight a passage to save one.');

// More than three highlights: only the first three are listed, with a count.
t = run([{id: 'b1', title: 'Big', author: 'A', status: 'reading',
  highlights: [1, 2, 3, 4, 5].map(n => ({id: `h${n}`, location: n, paragraph: 0, text: `passage ${n}`, note: '', created: n}))}]);
assert.equal(t.call('bookHighlights("big")'),
  'In Big by A you highlighted 5 passages: "passage 5"; "passage 4"; "passage 3"; and 2 more.');

// A long passage is truncated at 60 characters, like searchHighlights.
t = run([{id: 'b1', title: 'Long', author: 'A', status: 'reading',
  highlights: [{id: 'h1', location: 0, paragraph: 0, text: 'a'.repeat(80), note: '', created: 1}]}]);
assert.equal(t.call('bookHighlights("long")'),
  `In Long by A you highlighted 1 passage: "${'a'.repeat(60)}…".`);

console.log('library book-highlights checks passed.');
