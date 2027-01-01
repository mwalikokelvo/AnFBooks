'use strict';
const fs = require('fs');
const path = require('path');
const assert = require('assert/strict');

const app = fs.readFileSync(path.join(__dirname, '../../outputs/ThingsBook/app.js'), 'utf8');
assert.ok(app.includes('function spokenCurrentLanguage'), 'Function present');
assert.ok(app.includes('This book is in ${lang}.'), 'Reply format');
assert.ok(app.includes('window.spokenCurrentLanguage = spokenCurrentLanguage'), 'Wired to window');

console.log('PASS: spoken current language wired');
