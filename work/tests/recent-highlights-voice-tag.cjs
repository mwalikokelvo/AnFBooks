'use strict';
/* Recent highlights across the library + voice tagging: pure logic,
   hostile inputs, honest refusals. Browser journey is separate. */
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path');
const { recentList, spokenRecent, parseTagCommand, cleanTag } =
  require('../../outputs/ThingsBook/vendor/recent-highlights.js');

const books = [
  { id: '1', title: 'Dune', author: 'Frank Herbert', tags: ['classic'], highlights: [
    { id: 'a', text: 'Fear is the mind-killer.', created: 100, location: 0, paragraph: 1 },
    { id: 'b', text: '', note: 'only a note', created: 300 },
    { id: 'c', text: '   ', note: '', created: 999 },
    { id: 'd', text: 'Undated passage', created: 'soon' },
    null, 'junk',
  ] },
  { id: '2', title: 'Emma', author: 'Jane Austen', highlights: [
    { id: 'e', text: 'Emma passage', note: 'witty', created: 200 },
  ] },
  { id: '3', title: 'Dune', author: 'Another Author', highlights: [] },
  null, { title: 42, highlights: [{ text: 'orphan', created: 500 }] },
];
let r = recentList(books, 8);
assert.equal(r.total, 4, 'blank/junk highlights excluded, note-only kept');
assert.deepEqual(r.items.map(i => i.highlight.id), ['b', 'e', 'a', 'd']);
assert.equal(r.items[0].highlight.id, 'b', 'newest first across books');
assert.equal(r.items[1].book.title, 'Emma');
assert.equal(r.items.at(-1).created, 0, 'unreadable date sorts last, labelled undated in UI');
assert.equal(recentList(books, 2).items.length, 2);
assert.equal(recentList(books, 0).items.length, 8 > r.total ? r.total : 8, 'limit clamped');
assert.equal(recentList([], 8).total, 0);
assert.match(spokenRecent([], 3), /No highlights yet/);
assert.match(spokenRecent(books, 2), /most recent of 4 highlights/);
assert.match(spokenRecent(books, 2), /only a note/);

// Voice tag parsing.
assert.equal(parseTagCommand('tag Emma as classic', books).book.id, '2');
assert.equal(parseTagCommand('tag Emma as classic', books).tag, 'classic');
assert.equal(parseTagCommand('add tag witty to Emma', books).tag, 'witty');
assert.equal(parseTagCommand('tag Emma witty', books).tag, 'witty', 'title-prefix form');
assert.match(parseTagCommand('tag Dune as sci-fi', books).error, /matches 2 books/, 'ambiguous title refused');
assert.match(parseTagCommand('tag Dune sci-fi', books).error, /matches 2/, 'ambiguous prefix refused');
assert.match(parseTagCommand('tag Nope as x', books).error, /no book matching/);
assert.match(parseTagCommand('', books).error, /Say which book/);
assert.match(parseTagCommand('tag Emma', books).error, /tag <title> as <tag>/);
assert.match(parseTagCommand('hello there', books).error, /tag <title> as <tag>/);
assert.equal(cleanTag('  sci-fi   <script> '), 'sci-fi script', 'markup stripped from tags');
assert.equal(cleanTag('x'.repeat(80)).length, 40, 'tag capped');
assert.equal(parseTagCommand('tag Emma as ' + 'y'.repeat(80), books).tag.length, 40);

// Wiring: lazy, not eager; no fetch/innerHTML in the module.
const root = path.join(__dirname, '..', '..');
const index = fs.readFileSync(path.join(root, 'outputs/ThingsBook/index.html'), 'utf8');
const app = fs.readFileSync(path.join(root, 'outputs/ThingsBook/app.js'), 'utf8');
const src = fs.readFileSync(path.join(root, 'outputs/ThingsBook/vendor/recent-highlights.js'), 'utf8');
assert.ok(!index.includes('recent-highlights.js'), 'not eager in index.html');
assert.ok(app.includes("sc.src='vendor/recent-highlights.js'"), 'lazy-loaded from render');
assert.ok(!/fetch\s*\(|XMLHttpRequest|innerHTML/.test(src), 'no fetch/XHR/innerHTML');
assert.ok(src.includes('SpeechRecognition'), 'real speech route where available');
assert.ok(src.includes('not available in this browser'), 'typed fallback labelled honestly');
assert.ok(src.includes('await updateBook'), 'tag persisted through updateBook');
console.log('recent-highlights + voice-tag: PASS');
