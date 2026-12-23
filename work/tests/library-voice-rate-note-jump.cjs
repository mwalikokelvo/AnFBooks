// Tests for window.rateBook / window.addBookNote / window.jumpToChapter:
// a rating persists as an updateBook patch onto the real book.rating field
// (1–5 stars; 0 clears it, the editor's "Not rated"); a note appends to the
// real book.notes field through updateBook (the field searchNotes reads); a
// chapter jump moves the open reader through the real ThingsReader.jump, or
// opens the named book first and jumps once it is open. The book object
// itself is never mutated in place. Node only.
'use strict';
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const assert = require('node:assert/strict');

const source = fs.readFileSync(path.join(__dirname, '../../outputs/ThingsBook/app.js'), 'utf8').replace(/\r\n/g, '\n');
for (const name of ['rateBook', 'addBookNote', 'jumpToChapter']) assert(source.includes(`window.${name} = ${name};`), `${name} is exported to window`);

const line = start => { const found = source.split('\n').find(l => l.startsWith(start)); assert(found, `${start} is in app.js`); return found + '\n'; };
const slice = (fromStart, toStart) => {
  const from = source.indexOf(fromStart), to = source.indexOf(toStart);
  assert(from > 0 && to > from, `${fromStart} .. ${toStart} is in app.js`);
  return source.slice(from, to);
};
const code = line('function lastBookInProgress(') + line('const spokenBy = ')
  + slice('\nfunction booksMatching(', '\nconst spokenBy = ')
  + slice('\nfunction rateBook(', '\nwindow.rateBook = rateBook;')
  + slice('\nfunction addBookNote(', '\nwindow.addBookNote = addBookNote;')
  + slice('\nfunction resolveChapterTarget(', '\nwindow.jumpToChapter = jumpToChapter;');

const library = () => [
  {id: 'b1', title: 'Dune', author: 'Frank Herbert', status: 'reading', lastRead: 9, progress: {percent: 40}, rating: 4, notes: 'Desert planet.'},
  {id: 'b2', title: 'Neuromancer', author: 'William Gibson', status: 'unread', lastRead: 5, progress: {percent: 0}},
  {id: 'b3', title: 'Short', author: 'Someone', status: 'reading', format: 'PDF', lastRead: 3, progress: {percent: 10, location: 7}},
];

const epubSession = (id = 'b1', location = 0) => ({
  id, location, count: 12,
  epub: {chapters: [{title: 'Arrakis'}, {title: 'The Prophet'}, {title: 'The Spice Must Flow'}]},
});
const pdfSession = (id = 'b3', location = 0) => ({id, location, count: 40, pdf: {}});

function run(books, session = null, openedSessions = {}) {
  const patches = [], jumps = [], opens = [];
  const readerMessage = {textContent: '', replaceChildren(child) {
    this.child = child; this.textContent = child.textContent;
  }};
  let current = session;
  const sessionsById = {'b1': epubSession('b1'), 'b2': epubSession('b2'), 'b3': pdfSession('b3')};
  const context = {
    window: {},
    books,
    updateBook: (id, patch) => { patches.push(JSON.parse(JSON.stringify({id, patch}))); return Promise.resolve(); },
    ThingsReader: {
      context: () => current,
      jump: async index => { jumps.push(index); },
    },
    $: id => { assert.equal(id, 'reader-message'); return readerMessage; },
    el: (tag, className, textContent) => ({tag, className, textContent}),
    readBook: id => { opens.push(id); current = openedSessions[id] || sessionsById[id] || null; return Promise.resolve(); },
  };
  vm.createContext(context);
  vm.runInContext(code + line('window.jumpToChapter = jumpToChapter;'), context);
  return {call: expr => vm.runInContext(expr, context), patches, jumps, opens, readerMessage, setSession: s => { current = s; }};
}

