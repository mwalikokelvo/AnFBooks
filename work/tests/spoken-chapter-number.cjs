'use strict';
const fs = require('fs');
const path = require('path');
const assert = require('assert/strict');

const app = fs.readFileSync(path.join(__dirname, '../../outputs/ThingsBook/app.js'), 'utf8');
assert.ok(app.includes('function spokenCurrentChapterNumber'), 'Function present');
assert.ok(app.includes('You are in chapter ${chapter}.'), 'Reply format');
assert.ok(app.includes('window.spokenCurrentChapterNumber = spokenCurrentChapterNumber'), 'Wired to window');
assert.ok(app.includes('No book is open.'), 'No book case');

console.log('PASS: spoken current chapter number wired');
