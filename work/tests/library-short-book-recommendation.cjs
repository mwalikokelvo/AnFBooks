// Tests for window.recommendShortBook: the shortest unfinished book with a
// real page count, under maxPages (default 150).
// Node only.
'use strict';
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const assert = require('node:assert/strict');

const source = fs.readFileSync(path.join(__dirname, '../../outputs/ThingsBook/app.js'), 'utf8').replace(/\r\n/g, '\n');
assert(source.includes('window.recommendShortBook = recommendShortBook;'), 'recommendShortBook is exported to window');

const start = source.indexOf('\nfunction recommendShortBook(');
const end = source.indexOf('\nwindow.recommendShortBook = recommendShortBook;');
assert(start > 0 && end > start, 'recommendShortBook is in app.js');
const lines = source.split('\n');
const spokenByLine = lines.find(l => l.startsWith('const spokenBy = '));
const pluralLine = lines.find(l => l.startsWith('const plural = '));
const timeLeftLine = lines.find(l => l.startsWith('const timeLeft = '));
const readingMinutesLeftLine = lines.find(l => l.startsWith('function readingMinutesLeft('));
assert(spokenByLine && pluralLine && timeLeftLine && readingMinutesLeftLine, 'helpers are in app.js');
const code = [spokenByLine, pluralLine, timeLeftLine, readingMinutesLeftLine].join('\n') + '\n' + source.slice(start, end);

const ask = (books, maxPages) => {
  const context = { books, window: {} };
  vm.createContext(context);
  vm.runInContext(code, context);
  return vm.runInContext(`recommendShortBook(${maxPages})`, context);
};

const book = (title, pages, extra = {}) => ({ title, author: 'Author', status: 'reading', progress: { percent: 0 }, pages, ...extra });

// Shortest first: 90 pages beats 120 and 400; time is 90 pages at 1.5 min/page.
assert.equal(
  ask([book('Long', 400), book('Mid', 120, { rating: 3 }), book('Shorty', 90, { rating: 5 })], undefined),
  'How about Shorty by Author? It is 90 pages, about 2 hours 15 minutes to finish.'
);

// Same page count: the best rated wins.
assert.equal(
  ask([book('Plain', 100, { rating: 2 }), book('Loved', 100, { rating: 5 })], undefined),
  'How about Loved by Author? It is 100 pages, about 2 hours 30 minutes to finish.'
);

// A custom limit reaches longer books: 200 pages at 1.5 min/page is 5 hours.
assert.equal(
  ask([book('Mid', 120), book('Longer', 200)], 250),
  'How about Mid by Author? It is 120 pages, about 3 hours to finish.'
);
assert.equal(
  ask([book('Longer', 200)], 250),
  'How about Longer by Author? It is 200 pages, about 5 hours to finish.'
);

// Time left counts only the pages remaining: half-read 100-page book, 75 minutes.
assert.equal(
  ask([book('Half', 100, { progress: { percent: 50 } })], undefined),
  'How about Half by Author? It is 100 pages, about 1 hour 15 minutes to finish.'
);

// Finished books, books over the limit, and books with no page count are
// never candidates — a book with no page count is unknown, not short.
assert.equal(
  ask([
    book('Finished Short', 80, { status: 'finished', progress: { percent: 100 } }),
    book('Too Long', 400),
    { title: 'No Pages', author: 'Author', status: 'reading', progress: { percent: 0 } },
  ], undefined),
  'I could not find an unfinished book under 150 pages with a known page count.'
);

// An invalid limit falls back to 150.
assert.equal(
  ask([book('Shorty', 90)], 0),
  'How about Shorty by Author? It is 90 pages, about 2 hours 15 minutes to finish.'
);

// Empty library.
assert.equal(ask([], undefined), 'Your library is empty.');

console.log('library-short-book-recommendation test passed');
