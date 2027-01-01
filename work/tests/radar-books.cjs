'use strict';
const assert = require('assert');
const fs = require('fs');
const R = require('../../outputs/ThingsBook/vendor/radar-books.js');
const { isExternalLink } = require('../thingsbook-desktop/external-links.cjs');

/* 10 Smart re-anchor after text edits */
const paras = ['Intro paragraph here.', 'The quick brown fox jumps over the lazy dog near the river bank.', 'Closing words.'];
let hit = R.reanchor({ text: 'quick brown fox jumps', paragraph: 1, start: 4, end: 25 }, paras);
assert.strictEqual(hit.method, 'exact-span'); assert.strictEqual(hit.paragraph, 1);
// paragraph moved + punctuation/case changed
hit = R.reanchor({ text: 'The quick brown fox jumps over the lazy dog', paragraph: 1 },
  ['New front matter inserted.', 'Intro paragraph here.', 'THE QUICK BROWN FOX JUMPS, over the lazy dog! near the river bank.']);
assert(hit && hit.paragraph === 2 && hit.method === 'normalized', JSON.stringify(hit));
// words edited (fuzzy) with context
hit = R.reanchor({ text: 'the quick brown fox leaps over the lazy dog near the river', paragraph: 1, prefix: 'Chapter one. ', suffix: ' Then silence.' },
  ['Chapter one. The quick brown fox jumps over the lazy dog near the river bank. Then silence.']);
assert(hit && hit.method === 'fuzzy' && hit.confidence >= 0.72, JSON.stringify(hit));
// gone entirely -> null (kept unplaced, never pinned wrong)
assert.strictEqual(R.reanchor({ text: 'quantum chromodynamics lattice gauge theory results', paragraph: 0 }, paras), null);
assert.deepStrictEqual(R.contextFor('abcdef', 2, 4), { prefix: 'ab', suffix: 'ef' });

/* 11 Commentary, labelled by source */
const mark = { text: 'x' };
assert(R.addCommentary(mark, { role: 'author', text: 'Written in exile.' }));
assert(R.addCommentary(mark, { role: 'bogus', text: 'Mine.' }).role === 'reader');
assert.strictEqual(R.addCommentary(mark, { text: '  ' }), null);
assert.strictEqual(R.commentaryOf(mark).length, 2);
assert(/imported/.test(R.ROLES.author), 'author notes labelled as imported, never invented');

/* 12 Legit library borrowing links */
const links = R.borrowLinks({ title: 'Dune', author: 'Frank Herbert', isbn: '978-0-441-17271-9' }, 'https://catalogue.example.org/search?q={q}');
assert.strictEqual(links[0].id, 'my-library');
assert(links[0].url.includes('9780441172719'));
const libby = links.find(l => l.id === 'libby');
assert.strictEqual(libby.url, 'https://libbyapp.com/'); assert(libby.copyText.includes('9780441172719'));
for (const l of links.slice(1)) assert(isExternalLink(l.url), 'desktop allowlist opens ' + l.url);
assert(!isExternalLink('https://openlibrary.org/search?q=x&mode=evil'));
assert(!isExternalLink('https://search.worldcat.org/search?q=x#frag'));
assert(!R.borrowLinks({ title: 'T' }, 'http://insecure.example/?q={q}').some(l => l.id === 'my-library'), 'http catalogue refused');
const java = fs.readFileSync('outputs/ThingsBook/android/java/com/thingsbook/library/MainActivity.java', 'utf8');
assert(java.includes('search\\\\.worldcat') && java.includes('openlibrary\\\\.org/search'), 'android allowlist mirrors desktop');

/* 13 Granular AI controls */
const store = { data: {}, getItem(k) { return this.data[k] || null; }, setItem(k, v) { this.data[k] = v; } };
assert.strictEqual(R.aiControls(store).askCloud, true);
R.saveAiControls(store, { askLocal: true, askCloud: false, recall: false, recommendations: true, hideAiTagged: true, badgeAiTagged: true });
const c = R.aiControls(store);
assert(c.askLocal && !c.askCloud && !c.recall && c.hideAiTagged);
assert(R.isAiTagged({ tags: ['ai-generated'] }) && R.isAiTagged({ aiGenerated: true }) && !R.isAiTagged({ tags: ['history'] }));

/* 3 Year in review */
const y = new Date().getFullYear(), ts = new Date(y, 5, 1).getTime();
const books = [
  { title: 'A', author: 'Ann', pages: 300, rating: 5, tags: ['history'], finishedAt: ts, added: ts, lastRead: ts, highlights: [{ created: ts }, { created: ts }] },
  { title: 'B', author: 'Ann', pages: 100, rating: 3, tags: ['history'], finishedAt: ts, added: ts, lastRead: ts, highlights: [] },
  { title: 'C', author: 'Bob', pages: 999, finishedAt: new Date(y - 1, 5, 1).getTime(), highlights: [] }
];
const r = R.yearReview(books, y);
assert.deepStrictEqual([r.finished, r.pages, r.highlights, r.topAuthor.name, r.favourite.title, r.longest.title], [2, 400, 2, 'Ann', 'A', 'A']);
assert(R.reviewText(r).includes('2 finished'));
assert.strictEqual(R.yearReview([], y).finished, 0);

/* Wiring: shipped app calls it (not only this test) */
const app = fs.readFileSync('outputs/ThingsBook/app.js', 'utf8');
const reader = fs.readFileSync('outputs/ThingsBook/reader.js', 'utf8');
const index = fs.readFileSync('outputs/ThingsBook/index.html', 'utf8');
for (const needle of ['mountBorrow', 'hideAiTagged', 'Recommendations are turned off']) assert(app.includes(needle), 'app wires ' + needle);
const openers = fs.readFileSync('outputs/ThingsBook/vendor/tool-openers.js', 'utf8');
for (const needle of ['radar-books', 'renderPanel', "sc.src='vendor/radar-books.js'"]) assert(openers.includes(needle), 'tool-openers wires ' + needle);
for (const needle of ['ThingsRadar.reanchor', 'addCommentary', 'commentaryOf', 'unplaced', "share.textContent='Share'", 'aiControls(localStorage).recall']) assert(reader.includes(needle), 'reader wires ' + needle);
assert(index.includes('id="radar-dialog"') && !index.includes('vendor/radar-books.js'), 'radar panel in index, engine lazy');
console.log('PASS radar-books: re-anchor, commentary, borrow links, AI controls, year review, wiring');
