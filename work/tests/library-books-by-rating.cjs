// Tests for window.booksByRating: books rated exactly N stars, most
// recently read first. Ratings are 1–5 stars; 0 ("Not rated" in the
// editor) or absent never matches. A rating outside 1–5 gets an honest
// "ratings run 1 to 5" answer, not a crash or an empty list.
// Node only.
'use strict';
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const assert = require('node:assert/strict');

const source = fs.readFileSync(path.join(__dirname, '../../outputs/ThingsBook/app.js'), 'utf8').replace(/\r\n/g, '\n');
assert(source.includes('window.booksByRating = booksByRating;'), 'booksByRating is exported to window');

const spokenLine = source.split('\n').find(l => l.startsWith('const spokenBy = '));
const pluralLine = source.split('\n').find(l => l.startsWith('const plural = '));
const start = source.indexOf('\nfunction booksByRating(');
const end = source.indexOf('\nwindow.booksByRating = booksByRating;');
assert(start > 0 && end > start, 'booksByRating is in app.js');
const code = spokenLine + '\n' + pluralLine + '\n' + source.slice(start, end);

const ask = (books, call) => { const context = {books}; vm.createContext(context); vm.runInContext(code, context); return vm.runInContext(call, context); };

// All read datums are noon UTC, so local-timezone shifts cannot reorder them.
const library = [
  {title: 'Dune', author: 'Frank Herbert', status: 'finished', lastRead: Date.UTC(2026, 11, 10, 12, 0, 0), added: Date.UTC(2026, 11, 1, 12, 0, 0), progress: {percent: 100}, rating: 5},
  {title: 'Neuromancer', author: 'William Gibson', status: 'reading', lastRead: Date.UTC(2026, 11, 3, 12, 0, 0), added: Date.UTC(2026, 10, 15, 12, 0, 0), progress: {percent: 40}, rating: 5},
  {title: 'The Left Hand of Darkness', author: 'Ursula K. Le Guin', status: 'finished', lastRead: Date.UTC(2026, 11, 12, 12, 0, 0), added: Date.UTC(2026, 11, 2, 12, 0, 0), progress: {percent: 100}, rating: 4},
  {title: 'Old Three Star', author: 'Someone Else', status: 'finished', lastRead: Date.UTC(2026, 10, 1, 12, 0, 0), added: Date.UTC(2026, 9, 20, 12, 0, 0), progress: {percent: 100}, rating: 3},
  // Same lastRead as Dune: the tie breaks by most recently added, so Dune
  // (added Nov 1) outranks this one (added Oct 20).
  {title: 'Five Star Tie', author: 'Someone', status: 'finished', lastRead: Date.UTC(2026, 11, 10, 12, 0, 0), added: Date.UTC(2026, 10, 20, 12, 0, 0), progress: {percent: 100}, rating: 5},
  // 0 means "Not rated" in the editor, so it never matches; a missing rating is the same.
  {title: 'Zero Rated', author: 'Someone', status: 'reading', lastRead: Date.UTC(2026, 11, 14, 12, 0, 0), progress: {percent: 10}, rating: 0},
  {title: 'Never Rated', author: 'Someone', status: 'unread', progress: {percent: 0}},
];

// Exact rating only: 5 stars matches three books (Dune first on the tie,
// then the tie book, then Neuromancer), 4 stars matches one, and 2 stars
// matches none even though other ratings exist.
assert.equal(ask(library, 'booksByRating(5)'),
  'You have 3 books rated 5 stars: Dune by Frank Herbert; Five Star Tie by Someone; Neuromancer by William Gibson.');
assert.equal(ask(library, 'booksByRating(4)'),
  'You have 1 book rated 4 stars: The Left Hand of Darkness by Ursula K. Le Guin.');
assert.equal(ask(library, 'booksByRating(2)'),
  'You have no books rated 2 stars.');
assert.equal(ask([library[0]], 'booksByRating(5)'),
  'You have 1 book rated 5 stars: Dune by Frank Herbert.');
assert.equal(ask([library[5], library[6]], 'booksByRating(5)'),
  'You have no books rated 5 stars.');
assert.equal(ask([], 'booksByRating(5)'), 'Your library is empty.');

// Out-of-range and non-numeric ratings: honest range answer, not a crash.
assert.equal(ask(library, 'booksByRating(0)'),
  'Ratings run from 1 to 5 stars. Tell me a rating in that range.');
assert.equal(ask(library, 'booksByRating(6)'),
  'Ratings run from 1 to 5 stars. Tell me a rating in that range.');
assert.equal(ask(library, 'booksByRating(4.5)'),
  'Ratings run from 1 to 5 stars. Tell me a rating in that range.');
assert.equal(ask(library, 'booksByRating("four")'),
  'Ratings run from 1 to 5 stars. Tell me a rating in that range.');

console.log('library books-by-rating checks passed.');
