// Tests for the #107/#108 fixes merged in #109: imported genre tags on the book
// record and the full-record citation styles. Node only.
'use strict';
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const assert = require('node:assert/strict');
const root = path.join(__dirname, '../..');

// --- Genre tags from embedded metadata (app.js upload) ---
const app = fs.readFileSync(path.join(root, 'outputs/ThingsBook/app.js'), 'utf8');
const at = app.indexOf('tags:[...new Set((embedded.subjects||[])');
assert(at > 0, 'upload() builds tags from embedded.subjects');
const stop = app.indexOf('.slice(0,12)', at);
assert(stop > at, 'imported tags are capped');
const tagExpr = app.slice(at + 'tags:'.length, stop + '.slice(0,12)'.length);
const tagsFor = subjects => JSON.parse(JSON.stringify(vm.runInNewContext(tagExpr, { embedded: { subjects } })));

assert.deepEqual(tagsFor(undefined), [], 'no subjects, no tags');
assert.deepEqual(tagsFor(['Science Fiction', 'science-fiction', ' SCIENCE  FICTION ']), ['science-fiction'], 'case, spaces and hyphens dedupe to one tag');
assert.deepEqual(tagsFor(['Ciencia ficción', 'Ciencia ficcion']), ['ciencia-ficcion'], 'accents fold so the two spellings are one tag');
assert.deepEqual(tagsFor(['', '  ', '---', '!!']), [], 'punctuation-only subjects are dropped');
assert.equal(tagsFor(Array.from({ length: 20 }, (_, i) => 'Genre ' + i)).length, 12, 'at most 12 imported tags');
// Genres in non-Latin scripts must not vanish (they did: only a-z0-9 survived).
assert.deepEqual(tagsFor(['Фантастика']), ['фантастика'], 'Cyrillic genre is kept');
assert.deepEqual(tagsFor(['推理小説']), ['推理小説'], 'CJK genre is kept');
assert.deepEqual(tagsFor(['Ιστορία']), ['ιστορια'], 'Greek genre is kept, accent folded');
assert.deepEqual(tagsFor(['हिन्दी साहित्य']), ['हिन्दी-साहित्य'], 'Devanagari vowel signs stay inside the word');
assert.deepEqual(tagsFor(['ミステリー', 'ガイド']), ['ミステリー', 'ガイド'], 'kana with voiced marks stay whole');
// Imported tags match what the tag filter and typed tags (SanctuaryCore.tags) use: lowercase, trimmed.
for (const t of tagsFor(['Фантастика', 'Ciencia ficción', '推理小説'])) assert.equal(t, t.trim().toLowerCase());

// --- Citations (vendor/citation.js) ---
const sb = vm.createContext({ window: {} });
vm.runInContext(fs.readFileSync(path.join(root, 'outputs/ThingsBook/vendor/citation.js'), 'utf8'), sb);
const cite = sb.window.ThingsCitation.format;
const book = { id: 'b-7', title: 'The Hobbit', author: 'Tolkien, J. R. R.', year: 1937, publisher: 'Allen & Unwin', edition: '2nd', isbn: '978-0-261-10221-7' };
for (const style of ['APA', 'MLA', 'Chicago']) {
  const text = cite(book, style);
  assert(!/\.\./.test(text), `${style}: an author ending in an initial gets one full stop, not two: ${text}`);
  assert(text.startsWith('Tolkien, J. R. R. '), `${style} starts with the author: ${text}`);
}
assert.equal(cite({ ...book, author: 'Ursula Le Guin' }, 'MLA').startsWith('Ursula Le Guin. '), true, 'an author without a final stop still gets one');
assert(cite(book, 'APA').includes('The Hobbit (2nd ed.).'), 'APA edition in brackets');
assert(cite({ ...book, edition: '2nd ed.' }, 'APA').includes('(2nd ed.)'), 'APA edition already abbreviated is not doubled');
assert(cite(book, 'APA').endsWith('Allen & Unwin.'), 'APA ends with the publisher when there is no URL');
assert(cite({ ...book, url: 'https://example.org/hobbit' }, 'APA').endsWith(' https://example.org/hobbit'), 'APA keeps a full URL');
assert(cite({ ...book, doi: '10.1000/xyz' }, 'APA').endsWith(' https://doi.org/10.1000/xyz'), 'APA turns a bare DOI into a doi.org link');
const bib = cite({ ...book, url: 'https://example.org/a_b%20c' }, 'BibTeX', '3-5');
assert(bib.includes('url = {https://example.org/a_b%20c}'), 'BibTeX URL is not escaped');
assert(bib.includes('publisher = {Allen \\& Unwin}'), 'BibTeX escapes & in other fields');
assert(bib.includes('edition = {2nd}') && bib.includes('isbn = {978-0-261-10221-7}') && bib.includes('pages = {3--5}'));
assert(bib.startsWith('@book{thingsbook_b7,\n') && bib.endsWith('\n}'));
// MLA and Chicago differ only by the series (Chicago); without one they are the same text (see COORDINATION Needs attention).
assert.notEqual(cite({ ...book, series: 'Middle-earth' }, 'MLA'), cite({ ...book, series: 'Middle-earth' }, 'Chicago'), 'Chicago names the series');
assert(cite(book, 'Chicago', 12).endsWith(' 12.'), 'Chicago cited page');
assert(cite(book, 'MLA', 12).endsWith(' Page 12.'), 'MLA cited page');
console.log('import-citation-107-108: ok');
