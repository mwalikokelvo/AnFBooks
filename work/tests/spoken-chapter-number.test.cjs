'use strict';
const test = require('node:test');
const assert = require('node:assert');

function spokenChapterNumber(book) {
  if (!book) return 'No book is open right now.';
  const chapter = book.currentChapter || book.progress?.chapter || 1;
  return `You are on chapter ${chapter}.`;
}

test('reports chapter', () => {
  assert.strictEqual(spokenChapterNumber({ currentChapter: 5 }), 'You are on chapter 5.');
});

test('defaults to 1', () => {
  assert.strictEqual(spokenChapterNumber({}), 'You are on chapter 1.');
});

test('no book', () => {
  assert.strictEqual(spokenChapterNumber(null), 'No book is open right now.');
});
