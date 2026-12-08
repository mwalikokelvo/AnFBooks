// Tests for window.searchNotes / window.searchHighlights ("find my note about
// spice", "read my highlights"):
// searchNotes matches the reading note (book.notes) or tags; searchHighlights
// matches the real highlights store (book.highlights[] text and note) and the
// reading note, case-insensitive, and says which kind each match is.
// Both are read-only answers. Node only.
'use strict';
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const assert = require('node:assert/strict');

const source = fs.readFileSync(path.join(__dirname, '../../outputs/ThingsBook/app.js'), 'utf8').replace(/\r\n/g, '\n');
for (const name of ['searchNotes', 'searchHighlights']) assert(source.includes(`window.${name} = ${name};`), `${name} is exported to window`);

const matchStart = source.indexOf('\nfunction booksMatching(');
const spokenStart = source.indexOf('\nconst spokenBy = ');
const spokenLine = source.split('\n').find(l => l.startsWith('const spokenBy = '));
const pluralLine = source.split('\n').find(l => l.startsWith('const plural = '));
const notesStart = source.indexOf('\nfunction searchNotes(');
const notesEnd = source.indexOf('\nwindow.searchNotes = searchNotes;');
const hlStart = source.indexOf('\nfunction searchHighlights(');
const hlEnd = source.indexOf('\nwindow.searchHighlights = searchHighlights;');
assert(matchStart > 0 && spokenStart > matchStart && notesStart > 0 && notesEnd > notesStart && hlStart > 0 && hlEnd > hlStart, 'search helpers and their dependencies are in app.js');
const code = source.slice(matchStart, spokenStart) + spokenLine + '\n' + pluralLine + '\n'
  + source.slice(notesStart, notesEnd) + source.slice(hlStart, hlEnd);

function run(books) {
  const context = {books};
  vm.createContext(context);
  vm.runInContext(code, context);
  return {call: (expr) => vm.runInContext(expr, context)};
}

const library = () => [
  {id: 'b1', title: 'Dune', author: 'Frank Herbert', status: 'reading', notes: 'Spice and ecology', tags: ['sci-fi'],
    highlights: [
      {id: 'h1', location: 2, paragraph: 1, text: 'The spice must flow.', note: '', created: 1},
      {id: 'h2', location: 5, paragraph: 0, text: 'Fear is the mind-killer.', note: 'read this twice', created: 2},
    ]},
  {id: 'b2', title: 'Neuromancer', author: 'William Gibson', status: 'unread', notes: '', tags: [],
    highlights: [{id: 'h3', location: 0, paragraph: 0, text: 'The sky above the port was the color of television.', note: '', created: 3}]},
  {id: 'b3', title: 'Short', author: 'Someone', status: 'reading', notes: 'a quick note about spice trade', tags: []},
];

// searchNotes: note text matches, case-insensitive; tags match too.
let t = run(library());
assert.equal(t.call('searchNotes("SPICE")'), 'Found in 2 books: Dune (Spice and ecology); Short (a quick note about spice trade).');
assert.equal(t.call('searchNotes("sci-fi")'), 'Found in 1 book: Dune (Spice and ecology).');
assert.equal(t.call('searchNotes("xyzzy")'), 'No notes or tags match "xyzzy".');
assert.equal(t.call('searchNotes("  ")'), 'Say what to search for in your notes.');

// searchHighlights: highlight text matches, and says it is a highlight.
// "spice" also hits Dune's reading note and Short's note, so all three match.
t = run(library());
assert.equal(t.call('searchHighlights("spice")'), 'Found 3 matches for "spice": Dune (highlight: "The spice must flow."); Dune (note: "Spice and ecology"); Short (note: "a quick note about spice trade").');
// A highlight's private note matches too.
assert.equal(t.call('searchHighlights("read this twice")'), 'Found 1 match for "read this twice": Dune (highlight: "Fear is the mind-killer.").');
// A query hitting only a note is labelled as a note.
t = run(library());
assert.equal(t.call('searchHighlights("trade")'), 'Found 1 match for "trade": Short (note: "a quick note about spice trade").');
assert.equal(t.call('searchHighlights("xyzzy")'), 'No highlights or notes match "xyzzy".');
assert.equal(t.call('searchHighlights("  ")'), 'Say what to search for in your highlights and notes.');

// More than three matches: only the first three are listed, with a count.
t = run([{id: 'b1', title: 'Big', author: 'A', status: 'reading', notes: '',
  highlights: [1, 2, 3, 4, 5].map(n => ({id: `h${n}`, location: n, paragraph: 0, text: `spice note ${n}`, note: '', created: n}))}]);
assert.equal(t.call('searchHighlights("spice")'), 'Found 5 matches for "spice": Big (highlight: "spice note 1"); Big (highlight: "spice note 2"); Big (highlight: "spice note 3"); and 2 more.');

console.log('library voice-notes-highlights checks passed.');
