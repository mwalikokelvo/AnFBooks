// saveReadingNote / recallReadingNotes share book.notes with the rest of the
// library: it is the "Reading note / bookmark" text field (a string, '' on
// import), edited in Book details and read by searchNotes, searchHighlights,
// the library filter and the notes sort. These checks keep the two voice
// helpers on that string instead of turning it into an array.
'use strict';
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const assert = require('node:assert/strict');

const source = fs.readFileSync(path.join(__dirname, '../../outputs/ThingsBook/app.js'), 'utf8').replace(/\r\n/g, '\n');
function slice(from, to) {
  const a = source.indexOf(from), b = source.indexOf(to, a);
  assert(a >= 0 && b > a, `found ${from.trim()}`);
  return source.slice(a, b);
}
const code = slice('\nfunction lastBookInProgress()', '\nwindow.recallReadingNotes = recallReadingNotes;')
  + slice('\nfunction searchNotes(', '\nwindow.searchNotes = searchNotes;');

function library(books) {
  const patches = [];
  const context = {
    books, window: {}, Date: {now: () => 1000},
    plural: (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`,
    // Same shape as the real updateBook: patch onto a copy, swap it into books.
    updateBook: (id, patch) => {
      patches.push(patch);
      context.books = context.books.map(b => b.id === id ? {...b, ...patch} : b);
      return Promise.resolve();
    }
  };
  vm.createContext(context);
  vm.runInContext(code + '\nthis.lib = {saveReadingNote, recallReadingNotes, searchNotes, get books() { return books; }};', context);
  return {context, patches, lib: context.lib};
}
const dune = notes => ({id: '1', title: 'Dune', status: 'reading', progress: {percent: 10}, lastRead: 200, notes});

// A book that already has a reading note typed in Book details.
{
  const {context, patches, lib} = library([dune('Continue at page 42')]);
  const out = lib.saveReadingNote('Loved the spice.');
  assert.equal(out, 'Saved note on Dune: Loved the spice.');
  assert.equal(patches.length, 1);
  assert.equal(patches[0].notes, 'Continue at page 42\nLoved the spice.', 'appends to the existing note, never loses it');
  assert.equal(typeof context.books[0].notes, 'string');
  assert.equal(lib.recallReadingNotes(), 'Notes on Dune: Loved the spice.; Continue at page 42.');
  assert.match(lib.searchNotes('spice'), /Found in 1 book: Dune/);
}

// A freshly imported book (notes: '').
{
  const {context, patches, lib} = library([dune('')]);
  assert.equal(lib.recallReadingNotes(), 'No notes saved on your current book.');
  lib.saveReadingNote('  First thought  ');
  assert.equal(patches[0].notes, 'First thought');
  assert.equal(typeof context.books[0].notes, 'string', 'book.notes stays a string');
  assert.match(lib.searchNotes('first'), /Dune/, 'searchNotes still works after a voice note');
  for (const n of ['Second', 'Third', 'Fourth']) lib.saveReadingNote(n);
  assert.equal(lib.recallReadingNotes(), 'Notes on Dune: Fourth; Third; Second and 1 more.');
}

// Empty notes and no book in progress save nothing.
{
  const {patches, lib} = library([dune('Keep me')]);
  assert.equal(lib.saveReadingNote('   '), 'Note was empty; nothing saved.');
  assert.equal(patches.length, 0);
  const none = library([{id: '2', title: 'Done', status: 'finished', progress: {percent: 100}, lastRead: 5, notes: ''}]);
  assert.equal(none.lib.saveReadingNote('x'), 'No book in progress to attach a note to.');
  assert.equal(none.patches.length, 0);
}

console.log('library-reading-note-field tests passed');
