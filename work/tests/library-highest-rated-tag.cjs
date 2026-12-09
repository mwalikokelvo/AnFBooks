// Tests for window.highestRatedTag: the tag with the highest average
// rating (needs at least two rated books), plus the runner-up tag when a
// second tag qualifies. Node only.
'use strict';
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const assert = require('node:assert/strict');

const source = fs.readFileSync(path.join(__dirname, '../../outputs/ThingsBook/app.js'), 'utf8').replace(/\r\n/g, '\n');
assert(source.includes('window.highestRatedTag = highestRatedTag;'), 'highestRatedTag is exported to window');

const spokenLine = source.split('\n').find(l => l.startsWith('const spokenBy = '));
const pluralLine = source.split('\n').find(l => l.startsWith('const plural = '));
const start = source.indexOf('\nfunction highestRatedTag(');
const end = source.indexOf('\nwindow.highestRatedTag = highestRatedTag;');
assert(start > 0 && end > start, 'highestRatedTag is in app.js');
const code = spokenLine + '\n' + pluralLine + '\n' + source.slice(start, end);

const ask = (books, call) => { const context = {books}; vm.createContext(context); vm.runInContext(code, context); return vm.runInContext(call, context); };

const library = [
  {title: 'Dune', author: 'Frank Herbert', status: 'finished', progress: {percent: 100}, rating: 5, tags: ['sci-fi']},
  {title: 'Neuromancer', author: 'William Gibson', status: 'finished', progress: {percent: 100}, rating: 4, tags: ['Sci-Fi']},
  {title: 'Foundation', author: 'Isaac Asimov', status: 'finished', progress: {percent: 100}, rating: 5, tags: ['sci-fi', 'sci-fi']},
  {title: 'The Hobbit', author: 'J. R. R. Tolkien', status: 'finished', progress: {percent: 100}, rating: 5, tags: ['fantasy']},
  {title: 'The Lord of the Rings', author: 'J. R. R. Tolkien', status: 'finished', progress: {percent: 100}, rating: 5, tags: ['fantasy']},
  {title: 'The Name of the Wind', author: 'Patrick Rothfuss', status: 'reading', progress: {percent: 40}, rating: 4, tags: ['fantasy']},
  {title: 'Gone Girl', author: 'Gillian Flynn', status: 'finished', progress: {percent: 100}, rating: 5, tags: ['mystery']},
  {title: 'Unrated Sci-fi', author: 'Someone', status: 'reading', progress: {percent: 10}, tags: ['sci-fi']},
  {title: 'Bad Rating', author: 'Someone', status: 'finished', progress: {percent: 100}, rating: 9, tags: ['sci-fi']},
];

// Fantasy averages 4.7 across 3 rated books (5 + 5 + 4); sci-fi averages
// 4.7 across 3 rated books too (5 + 4 + 5) — a tie on average and count,
// so the alphabetical tag wins. Tags differing only by case count as one
// tag; a book carrying the same tag twice counts once; unrated books and
// out-of-range ratings never count; a tag with a single rated book
// (mystery) cannot win.
assert.equal(ask(library, 'highestRatedTag()'),
  'Your highest-rated tag is fantasy, averaging 4.7 stars across 3 rated books. sci-fi is next at 4.7 stars.');

// A clear winner: fantasy at 5.0 across 2 rated books beats sci-fi at
// 4.5 across 2, and the runner-up clause names it.
assert.equal(ask([
  {title: 'Dune', author: 'Frank Herbert', status: 'finished', progress: {percent: 100}, rating: 5, tags: ['sci-fi']},
  {title: 'Neuromancer', author: 'William Gibson', status: 'finished', progress: {percent: 100}, rating: 4, tags: ['sci-fi']},
  {title: 'The Hobbit', author: 'J. R. R. Tolkien', status: 'finished', progress: {percent: 100}, rating: 5, tags: ['fantasy']},
  {title: 'The Lord of the Rings', author: 'J. R. R. Tolkien', status: 'finished', progress: {percent: 100}, rating: 5, tags: ['fantasy']},
], 'highestRatedTag()'),
  'Your highest-rated tag is fantasy, averaging 5.0 stars across 2 rated books. sci-fi is next at 4.5 stars.');

// One qualifying tag means no runner-up clause.
assert.equal(ask([
  {title: 'Dune', author: 'Frank Herbert', status: 'finished', progress: {percent: 100}, rating: 5, tags: ['sci-fi']},
  {title: 'Neuromancer', author: 'William Gibson', status: 'finished', progress: {percent: 100}, rating: 4, tags: ['sci-fi']},
  {title: 'Gone Girl', author: 'Gillian Flynn', status: 'finished', progress: {percent: 100}, rating: 5, tags: ['mystery']},
], 'highestRatedTag()'),
  'Your highest-rated tag is sci-fi, averaging 4.5 stars across 2 rated books.');

// Every rated book alone in its tag: no tag has two rated books.
assert.equal(ask([
  {title: 'Dune', author: 'Frank Herbert', status: 'finished', progress: {percent: 100}, rating: 5, tags: ['sci-fi']},
  {title: 'Gone Girl', author: 'Gillian Flynn', status: 'finished', progress: {percent: 100}, rating: 5, tags: ['mystery']},
], 'highestRatedTag()'),
  'No tag has two rated books yet, so there is no highest-rated tag.');

// Nothing rated, and an empty library, each get their honest answer.
assert.equal(ask([{title: 'Dune', author: 'Frank Herbert', status: 'reading', progress: {percent: 10}, tags: ['sci-fi']}], 'highestRatedTag()'),
  'You have not rated any books yet.');
assert.equal(ask([], 'highestRatedTag()'), 'Your library is empty.');

console.log('library highest-rated-tag checks passed.');
