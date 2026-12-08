// Tests for window.unratedBooks: books with no rating at all, most
// recently read first. Node only.
'use strict';
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const assert = require('node:assert/strict');

const source = fs.readFileSync(path.join(__dirname, '../../outputs/ThingsBook/app.js'), 'utf8').replace(/\r\n/g, '\n');
assert(source.includes('window.unratedBooks = unratedBooks;'), 'unratedBooks is exported to window');

const spokenLine = source.split('\n').find(l => l.startsWith('const spokenBy = '));
const pluralLine = source.split('\n').find(l => l.startsWith('const plural = '));
const start = source.indexOf('\nfunction unratedBooks(');
const end = source.indexOf('\nwindow.unratedBooks = unratedBooks;');
assert(start > 0 && end > start, 'unratedBooks is in app.js');
const code = spokenLine + '\n' + pluralLine + '\n' + source.slice(start, end);

const ask = (books, call) => { const context = {books}; vm.createContext(context); vm.runInContext(code, context); return vm.runInContext(call, context); };

const library = [
  {title: 'Dune', author: 'Frank Herbert', status: 'finished', progress: {percent: 100}, rating: 5},
  {title: 'Neuromancer', author: 'William Gibson', status: 'unread', progress: {percent: 0}, rating: 4},
  {title: 'The Left Hand of Darkness', author: 'Ursula K. Le Guin', status: 'finished', progress: {percent: 100}, rating: 3},
];
const withUnrated = [...library,
  {title: 'Unrated', author: 'Someone Else', status: 'finished', lastRead: Date.UTC(2026, 11, 7), progress: {percent: 100}},
  {title: 'Also Unrated', status: 'unread', progress: {percent: 0}, added: Date.UTC(2026, 11, 1)},
];

// Unrated books only, most recently read first; rated books never match.
assert.equal(ask(withUnrated, 'unratedBooks()'),
  'You have 2 unrated books: Unrated by Someone Else; Also Unrated.');
assert.equal(ask(library, 'unratedBooks()'), 'Every book in your library is rated.');
assert.equal(ask([], 'unratedBooks()'), 'Your library is empty.');

console.log('library unrated-books checks passed.');
