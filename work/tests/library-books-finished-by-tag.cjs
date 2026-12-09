// Tests for window.booksFinishedByTag: how many of one named tag's
// books are finished, plus the most recently finished title.
// Node only.
'use strict';
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const assert = require('node:assert/strict');

const source = fs.readFileSync(path.join(__dirname, '../../outputs/ThingsBook/app.js'), 'utf8').replace(/\r\n/g, '\n');
assert(source.includes('window.booksFinishedByTag = booksFinishedByTag;'), 'booksFinishedByTag is exported to window');

const pluralLine = source.split('\n').find(l => l.startsWith('const plural = '));
const start = source.indexOf('\nfunction booksFinishedByTag(');
const end = source.indexOf('\nwindow.booksFinishedByTag = booksFinishedByTag;');
assert(start > 0 && end > start, 'booksFinishedByTag is in app.js');
const code = pluralLine + '\n' + source.slice(start, end);

const ask = (books, call) => { const context = {books}; vm.createContext(context); vm.runInContext(code, context); return vm.runInContext(call, context); };

const library = [
  {title: 'The Name of the Wind', author: 'Patrick Rothfuss', tags: ['fantasy'], status: 'finished', progress: {percent: 100}, finishedAt: 1700000000000},
  {title: 'The Wise Man\'s Fear', author: 'Patrick Rothfuss', tags: ['Fantasy'], status: 'finished', progress: {percent: 100}, finishedAt: 1710000000000},
  {title: 'The Slow Regard of Silent Things', author: 'Patrick Rothfuss', tags: ['fantasy'], status: 'finished', progress: {percent: 100}, finishedAt: 1690000000000},
  {title: 'The Doors of Stone', author: 'Patrick Rothfuss', tags: ['fantasy'], status: 'reading', progress: {percent: 40}, lastRead: 1720000000000},
  {title: 'Dune', author: 'Frank Herbert', tags: ['sci-fi'], status: 'finished', progress: {percent: 100}, finishedAt: 1705000000000},
];

// Finished count plus the most recently finished title.
assert.equal(ask(library, "booksFinishedByTag('fantasy')"),
  'You have finished 3 fantasy books. Most recently finished: The Wise Man\'s Fear.');

// Case-insensitive match, same as listBooksByTag.
assert.equal(ask(library, "booksFinishedByTag('FANTASY')"),
  'You have finished 3 fantasy books. Most recently finished: The Wise Man\'s Fear.');
assert.equal(ask(library, "booksFinishedByTag('sci-fi')"),
  'You have finished 1 sci-fi book. Most recently finished: Dune.');

// Exact tag match, not substring: 'fantasy-adventure' is a different tag.
assert.equal(ask([
  {title: 'A', tags: ['fantasy-adventure'], status: 'finished', progress: {percent: 100}},
], "booksFinishedByTag('fantasy')"),
  'You have not finished any books tagged fantasy yet.');

// A book at 100 percent counts as finished even without the finished status.
assert.equal(ask([
  {title: 'A', tags: ['fantasy'], status: 'reading', progress: {percent: 100}, lastRead: 1000},
], "booksFinishedByTag('fantasy')"),
  'You have finished 1 fantasy book. Most recently finished: A.');

// A book carrying the same tag twice counts once.
assert.equal(ask([
  {title: 'A', tags: ['fantasy', 'Fantasy'], status: 'finished', progress: {percent: 100}},
], "booksFinishedByTag('fantasy')"),
  'You have finished 1 fantasy book. Most recently finished: A.');

// Tag present but none finished yet, no such tag, empty query, empty library.
assert.equal(ask([
  {title: 'A', tags: ['fantasy'], status: 'reading', progress: {percent: 10}, lastRead: 1000},
], "booksFinishedByTag('fantasy')"),
  'You have not finished any books tagged fantasy yet.');
assert.equal(ask(library, "booksFinishedByTag('romance')"),
  'You have not finished any books tagged romance yet.');
assert.equal(ask(library, "booksFinishedByTag('')"), 'Say a tag to look up.');
assert.equal(ask(library, "booksFinishedByTag()"), 'Say a tag to look up.');
assert.equal(ask([], "booksFinishedByTag('fantasy')"),
  'You have not finished any books tagged fantasy yet.');

console.log('booksFinishedByTag: all assertions passed');
