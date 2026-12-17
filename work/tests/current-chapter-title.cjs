'use strict';
const fs = require('fs');
const path = require('path');
const assert = require('assert/strict');

const app = fs.readFileSync(path.join(__dirname, '../../outputs/ThingsBook/app.js'), 'utf8');
assert.ok(app.includes('function currentChapterTitle'), 'Function present');
assert.ok(app.includes('This is ${title} of ${name}.'), 'Reply format');
assert.ok(app.includes('window.currentChapterTitle = currentChapterTitle'), 'Wired to window');
assert.ok(app.includes('No book is open.'), 'Empty case');

console.log('PASS: current chapter title voice query wired');
