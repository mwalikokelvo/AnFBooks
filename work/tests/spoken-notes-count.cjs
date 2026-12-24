'use strict';
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const assert = require('node:assert/strict');

const source = fs.readFileSync(path.join(__dirname, '../../outputs/ThingsBook/app.js'), 'utf8');
const start = source.indexOf('function spokenNotesCount()');
const end = source.indexOf('window.spokenNotesCount = spokenNotesCount;');
assert(start > 0 && end > start, 'spokenNotesCount is in app.js');
const code = source.slice(start, end);

function run(books, recentBooks) {
  const context = {books, recentBooks: recentBooks || []};
  vm.createContext(context);
  vm.runInContext(code, context);
  return () => vm.runInContext('spokenNotesCount()', context);
}

// Two notes
let runner = run([{id: 'b1', title: 'Lantern', notes: 'Note one\nNote two'}], ['b1']);
assert.equal(runner(), 'You have 2 notes on Lantern.');

// No notes
runner = run([{id: 'b1', title: 'Lantern'}], ['b1']);
assert.equal(runner(), 'You have no notes on Lantern.');

// No open book
runner = run([], []);
assert.equal(runner(), 'No book is open right now.');

console.log('spoken-notes-count.cjs: all checks passed');
