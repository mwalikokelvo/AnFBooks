// Tests for window.nextUnreadOnShelf: the next unread book on a named shelf.
// Node only.
'use strict';
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const assert = require('node:assert/strict');

const source = fs.readFileSync(path.join(__dirname, '../../outputs/ThingsBook/app.js'), 'utf8').replace(/\r\n/g, '\n');
assert(source.includes('window.nextUnreadOnShelf = nextUnreadOnShelf;'), 'nextUnreadOnShelf is exported to window');

const start = source.indexOf('\nfunction nextUnreadOnShelf(');
const end = source.indexOf('\nwindow.nextUnreadOnShelf = nextUnreadOnShelf;');
assert(start > 0 && end > start, 'nextUnreadOnShelf is in app.js');
const lines = source.split('\n');
const spokenByLine = lines.find(l => l.startsWith('const spokenBy = '));
assert(spokenByLine, 'spokenBy helper is in app.js');
const code = spokenByLine + '\n' + source.slice(start, end);

const ask = (books, shelves, shelfName) => {
  const context = { books, shelves, window: {} };
  vm.createContext(context);
  vm.runInContext(code, context);
  return vm.runInContext(`nextUnreadOnShelf(${JSON.stringify(shelfName)})`, context);
};

const shelves = [
  { id: 's1', name: 'Science fiction' },
  { id: 's2', name: 'Cyberpunk' },
  { id: 's3', name: 'Empty shelf' },
];
const book = (title, shelfId, extra = {}) => ({ title, author: 'Author', status: 'unread', progress: { percent: 0 }, shelfId, ...extra });

// An unread book wins over a part-read book on the same shelf.
assert.equal(
  ask([
    book('Dune', 's1', { status: 'reading', progress: { percent: 40 } }),
    book('Dune Messiah', 's1'),
    book('Neuromancer', 's2'),
  ], shelves, 'science'),
  'Next unread on Science fiction: Dune Messiah by Author.'
);

// Shelf name matches case-insensitively, by substring.
assert.equal(
  ask([book('Neuromancer', 's2')], shelves, 'CYBER'),
  'Next unread on Cyberpunk: Neuromancer by Author.'
);

// Among unread books the best rated wins, then the most recently added.
assert.equal(
  ask([
    book('Plain', 's1', { rating: 2, added: 300 }),
    book('Loved', 's1', { rating: 5, added: 100 }),
    book('Newer', 's1', { rating: 5, added: 400 }),
  ], shelves, 'science'),
  'Next unread on Science fiction: Newer by Author.'
);

// Finished books are never picked.
assert.equal(
  ask([
    book('Done', 's1', { status: 'finished', progress: { percent: 100 }, rating: 5 }),
    book('To Read', 's1'),
  ], shelves, 'science'),
  'Next unread on Science fiction: To Read by Author.'
);

// No shelf matches.
assert.equal(ask([book('Dune', 's1')], shelves, 'missing'), 'No shelf matching "missing" found.');

// The shelf exists but has no books.
assert.equal(ask([book('Dune', 's1')], shelves, 'empty'), 'Empty shelf is empty.');

// The shelf has books but every one is started or finished.
assert.equal(
  ask([
    book('Dune', 's1', { status: 'reading', progress: { percent: 40 } }),
    book('Done', 's1', { status: 'finished', progress: { percent: 100 } }),
  ], shelves, 'science'),
  'Every book on Science fiction is started or finished.'
);

// No shelf name given.
assert.equal(ask([book('Dune', 's1')], shelves, ''), 'Say the name of a shelf.');

console.log('library-next-unread-on-shelf test passed');
