// Tests for window.pagesReadOnBook ("how many pages have I read in Dune?"):
// pages read from real book.pages and progress.percent. Read-only.
'use strict';
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const assert = require('node:assert/strict');

const source = fs.readFileSync(path.join(__dirname, '../../outputs/ThingsBook/app.js'), 'utf8').replace(/\r\n/g, '\n');
assert(source.includes('window.pagesReadOnBook = pagesReadOnBook;'), 'pagesReadOnBook is exported to window');

const fnStart = source.indexOf('\nfunction pagesReadOnBook(');
const fnEnd = source.indexOf('\nwindow.pagesReadOnBook = pagesReadOnBook;');
assert(fnStart > 0 && fnEnd > fnStart, 'pagesReadOnBook is in app.js');
const fnCode = source.slice(fnStart, fnEnd);
const unfinishedPercentLine = source.split('\n').find(l => l.startsWith('const unfinishedPercent = ')).replace('const ', 'var ');

function run(books) {
  const context = {
    books,
    booksMatching: function(query) {
      const q = String(query || '').toLowerCase().trim();
      if (!q) return [];
      const found = books.filter(b => [b.title, b.author, b.series].some(v => v && v.toLowerCase().includes(q)));
      return found.sort((a,b) => (b.title?.toLowerCase() === q) - (a.title?.toLowerCase() === q) || (b.lastRead || 0) - (a.lastRead || 0));
    },
    spokenBy: book => book.author && book.author !== 'Unknown author' ? ` by ${book.author}` : '',
    plural: (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`
  };
  vm.createContext(context);
  vm.runInContext(unfinishedPercentLine, context); // the real helper, so an unfinished book is never spoken as 100 percent
  vm.runInContext(fnCode, context);
  return expr => vm.runInContext(expr, context);
}

const library = () => [
  {id: 'b1', title: 'Dune', author: 'Frank Herbert', pages: 400, progress: {percent: 25}, status: 'reading'},
  {id: 'b2', title: 'Neuromancer', author: 'William Gibson', pages: 300, progress: {percent: 0}, status: 'unread'},
  {id: 'b3', title: 'Emma', author: 'Jane Austen', pages: 500, progress: {percent: 100}, status: 'finished'},
  {id: 'b4', title: 'No Pages', author: 'Unknown', progress: {percent: 50}},
  {id: 'b5', title: 'Short', pages: 10, progress: {percent: 50.4}},
];

let call = run(library());
assert.equal(call('pagesReadOnBook("Dune")'), 'You have read about 100 pages of Dune by Frank Herbert (25 percent).');
assert.equal(call('pagesReadOnBook("neuromancer")'), 'You have not started Neuromancer by William Gibson yet (0 of 300 pages).');
assert.equal(call('pagesReadOnBook("Emma")'), 'You have read all 500 pages of Emma by Jane Austen.');
assert.equal(call('pagesReadOnBook("No Pages")'), 'I do not know the page count for No Pages by Unknown, so I cannot say how many pages you have read.');
assert.equal(call('pagesReadOnBook("Short")'), 'You have read about 5 pages of Short (50 percent).');
assert.equal(call('pagesReadOnBook("")'), 'Say the title or author of a book.');
assert.equal(call('pagesReadOnBook("Missing")'), 'I found no book matching "Missing" in your library.');

// Read-only
const books = library();
const before = JSON.stringify(books);
run(books)('pagesReadOnBook("Dune")');
assert.equal(JSON.stringify(books), before, 'pagesReadOnBook does not modify the library');

console.log('library pages-read checks passed.');
