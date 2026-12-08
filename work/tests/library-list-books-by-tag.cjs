// Tests for window.listBooksByTag: books carrying a tag in the real
// book.tags[], best rated first; honest no-match. No genre field exists —
// tags ARE the genre mechanism. Node only.
'use strict';
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const assert = require('node:assert/strict');

const source = fs.readFileSync(path.join(__dirname, '../../outputs/ThingsBook/app.js'), 'utf8').replace(/\r\n/g, '\n');
assert(source.includes('window.listBooksByTag = listBooksByTag;'), 'listBooksByTag is exported to window');

const start = source.indexOf('\nfunction listBooksByTag(');
const end = source.indexOf('\nwindow.listBooksByTag = listBooksByTag;');
assert(start > 0 && end > start, 'listBooksByTag is in app.js');
// The voice-answer block: booksMatching and everything up to the library
// search scheduler, with the window exports stripped (as in the Grok
// branch's own test for readingPaceEstimate).
const from = source.indexOf('\nfunction booksMatching(');
const to = source.indexOf('function scheduleLibrarySearch()');
assert(from > 0 && to > from, 'the library answers are in app.js');
const code = source.slice(from, to).replace(/^window\.\w+ = \w+;$/gm, '') // strip whole-line window exports only, not assignments inside functions
  + source.slice(start, end);

const ask = (books, tag) => {
  const context = { books, window: {} };
  vm.createContext(context);
  vm.runInContext(code, context);
  return vm.runInContext(`listBooksByTag(${JSON.stringify(tag)})`, context);
};

const now = 1732428000000;
const dayMs = 86400000;
const book = (title, author, extra = {}) => ({ title, author, status: 'reading', progress: { percent: 0 }, ...extra });

// Best rated first; unrated books sort last; tag match is case-insensitive.
assert.equal(
  ask([
    book('Dune', 'Frank Herbert', { tags: ['Sci-Fi'], rating: 5, lastRead: now - 2 * dayMs }),
    book('Neuromancer', 'William Gibson', { tags: ['sci-fi'], rating: 4, lastRead: now - dayMs }),
    book('Snow Crash', 'Neal Stephenson', { tags: ['sci-fi'], lastRead: now - 3 * dayMs }),
    book('The Hobbit', 'J.R.R. Tolkien', { tags: ['fantasy'], rating: 5 }),
  ], 'SCI-FI'),
  'Books tagged sci-fi: Dune by Frank Herbert, 5 stars; Neuromancer by William Gibson, 4 stars; Snow Crash by Neal Stephenson.'
);

// A fourth match is counted, not listed.
assert.equal(
  ask([
    book('Dune', 'Frank Herbert', { tags: ['sci-fi'], rating: 5 }),
    book('Dune Messiah', 'Frank Herbert', { tags: ['sci-fi'], rating: 4 }),
    book('Children of Dune', 'Frank Herbert', { tags: ['sci-fi'], rating: 3 }),
    book('God Emperor of Dune', 'Frank Herbert', { tags: ['sci-fi'], rating: 2 }),
  ], 'sci-fi'),
  'Books tagged sci-fi: Dune by Frank Herbert, 5 stars; Dune Messiah by Frank Herbert, 4 stars; Children of Dune by Frank Herbert, 3 stars; and 1 more.'
);

// A tag that only appears inside a longer tag does not match: exact-tag match.
assert.equal(
  ask([book('Dune', 'Frank Herbert', { tags: ['science-fiction'] })], 'sci-fi'),
  'You have no books tagged "sci-fi".'
);

// No match at all, and no books at all.
assert.equal(
  ask([book('The Hobbit', 'J.R.R. Tolkien', { tags: ['fantasy'] })], 'sci-fi'),
  'You have no books tagged "sci-fi".'
);
assert.equal(ask([], 'sci-fi'), 'Your library is empty.');
assert.equal(ask([book('Dune', 'Frank Herbert', { tags: ['sci-fi'] })], ''), 'Tell me a tag to look up, for example sci-fi.');

console.log('library-list-books-by-tag: all assertions passed');
