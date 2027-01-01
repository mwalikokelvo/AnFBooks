'use strict';
const fs = require('fs');
const path = require('path');
const assert = require('assert/strict');

const app = fs.readFileSync(path.join(__dirname, '../../outputs/ThingsBook/app.js'), 'utf8');
assert.ok(app.includes('function spokenCurrentProgressPercent'), 'Function present');
assert.ok(app.includes('You have read ${percent} percent of this book.'), 'Reply format');
assert.ok(app.includes('window.spokenCurrentProgressPercent = spokenCurrentProgressPercent'), 'Wired to window');
assert.ok(app.includes('No book is open.'), 'No book case');

console.log('PASS: spoken current progress percent wired');
