'use strict';
const fs = require('fs');
const path = require('path');
const assert = require('assert/strict');

const app = fs.readFileSync(path.join(__dirname, '../../outputs/ThingsBook/app.js'), 'utf8');
assert.ok(app.includes('function spokenTimeRemaining'), 'Function present');
assert.ok(app.includes('window.spokenTimeRemaining = spokenTimeRemaining'), 'Wired to window');
assert.ok(app.includes('No book is open right now.'), 'Empty case');
assert.ok(app.includes('About'), 'Estimate reply');

console.log('PASS: spoken time remaining wired');
