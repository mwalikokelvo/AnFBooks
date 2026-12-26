'use strict';
const test = require('node:test');
const assert = require('node:assert');

function spokenAuthor(book) {
  if (!book) return 'No book is open right now.';
  return `This book is by ${book.author || 'an unknown author'}.`;
}
function spokenCurrentAuthor(book) {
  return spokenAuthor(book);
}

test('named author', () => {
  assert.strictEqual(spokenCurrentAuthor({ author: 'A. Reader' }), 'This book is by A. Reader.');
});

test('no book', () => {
  assert.strictEqual(spokenCurrentAuthor(null), 'No book is open right now.');
});

test('unknown author', () => {
  assert.strictEqual(spokenCurrentAuthor({}), 'This book is by an unknown author.');
});
