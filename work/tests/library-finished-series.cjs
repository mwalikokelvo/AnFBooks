// Tests for window.finishedSeries ("which series have I finished?"):
// completed series across the whole library, most recently finished
// first. Distinct from seriesProgress / booksBySeries, which both need a
// series name and answer about that one series, and from shelvesSummary,
// which lists shelves, not series. Node only.
'use strict';
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const assert = require('node:assert/strict');

const source = fs.readFileSync(path.join(__dirname, '../../outputs/ThingsBook/app.js'), 'utf8').replace(/\r\n/g, '\n');
assert(source.includes('window.finishedSeries = finishedSeries;'), 'finishedSeries is exported to window');

const start = source.indexOf('\nfunction finishedSeries(');
const end = source.indexOf('\nwindow.finishedSeries = finishedSeries;');
assert(start > 0 && end > start, 'finishedSeries is in app.js');
// The voice-answer block: booksMatching and everything up to the library
// search scheduler, with the window exports stripped (as in the test for
// seriesProgress). finishedSeries lives inside that block.
const from = source.indexOf('\nfunction booksMatching(');
const to = source.indexOf('function scheduleLibrarySearch()');
assert(from > 0 && to > from, 'the library answers are in app.js');
const code = source.slice(from, to).replace(/^window\.\w+ = \w+;$/gm, ''); // strip whole-line window exports only, not assignments inside functions

const ask = (books) => {
  const context = { books, window: {} };
  vm.createContext(context);
  vm.runInContext(code, context);
  return vm.runInContext('finishedSeries()', context);
};

const now = 1732428000000;
const dayMs = 86400000;
const book = (title, extra = {}) => ({ title, author: 'Frank Herbert', series: 'Dune', status: 'reading', progress: { percent: 0 }, ...extra });

// Two completed series and one in progress: the in-progress series is
// left out, and the most recently finished series is named first.
assert.equal(
  ask([
    book('Dune', { status: 'finished', lastRead: now - 10 * dayMs, progress: { percent: 100 } }),
    book('Dune Messiah', { status: 'finished', lastRead: now - 9 * dayMs, progress: { percent: 100 } }),
    book('Foundation', { series: 'Foundation', status: 'finished', lastRead: now - 2 * dayMs, progress: { percent: 100 } }),
    book('Foundation and Empire', { series: 'Foundation', status: 'finished', lastRead: now - 5 * dayMs, progress: { percent: 100 } }),
    book('Second Foundation', { series: 'Foundation', status: 'finished', lastRead: now - 3 * dayMs, progress: { percent: 100 } }),
    book('Hyperion', { series: 'Hyperion', status: 'finished', lastRead: now - 20 * dayMs, progress: { percent: 100 } }),
    book('The Fall of Hyperion', { series: 'Hyperion', lastRead: now - dayMs, progress: { percent: 40 } }),
  ]),
  'You have finished 2 series: Foundation (3 books) and Dune (2 books).'
);

// One completed series: singular count, no "and".
assert.equal(
  ask([
    book('Dune', { status: 'finished', lastRead: now - 10 * dayMs, progress: { percent: 100 } }),
    book('Dune Messiah', { status: 'finished', lastRead: now - 9 * dayMs, progress: { percent: 100 } }),
  ]),
  'You have finished 1 series: Dune (2 books).'
);

// A lone finished book carrying a series name is not a series completed,
// and a two-book series with one book still reading is not finished.
assert.equal(
  ask([
    book('Dune', { status: 'finished', lastRead: now - 10 * dayMs, progress: { percent: 100 } }),
    book('Children of Dune', { lastRead: now - dayMs, progress: { percent: 50 } }),
  ]),
  'You have not finished any series yet.'
);

// Finished by 100 percent counts even without the finished status, and
// series grouping is case-insensitive (display name comes from the first book).
assert.equal(
  ask([
    book('Dune', { status: 'reading', lastRead: now - 10 * dayMs, progress: { percent: 100 } }),
    book('Dune Messiah', { series: 'dune', status: 'finished', lastRead: now - 9 * dayMs, progress: { percent: 100 } }),
  ]),
  'You have finished 1 series: Dune (2 books).'
);

// More than three completed series: top three named, the rest counted.
assert.equal(
  ask([
    book('Alpha 1', { series: 'Alpha', status: 'finished', lastRead: now - dayMs, progress: { percent: 100 } }),
    book('Alpha 2', { series: 'Alpha', status: 'finished', lastRead: now - 2 * dayMs, progress: { percent: 100 } }),
    book('Beta 1', { series: 'Beta', status: 'finished', lastRead: now - 2 * dayMs, progress: { percent: 100 } }),
    book('Beta 2', { series: 'Beta', status: 'finished', lastRead: now - 3 * dayMs, progress: { percent: 100 } }),
    book('Gamma 1', { series: 'Gamma', status: 'finished', lastRead: now - 3 * dayMs, progress: { percent: 100 } }),
    book('Gamma 2', { series: 'Gamma', status: 'finished', lastRead: now - 4 * dayMs, progress: { percent: 100 } }),
    book('Delta 1', { series: 'Delta', status: 'finished', lastRead: now - 4 * dayMs, progress: { percent: 100 } }),
    book('Delta 2', { series: 'Delta', status: 'finished', lastRead: now - 5 * dayMs, progress: { percent: 100 } }),
  ]),
  // One "and", before the count of the rest — never "Beta and Gamma and 1 more".
  'You have finished 4 series: Alpha (2 books), Beta (2 books), Gamma (2 books) and 1 more.'
);

// Empty library, no series at all, and series present but none finished.
assert.equal(ask([]), 'Your library is empty.');
assert.equal(
  ask([book('Dune', { series: '' }), book('Neuromancer', { series: '', author: 'William Gibson' })]),
  'You have no books in a series yet.'
);
assert.equal(
  ask([
    book('Dune', { lastRead: now - dayMs, progress: { percent: 50 } }),
    book('Dune Messiah', { status: 'unread' }),
  ]),
  'You have not finished any series yet.'
);

console.log('library finished-series checks passed.');
