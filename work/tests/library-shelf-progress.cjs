// Tests for window.shelfProgress ("how far along am I on my Sci-fi shelf?"):
// finished count, percent complete, and average progress for one named
// shelf. Distinct from shelvesSummary (book counts only), libraryCompletion
// (whole library), and nextUnreadOnShelf (names one book). Node only.
'use strict';
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const assert = require('node:assert/strict');

const source = fs.readFileSync(path.join(__dirname, '../../outputs/ThingsBook/app.js'), 'utf8').replace(/\r\n/g, '\n');
assert(source.includes('window.shelfProgress = shelfProgress;'), 'shelfProgress is exported to window');

const start = source.indexOf('\nfunction shelfProgress(');
const end = source.indexOf('\nwindow.shelfProgress = shelfProgress;');
assert(start > 0 && end > start, 'shelfProgress is in app.js');
// The voice-answer block: booksMatching and everything up to the library
// search scheduler, with the window exports stripped (as in the test for
// finishedSeries). shelfProgress lives inside that block.
const from = source.indexOf('\nfunction booksMatching(');
const to = source.indexOf('function scheduleLibrarySearch()');
assert(from > 0 && to > from, 'the library answers are in app.js');
const code = source.slice(from, to).replace(/^window\.\w+ = \w+;$/gm, ''); // strip whole-line window exports only, not assignments inside functions

const ask = (books, shelves) => {
  const context = { books, shelves, window: {} };
  vm.createContext(context);
  vm.runInContext(code, context);
  return vm.runInContext('shelfProgress("Sci-fi")', context);
};

const shelves = [{ id: 's1', name: 'Sci-fi' }, { id: 's2', name: 'Classics' }];
const book = (title, extra = {}) => ({ title, author: 'Frank Herbert', shelfId: 's1', status: 'reading', progress: { percent: 0 }, ...extra });

// One of three finished: percent complete and average progress both reported.
assert.equal(
  ask([
    book('Dune', { status: 'finished', progress: { percent: 100 } }),
    book('Dune Messiah', { progress: { percent: 50 } }),
    book('Children of Dune'),
  ], shelves),
  'On Sci-fi: 1 of 3 books finished — 33 percent complete, averaging 50 percent read.'
);

// Every book finished: the all-finished sentence, no average.
assert.equal(
  ask([
    book('Dune', { status: 'finished', progress: { percent: 100 } }),
    book('Dune Messiah', { status: 'finished', progress: { percent: 100 } }),
  ], shelves),
  'On Sci-fi: all 2 books finished — 100 percent complete.'
);

// Finished by 100 percent counts even without the finished status, and
// progress above 100 is clamped when averaging, as in readingStats.
assert.equal(
  ask([
    book('Dune', { progress: { percent: 100 } }),
    book('Dune Messiah', { progress: { percent: 120 } }),
  ], shelves),
  'On Sci-fi: all 2 books finished — 100 percent complete.'
);

// The clamp is visible only when the average is spoken: on a shelf that is
// only partly finished, a book at 120 percent averages as 100, so 120 and 0
// average 50, not 60.
assert.equal(
  ask([
    book('Dune', { progress: { percent: 120 } }),
    book('Dune Messiah', { progress: { percent: 0 } }),
  ], shelves),
  'On Sci-fi: 1 of 2 books finished — 50 percent complete, averaging 50 percent read.'
);

// Books on another shelf do not count toward this shelf.
assert.equal(
  ask([
    book('Dune', { status: 'finished', progress: { percent: 100 } }),
    book('Pride and Prejudice', { shelfId: 's2', author: 'Jane Austen', status: 'finished', progress: { percent: 100 } }),
    book('Dune Messiah', { progress: { percent: 20 } }),
  ], shelves),
  'On Sci-fi: 1 of 2 books finished — 50 percent complete, averaging 60 percent read.'
);

// Empty shelf, unknown shelf, and no shelves at all.
assert.equal(ask([], shelves), 'Sci-fi is empty.');
assert.equal(
  ask([book('Dune')], [{ id: 's2', name: 'Classics' }]),
  'No shelf matching "Sci-fi" found.'
);
assert.equal(ask([book('Dune')], []), 'No shelf matching "Sci-fi" found.');

// No shelf name: the prompt, not a crash.
{
  const context = { books: [book('Dune')], shelves, window: {} };
  vm.createContext(context);
  vm.runInContext(code, context);
  assert.equal(vm.runInContext('shelfProgress("")', context), 'Say the name of a shelf.');
  assert.equal(vm.runInContext('shelfProgress("sci")', context), 'On Sci-fi: 0 of 1 book finished — 0 percent complete, averaging 0 percent read.');
}

console.log('library shelf-progress checks passed.');
