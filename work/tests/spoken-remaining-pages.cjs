'use strict';
const fs = require('fs');
const path = require('path');
const assert = require('assert/strict');

const app = fs.readFileSync(path.join(__dirname, '../../outputs/ThingsBook/app.js'), 'utf8');
assert.ok(app.includes('function spokenRemainingPages'), 'Function present');
assert.ok(app.includes('There are ${pages} pages left.'), 'Reply format');
assert.ok(app.includes('window.spokenRemainingPages = spokenRemainingPages'), 'Wired to window');
assert.ok(app.includes('No book is open.'), 'No book case');

console.log('PASS: spoken remaining pages wired');
