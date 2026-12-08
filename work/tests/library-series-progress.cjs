// Tests for window.seriesProgress: finished/total books in a named series,
// plus the book currently being read in it and its progress. Node only.
'use strict';
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const assert = require('node:assert/strict');

const source = fs.readFileSync(path.join(__dirname, '../../outputs/ThingsBook/app.js'), 'utf8').replace(/\r\n/g, '\n');
assert(source.includes('window.seriesProgress = seriesProgress;'), 'seriesProgress is exported to window');

const start = source.indexOf('\nfunction seriesProgress(');
const end = source.indexOf('\nwindow.seriesProgress = seriesProgress;');
assert(start > 0 && end > start, 'seriesProgress is in app.js');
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
  return vm.runInContext(`seriesProgress(${JSON.stringify(query)})`, context);
};

const now = 1732428000000;
const dayMs = 86400000;
const book = (title, extra = {}) => ({ title, author: 'Frank Herbert', series: 'Dune', status: 'reading', progress: { percent: 0 }, ...extra });

// One finished, one half read (most recently read), one unread.
assert.equal(
  ask([
    book('Dune', { status: 'finished', lastRead: now - 10 * dayMs, progress: { percent: 100 } }),
    book('Dune Messiah', { lastRead: now - 2 * dayMs, progress: { percent: 50 } }),
    book('Children of Dune', { status: 'unread', added: now - 5 * dayMs }),
  ], 'dune'),
  'In the Dune series: 1 of 3 books finished. You are currently reading Dune Messiah by Frank Herbert, 50 percent read.'
);

// All finished: no current book.
assert.equal(
  ask([
    book('Dune', { status: 'finished', lastRead: now - 10 * dayMs, progress: { percent: 100 } }),
    book('Dune Messiah', { status: 'finished', lastRead: now - 2 * dayMs, progress: { percent: 100 } }),
  ], 'Dune'),
  'In the Dune series: 2 of 2 books finished. You have finished the whole series.'
);

// None started: the current book is the most recently added, not started yet.
assert.equal(
  ask([
    book('Dune', { status: 'unread', added: now - 9 * dayMs }),
    book('Dune Messiah', { status: 'unread', added: now - dayMs }),
  ], 'dune'),
  'In the Dune series: 0 of 2 books finished. You have not started Dune Messiah by Frank Herbert yet.'
);

// No series in the library: honest no-match, not a made-up count.
assert.equal(
  ask([book('Dune', { status: 'finished', progress: { percent: 100 } })], 'Foundation'),
  'I found no books in a series matching "Foundation" in your library.'
);

// No query, and books with no series at all.
assert.equal(ask([book('Dune')], ''), 'Which series? Say a series name, for example Dune.');
assert.equal(
  ask([{ title: 'Neuromancer', author: 'William Gibson', status: 'reading', progress: { percent: 10 } }], 'dune'),
  'I found no books in a series matching "dune" in your library.'
);

// A query matching two series names answers for the exact match.
assert.equal(
  ask([
    book('Dune', { status: 'finished', progress: { percent: 100 } }),
    book('Dune Messiah', { status: 'finished', progress: { percent: 100 } }),
    book('Dune Chronicles Companion', { series: 'Dune Chronicles', status: 'unread', added: now }),
  ], 'dune'),
  'In the Dune series: 2 of 2 books finished. You have finished the whole series.'
);

console.log('library-series-progress: all assertions passed');
