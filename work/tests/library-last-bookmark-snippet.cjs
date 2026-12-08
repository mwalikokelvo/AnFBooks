// Tests for window.lastBookmarkSnippet: the most recent bookmark's book,
// position and excerpt, from the real book.bookmarks[] store. Node only.
'use strict';
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const assert = require('node:assert/strict');

const source = fs.readFileSync(path.join(__dirname, '../../outputs/ThingsBook/app.js'), 'utf8').replace(/\r\n/g, '\n');
assert(source.includes('window.lastBookmarkSnippet = lastBookmarkSnippet;'), 'lastBookmarkSnippet is exported to window');

const start = source.indexOf('\nfunction lastBookmarkSnippet(');
const end = source.indexOf('\nwindow.lastBookmarkSnippet = lastBookmarkSnippet;');
assert(start > 0 && end > start, 'lastBookmarkSnippet is in app.js');
// The voice-answer block: booksMatching and everything up to the library
// search scheduler, with the window exports stripped (as in the Grok
// branch's own test for readingPaceEstimate).
const from = source.indexOf('\nfunction booksMatching(');
const to = source.indexOf('function scheduleLibrarySearch()');
assert(from > 0 && to > from, 'the library answers are in app.js');
const code = source.slice(from, to).replace(/^window\.\w+ = \w+;$/gm, '') // strip whole-line window exports only, not assignments inside functions
  + source.slice(start, end);

const ask = (books, query) => {
  const context = { books, window: {} };
  vm.createContext(context);
  vm.runInContext(code, context);
  return vm.runInContext(`lastBookmarkSnippet(${JSON.stringify(query)})`, context);
};

const now = 1732428000000;
const dayMs = 86400000;
const mark = (location, text, created) => ({ id: 'm' + created, location, paragraph: 0, text, created });
const book = (title, extra = {}) => ({ title, author: 'Frank Herbert', status: 'reading', progress: { percent: 0 }, ...extra });

// Most recent bookmark across the library wins; a PDF position is a page,
// and the stored passage text is read back as the excerpt.
assert.equal(
  ask([
    book('Dune', { format: 'PDF', progress: { percent: 50 }, bookmarks: [
      mark(41, 'The spice must flow.', now - 3 * dayMs),
      mark(120, 'He who controls the spice controls the universe.', now - dayMs),
    ] }),
    book('Dune Messiah', { format: 'EPUB', progress: { percent: 20 }, bookmarks: [
      mark(5, 'An older note.', now - 2 * dayMs),
    ] }),
  ], ''),
  'Your last bookmark is in Dune by Frank Herbert, page 121: "He who controls the spice controls the universe.".'
);

// An EPUB position is a chapter, and a scoped query stays in that book.
assert.equal(
  ask([
    book('Dune', { format: 'PDF', bookmarks: [mark(120, 'Newer, but another book.', now)] }),
    book('Dune Messiah', { format: 'EPUB', progress: { percent: 20 }, bookmarks: [
      mark(5, 'An older note.', now - 2 * dayMs),
    ] }),
  ], 'messiah'),
  'Your last bookmark is in Dune Messiah by Frank Herbert, chapter 6: "An older note.".'
);

// The reader's 'Saved bookmark' placeholder is not read back as an excerpt;
// the position and progress are given instead.
assert.equal(
  ask([
    book('Dune', { format: 'PDF', progress: { percent: 50 }, bookmarks: [mark(41, 'Saved bookmark', now)] }),
  ], ''),
  'Your last bookmark is in Dune by Frank Herbert, page 42 — 50 percent read.'
);

// A book with no bookmarks says so; a query with no match says so.
assert.equal(
  ask([book('Dune', { bookmarks: [] })], 'dune'),
  'No bookmarks in Dune by Frank Herbert yet.'
);
assert.equal(
  ask([book('Dune', { bookmarks: [mark(0, 'First.', now)] })], 'Foundation'),
  'I found no book matching "Foundation" in your library.'
);

// No bookmarks anywhere, and an empty library.
assert.equal(
  ask([book('Dune', { bookmarks: [] }), book('Dune Messiah')], ''),
  'You have no bookmarks yet. Open a book and tap the bookmark button to save one.'
);
assert.equal(ask([], ''), 'Your library is empty.');

console.log('library-last-bookmark-snippet: all assertions passed');
