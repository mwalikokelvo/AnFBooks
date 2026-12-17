'use strict';
const fs = require('fs');
const path = require('path');
const assert = require('assert/strict');

const app = fs.readFileSync(path.join(__dirname, '../../outputs/ThingsBook/app.js'), 'utf8');
assert.ok(app.includes('function resumeFromLastSentence'), 'Function present');
assert.ok(app.includes('Continuing from the last sentence.'), 'Reply format');
assert.ok(app.includes('window.resumeFromLastSentence = resumeFromLastSentence'), 'Wired to window');
assert.ok(app.includes('No book is open.'), 'Empty case');

console.log('PASS: resume from last sentence wired');
