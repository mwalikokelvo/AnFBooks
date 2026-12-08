// Tests for window.mostReadAuthor: the author with the most finished books
// (ties: most books total, then most recently finished). Node only.
'use strict';
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const assert = require('node:assert/strict');

const source = fs.readFileSync(path.join(__dirname, '../../outputs/ThingsBook/app.js'), 'utf8').replace(/\r\n/g, '\n');
assert(source.includes('window.mostReadAuthor = mostReadAuthor;'), 'mostReadAuthor is exported to window');

const start = source.indexOf('\nfunction mostReadAuthor(');
const end = source.indexOf('\nwindow.mostReadAuthor = mostReadAuthor;');
assert(start > 0 && end > start, 'mostReadAuthor is in app.js');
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
  return vm.runInContext('mostReadAuthor()', context);
};

const now = 1732428000000;
const dayMs = 86400000;
const book = (title, author, extra = {}) => ({ title, author, status: 'reading', progress: { percent: 0 }, ...extra });
const finished = (title, author, lastRead) => book(title, author, { status: 'finished', lastRead, progress: { percent: 100 } });

// Most finished books wins, and the counts are stated.
assert.equal(
  ask([
    finished('Dune', 'Frank Herbert', now - 10 * dayMs),
    finished('Dune Messiah', 'Frank Herbert', now - 8 * dayMs),
    finished('Children of Dune', 'Frank Herbert', now - 6 * dayMs),
    book('God Emperor of Dune', 'Frank Herbert'),
    finished('Neuromancer', 'William Gibson', now - 2 * dayMs),
    finished('Count Zero', 'William Gibson', now - dayMs),
  ]),
  'You have read the most by Frank Herbert — 3 finished books of the 4 books by Frank Herbert in your library.'
);

// Tie on finished books: most books total wins.
assert.equal(
  ask([
    finished('Dune', 'Frank Herbert', now - 10 * dayMs),
    finished('Dune Messiah', 'Frank Herbert', now - 8 * dayMs),
    finished('Neuromancer', 'William Gibson', now - 2 * dayMs),
    finished('Count Zero', 'William Gibson', now - dayMs),
    book('Mona Lisa Overdrive', 'William Gibson'),
    book('Burning Chrome', 'William Gibson'),
    book('Idoru', 'William Gibson'),
  ]),
  'You have read the most by William Gibson — 2 finished books of the 5 books by William Gibson in your library.'
);

// Tie on finished and total: most recently finished wins.
assert.equal(
  ask([
    finished('Dune', 'Frank Herbert', now - 10 * dayMs),
    finished('Dune Messiah', 'Frank Herbert', now - 8 * dayMs),
    finished('Neuromancer', 'William Gibson', now - 2 * dayMs),
    finished('Count Zero', 'William Gibson', now - dayMs),
  ]),
  'You have read the most by William Gibson — 2 finished books of the 2 books by William Gibson in your library.'
);

// Half-read books do not count as finished: progress alone never wins.
assert.equal(
  ask([
    book('Dune', 'Frank Herbert', { progress: { percent: 90 } }),
    book('Dune Messiah', 'Frank Herbert', { progress: { percent: 80 } }),
    finished('Neuromancer', 'William Gibson', now - dayMs),
  ]),
  'You have read the most by William Gibson — 1 finished book of the 1 book by William Gibson in your library.'
);

// No finished books, and 'Unknown author' never counts.
assert.equal(
  ask([book('Dune', 'Frank Herbert', { progress: { percent: 50 } })]),
  'You have not finished any books yet, so there is no most-read author.'
);
assert.equal(
  ask([finished('Mystery', 'Unknown author', now - dayMs)]),
  'You have not finished any books yet, so there is no most-read author.'
);
assert.equal(ask([]), 'Your library is empty.');

console.log('library-most-read-author: all assertions passed');
