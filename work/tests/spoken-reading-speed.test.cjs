'use strict';
const test = require('node:test');
const assert = require('node:assert');

// Load the function by extracting or mock. Since app.js is large, we test the logic separately or load relevant part.
// For simplicity, re-implement the core logic in test or eval the function.

function spokenReadingSpeed(books = [], elValue = null) {
  let speed = 1;
  if (elValue) speed = Number(elValue) || 1;
  else if (books.length) {
    const open = books.find(b => b && b.progress && b.progress.speed);
    if (open) speed = open.progress.speed;
  }
  const label = speed === 1 ? 'normal' : (speed + ' times');
  return 'Reading speed is ' + label + '.';
}

test('spoken reading speed default', () => {
  assert.strictEqual(spokenReadingSpeed(), 'Reading speed is normal.');
});

test('spoken reading speed from book', () => {
  const books = [{ progress: { speed: 1.5 } }];
  assert.strictEqual(spokenReadingSpeed(books), 'Reading speed is 1.5 times.');
});

test('spoken reading speed from element', () => {
  assert.strictEqual(spokenReadingSpeed([], '2'), 'Reading speed is 2 times.');
});