// --- rateBook: a real rating write, never an in-place mutation. ---
let t = run(library());
assert.equal(t.call('rateBook("Neuromancer", 5)'), 'Rated Neuromancer by William Gibson 5 stars.');
assert.deepEqual(t.patches, [{id: 'b2', patch: {rating: 5}}]);
assert.equal(t.call('books[1].rating'), undefined, 'the book object itself is untouched in place');

t = run(library());
assert.equal(t.call('rateBook("dune", 3)'), 'Rated Dune by Frank Herbert 3 stars.');
assert.deepEqual(t.patches, [{id: 'b1', patch: {rating: 3}}]);

// One star reads "1 star", not "1 stars"; a fractional rating rounds.
t = run(library());
assert.equal(t.call('rateBook("Neuromancer", 1)'), 'Rated Neuromancer by William Gibson 1 star.');
t = run(library());
assert.equal(t.call('rateBook("Neuromancer", 4.6)'), 'Rated Neuromancer by William Gibson 5 stars.');
assert.deepEqual(t.patches, [{id: 'b2', patch: {rating: 5}}]);

// The same rating again: no write, say so.
t = run(library());
assert.equal(t.call('rateBook("dune", 4)'), 'Dune by Frank Herbert is already rated 4 stars.');
assert.deepEqual(t.patches, []);

// 0 clears the rating, the editor's "Not rated".
t = run(library());
assert.equal(t.call('rateBook("dune", 0)'), 'Cleared the rating on Dune by Frank Herbert.');
assert.deepEqual(t.patches, [{id: 'b1', patch: {rating: 0}}]);
t = run(library());
assert.equal(t.call('rateBook("Neuromancer", 0)'), 'Neuromancer by William Gibson is already unrated.');
assert.deepEqual(t.patches, []);

// Guards: out of range, not a number, unknown book, missing query or stars.
t = run(library());
for (const bad of ['rateBook("dune", "many")', 'rateBook("dune")']) {
  assert.equal(t.call(bad), 'Say how many stars, from 1 to 5 — or 0 to clear the rating.');
}
for (const bad of ['rateBook("dune", 6)', 'rateBook("dune", -1)']) {
  assert.equal(t.call(bad), 'Ratings run from 0 to 5 stars. Say a number in that range.');
}
assert.equal(t.call('rateBook("dune", 5.6)'), 'Ratings run from 0 to 5 stars. Say a number in that range.');
assert.equal(t.call('rateBook("xyzzy", 4)'), 'I found no book matching "xyzzy" in your library.');
assert.equal(t.call('rateBook("  ", 4)'), 'Say the title or author of a book to rate.');
assert.deepEqual(t.patches, []);

// --- addBookNote: appends to book.notes through updateBook, never replaces. ---
t = run(library());
assert.equal(t.call('addBookNote("dune", "The spice must flow.")'), 'Noted on Dune by Frank Herbert: The spice must flow.');
assert.deepEqual(t.patches, [{id: 'b1', patch: {notes: 'Desert planet.\nThe spice must flow.'}}]);
assert.equal(t.call('books[0].notes'), 'Desert planet.', 'the book object itself is untouched in place');

// A book with no notes yet gets just the note.
t = run(library());
assert.equal(t.call('addBookNote("Neuromancer", "Case is hired.")'), 'Noted on Neuromancer by William Gibson: Case is hired.');
assert.deepEqual(t.patches, [{id: 'b2', patch: {notes: 'Case is hired.'}}]);

// Guards: empty note, unknown book, missing query.
t = run(library());
assert.equal(t.call('addBookNote("dune", "   ")'), 'Say what the note should say.');
assert.equal(t.call('addBookNote("xyzzy", "hi")'), 'I found no book matching "xyzzy" in your library.');
assert.equal(t.call('addBookNote("  ", "hi")'), 'Say the title or author of a book to add a note to.');
assert.deepEqual(t.patches, []);

