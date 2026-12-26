'use strict';
const fs = require('fs');
const path = require('path');
const assert = require('assert/strict');

const app = fs.readFileSync(path.join(__dirname, '../../outputs/ThingsBook/app.js'), 'utf8');
assert.ok(app.includes('function spokenLastHighlight'), 'Function present');
assert.ok(app.includes('Your last highlight: ${text}'), 'Reply format');
assert.ok(app.includes('window.spokenLastHighlight = spokenLastHighlight'), 'Wired to window');
assert.ok(app.includes('You have no highlights in this book.'), 'Zero case');

console.log('PASS: spoken last highlight wired');
