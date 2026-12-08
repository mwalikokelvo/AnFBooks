// Tests for window.resumeReading: it opens the Continue reading book via readBook,
// not just naming it like whatWasIReading does. Node only.
'use strict';
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const assert = require('node:assert/strict');

const source = fs.readFileSync(path.join(__dirname, '../../outputs/ThingsBook/app.js'), 'utf8').replace(/\r\n/g, '\n');
assert(source.includes('window.resumeReading = resumeReading;'), 'resumeReading is exported to window');

const start = source.indexOf('\nfunction resumeReading(');
const end = source.indexOf('\nwindow.resumeReading = resumeReading;');
assert(start > 0 && end > start, 'resumeReading is in app.js');
const lastBookLine = source.split('\n').find(l => l.startsWith('function lastBookInProgress('));
const whatWasStart = source.indexOf('\nfunction whatWasIReading(');
const whatWasEnd = source.indexOf('\nwindow.whatWasIReading = whatWasIReading;');
assert(lastBookLine && whatWasStart > 0 && whatWasEnd > whatWasStart, 'resumeReading dependencies are in app.js');
const code = lastBookLine + '\n' + source.slice(whatWasStart, whatWasEnd) + source.slice(start, end);

const library = [
  {id: 'b1', title: 'Dune', author: 'Frank Herbert', status: 'reading', lastRead: 9, progress: {percent: 62}},
  {id: 'b2', title: 'Neuromancer', author: 'William Gibson', status: 'unread', progress: {percent: 0}},
  {id: 'b3', title: 'Finished Book', author: 'Someone', status: 'finished', lastRead: 8, progress: {percent: 100}},
];

function run(books, withReadBook) {
  const opened = [];
  const context = {books};
  if (withReadBook) context.readBook = id => { opened.push(id); return Promise.resolve(); };
  vm.createContext(context);
  vm.runInContext(code, context);
  return {answer: vm.runInContext('resumeReading()', context), opened};
}

// Opens the most recently read in-progress book (Dune), by id, and says so.
const r1 = run(library, true);
assert.deepEqual(r1.opened, ['b1']);
assert.equal(r1.answer, 'Resuming Dune by Frank Herbert.');

// Nothing in progress: names nothing and opens nothing.
const r2 = run([{id: 'b3', title: 'Finished Book', author: 'Someone', status: 'finished', lastRead: 8, progress: {percent: 100}}], true);
assert.deepEqual(r2.opened, []);
assert.equal(r2.answer, 'You have no book currently in progress.');
assert.equal(run([], true).answer, 'You have no book currently in progress.');

// Without a readBook to call (reader unavailable), it falls back to naming the book.
const r3 = run(library, false);
assert.equal(r3.answer, 'You were reading Dune by Frank Herbert, 62 percent read.');

console.log('library resume-reading checks passed.');
