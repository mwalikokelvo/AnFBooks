// Tests for window.duplicateBooks: groups of books sharing the same title
// and author (most copies first, up to three groups, with "and N more").
// Node only.
'use strict';
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const assert = require('node:assert/strict');

const source = fs.readFileSync(path.join(__dirname, '../../outputs/ThingsBook/app.js'), 'utf8').replace(/\r\n/g, '\n');
assert(source.includes('window.duplicateBooks = duplicateBooks;'), 'duplicateBooks is exported to window');

const spokenLine = source.split('\n').find(l => l.startsWith('const spokenBy = '));
const pluralLine = source.split('\n').find(l => l.startsWith('const plural = '));
const start = source.indexOf('\nfunction duplicateBooks(');
const end = source.indexOf('\nwindow.duplicateBooks = duplicateBooks;');
assert(start > 0 && end > start, 'duplicateBooks is in app.js');
const code = spokenLine + '\n' + pluralLine + '\n' + source.slice(start, end);

const ask = (books, call) => { const context = {books}; vm.createContext(context); vm.runInContext(code, context); return vm.runInContext(call, context); };

const library = [
  {title: 'Dune', author: 'Frank Herbert', status: 'finished', progress: {percent: 100}},
  {title: 'dune', author: 'Frank Herbert', status: 'finished', progress: {percent: 100}},
  {title: 'The Hobbit', author: 'J. R. R. Tolkien', status: 'finished', progress: {percent: 100}},
  {title: 'The Hobbit', author: 'J. R. R. Tolkien', status: 'finished', progress: {percent: 100}},
  {title: 'The Hobbit', author: 'J. R. R. Tolkien', status: 'reading', progress: {percent: 40}},
  {title: 'Foundation', author: 'Isaac Asimov', status: 'finished', progress: {percent: 100}},
  {title: 'Foundation', author: 'Someone Else', status: 'finished', progress: {percent: 100}},
  {title: 'Gone Girl', author: 'Gillian Flynn', status: 'finished', progress: {percent: 100}},
];

// Titles match case-insensitively, so 'dune' joins 'Dune'; the same title
// by a different author is not a duplicate. Most copies first.
assert.equal(ask(library, 'duplicateBooks()'),
  'You have 2 duplicate books: The Hobbit by J. R. R. Tolkien (3 copies); Dune by Frank Herbert (2 copies).');

// No duplicates at all.
assert.equal(ask([
  {title: 'Dune', author: 'Frank Herbert', status: 'finished', progress: {percent: 100}},
  {title: 'Foundation', author: 'Isaac Asimov', status: 'finished', progress: {percent: 100}},
], 'duplicateBooks()'),
  'You have no duplicate books in your library.');

// Empty library.
assert.equal(ask([], 'duplicateBooks()'), 'Your library is empty.');

// More than three duplicate groups: alphabetical within the same count,
// with "and N more" for the rest.
const many = [];
for (const t of ['Alpha', 'Beta', 'Delta', 'Gamma']) {
  many.push({title: t, author: `Author ${t[0]}`, status: 'finished', progress: {percent: 100}});
  many.push({title: t, author: `Author ${t[0]}`, status: 'finished', progress: {percent: 100}});
}
assert.equal(ask(many, 'duplicateBooks()'),
  'You have 4 duplicate books: Alpha by Author A (2 copies); Beta by Author B (2 copies); Delta by Author D (2 copies); and 1 more.');

// "Unknown author" is never spoken, and a book with no title cannot group.
assert.equal(ask([
  {title: 'Untitled', author: 'Unknown author', status: 'unread', progress: {percent: 0}},
  {title: 'Untitled', author: 'Unknown author', status: 'unread', progress: {percent: 0}},
  {title: '', author: 'Someone', status: 'unread', progress: {percent: 0}},
  {author: 'Someone', status: 'unread', progress: {percent: 0}},
], 'duplicateBooks()'),
  'You have 1 duplicate book: Untitled (2 copies).');

console.log('PASS: duplicateBooks groups by title+author (case-insensitive), most copies first, same title by a different author is not a duplicate, "Unknown author" is never spoken, title-less books never group, and the empty / no-duplicate / more-than-three answers are honest.');
