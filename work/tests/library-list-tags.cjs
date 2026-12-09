// Tests for window.listTags ("what tags do I use?"): every distinct tag
// across the library with its book count, most-used first. Distinct from
// listBooksByTag and readingStatsByTag (both need a tag name) and
// recommendByMood (only matches a mood word against tags) — nothing landed
// lists the tags themselves. Node only.
'use strict';
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const assert = require('node:assert/strict');

const source = fs.readFileSync(path.join(__dirname, '../../outputs/ThingsBook/app.js'), 'utf8').replace(/\r\n/g, '\n');
assert(source.includes('window.listTags = listTags;'), 'listTags is exported to window');

const start = source.indexOf('\nfunction listTags(');
const end = source.indexOf('\nwindow.listTags = listTags;');
assert(start > 0 && end > start, 'listTags is in app.js');
// The voice-answer block: booksMatching and everything up to the library
// search scheduler, with the window exports stripped (as in the test for
// shelfProgress). listTags lives inside that block.
const from = source.indexOf('\nfunction booksMatching(');
const to = source.indexOf('function scheduleLibrarySearch()');
assert(from > 0 && to > from, 'the library answers are in app.js');
const code = source.slice(from, to).replace(/^window\.\w+ = \w+;$/gm, ''); // strip whole-line window exports only, not assignments inside functions

const ask = books => {
  const context = { books, shelves: [], window: {} };
  vm.createContext(context);
  vm.runInContext(code, context);
  return vm.runInContext('listTags()', context);
};

const book = (title, tags) => ({ title, author: 'Frank Herbert', tags });

// Most-used first; tags differing only by case count as one tag, shown
// with the casing first seen.
assert.equal(
  ask([
    book('Dune', ['Sci-Fi', 'Classic']),
    book('Dune Messiah', ['Sci-Fi']),
    book('Children of Dune', ['sci-fi', 'classic']),
  ]),
  'Your tags: Sci-Fi (3 books), Classic (2 books).'
);

// Ties break alphabetically; more than five tags get "and N more".
assert.equal(
  ask([
    book('A', ['mystery']),
    book('B', ['fantasy']),
    book('C', ['history']),
    book('D', ['poetry']),
    book('E', ['drama']),
    book('F', ['comedy']),
    book('G', ['horror']),
  ]),
  'Your tags: comedy (1 book), drama (1 book), fantasy (1 book), history (1 book), horror (1 book); and 2 more.'
);

// A book carrying the same tag twice counts once; blank tags are ignored.
assert.equal(
  ask([book('Dune', ['Sci-Fi', 'sci-fi', 'Sci-Fi', '  ', ''])],),
  'Your tags: Sci-Fi (1 book).'
);

// Empty library, and books with no tags at all.
assert.equal(ask([]), 'Your library is empty.');
assert.equal(ask([book('Dune', []), book('Dune Messiah')]), 'You have no tags yet.');

console.log('library list-tags checks passed.');
