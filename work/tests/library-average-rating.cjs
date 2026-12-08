// Tests for window.averageRating: the average rating across rated books
// only (real book.rating, 1–5; 0 or absent means unrated and is excluded),
// to one decimal, plus how many books are rated and how many are unrated.
// Node only.
'use strict';
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const assert = require('node:assert/strict');

const source = fs.readFileSync(path.join(__dirname, '../../outputs/ThingsBook/app.js'), 'utf8').replace(/\r\n/g, '\n');
assert(source.includes('window.averageRating = averageRating;'), 'averageRating is exported to window');

const spokenLine = source.split('\n').find(l => l.startsWith('const spokenBy = '));
const pluralLine = source.split('\n').find(l => l.startsWith('const plural = '));
const start = source.indexOf('\nfunction averageRating(');
const end = source.indexOf('\nwindow.averageRating = averageRating;');
assert(start > 0 && end > start, 'averageRating is in app.js');
const code = spokenLine + '\n' + pluralLine + '\n' + source.slice(start, end);

const ask = books => { const context = {books}; vm.createContext(context); vm.runInContext(code, context); return vm.runInContext('averageRating()', context); };

// (5 + 4 + 3) / 3 = 4.0; the two unrated books (0 and absent) are excluded
// from the average, never counted as zeros.
assert.equal(ask([
  {title: 'Dune', author: 'Frank Herbert', rating: 5},
  {title: 'Neuromancer', author: 'William Gibson', rating: 4},
  {title: 'The Left Hand of Darkness', author: 'Ursula K. Le Guin', rating: 3},
  {title: 'Unrated Zero', author: 'Someone', rating: 0},
  {title: 'Unrated Absent', author: 'Someone Else'},
]), 'Your average rating is 4.0 stars across 3 rated books. 2 books are unrated.');

// (5 + 4) / 2 = 4.5, stated to one decimal; a single unrated book.
assert.equal(ask([
  {title: 'Dune', author: 'Frank Herbert', rating: 5},
  {title: 'Neuromancer', author: 'William Gibson', rating: 4},
  {title: 'Unrated', author: 'Someone', rating: 0},
]), 'Your average rating is 4.5 stars across 2 rated books. 1 book is unrated.');

// (5 + 4 + 4) / 3 = 4.333…, stated as 4.3; nothing unrated.
assert.equal(ask([
  {title: 'Dune', author: 'Frank Herbert', rating: 5},
  {title: 'Neuromancer', author: 'William Gibson', rating: 4},
  {title: 'Snow Crash', author: 'Neal Stephenson', rating: 4},
]), 'Your average rating is 4.3 stars across 3 rated books. Every book in your library is rated.');

// A single rated book averages to its own rating.
assert.equal(ask([{title: 'Only', author: 'A', rating: 2}]),
  'Your average rating is 2.0 stars across 1 rated book. Every book in your library is rated.');

// Ratings outside 1–5 never count as rated.
assert.equal(ask([
  {title: 'Too High', author: 'A', rating: 6},
  {title: 'Too Low', author: 'B', rating: -1},
]), 'You have not rated any books yet. All 2 of your books are unrated.');
assert.equal(ask([{title: 'Only', author: 'A', rating: 0}]),
  'You have not rated any books yet. Your 1 book is unrated.');
assert.equal(ask([{title: 'Only', author: 'A'}]),
  'You have not rated any books yet. Your 1 book is unrated.');
assert.equal(ask([]), 'Your library is empty.');

console.log('library average-rating checks passed.');
