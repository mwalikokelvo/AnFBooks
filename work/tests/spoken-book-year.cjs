'use strict';
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const assert = require('node:assert/strict');

const source = fs.readFileSync(path.join(__dirname, '../../outputs/ThingsBook/app.js'), 'utf8');
const start = source.indexOf('function spokenBookYear()');
const end = source.indexOf('window.spokenBookYear = spokenBookYear;');
assert(start > 0 && end > start, 'spokenBookYear is in app.js');
const code = source.slice(start, end);

function run(books, recentBooks) {
  const context = {books, recentBooks: recentBooks || []};
  vm.createContext(context);
  vm.runInContext(code, context);
  return () => vm.runInContext('spokenBookYear()', context);
}

// Known year
let runner = run([{id: 'b1', title: 'Lantern', year: 2020}], ['b1']);
assert.equal(runner(), 'This book is from 2020.');

// No year
runner = run([{id: 'b1', title: 'Lantern'}], ['b1']);
assert.equal(runner(), 'I do not know the year for Lantern.');

// No open book
runner = run([], []);
assert.equal(runner(), 'No book is open right now.');

console.log('spoken-book-year.cjs: all checks passed');
