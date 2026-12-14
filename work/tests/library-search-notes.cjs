// Tests for window.searchNoteLines ("search my notes for spice"):
// search across book.notes for a query, up to three snippets. Read-only.
'use strict';
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const assert = require('node:assert/strict');

const source = fs.readFileSync(path.join(__dirname, '../../outputs/ThingsBook/app.js'), 'utf8').replace(/\r\n/g, '\n');
assert(source.includes('window.searchNoteLines = searchNoteLines;'), 'searchNoteLines is exported to window');

const fnStart = source.indexOf('\nfunction searchNoteLines(');
const fnEnd = source.indexOf('\nwindow.searchNoteLines = searchNoteLines;');
assert(fnStart > 0 && fnEnd > fnStart, 'searchNoteLines is in app.js');
const fnCode = source.slice(fnStart, fnEnd);

function run(books) {
  const context = {
    books,
    spokenBy: book => book.author && book.author !== 'Unknown author' ? ` by ${book.author}` : ''
  };
  vm.createContext(context);
  vm.runInContext(fnCode, context);
  return expr => vm.runInContext(expr, context);
}

const library = () => [
  {id: 'b1', title: 'Dune', author: 'Frank Herbert', notes: 'The spice must flow.\nArrakis is harsh.'},
  {id: 'b2', title: 'Neuromancer', author: 'William Gibson', notes: 'Case is a console cowboy.\nSpice is mentioned in passing.'},
  {id: 'b3', title: 'Emma', notes: 'No spice here.\nJust society.'},
  {id: 'b4', title: 'Empty', notes: ''},
];

let call = run(library());
assert.equal(call('searchNoteLines("spice")'), 'I found notes matching "spice": "The spice must flow." in Dune by Frank Herbert; "Spice is mentioned in passing." in Neuromancer by William Gibson; "No spice here." in Emma.');
assert.equal(call('searchNoteLines("harsh")'), 'I found notes matching "harsh": "Arrakis is harsh." in Dune by Frank Herbert.');
assert.equal(call('searchNoteLines("missing")'), 'I found no notes matching "missing" in your library.');
assert.equal(call('searchNoteLines("")'), 'Say a word or phrase to search your reading notes.');
assert.equal(call('searchNoteLines("   ")'), 'Say a word or phrase to search your reading notes.');

// Cap at 3
const many = [{id: 'b1', title: 'A', notes: 'one spice\ntwo spice\nthree spice\nfour spice'}];
call = run(many);
assert.equal(call('searchNoteLines("spice")'), 'I found notes matching "spice": "one spice" in A; "two spice" in A; "three spice" in A.');

// Read-only
const books = library();
const before = JSON.stringify(books);
run(books)('searchNoteLines("spice")');
assert.equal(JSON.stringify(books), before, 'searchNotes does not modify the library');

console.log('library search-notes checks passed.');
