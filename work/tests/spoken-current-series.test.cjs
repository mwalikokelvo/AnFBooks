'use strict';
const test = require('node:test');
const assert = require('node:assert');

function spokenCurrentSeries(book) {
  if (!book) return 'No book is open right now.';
  if (!book.series) return `${book.title} is not part of a series.`;
  return `This book is part of the ${book.series} series.`;
}

test('has series', () => {
  assert.strictEqual(spokenCurrentSeries({ title: 'Lantern', series: 'Orchard' }), 'This book is part of the Orchard series.');
});

test('no series', () => {
  assert.strictEqual(spokenCurrentSeries({ title: 'Lantern' }), 'Lantern is not part of a series.');
});

test('no book', () => {
  assert.strictEqual(spokenCurrentSeries(null), 'No book is open right now.');
});
