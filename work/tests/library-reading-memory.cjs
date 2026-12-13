// Tests for window.readingMemory ("remind me what I was reading"):
// fuller recall of the last in-progress book. Read-only.
'use strict';
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const assert = require('node:assert/strict');

const source = fs.readFileSync(path.join(__dirname, '../../outputs/ThingsBook/app.js'), 'utf8').replace(/\r\n/g, '\n');
assert(source.includes('window.readingMemory = readingMemory;'), 'readingMemory is exported to window');

const fnStart = source.indexOf('\nfunction readingMemory(');
const fnEnd = source.indexOf('\nwindow.readingMemory = readingMemory;');
assert(fnStart > 0 && fnEnd > fnStart, 'readingMemory is in app.js');
const fnCode = source.slice(fnStart, fnEnd);
const unfinishedPercentLine = source.split('\n').find(l => l.startsWith('const unfinishedPercent = ')).replace('const ', 'var ');

function run(books, lastBook) {
  const context = {
    books,
    lastBookInProgress: () => lastBook,
    spokenBy: book => book.author && book.author !== 'Unknown author' ? ` by ${book.author}` : ''
  };
  vm.createContext(context);
  vm.runInContext(unfinishedPercentLine, context); // the real helper, so an unfinished book is never spoken as 100 percent
  vm.runInContext(fnCode, context);
  return expr => vm.runInContext(expr, context);
}

const book = {title: 'Dune', author: 'Frank Herbert', pages: 400, progress: {percent: 25}, notes: 'Old note\nThe spice must flow.', status: 'reading'};
let call = run([], book);
assert.equal(call('readingMemory()'), 'You were reading Dune by Frank Herbert, 25 percent read (100 of 400 pages). Latest note: "The spice must flow.".');

call = run([], {title: 'Emma', progress: {percent: 10}, notes: ''});
assert.equal(call('readingMemory()'), 'You were reading Emma, 10 percent read.');

call = run([], null);
assert.equal(call('readingMemory()'), 'You have no books in progress.');

// Long note truncated
const long = {title: 'Long', progress: {percent: 50}, notes: 'A'.repeat(100)};
call = run([], long);
assert.equal(call('readingMemory()'), 'You were reading Long, 50 percent read. Latest note: "' + 'A'.repeat(60) + '…".');

console.log('library reading-memory checks passed.');
