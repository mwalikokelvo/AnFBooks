'use strict';
// Free read-aloud pipeline, round 1: clean the text before synthesis.
const assert = require('assert/strict');
const path = require('path');
const Cleaner = require(path.join(__dirname, '../../outputs/ThingsBook/vendor/readaloud-cleaner.js'));

// Page numbers go, and the report names them.
let result = Cleaner.cleanText('Chapter One\n12\nThe garden was quiet.\nPage 13\nA blackbird sang.\n— 14 —\nRain fell.\n12 / 34\n');
assert.equal(result.text, 'Chapter One\nThe garden was quiet.\nA blackbird sang.\nRain fell.');
assert.deepEqual(result.stripped.map(s => s.type), ['page-number', 'page-number', 'page-number', 'page-number']);
assert.equal(result.dropped, 4);
assert.equal(result.kept, 4);

// A running header (same short capitals line on every page) goes; a refrain
// in sentence case is read, not stripped.
const header = 'THE SECRET GARDEN\nThe garden was quiet.\nTHE SECRET GARDEN\nA blackbird sang.\nTHE SECRET GARDEN\nRain fell.\n';
result = Cleaner.cleanText(header);
assert.equal(result.text, 'The garden was quiet.\nA blackbird sang.\nRain fell.');
assert.equal(result.stripped[0].type, 'running-header');
assert.equal(result.stripped[0].count, 3);
const refrain = 'Rain, rain, go away.\nThe garden was quiet.\nRain, rain, go away.\nA blackbird sang.\nRain, rain, go away.\n';
result = Cleaner.cleanText(refrain);
assert.ok(result.text.includes('Rain, rain, go away.'), 'a repeated sentence is read, not stripped');
assert.equal(result.stripped.length, 0);

// Web addresses and citations are removed inline; the sentence survives.
result = Cleaner.cleanText('Read more at https://example.com/book and see [12] for the note.\nA second line [1, 2] here.\n');
assert.equal(result.text, 'Read more at and see for the note.\nA second line here.');
assert.ok(result.stripped.some(s => s.type === 'web-address' && s.text === 'https://example.com/book'));
assert.ok(result.stripped.some(s => s.type === 'citation'));
assert.equal(Cleaner.summarizeStripped(result.stripped), 'Skipped 1 web address, 2 citations while reading aloud.');

// Image placeholders go; ordinary prose is untouched.
result = Cleaner.cleanText('[image]\nThe garden was quiet, and the rain had stopped.\n[Illustration]\n');
assert.equal(result.text, 'The garden was quiet, and the rain had stopped.');
assert.equal(result.stripped.filter(s => s.type === 'image').length, 2);

const prose = 'It was a bright cold day in April, and the clocks were striking thirteen. Winston Smith, his chin nuzzled into his breast in an effort to escape the vile wind, slipped quickly through the glass doors.';
result = Cleaner.cleanText(prose);
assert.equal(result.text, prose, 'ordinary prose is never mangled');
assert.deepEqual(result.stripped, []);
assert.equal(Cleaner.summarizeStripped(result.stripped), '');

// Cleaning is idempotent.
const once = Cleaner.cleanText('12\nTHE SECRET GARDEN\nText here. https://example.com/x [3]\nTHE SECRET GARDEN\nMore text.\nTHE SECRET GARDEN\n');
const twice = Cleaner.cleanText(once.text);
assert.equal(twice.text, once.text);
assert.deepEqual(twice.stripped, []);

// A bare year and a bare "N of N" are prose, not page numbers; the Page
// form still strips, and so does the slash form.
result = Cleaner.cleanText('2024\nThe garden was quiet.\n3 of 5\nA blackbird sang.\nPage 3 of 5\nRain fell.\n12 / 34\nPage 2024\n');
assert.equal(result.text, '2024\nThe garden was quiet.\n3 of 5\nA blackbird sang.\nRain fell.');
assert.deepEqual(result.stripped.map(s => s.type), ['page-number', 'page-number', 'page-number']);
assert.equal(result.dropped, 3);

// A repeated single word is a scene break, not a running header.
result = Cleaner.cleanText('Meanwhile\nThe garden was quiet.\nMeanwhile\nA blackbird sang.\nMeanwhile\nRain fell.\n');
assert.ok(result.text.includes('Meanwhile'), 'a repeated single-word scene break is read, not stripped');
assert.equal(result.stripped.length, 0);

