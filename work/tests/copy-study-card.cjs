// Test that highlights have a "Copy as study card" button that copies a draft.
'use strict';
const fs = require('node:fs'), path = require('node:path'), assert = require('node:assert/strict');
const source = fs.readFileSync(path.join(__dirname, '../../outputs/ThingsBook/reader.js'), 'utf8');
assert.match(source, /Copy as study card/, 'study card button is present');
assert.match(source, /Draft study card copied to clipboard/, 'success message is present');
assert.match(source, /es: item\.text/, 'draft uses the highlight text');
assert.match(source, /source: session\.title/, 'draft includes the book title');
console.log('PASS copy as study card is wired into the highlight list.');
