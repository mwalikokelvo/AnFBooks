// Tests for window.whatWasThisBookAbout: honest recall of the last in-progress
// book. The library holds no description, so it must say so and report only
// title/author/year/tags/progress plus the reader's latest saved note (or
// none) — never invent what the book is about. Node only, extracts the function.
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
  { id: '1', title: 'Dune', author: 'Herbert', status: 'reading', year: 1965, tags: ['sci-fi', 'classic'], progress: { percent: 40 }, lastRead: 200, notes: 'First thought\nLoved the spice' },
  { id: '2', title: 'Other', status: 'finished', progress: { percent: 90 }, lastRead: 100 },
];
const out = run(books);
assert(out.includes('Dune'));
assert(out.includes('Herbert'));
assert(out.includes('1965'));
assert(out.includes('sci-fi'));
assert(out.includes('40 percent'));
assert(!out.includes('Other'));
assert(out.includes('holds no description'), 'says the library holds no description');
assert(!/personal story/i.test(out), 'does not invent a description');
assert(out.includes('classic'), 'reports the tags it knows');
assert(out.includes('Your latest saved note: Loved the spice.'), 'reports the latest saved note');
assert(!out.includes('First thought'), 'only the latest note, not earlier ones');

// No saved note: says so instead of inventing one.
const noNote = run([{ id: '4', title: 'Emma', author: 'Austen', status: 'reading', progress: { percent: 10 }, lastRead: 300, notes: '' }]);
assert(noNote.includes('holds no description'));
assert(noNote.includes('You have no saved note on it.'));

const none = run([{ id: '3', title: 'Done', status: 'finished', progress: { percent: 100 }, lastRead: 50 }]);
assert(none.includes('no books in progress'));

console.log('library-book-about tests passed');
