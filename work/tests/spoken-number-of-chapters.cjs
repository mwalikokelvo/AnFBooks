'use strict';
const fs = require('fs');
const path = require('path');
const assert = require('assert/strict');

const app = fs.readFileSync(path.join(__dirname, '../../outputs/ThingsBook/app.js'), 'utf8');
assert.ok(app.includes('function spokenNumberOfChapters'), 'Function present');
assert.ok(app.includes('This book has ${count} chapters.'), 'Reply format');
assert.ok(app.includes('window.spokenNumberOfChapters = spokenNumberOfChapters'), 'Wired to window');
assert.ok(app.includes('I cannot tell how many chapters this book has.'), 'Unknown case');

console.log('PASS: spoken number of chapters wired');
