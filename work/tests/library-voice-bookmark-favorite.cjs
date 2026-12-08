// Tests for window.bookmarkBook / window.markFavorite / window.unmarkFavorite:
// a bookmark persists as an updateBook patch onto the real book.bookmarks[]
// field in the reader's exact shape; a favorite persists as the `favorite` tag
// on the real book.tags[] field (no favorite field exists). The book object
// itself is never mutated in place. Node only.
'use strict';
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const assert = require('node:assert/strict');

const source = fs.readFileSync(path.join(__dirname, '../../outputs/ThingsBook/app.js'), 'utf8').replace(/\r\n/g, '\n');
for (const name of ['bookmarkBook', 'markFavorite', 'unmarkFavorite']) assert(source.includes(`window.${name} = ${name};`), `${name} is exported to window`);

const matchStart = source.indexOf('\nfunction booksMatching(');
const spokenStart = source.indexOf('\nconst spokenBy = ');
const spokenLine = source.split('\n').find(l => l.startsWith('const spokenBy = '));
const bmStart = source.indexOf('\nfunction bookmarkBook(');
const bmEnd = source.indexOf('\nwindow.bookmarkBook = bookmarkBook;');
const favStart = source.indexOf('\nfunction markFavorite(');
const favEnd = source.indexOf('\nwindow.markFavorite = markFavorite;');
const unfavStart = source.indexOf('\nfunction unmarkFavorite(');
const unfavEnd = source.indexOf('\nwindow.unmarkFavorite = unmarkFavorite;');
assert(matchStart > 0 && spokenStart > matchStart && bmStart > 0 && bmEnd > bmStart && favStart > 0 && favEnd > favStart && unfavStart > 0 && unfavEnd > unfavStart, 'bookmark/favorite helpers and their dependencies are in app.js');
const code = source.slice(matchStart, spokenStart) + spokenLine + '\n'
  + source.slice(bmStart, bmEnd) + source.slice(favStart, favEnd) + source.slice(unfavStart, unfavEnd);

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
  {id: 'b1', title: 'Dune', author: 'Frank Herbert', status: 'reading', progress: {percent: 40, location: 2, paragraph: 5}, bookmarks: [], tags: ['sci-fi']},
  {id: 'b2', title: 'Neuromancer', author: 'William Gibson', status: 'unread', progress: {percent: 0}, tags: ['favorite']},
  {id: 'b3', title: 'Short', author: 'Someone', status: 'reading', format: 'PDF', progress: {percent: 10, location: 7}},
];

// Bookmarking lands at the current reading position, in the reader's shape.
let t = run(library());
assert.equal(t.call('bookmarkBook("dune")'), 'Bookmarked Dune by Frank Herbert at chapter 3.');
assert.equal(t.patches.length, 1);
assert.equal(t.patches[0].id, 'b1');
assert.equal(t.patches[0].patch.bookmarks.length, 1);
assert.equal(t.patches[0].patch.bookmarks[0].location, 2);
assert.equal(t.patches[0].patch.bookmarks[0].paragraph, 5);
assert.equal(t.patches[0].patch.bookmarks[0].text, 'Chapter 3');
assert.equal(typeof t.patches[0].patch.bookmarks[0].id, 'string');
assert.equal(typeof t.patches[0].patch.bookmarks[0].created, 'number');
// The patch is the only write: the book object itself is untouched in place.
assert.deepEqual(t.call('books[0].bookmarks'), []);

// A PDF book bookmarks a page, and a book with no bookmarks array yet gets one.
t = run(library());
assert.equal(t.call('bookmarkBook("Short")'), 'Bookmarked Short by Someone at page 8.');
assert.equal(t.patches[0].patch.bookmarks[0].location, 7);
assert.equal(t.patches[0].patch.bookmarks[0].text, 'Page 8');

// 100 bookmarks already saved: no write, say so.
t = run([{id: 'b9', title: 'Full', author: 'A', status: 'reading', progress: {percent: 1}, bookmarks: Array.from({length: 100}, (_, i) => ({id: `m${i}`, location: 0}))}]);
assert.equal(t.call('bookmarkBook("Full")'), 'Full by A already has 100 bookmarks. Remove one before adding another.');
assert.deepEqual(t.patches, []);

// Marking a favorite adds the `favorite` tag via updateBook.
t = run(library());
assert.equal(t.call('markFavorite("dune")'), 'Marked Dune by Frank Herbert as a favorite.');
assert.deepEqual(t.patches, [{id: 'b1', patch: {tags: ['sci-fi', 'favorite']}}]);
assert.deepEqual(t.call('books[0].tags'), ['sci-fi']);

// Already a favorite: no write.
t = run(library());
assert.equal(t.call('markFavorite("Neuromancer")'), 'Neuromancer by William Gibson is already a favorite.');
assert.deepEqual(t.patches, []);

// Unmarking removes only the `favorite` tag, keeping the others.
t = run([{id: 'b2', title: 'Neuromancer', author: 'William Gibson', status: 'unread', tags: ['sci-fi', 'Favorite', 'classic']}]);
assert.equal(t.call('unmarkFavorite("Neuromancer")'), 'Removed Neuromancer by William Gibson from your favorites.');
assert.deepEqual(t.patches, [{id: 'b2', patch: {tags: ['sci-fi', 'classic']}}]);

// Not a favorite: no write.
t = run(library());
assert.equal(t.call('unmarkFavorite("dune")'), 'Dune by Frank Herbert is not marked as a favorite.');
assert.deepEqual(t.patches, []);

// Guards: unknown book, a missing query.
t = run(library());
assert.equal(t.call('bookmarkBook("xyzzy")'), 'I found no book matching "xyzzy" in your library.');
assert.equal(t.call('bookmarkBook("  ")'), 'Say the title or author of a book to bookmark.');
assert.equal(t.call('markFavorite("  ")'), 'Say the title or author of a book to mark as a favorite.');
assert.equal(t.call('unmarkFavorite("xyzzy")'), 'I found no book matching "xyzzy" in your library.');
assert.deepEqual(t.patches, []);

console.log('library voice-bookmark-favorite checks passed.');
