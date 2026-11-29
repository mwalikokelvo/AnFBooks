// Tests for new library style features: nextUnreadOnShelf, readingStreak, recommendNextBook
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const assert = require('node:assert/strict');

const source = fs.readFileSync(path.join(__dirname, '../../outputs/ThingsBook/app.js'), 'utf8');
const start = source.indexOf('function nextUnreadOnShelf');
const end = source.indexOf('window.recommendNextBook = recommendNextBook;') + 'window.recommendNextBook = recommendNextBook;'.length;
assert(start > 0 && end > start, 'new functions present');

const code = source.slice(start, end);

const ask = (books, shelves, call) => {
  const context = { books, shelves, window: {} };
  vm.createContext(context);
  vm.runInContext(code, context);
  return vm.runInContext(call, context);
};

const books = [
  { id: 'b1', title: 'Dune', author: 'Frank Herbert', status: 'reading', shelfId: 's1', progress: { percent: 40 } },
  { id: 'b2', title: 'Dune Messiah', author: 'Frank Herbert', status: 'unread', shelfId: 's1', progress: { percent: 0 } },
  { id: 'b3', title: 'Neuromancer', author: 'William Gibson', status: 'unread', shelfId: 's2' },
];
const shelves = [
  { id: 's1', name: 'Science fiction' },
  { id: 's2', name: 'Cyberpunk' },
];

assert.match(ask(books, shelves, 'nextUnreadOnShelf("science")'), /Dune Messiah/);
assert.match(ask(books, shelves, 'nextUnreadOnShelf("cyber")'), /Neuromancer/);
assert.match(ask(books, shelves, 'nextUnreadOnShelf("missing")'), /no shelf matching/);

const streak = ask(books, shelves, 'readingStreak()');
assert.match(streak, /books with recent reading activity/);

const rec = ask(books, shelves, 'recommendNextBook()');
assert.match(rec, /Dune Messiah|Neuromancer|try|enjoy starting/);

console.log('All library style feature tests passed');