// --- jumpToChapter in the open book: by number, by title, already there. ---
t = run(library(), epubSession('b1', 0));
assert.equal(t.call('jumpToChapter("", 2)'), 'Jumping to chapter 2 of Dune by Frank Herbert.');
assert.deepEqual(t.jumps, [1]);
assert.deepEqual(t.opens, [], 'no re-open when the book is already open');

t = run(library(), epubSession('b1', 0));
assert.equal(t.call('jumpToChapter(5)'), 'Jumping to chapter 5 of Dune by Frank Herbert.', 'a single number is the chapter');
assert.deepEqual(t.jumps, [4]);

t = run(library(), epubSession('b1', 0));
assert.equal(t.call('jumpToChapter("", "prophet")'), 'Jumping to chapter 2, "The Prophet" of Dune by Frank Herbert.');
assert.deepEqual(t.jumps, [1]);

t = run(library(), epubSession('b1', 1));
assert.equal(t.call('jumpToChapter("", 2)'), 'Already on chapter 2 of Dune by Frank Herbert.');
assert.deepEqual(t.jumps, []);

// A later exact title outranks an earlier partial match. Call the shipped voice export.
const titled = (...titles) => ({...epubSession('b1', 0), count: titles.length, epub: {chapters: titles.map(title => ({title}))}});
t = run(library(), titled('The Prophet Returns', 'The Prophet', 'A New Dawn'));
assert.equal(t.call('window.jumpToChapter("the   PROPHET")'), 'Jumping to chapter 2, "The Prophet" of Dune by Frank Herbert.');
assert.deepEqual(t.jumps, [1]);
assert.deepEqual(t.opens, []);

t = run(library(), titled('The Prophet Returns', 'The Prophet', 'A New Dawn'));
assert.equal(t.call('window.jumpToChapter("new dawn")'), 'Jumping to chapter 3, "A New Dawn" of Dune by Frank Herbert.');
assert.deepEqual(t.jumps, [2], 'one partial match still moves the reader');

t = run(library(), titled('Prelude', 'The Prophet Returns', 'The Prophet'));
assert.equal(t.call('window.jumpToChapter("prophet")'), 'Several chapters match "prophet". Say the chapter number or a more specific title.');
assert.deepEqual(t.jumps, [], 'an ambiguous partial name never moves the reader');
assert.deepEqual(t.opens, []);
assert.deepEqual(t.patches, []);

t = run(library(), titled('Prelude', 'Interlude', 'INTERLUDE'));
assert.equal(t.call('window.jumpToChapter("Interlude")'), 'Several chapters match "Interlude". Say the chapter number or a more specific title.');
assert.deepEqual(t.jumps, [], 'duplicate exact names need a number');
assert.equal(t.call('window.jumpToChapter(3)'), 'Jumping to chapter 3 of Dune by Frank Herbert.');
assert.deepEqual(t.jumps, [2], 'the clarified number still takes the reader to the right chapter');

// A PDF jumps by page, not chapter.
t = run(library(), pdfSession('b3', 0));
assert.equal(t.call('jumpToChapter("", 3)'), 'Jumping to page 3 of Short by Someone.');
assert.deepEqual(t.jumps, [2]);

// Guards in the open book: out of range, no title match, no title to match,
// no chapter given, unknown book.
t = run(library(), epubSession('b1', 0));
assert.equal(t.call('jumpToChapter("", 99)'), 'This book has 12 chapters. Say a number from 1 to 12.');
assert.equal(t.call('jumpToChapter("", "xyzzy")'), 'No chapter matching "xyzzy" in this book.');
assert.equal(t.call('jumpToChapter("", "")'), 'Say which chapter to jump to — a number, or a chapter title.');
assert.equal(t.call('jumpToChapter("xyzzy", 2)'), 'I found no book matching "xyzzy" in your library.');
assert.deepEqual(t.jumps, []);
t = run(library(), pdfSession('b3', 0));
assert.equal(t.call('jumpToChapter("", "xyzzy")'), 'Say a chapter number — this book has no chapter titles to match.');
assert.deepEqual(t.jumps, []);

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

