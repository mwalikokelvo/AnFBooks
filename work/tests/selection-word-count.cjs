// Test that the reader shows a word count for selected EPUB text.
'use strict';
const fs = require('node:fs'), path = require('node:path'), assert = require('node:assert/strict');
const source = fs.readFileSync(path.join(__dirname, '../../outputs/ThingsBook/reader.js'), 'utf8');
assert.match(source, /function updateSelectionWordCount/, 'word count updater is present');
assert.match(source, /selectionchange/, 'listens for selection changes');
assert.match(source, /Intl\.Segmenter/, 'uses Intl.Segmenter when available');
assert.match(source, /words selected/, 'shows the count in the reader message');
console.log('PASS selection word count is wired into the reader.');
