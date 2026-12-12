// Tests for window.saveReadingNote: attaches a short note to the last in-progress book.
'use strict';
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const assert = require('node:assert/strict');

const source = fs.readFileSync(path.join(__dirname, '../../outputs/ThingsBook/app.js'), 'utf8').replace(/\r\n/g, '\n');
assert(source.includes('window.saveReadingNote = saveReadingNote;'));

const lastStart = source.indexOf('\nfunction lastBookInProgress()');
const fnEnd = source.indexOf('\nwindow.saveReadingNote = saveReadingNote;');
const code = source.slice(lastStart, fnEnd);

function run(books, text) {
  const patches = [];
  const context = {books, window: {}, Date: {now: () => 1234567890}, updateBook: (id, patch) => { patches.push(patch); return Promise.resolve(); }};
  vm.createContext(context);
  vm.runInContext(code, context);
  return {result: context.saveReadingNote(text), patches};
}

const books = [{ id: '1', title: 'Dune', status: 'reading', progress: { percent: 10 }, lastRead: 200, notes: '' }];
const {result, patches} = run(books, 'Loved the spice.');
assert(result.includes('Saved note on Dune'));
assert(result.includes('Loved the spice.'));
// Saved through updateBook onto the book's reading note string (see library-reading-note-field.cjs).
assert(patches.length === 1 && patches[0].notes === 'Loved the spice.');

const empty = run(books, '   ');
assert(empty.result.includes('empty'));

console.log('library-reading-note tests passed');