// A repeated multi-word title-case line is still a running header.
result = Cleaner.cleanText('The Garden Path\nThe garden was quiet.\nThe Garden Path\nA blackbird sang.\nThe Garden Path\nRain fell.\n');
assert.equal(result.text, 'The garden was quiet.\nA blackbird sang.\nRain fell.');
assert.equal(result.stripped[0].type, 'running-header');

// Round 2: the offset map — cleaned-text offsets map back to the displayed
// text, so the follow highlight and the spoken word never land on the wrong
// words when cleaning stripped anything.
result = Cleaner.cleanText('The garden was quiet.\nA blackbird sang.\n');
assert.equal(result.map.toOriginal(0), 0);
assert.equal(result.map.toOriginal(23), 23);
assert.equal(result.map.toCleaned(0), 0);
assert.equal(result.map.toCleaned(23), 23);

// A dropped page number in the middle: the line after it shifts by 3 in the
// original, and an offset inside the dropped line lands on the next kept line.
result = Cleaner.cleanText('The garden was quiet.\n12\nA blackbird sang.\n');
assert.equal(result.text, 'The garden was quiet.\nA blackbird sang.');
assert.equal(result.map.toOriginal(22), 25);
assert.equal(result.map.toOriginal(21), 21);
assert.equal(result.map.toCleaned(25), 22);
assert.equal(result.map.toCleaned(22), 22);
assert.equal(result.map.toCleaned(24), 22);

// An inline web address removed mid-line: the words after it map across.
result = Cleaner.cleanText('See https://example.com now.\nRain fell.\n');
assert.equal(result.text, 'See now.\nRain fell.');
assert.equal(result.map.toOriginal(4), 24);
assert.equal(result.map.toCleaned(24), 4);
assert.equal(result.map.toCleaned(10), 4);

// A dropped first line: the first kept word maps back past it.
result = Cleaner.cleanText('12\nThe garden was quiet.\n');
assert.equal(result.map.toOriginal(0), 3);
assert.equal(result.map.toCleaned(0), 0);
assert.equal(result.map.toCleaned(3), 0);

// Empty text maps everything to 0, and the round trip is exact on a mixed sample.
result = Cleaner.cleanText('');
assert.equal(result.map.toOriginal(5), 0);
assert.equal(result.map.toCleaned(5), 0);
result = Cleaner.cleanText('Chapter One\n12\nSee https://example.com now.\nPage 13\nRain fell.\n');
for (let c = 0; c <= result.text.length; c++) assert.equal(result.map.toCleaned(result.map.toOriginal(c)), c, `round trip at ${c}`);

// Round 3: Windows line endings — the map is in the displayed passage's raw
// coordinates, so a word after a \r\n maps back past both characters.
result = Cleaner.cleanText('Line one.\r\nPage 12\r\nLine two.');
assert.equal(result.text, 'Line one.\nLine two.');
assert.equal(result.map.toOriginal(10), 20, 'the word after a Windows line ending maps past both characters');
assert.equal(result.map.toOriginal(result.text.length), 'Line one.\r\nPage 12\r\nLine two.'.length);
assert.equal(result.map.toCleaned(20), 10);
for (let c = 0; c <= result.text.length; c++) assert.equal(result.map.toCleaned(result.map.toOriginal(c)), c, `round trip at ${c} with CRLF`);

// Round 3: blank lines between kept lines are paragraph breaks, not noise —
// they survive cleaning, so a cleaned text keeps the paragraph structure
// of the original. A dropped line never eats the blank lines around it,
// and blank lines at the start or end are dropped.
result = Cleaner.cleanText('Chapter One\n\n12\n\nThe garden was quiet.\n\nA blackbird sang.\n');
assert.equal(result.text, 'Chapter One\n\nThe garden was quiet.\n\nA blackbird sang.');
assert.equal(result.kept, 3);
assert.equal(result.dropped, 1);
for (let c = 0; c <= result.text.length; c++) assert.equal(result.map.toCleaned(result.map.toOriginal(c)), c, `round trip at ${c} with blank lines`);
assert.equal(result.map.toOriginal(result.text.indexOf('The garden')), 'Chapter One\n\n12\n\n'.length);

console.log('PASS: read-aloud cleaner strips page numbers, running headers, addresses, citations and image notes — and never mangles prose.');
