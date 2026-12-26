// Tests for spokenEstimatedReadingTimeRemaining, spokenCurrentBookGenre, spokenTotalBooksInLibrary.
// Read-only on existing book data. Node only.
'use strict';
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const assert = require('node:assert/strict');

const source = fs.readFileSync(path.join(__dirname, '../../outputs/ThingsBook/app.js'), 'utf8').replace(/\r\n/g, '\n');
assert(source.includes('function spokenEstimatedReadingTimeRemaining('), 'time function present');
assert(source.includes('function spokenCurrentBookGenre('), 'genre function present');
assert(source.includes('function spokenTotalBooksInLibrary('), 'count function present');

function extract(fnName) {
  const start = source.indexOf(`\nfunction ${fnName}(`);
  const end = source.indexOf(`\nwindow.${fnName} = ${fnName};`);
  assert(start > 0 && end > start, `${fnName} found`);
  return source.slice(start, end);
}

const code = [
  extract('spokenEstimatedReadingTimeRemaining'),
  extract('spokenCurrentBookGenre'),
  extract('spokenTotalBooksInLibrary'),
].join('\n');

function run(books, session) {
  const context = {
    books,
    ThingsReader: session ? {context: () => session} : undefined,
    lastBookInProgress: () => books.find(b => b.status === 'reading') || null
  };
  vm.createContext(context);
  vm.runInContext(code, context);
  return context;
}

const books = [
  {id: 'b1', title: 'Test Book', author: 'Author', status: 'reading', pages: 250, progress: {page: 50}, genre: 'Fiction'},
  {id: 'b2', title: 'Other', status: 'unread', pages: 100},
];

{
  const ctx = run(books, {id: 'b1', location: 50});
  assert.equal(ctx.spokenEstimatedReadingTimeRemaining(), 'About 200 minutes left.');
  assert.equal(ctx.spokenCurrentBookGenre(), 'This book is Fiction.');
  assert.equal(ctx.spokenTotalBooksInLibrary(), 'You have 2 books in your library.');
}

{
  const ctx = run([], null);
  assert.equal(ctx.spokenTotalBooksInLibrary(), 'You have no books in your library.');
  assert.equal(ctx.spokenEstimatedReadingTimeRemaining(), 'No book is open.');
  assert.equal(ctx.spokenCurrentBookGenre(), 'No book is open.');
}

{
  const noGenre = [{id: 'b3', title: 'No Genre', status: 'reading', pages: 10}];
  const ctx = run(noGenre, {id: 'b3'});
  assert.equal(ctx.spokenCurrentBookGenre(), 'No genre is set for this book.');
}

console.log('library-spoken-time-genre-count: ok');
