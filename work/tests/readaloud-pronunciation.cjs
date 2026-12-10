'use strict';
// Free read-aloud pipeline, round 3: pronunciation dictionary.
const assert = require('assert/strict');
const path = require('path');
const Pronunciation = require(path.join(__dirname, '../../outputs/ThingsBook/vendor/readaloud-pronunciation.js'));

// Parsing: "word = say it", one per line; blanks, comments and bad lines are
// ignored and counted instead of guessed.
let parsed = Pronunciation.parseText('Hermione = Her-my-oh-nee\nNgugi = Ngoo-gee\n# a comment\n\nno equals here\n = empty word\n');
assert.deepEqual(parsed.entries, [{word: 'Hermione', say: 'Her-my-oh-nee'}, {word: 'Ngugi', say: 'Ngoo-gee'}]);
assert.equal(parsed.ignored, 2);

// Normalising: bad words go, a spoken form with a line break goes, the last
// entry wins for a repeated word, and the list caps at 200.
assert.deepEqual(Pronunciation.normalizeEntries([{word: 'Hermione', say: 'Her-my-oh-nee'}, {word: 'bad word', say: 'x'}, {word: 'Hermione', say: 'Her-mee-own'}]), [{word: 'Hermione', say: 'Her-mee-own'}]);
assert.deepEqual(Pronunciation.normalizeEntries([{word: 'A', say: 'a\nb'}]), []);
assert.equal(Pronunciation.normalizeEntries(Array.from({length: 250}, (_, i) => ({word: 'W' + i, say: 's' + i}))).length, 200);

// Whole words only, case-insensitive, one pass: a replacement is never
// re-matched, and a word inside another word is left alone.
const entries = [{word: 'Hermione', say: 'Her-my-oh-nee'}, {word: 'Ngugi', say: 'Ngoo-gee'}];
let result = Pronunciation.applyPronunciation('Hermione met Ngugi. HERMIONE waved. Hermiones stayed.', entries);
assert.equal(result.text, 'Her-my-oh-nee met Ngoo-gee. Her-my-oh-nee waved. Hermiones stayed.');
// The map: every spoken character points back at the displayed character it
// came from, so the highlight still lands on the displayed word.
assert.equal(result.map.length, result.text.length + 1);
assert.equal(result.map[result.text.indexOf('Her-my-oh-nee')], 0, 'the replacement starts at the word it replaces');
assert.equal(result.map[result.text.indexOf('met')], 9, 'the word after a longer replacement maps back exactly');
assert.equal(result.map[result.text.length], 53);
// A longer replacement shifts the words after it; a shorter one pulls them back.
result = Pronunciation.applyPronunciation('Say Ngugi now.', [{word: 'Ngugi', say: 'Ngoo'}]);
assert.equal(result.text, 'Say Ngoo now.');
assert.equal(result.map[result.text.indexOf('now.')], 10);
// No entries: the text is unchanged and the map is the identity.
result = Pronunciation.applyPronunciation('Nothing changes here.', []);
assert.equal(result.text, 'Nothing changes here.');
assert.deepEqual(result.map, Array.from({length: result.text.length + 1}, (_, i) => i));
// The inverse map: a displayed offset inside a replaced word lands at the
// start of its replacement; an offset after it lands exactly.
const applied = Pronunciation.applyPronunciation('Hermione met Ngugi.', entries);
assert.equal(Pronunciation.toSpokenOffset(applied.map, 0), 0);
assert.equal(Pronunciation.toSpokenOffset(applied.map, 4), 0, 'inside a replaced word');
assert.equal(Pronunciation.toSpokenOffset(applied.map, 9), 14, 'the word after a replacement');
assert.equal(Pronunciation.spokenToDisplayed(applied.map, 14), 9);

console.log('PASS: pronunciation dictionary replaces whole words, case-insensitively, with an offset map back to the displayed text.');
