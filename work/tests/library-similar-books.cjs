// Tests for window.similarBooks: up to 3 similar books from the real
// library — same series first, then same author, then most shared tags;
// never the book itself; honest "nothing similar" when there is no match.
// Node only.
'use strict';
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const assert = require('node:assert/strict');

const source = fs.readFileSync(path.join(__dirname, '../../outputs/ThingsBook/app.js'), 'utf8').replace(/\r\n/g, '\n');
assert(source.includes('window.similarBooks = similarBooks;'), 'similarBooks is exported to window');

const start = source.indexOf('\nfunction similarBooks(');
const end = source.indexOf('\nwindow.similarBooks = similarBooks;');
assert(start > 0 && end > start, 'similarBooks is in app.js');
// The voice-answer block: booksMatching and everything up to the library
// search scheduler, with the window exports stripped (as in the Grok
// branch's own test for readingPaceEstimate).
const from = source.indexOf('\nfunction booksMatching(');
const to = source.indexOf('function scheduleLibrarySearch()');
assert(from > 0 && to > from, 'the library answers are in app.js');
const code = source.slice(from, to).replace(/^window\.\w+ = \w+;$/gm, '') // strip whole-line window exports only, not assignments inside functions
  + source.slice(start, end);

const ask = books => {
  const context = { books, window: {} };
  vm.createContext(context);
  vm.runInContext(code, context);
  return vm.runInContext('similarBooks("Dune")', context);
};

const book = (title, author, extra = {}) => ({ title, author, status: 'reading', progress: { percent: 0 }, ...extra });

// Same series outranks same author outranks shared tags; the book itself is never named.
assert.equal(
  ask([
    book('Dune', 'Frank Herbert', { series: 'Dune', tags: ['sci-fi'] }),
    book('Dune Messiah', 'Frank Herbert', { series: 'Dune', tags: ['sci-fi'], rating: 5 }),
    book('Children of Dune', 'Frank Herbert', { series: 'Dune', tags: ['sci-fi'] }),
    book('The Dosadi Experiment', 'Frank Herbert', { tags: ['sci-fi'], rating: 4 }),
    book('Neuromancer', 'William Gibson', { tags: ['sci-fi', 'cyberpunk'], rating: 5 }),
    book('Pride and Prejudice', 'Jane Austen', { tags: ['classic'] }),
  ]),
  'Similar to Dune: Dune Messiah by Frank Herbert — same series, same author, shares the tag sci-fi; Children of Dune by Frank Herbert — same series, same author, shares the tag sci-fi; The Dosadi Experiment by Frank Herbert — same author, shares the tag sci-fi; and 1 more.'
);

// Shared tags alone count, and ties break by rating.
assert.equal(
  ask([
    book('Dune', 'Frank Herbert', { tags: ['sci-fi', 'desert'] }),
    book('Neuromancer', 'William Gibson', { tags: ['sci-fi'], rating: 3 }),
    book('Snow Crash', 'Neal Stephenson', { tags: ['sci-fi', 'desert'], rating: 5 }),
    book('The Hobbit', 'J.R.R. Tolkien', { tags: ['fantasy'] }),
  ]),
  'Similar to Dune: Snow Crash by Neal Stephenson — shares the tags sci-fi, desert; Neuromancer by William Gibson — shares the tag sci-fi.'
);

// A fourth match is counted, not listed.
assert.equal(
  ask([
    book('Dune', 'Frank Herbert', { series: 'Dune', tags: ['sci-fi'] }),
    book('Dune Messiah', 'Frank Herbert', { series: 'Dune' }),
    book('Children of Dune', 'Frank Herbert', { series: 'Dune' }),
    book('God Emperor of Dune', 'Frank Herbert', { series: 'Dune' }),
    book('Heretics of Dune', 'Frank Herbert', { series: 'Dune' }),
  ]),
  'Similar to Dune: Dune Messiah by Frank Herbert — same series, same author; Children of Dune by Frank Herbert — same series, same author; God Emperor of Dune by Frank Herbert — same series, same author; and 1 more.'
);

// No shared series, author or tags: honest no-match.
assert.equal(
  ask([
    book('Dune', 'Frank Herbert', { series: 'Dune', tags: ['sci-fi'] }),
    book('Pride and Prejudice', 'Jane Austen', { tags: ['classic'] }),
  ]),
  'Nothing similar to Dune in your library — no other book shares its series, author, or tags.'
);

// 'Unknown author' never counts as a shared author.
assert.equal(
  ask([
    book('Dune', 'Unknown author', { tags: ['sci-fi'] }),
    book('Mystery', 'Unknown author', { tags: ['mystery'] }),
  ]),
  'Nothing similar to Dune in your library — no other book shares its series, author, or tags.'
);

assert.equal(ask([]), 'I found no book matching "Dune" in your library.');

console.log('library-similar-books: all assertions passed');
