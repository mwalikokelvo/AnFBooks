'use strict';
const fs = require('fs');
const path = require('path');
const assert = require('assert/strict');

const app = fs.readFileSync(path.join(__dirname, '../../outputs/ThingsBook/app.js'), 'utf8');
assert.ok(app.includes('function estimatedMinutesToFinish'), 'Function present');
assert.ok(app.includes('window.estimatedMinutesToFinish = estimatedMinutesToFinish'), 'Wired to window');
assert.ok(app.includes('No book is open.'), 'Empty case');
assert.ok(app.includes('minutes left in this book'), 'Reply format');

console.log('PASS: estimated minutes to finish voice query wired');
