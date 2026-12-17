'use strict';
const fs = require('fs');
const path = require('path');
const assert = require('assert/strict');

const app = fs.readFileSync(path.join(__dirname, '../../outputs/ThingsBook/app.js'), 'utf8');
assert.ok(app.includes('function currentBookHighlightCount'), 'Function present');
assert.ok(app.includes('This book has ${count} highlight'), 'Reply format');
assert.ok(app.includes('window.currentBookHighlightCount = currentBookHighlightCount'), 'Wired to window');
assert.ok(app.includes('This book has no highlights.'), 'Zero case');

console.log('PASS: current book highlight count voice query wired');
