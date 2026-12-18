'use strict';
const test = require('node:test');
const assert = require('node:assert');

function increaseReadingSpeed(current = 1) {
  const next = Math.min(3, Math.round((current + 0.25) * 100) / 100);
  return next > current ? 'Reading faster, now ' + next + ' times.' : 'Reading speed is already at maximum.';
}

test('increase from 1', () => {
  assert.strictEqual(increaseReadingSpeed(1), 'Reading faster, now 1.25 times.');
});

test('increase at max', () => {
  assert.strictEqual(increaseReadingSpeed(3), 'Reading speed is already at maximum.');
});
