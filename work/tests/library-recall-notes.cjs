// Tests for window.recallReadingNotes.
'use strict';
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const assert = require('node:assert/strict');

const source = fs.readFileSync(path.join(__dirname, '../../outputs/ThingsBook/app.js'), 'utf8').replace(/\r\n/g, '\n');
assert(source.includes('window.recallReadingNotes = recallReadingNotes;'));
// saveReadingNote was removed in the #94 review fixes: it duplicated addBookNote
// and swallowed save failures while reporting success. addBookNote stays.
assert(!source.includes('saveReadingNote'), 'saveReadingNote is gone');
assert(source.includes('window.addBookNote = addBookNote;'), 'addBookNote remains');

const lastStart = source.indexOf('\nfunction lastBookInProgress()');
const fnEnd = source.indexOf('\nwindow.recallReadingNotes = recallReadingNotes;');
const code = source.slice(lastStart, fnEnd);

function run(books) {
  const context = {books, window: {}};
  vm.createContext(context);
  vm.runInContext(code, context);
  return context.recallReadingNotes();
}

const books = [{ id: '1', title: 'Dune', status: 'reading', progress: { percent: 10 }, lastRead: 200, notes: 'First\nSecond\nThird\nFourth' }];
const out = run(books);
assert(out.includes('Notes on Dune'));
assert(out.includes('Fourth'));
assert(out.includes('and 1 more'));

const none = run([{ id: '1', title: 'Dune', status: 'reading', progress: { percent: 10 }, lastRead: 200 }]);
assert(none.includes('No notes saved'));

console.log('library-recall-notes tests passed');