(async () => {
  // No book open, a book named: opens it first, then jumps once it is open.
  t = run(library(), null);
  assert.equal(t.call('jumpToChapter("dune", 5)'), 'Opening Dune by Frank Herbert to look for chapter 5.');
  await sleep(10);
  assert.deepEqual(t.opens, ['b1']);
  assert.deepEqual(t.jumps, [4], 'the jump ran after the open, against the opened session');

  // No book open and none named: the book in progress opens instead.
  t = run(library(), null);
  assert.equal(t.call('jumpToChapter("", 2)'), 'Opening Dune by Frank Herbert to look for chapter 2.');
  await sleep(10);
  assert.deepEqual(t.opens, ['b1']);
  assert.deepEqual(t.jumps, [1]);

  // A PDF named while nothing is open: the reply says page, not chapter.
  t = run(library(), null);
  assert.equal(t.call('jumpToChapter("Short", 3)'), 'Opening Short by Someone to look for page 3.');
  await sleep(10);
  assert.deepEqual(t.opens, ['b3']);
  assert.deepEqual(t.jumps, [2]);

  // Naming a different book than the open one opens that book instead.
  t = run(library(), epubSession('b1', 0));
  assert.equal(t.call('jumpToChapter("Neuromancer", 2)'), 'Opening Neuromancer by William Gibson to look for chapter 2.');
  await sleep(10);
  assert.deepEqual(t.opens, ['b2']);
  assert.deepEqual(t.jumps, [1]);

  // Opened asynchronously: the exported voice call stays synchronous, but an
  // ambiguous title is reported in the reader's live status once the TOC loads.
  const openDune = titled('Prelude', 'The Prophet Returns', 'The Prophet');
  t = run(library(), null, {b1: openDune});
  assert.equal(t.call('window.jumpToChapter("Dune", "prophet")'), 'Opening Dune by Frank Herbert to look for the chapter called "prophet".');
  await sleep(10);
  assert.deepEqual(t.opens, ['b1']);
  assert.deepEqual(t.jumps, []);
  assert.equal(t.readerMessage.textContent, 'Several chapters match "prophet". Say the chapter number or a more specific title.');
  assert.equal(t.readerMessage.child.className, 'chapter-clarification');

  const other = {...openDune, id: 'b2'};
  t = run(library(), epubSession('b1'), {b2: other});
  assert.equal(t.call('window.jumpToChapter("Neuromancer", "missing")'), 'Opening Neuromancer by William Gibson to look for the chapter called "missing".');
  await sleep(10);
  assert.deepEqual(t.opens, ['b2']);
  assert.deepEqual(t.jumps, []);
  assert.equal(t.readerMessage.textContent, 'No chapter matching "missing" in this book.');
  assert.equal(t.readerMessage.child.className, 'chapter-clarification');

  t = run(library(), epubSession('b1'), {b2: other});
  assert.equal(t.call('window.jumpToChapter("Neuromancer", "The Prophet")'), 'Opening Neuromancer by William Gibson to look for the chapter called "The Prophet".');
  await sleep(10);
  assert.deepEqual(t.opens, ['b2']);
  assert.deepEqual(t.jumps, [2], 'the exact title still jumps after the other book opens');
  assert.equal(t.readerMessage.textContent, '');

  // Nothing open and nothing in progress: say so instead of guessing.
  t = run([], null);
  assert.equal(t.call('jumpToChapter("", 2)'), 'Open a book first, then say which chapter to jump to.');
  assert.deepEqual(t.opens, []);
  assert.deepEqual(t.jumps, []);

  console.log('library voice-rate-note-jump checks passed.');
})().catch(e => { console.error(e); process.exit(1); });
