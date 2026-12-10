'use strict';
// Free read-aloud pipeline, round 3: smart imports.
const assert = require('assert/strict');
const path = require('path');
const SmartImport = require(path.join(__dirname, '../../outputs/ThingsBook/vendor/readaloud-smart-import.js'));
const Cleaner = require(path.join(__dirname, '../../outputs/ThingsBook/vendor/readaloud-cleaner.js'));

// Page numbers, running headers, web addresses and citations are stripped
// from the imported text, and the import says exactly what it skipped.
let result = SmartImport.smartImport('THE SECRET GARDEN\nChapter One\n12\nThe garden was quiet.\nRead more at https://example.com/book [3]\nTHE SECRET GARDEN\nA blackbird sang.\nPage 13\nTHE SECRET GARDEN\nRain fell.\n', Cleaner);
assert.equal(result.text, 'Chapter One\nThe garden was quiet.\nRead more at\nA blackbird sang.\nRain fell.');
assert.equal(result.dropped, 5);
assert.equal(result.kept, 5);
assert.equal(result.summary, 'Smart import skipped 3 running headers, 2 page numbers, 1 web address, 1 citation.');
assert.deepEqual(result.stripped.map(s => s.type), ['running-header', 'page-number', 'web-address', 'citation', 'page-number']);

// Ordinary prose is untouched, and the summary is empty when nothing was stripped.
result = SmartImport.smartImport('It was a bright cold day in April, and the clocks were striking thirteen.\nWinston Smith slipped quickly through the glass doors.\n', Cleaner);
assert.equal(result.text, 'It was a bright cold day in April, and the clocks were striking thirteen.\nWinston Smith slipped quickly through the glass doors.');
assert.equal(result.dropped, 0);
assert.equal(result.summary, '');

// A file of only page numbers cleans to nothing: the caller keeps the
// original instead of storing an empty book.
result = SmartImport.smartImport('12\n13\n14\n', Cleaner);
assert.equal(result.text, '');
assert.equal(result.kept, 0);

// The cleaner is required: a missing module fails with a plain message,
// never a raw TypeError.
assert.throws(() => SmartImport.smartImport('Some text.', null), /needs the read-aloud cleaner/);
assert.throws(() => SmartImport.smartImport('Some text.', {}), /needs the read-aloud cleaner/);

console.log('PASS: smart import strips page numbers, running headers, addresses and citations from imported text — and never mangles prose.');
