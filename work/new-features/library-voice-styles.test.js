/**
 * Tests for AnF Books library voice style features.
 * Matches the style of existing library-voice-features.cjs (Node assert).
 */
const assert = require('node:assert/strict');
const { recommendNextBook, booksFinishedThisMonth, shelvesWithBooks } = require('./library-voice-styles');

const books = [
  { id: '1', title: 'Dune', author: 'Frank Herbert', status: 'finished', progress: { percent: 100 }, finishedAt: Date.now() },
  { id: '2', title: 'Dune Messiah', author: 'Frank Herbert', status: 'unread', progress: { percent: 0 } },
  { id: '3', title: 'Neuromancer', author: 'William Gibson', status: 'unread', progress: { percent: 0 } },
];
const shelves = [
  { id: 's1', name: 'Science fiction' },
  { id: 's2', name: 'Other' },
];

assert.match(recommendNextBook(books), /Dune Messiah/);
assert.match(booksFinishedThisMonth(books), /finished 1 book/);
assert.match(shelvesWithBooks(books, shelves), /Science fiction/);

console.log('All library voice style tests passed.');
