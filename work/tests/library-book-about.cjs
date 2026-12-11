// Tests for window.whatWasThisBookAbout: short original recall of the last
// in-progress book from title/author/tags/year. Node only, extracts the function.
'use strict';
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const assert = require('node:assert/strict');

const source = fs.readFileSync(path.join(__dirname, '../../outputs/ThingsBook/app.js'), 'utf8').replace(/\r\n/g, '\n');
assert(source.includes('window.whatWasThisBookAbout = whatWasThisBookAbout;'), 'whatWasThisBookAbout is exported to window');

const lastStart = source.indexOf('\nfunction lastBookInProgress()');
const fnEnd = source.indexOf('\nwindow.whatWasThisBookAbout = whatWasThisBookAbout;');
assert(lastStart > 0 && fnEnd > lastStart, 'function present');
const code = source.slice(lastStart, fnEnd);

function run(books) {
  const context = {books, window: {}};
  vm.createContext(context);
  vm.runInContext(code, context);
  return context.whatWasThisBookAbout();
}

const books = [
  { id: '1', title: 'Dune', author: 'Herbert', status: 'reading', year: 1965, tags: ['sci-fi', 'classic'], progress: { percent: 40 }, lastRead: 200 },
  { id: '2', title: 'Other', status: 'finished', progress: { percent: 90 }, lastRead: 100 },
];
const out = run(books);
assert(out.includes('Dune'));
assert(out.includes('Herbert'));
assert(out.includes('1965'));
assert(out.includes('sci-fi'));
assert(out.includes('40 percent'));
assert(!out.includes('Other'));

const none = run([{ id: '3', title: 'Done', status: 'finished', progress: { percent: 100 }, lastRead: 50 }]);
assert(none.includes('no books in progress'));

console.log('library-book-about tests passed');
