'use strict';
const fs = require('fs');
const path = require('path');
const assert = require('assert/strict');

const app = fs.readFileSync(path.join(__dirname, '../../outputs/ThingsBook/app.js'), 'utf8');
assert.ok(app.includes('function spokenLastBookOpened'), 'Function present');
assert.ok(app.includes('The last book you opened was ${recent[0].title}.'), 'Reply format');
assert.ok(app.includes('window.spokenLastBookOpened = spokenLastBookOpened'), 'Wired to window');
assert.ok(app.includes('No books have been opened yet.'), 'None case');

console.log('PASS: spoken last book opened wired');
