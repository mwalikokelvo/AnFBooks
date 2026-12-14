// Edge tests for the Dec 13 library voice answers — pagesReadOnBook
// (e8ee77f), searchNoteLines (c93130c) and readingMemory (35366fc) — run on
// the real app.js code with the real helpers (booksMatching, spokenBy,
// plural, lastBookInProgress, unfinishedPercent) instead of copies, so a
// change to a helper is caught here. Read-only. Node only. (Grok, Test Writer)
'use strict';
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const assert = require('node:assert/strict');

const source = fs.readFileSync(path.join(__dirname, '../../outputs/ThingsBook/app.js'), 'utf8').replace(/\r\n/g, '\n');
const line = prefix => { const l = source.split('\n').find(x => x.startsWith(prefix)); assert(l, `${prefix} is in app.js`); return l; };
const between = (start, end) => {
  const a = source.indexOf(start), b = source.indexOf(end, a);
  assert(a > 0 && b > a, `${start.trim()} is in app.js`);
  return source.slice(a, b);
};
const fn = name => between(`\nfunction ${name}(`, `\nwindow.${name} = ${name};`);
const code = [line('const plural = '), line('const spokenBy = '), line('const unfinishedPercent = '), line('function lastBookInProgress'),
  between('\nfunction booksMatching(', '\nconst spokenBy = '), fn('pagesReadOnBook'), fn('searchNoteLines'), fn('readingMemory')].join('\n');

function run(books) {
  const context = {books};
  vm.createContext(context);
  vm.runInContext(code, context);
  return expr => vm.runInContext(expr, context);
}
const loneSurrogate = /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/;

// ---- pagesReadOnBook ----
let call = run([
  {id: 'b1', title: 'Big Book', author: 'A. Writer', pages: 1000, progress: {percent: 0.04}, status: 'reading', lastRead: 5},
  {id: 'b2', title: 'Almost', pages: 400, progress: {percent: 99.8}, status: 'reading', lastRead: 4},
  {id: 'b3', title: 'Overshoot', pages: 400, progress: {percent: 100.5}, status: 'reading'},
  {id: 'b4', title: 'String Fields', pages: '320', progress: {percent: '50'}, status: 'reading'},
  {id: 'b5', title: 'No Progress', pages: 250},
  {id: 'b6', title: 'Finished Early', pages: 180, progress: {percent: 40}, status: 'finished'},
  {id: 'b7', title: 'Bad Pages', pages: 'many', progress: {percent: 30}},
  {id: 'b8', title: 'Dune', author: 'Frank Herbert', pages: 400, progress: {percent: 25}},
  {id: 'b9', title: 'Dune Messiah', author: 'Frank Herbert', pages: 256, progress: {percent: 50}, lastRead: 99},
]);
// A started book is never "not started", even when its pages read round to zero.
assert.equal(call('pagesReadOnBook("big book")'), 'You have read about 1 page of Big Book by A. Writer (under 1 percent).');
// An unfinished book is never spoken as 100 percent (the unfinishedPercent rule).
assert.equal(call('pagesReadOnBook("Almost")'), 'You have read about 399 pages of Almost (99 percent).');
assert.equal(call('pagesReadOnBook("Overshoot")'), 'You have read all 400 pages of Overshoot.');
assert.equal(call('pagesReadOnBook("String Fields")'), 'You have read about 160 pages of String Fields (50 percent).');
assert.equal(call('pagesReadOnBook("No Progress")'), 'You have not started No Progress yet (0 of 250 pages).');
assert.equal(call('pagesReadOnBook("Finished Early")'), 'You have read all 180 pages of Finished Early.');
assert.equal(call('pagesReadOnBook("Bad Pages")'), 'I do not know the page count for Bad Pages, so I cannot say how many pages you have read.');
// An exact title wins over a more recently read partial match; an author query picks the most recent.
assert.equal(call('pagesReadOnBook("dune")'), 'You have read about 100 pages of Dune by Frank Herbert (25 percent).');
assert.equal(call('pagesReadOnBook("Herbert")'), 'You have read about 128 pages of Dune Messiah by Frank Herbert (50 percent).');
assert.equal(call('pagesReadOnBook("  Missing  ")'), 'I found no book matching "Missing" in your library.');
assert.equal(call('pagesReadOnBook(null)'), 'Say the title or author of a book.');
assert.equal(run([])('pagesReadOnBook("Dune")'), 'I found no book matching "Dune" in your library.');

