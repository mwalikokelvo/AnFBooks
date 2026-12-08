// Tests for window.libraryCompletion: total books, finished and unfinished
// counts, and the finished percentage. Node only.
'use strict';
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const assert = require('node:assert/strict');

const source = fs.readFileSync(path.join(__dirname, '../../outputs/ThingsBook/app.js'), 'utf8').replace(/\r\n/g, '\n');
assert(source.includes('window.libraryCompletion = libraryCompletion;'), 'libraryCompletion is exported to window');

const spokenLine = source.split('\n').find(l => l.startsWith('const spokenBy = '));
const pluralLine = source.split('\n').find(l => l.startsWith('const plural = '));
const start = source.indexOf('\nfunction libraryCompletion(');
const end = source.indexOf('\nwindow.libraryCompletion = libraryCompletion;');
assert(start > 0 && end > start, 'libraryCompletion is in app.js');
const code = spokenLine + '\n' + pluralLine + '\n' + source.slice(start, end);

const ask = (books, call) => { const context = {books}; vm.createContext(context); vm.runInContext(code, context); return vm.runInContext(call, context); };

const library = [
  {title: 'Dune', author: 'Frank Herbert', status: 'finished', progress: {percent: 100}, rating: 5},
  {title: 'Neuromancer', author: 'William Gibson', status: 'unread', progress: {percent: 0}, rating: 4},
  {title: 'The Left Hand of Darkness', author: 'Ursula K. Le Guin', status: 'finished', progress: {percent: 100}, rating: 3},
  {title: 'Finished No Date', author: 'Someone', status: 'finished', progress: {percent: 100}, rating: 5},
  {title: 'Old Finish', author: 'Someone Else', status: 'finished', progress: {percent: 100}, rating: 4},
];

// 4 of 5 finished, 1 unfinished, 80 percent.
assert.equal(ask(library, 'libraryCompletion()'),
  'You have finished 4 of 5 books in your library — 80 percent complete, with 1 unfinished book to go.');
// A book at 100 percent with status reading still counts as finished.
assert.equal(ask([{title: 'Only', author: 'A', status: 'reading', progress: {percent: 100}}], 'libraryCompletion()'),
  'You have finished all 1 book in your library — 100 percent complete.');
assert.equal(ask([{title: 'Only', author: 'A', status: 'reading', progress: {percent: 10}}], 'libraryCompletion()'),
  'You have finished 0 of 1 book in your library — 0 percent complete, with 1 unfinished book to go.');
assert.equal(ask([], 'libraryCompletion()'), 'Your library is empty.');

console.log('library library-completion checks passed.');
