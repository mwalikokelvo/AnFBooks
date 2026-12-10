'use strict';
// Word highlighting for the free voice (round 2): which word is being spoken
// at a given playback time. The word is estimated from playback time because
// Piper gives no word timestamps; the estimate only ever moves a highlight
// box, never the text or the reading position.
const assert = require('node:assert/strict');
const path = require('node:path');
const highlight = require(path.join(__dirname, '../../outputs/ThingsBook/vendor/readaloud-highlight.js'));

assert.deepEqual(highlight.wordsOf('Hello brave world.'), [
  {text: 'Hello', start: 0, end: 5},
  {text: 'brave', start: 6, end: 11},
  {text: 'world.', start: 12, end: 18},
]);
assert.deepEqual(highlight.wordsOf('  spaced   out  '), [
  {text: 'spaced', start: 2, end: 8},
  {text: 'out', start: 11, end: 14},
]);
assert.deepEqual(highlight.wordsOf(''), []);
assert.deepEqual(highlight.wordsOf('   '), []);

// A long word holds the highlight longer than a short one.
const words = highlight.wordsOf('a elephant ran');
assert.equal(highlight.wordAtTime(words, 1000, 0), 0);
assert.equal(highlight.wordAtTime(words, 1000, 50), 0);
assert.equal(highlight.wordAtTime(words, 1000, 200), 1);
assert.equal(highlight.wordAtTime(words, 1000, 700), 1);
assert.equal(highlight.wordAtTime(words, 1000, 900), 2);
assert.equal(highlight.wordAtTime(words, 1000, 1000), 2);
assert.equal(highlight.wordAtTime(words, 1000, 5000), 2);
assert.equal(highlight.wordAtTime(words, 1000, -10), 0);

// One word: it is the word for the whole chunk.
assert.equal(highlight.wordAtTime(highlight.wordsOf('hello'), 500, 0), 0);
assert.equal(highlight.wordAtTime(highlight.wordsOf('hello'), 500, 499), 0);

// No words, and no duration yet: -1 and 0 respectively.
assert.equal(highlight.wordAtTime([], 1000, 500), -1);
assert.equal(highlight.wordAtTime(words, 0, 0), 0);
assert.equal(highlight.wordAtTime(words, NaN, 0), 0);

console.log('readaloud-highlight: PASS');
