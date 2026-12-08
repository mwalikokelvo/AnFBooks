// Tests for window.randomUnfinishedBook: a genuinely random unfinished book.
// Node only.
'use strict';
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const assert = require('node:assert/strict');

const source = fs.readFileSync(path.join(__dirname, '../../outputs/ThingsBook/app.js'), 'utf8').replace(/\r\n/g, '\n');
assert(source.includes('window.randomUnfinishedBook = randomUnfinishedBook;'), 'randomUnfinishedBook is exported to window');

const start = source.indexOf('\nfunction randomUnfinishedBook(');
const end = source.indexOf('\nwindow.randomUnfinishedBook = randomUnfinishedBook;');
assert(start > 0 && end > start, 'randomUnfinishedBook is in app.js');
const spokenByLine = source.split('\n').find(l => l.startsWith('const spokenBy = '));
const unfinishedPercentLine = source.split('\n').find(l => l.startsWith('const unfinishedPercent = '));
assert(spokenByLine && unfinishedPercentLine, 'helpers are in app.js');
const code = spokenByLine + '\n' + unfinishedPercentLine + '\n' + source.slice(start, end);

const ask = books => {
  const context = { books, window: {} };
  vm.createContext(context);
  vm.runInContext(code, context);
  return vm.runInContext('randomUnfinishedBook()', context);
};

const library = [
  { title: 'Dune', author: 'Frank Herbert', status: 'reading', progress: { percent: 50 } },
  { title: 'Neuromancer', author: 'William Gibson', status: 'unread', progress: { percent: 0 } },
];

// The answer names one of the unfinished books, with its progress.
assert.match(
  ask(library),
  /^How about (Dune by Frank Herbert, 50 percent read|Neuromancer by William Gibson, not started)\?$/
);

// Genuinely random per call, not the same pick every time: over 100 calls
// both unfinished books must appear (p ~ 2^-99 of missing one by chance).
const seen = new Set();
for (let i = 0; i < 100; i++) seen.add(ask(library));
assert.equal(seen.size, 2, `expected both unfinished books across 100 calls, saw ${seen.size}`);

// Finished books are never picked, however many there are.
const withFinished = [
  ...library,
  { title: 'Done One', author: 'Author', status: 'finished', progress: { percent: 100 } },
  { title: 'Done Two', author: 'Author', status: 'finished', progress: { percent: 100 } },
];
for (let i = 0; i < 50; i++) assert.doesNotMatch(ask(withFinished), /Done/);

// Empty library, and a library with everything finished.
assert.equal(ask([]), 'Your library is empty.');
assert.equal(
  ask([{ title: 'Done', author: 'Author', status: 'finished', progress: { percent: 100 } }]),
  'You have finished every book in your library.'
);

console.log('library-random-unfinished-book test passed');
