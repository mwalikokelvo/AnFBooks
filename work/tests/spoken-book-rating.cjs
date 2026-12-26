'use strict';
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const assert = require('node:assert/strict');

const source = fs.readFileSync(path.join(__dirname, '../../outputs/ThingsBook/app.js'), 'utf8');
const start = source.indexOf('function spokenBookRating()');
const end = source.indexOf('window.spokenBookRating = spokenBookRating;');
assert(start > 0 && end > start, 'spokenBookRating is in app.js');
const code = source.slice(start, end);

function run(books, recentBooks) {
  const context = {books, recentBooks: recentBooks || []};
  vm.createContext(context);
  vm.runInContext(code, context);
  return () => vm.runInContext('spokenBookRating()', context);
}

// Rated 4
let runner = run([{id: 'b1', title: 'Lantern', rating: 4}], ['b1']);
assert.equal(runner(), 'You rated Lantern 4 stars.');

// Not rated
runner = run([{id: 'b1', title: 'Lantern'}], ['b1']);
assert.equal(runner(), 'You have not rated Lantern.');

// No open book
runner = run([], []);
assert.equal(runner(), 'No book is open right now.');

console.log('spoken-book-rating.cjs: all checks passed');
