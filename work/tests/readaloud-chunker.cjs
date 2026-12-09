'use strict';
// Free read-aloud pipeline, round 1: sentence chunking.
// Sentences come from ReaderCore (reader.js) — this module groups them.
const assert = require('assert/strict');
const path = require('path');
const Chunker = require(path.join(__dirname, '../../outputs/ThingsBook/vendor/readaloud-chunker.js'));

const sentences = [
  {text: 'The garden was quiet.', offset: 0},
  {text: 'A blackbird sang once, then stopped.', offset: 23},
  {text: 'Rain had fallen in the night, and the paths were dark with it.', offset: 61},
  {text: 'She carried the basket to the gate.', offset: 125},
];

// Groups within the limits and keeps exact offsets.
let chunks = Chunker.groupSentences(sentences, {maxChars: 100, maxSentences: 2});
assert.equal(chunks.length, 2, 'four sentences in pairs');
assert.equal(chunks[0].text, 'The garden was quiet. A blackbird sang once, then stopped.');
assert.equal(chunks[0].charOffset, 0);
assert.equal(chunks[0].charLength, chunks[0].text.length);
assert.equal(chunks[0].sentences, 2);
assert.equal(chunks[1].text, 'Rain had fallen in the night, and the paths were dark with it. She carried the basket to the gate.');
assert.equal(chunks[1].charOffset, 61);
assert.equal(chunks[1].index, 1);

// A character budget splits mid-list but never mid-sentence.
chunks = Chunker.groupSentences(sentences, {maxChars: 60, maxSentences: 10});
assert.ok(chunks.length >= 3, 'a 60-character budget needs more chunks');
for (const chunk of chunks) assert.ok(chunk.text.length <= 60 || chunk.sentences === 1, 'no chunk over budget unless one long sentence');
assert.equal(chunks.map(c => c.text).join(' '), sentences.map(s => s.text).join(' '), 'grouping loses no words');

// A single sentence longer than the budget goes in a chunk of its own.
const long = 'Word '.repeat(200).trim() + '.';
chunks = Chunker.groupSentences([{text: long, offset: 0}, {text: 'Short one.', offset: long.length + 1}], {maxChars: 100, maxSentences: 3});
assert.equal(chunks.length, 2, 'the long sentence stands alone');
assert.equal(chunks[0].sentences, 1);
assert.equal(chunks[0].text, long);
assert.equal(chunks[1].text, 'Short one.');

// Blank sentences are skipped; plain strings get counted offsets.
chunks = Chunker.groupSentences(['First sentence.', '', '   ', 'Second sentence.']);
assert.equal(chunks.length, 1);
assert.equal(chunks[0].text, 'First sentence. Second sentence.');
assert.equal(chunks[0].charOffset, 0);

// Empty input gives no chunks; totalChars adds up.
assert.deepEqual(Chunker.groupSentences([]), []);
assert.deepEqual(Chunker.groupSentences(null), []);
assert.equal(Chunker.totalChars(chunks), chunks[0].text.length);
assert.equal(Chunker.DEFAULT_MAX_CHARS, 600, 'default budget matches the reader speechLimit');

console.log('PASS: read-aloud chunker groups sentences within budget, never splits one, and keeps exact offsets.');