// ---- searchNoteLines ----
const longLine = 'Chapter three opens slowly with a long description of the desert, the sandworms and the spice harvesters at work.';
call = run([
  {id: 'n1', title: 'Dune', author: 'Frank Herbert', notes: `${longLine}\r\nShort SPICE line`},
  {id: 'n2', title: 'Emma', author: 'Unknown author', notes: '  \n\n  spice cake recipe idea  \n'},
  {id: 'n3', title: 'Nothing', notes: null},
  {id: 'n4', title: 'Later', notes: 'spice again'},
]);
// A long line is cut so the matched words are still in the snippet.
const longHit = call('searchNoteLines("harvesters")');
const snippet = longHit.slice(longHit.indexOf(': "') + 3, longHit.lastIndexOf('" in '));
assert.match(snippet, /spice harvesters/, 'the snippet of a long line contains the matched words');
assert.ok(snippet.length <= 80, 'the snippet stays short');
assert.ok(longHit.startsWith('I found notes matching "harvesters": "…'), 'a snippet cut at the front starts with an ellipsis');
assert.match(longHit, /" in Dune by Frank Herbert\.$/);
// A match near the start keeps the start of the line.
assert.equal(call('searchNoteLines("chapter three")'),
  `I found notes matching "chapter three": "${longLine.slice(0, 77)}…" in Dune by Frank Herbert.`);
// Case-insensitive, CRLF and blank lines ignored, "Unknown author" not spoken, missing notes skipped, cap of three across books.
assert.equal(call('searchNoteLines("Spice")'),
  'I found notes matching "spice": "…g description of the desert, the sandworms and the spice harvesters at work." in Dune by Frank Herbert; "Short SPICE line" in Dune by Frank Herbert; "spice cake recipe idea" in Emma.');
// A match in the middle of a very long line is cut on both sides.
const middle = 'x'.repeat(100) + ' the word spice sits here ' + 'y'.repeat(100);
const midHit = run([{id: 'm', title: 'Middle', notes: middle}])('searchNoteLines("spice")');
assert.equal(midHit, `I found notes matching "spice": "…${'x'.repeat(10)} the word spice sits here ${'y'.repeat(40)}…" in Middle.`);
assert.equal(call('searchNoteLines("  recipe ")'), 'I found notes matching "recipe": "spice cake recipe idea" in Emma.');
assert.equal(call('searchNoteLines(42)'), 'I found no notes matching "42" in your library.');
assert.equal(run([])('searchNoteLines("spice")'), 'I found no notes matching "spice" in your library.');

// ---- readingMemory ----
call = run([
  {id: 'r1', title: 'Old', pages: 100, progress: {percent: 10}, status: 'reading', lastRead: 1, notes: 'old note'},
  {id: 'r2', title: 'Almost Done', author: 'Unknown author', pages: 400, progress: {percent: 99.8}, status: 'reading', lastRead: 9, notes: 'first\nsecond\n\n  newest note  \n'},
  {id: 'r3', title: 'Finished', pages: 50, progress: {percent: 60}, status: 'finished', lastRead: 20},
  {id: 'r4', title: 'Done', pages: 50, progress: {percent: 100}, status: 'reading', lastRead: 30},
]);
// The most recent unfinished book; never "100 percent read" while unfinished; the last non-blank line is the latest note.
assert.equal(call('readingMemory()'), 'You were reading Almost Done, 99 percent read (396 of 400 pages). Latest note: "newest note".');
call = run([{id: 'o', title: 'Overshoot', pages: 400, progress: {percent: 100.5}, status: 'reading', lastRead: 3}]);
assert.equal(call('readingMemory()'), 'You were reading Overshoot, 99 percent read (396 of 400 pages).');
// A 60-character cut never splits an emoji into half a character.
const emojiNote = 'a'.repeat(59) + '😀 and more words after the cut';
call = run([{id: 'e', title: 'Emoji', progress: {percent: 20}, status: 'reading', lastRead: 3, notes: emojiNote}]);
const memory = call('readingMemory()');
assert.ok(!loneSurrogate.test(memory), 'no half emoji in the spoken note');
assert.equal(memory, `You were reading Emoji, 20 percent read. Latest note: "${'a'.repeat(59)}😀…".`);
call = run([{id: 'x', title: 'Exactly', progress: {percent: 20}, status: 'reading', lastRead: 3, notes: 'b'.repeat(60)}]);
assert.equal(call('readingMemory()'), `You were reading Exactly, 20 percent read. Latest note: "${'b'.repeat(60)}".`);
assert.equal(run([{id: 'u', title: 'Unread', pages: 10}])('readingMemory()'), 'You have no books in progress.');
assert.equal(run([])('readingMemory()'), 'You have no books in progress.');

// Read-only.
const books = [{id: 'k', title: 'Keep', author: 'K', pages: 100, progress: {percent: 30}, status: 'reading', lastRead: 1, notes: 'keep spice\nlast'}];
const before = JSON.stringify(books);
call = run(books);
call('pagesReadOnBook("Keep")'); call('searchNoteLines("spice")'); call('readingMemory()');
assert.equal(JSON.stringify(books), before, 'the Dec 13 answers do not modify the library');

console.log('library Dec 13 voice answer edge checks passed.');
