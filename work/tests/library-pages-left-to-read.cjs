// Tests for window.pagesLeftToRead ("how much do I still have to read?"):
// total pages left across all unfinished books, from the real book.pages
// and progress, plus the time at the library's 1.5 minutes a page.
// Distinct from readingPaceEstimate / estimatedTimeLeft, which answer
// for one book, and from pagesReadThisMonth, which counts pages already
// read. Read-only; nothing is written. Node only.
'use strict';
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const assert = require('node:assert/strict');

const source = fs.readFileSync(path.join(__dirname, '../../outputs/ThingsBook/app.js'), 'utf8').replace(/\r\n/g, '\n');
assert(source.includes('window.pagesLeftToRead = pagesLeftToRead;'), 'pagesLeftToRead is exported to window');

const matchStart = source.indexOf('\nfunction booksMatching(');
const spokenStart = source.indexOf('\nconst spokenBy = ');
const spokenLine = source.split('\n').find(l => l.startsWith('const spokenBy = '));
const pluralLine = source.split('\n').find(l => l.startsWith('const plural = '));
const timeLeftLine = source.split('\n').find(l => l.startsWith('const timeLeft = '));
const fnStart = source.indexOf('\nfunction pagesLeftToRead(');
const fnEnd = source.indexOf('\nwindow.pagesLeftToRead = pagesLeftToRead;');
assert(matchStart > 0 && spokenStart > matchStart && fnStart > 0 && fnEnd > fnStart, 'pagesLeftToRead and its dependencies are in app.js');
assert(timeLeftLine, 'timeLeft helper is in app.js');
const code = source.slice(matchStart, spokenStart) + spokenLine + '\n' + pluralLine + '\n' + timeLeftLine + '\n'
  + source.slice(fnStart, fnEnd);

function run(books) {
  const context = {books};
  vm.createContext(context);
  vm.runInContext(code, context);
  return {call: (expr) => vm.runInContext(expr, context)};
}

// Finished books are excluded; a book with no known page count is left
// out and counted in the note instead of being guessed at.
let t = run([
  {id: 'b1', title: 'Dune', author: 'Frank Herbert', status: 'reading', pages: 600, progress: {percent: 50}},
  {id: 'b2', title: 'Neuromancer', author: 'William Gibson', status: 'unread', pages: 300, progress: {percent: 0}},
  {id: 'b3', title: 'Short', author: 'Someone', status: 'finished', pages: 100, progress: {percent: 100}},
  {id: 'b4', title: 'Unknown', author: 'Someone', status: 'reading', progress: {percent: 50}},
]);
assert.equal(t.call('pagesLeftToRead()'),
  'You have 600 pages left to read across 3 unfinished books — about 15 hours at about 1.5 minutes a page. 1 book has no known page count and was left out.');

// Empty library, everything finished, and no known page counts at all.
t = run([]);
assert.equal(t.call('pagesLeftToRead()'), 'Your library is empty.');
t = run([{id: 'b1', title: 'Done', author: 'A', status: 'finished', pages: 200, progress: {percent: 100}}]);
assert.equal(t.call('pagesLeftToRead()'), 'You have finished every book in your library.');
t = run([
  {id: 'b1', title: 'NoPages1', author: 'A', status: 'reading', progress: {percent: 10}},
  {id: 'b2', title: 'NoPages2', author: 'B', status: 'unread', progress: {percent: 0}},
]);
assert.equal(t.call('pagesLeftToRead()'),
  'I cannot tell how many pages you have left — none of your 2 unfinished books has a known page count.');

// One book: hours and minutes are both spoken, and a fractional
// remaining page count is rounded once, on the total.
t = run([{id: 'b1', title: 'Solo', author: 'A', status: 'reading', pages: 120, progress: {percent: 25}}]);
assert.equal(t.call('pagesLeftToRead()'),
  'You have 90 pages left to read across 1 unfinished book — about 2 hours 15 minutes at about 1.5 minutes a page.');
t = run([{id: 'b1', title: 'Odd', author: 'A', status: 'reading', pages: 101, progress: {percent: 50}}]);
assert.equal(t.call('pagesLeftToRead()'),
  'You have 51 pages left to read across 1 unfinished book — about 1 hour 17 minutes at about 1.5 minutes a page.');

// Known page counts whose remaining pages round to 0 (a book 99.9 percent
// read) must not be reported as having no known page count.
t = run([{id: 'b1', title: 'Almost', author: 'A', status: 'reading', pages: 100, progress: {percent: 99.9}}]);
assert.equal(t.call('pagesLeftToRead()'),
  'You have less than a page left to read across 1 unfinished book.');
t = run([
  {id: 'b1', title: 'Almost', author: 'A', status: 'reading', pages: 100, progress: {percent: 99.9}},
  {id: 'b2', title: 'NoPages', author: 'B', status: 'reading', progress: {percent: 10}},
]);
assert.equal(t.call('pagesLeftToRead()'),
  'You have less than a page left to read across 2 unfinished books. 1 book has no known page count and was left out.');

console.log('library pages-left-to-read checks passed.');
