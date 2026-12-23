'use strict';
const test = require('node:test');
const assert = require('node:assert');

function spokenIsFinished(book) {
  if (!book) return 'No book is open right now.';
  const finished = book.status === 'finished' || (book.progress?.percent || 0) >= 100;
  return finished ? `Yes, you have finished ${book.title}.` : `No, you have not finished ${book.title} yet.`;
}

test('finished by status', () => {
  assert.strictEqual(spokenIsFinished({ title: 'Lantern', status: 'finished' }), 'Yes, you have finished Lantern.');
});

test('not finished', () => {
  assert.strictEqual(spokenIsFinished({ title: 'Lantern', status: 'reading', progress: { percent: 40 } }), 'No, you have not finished Lantern yet.');
});

test('no book', () => {
  assert.strictEqual(spokenIsFinished(null), 'No book is open right now.');
});
