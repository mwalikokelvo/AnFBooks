'use strict';
const fs = require('fs');
const path = require('path');
const assert = require('assert/strict');

const app = fs.readFileSync(path.join(__dirname, '../../outputs/ThingsBook/app.js'), 'utf8');
assert.ok(app.includes('function jumpToLastBookmark'), 'Function present');
assert.ok(app.includes('window.jumpToLastBookmark = jumpToLastBookmark'), 'Wired to window');
assert.ok(app.includes('This book has no bookmarks yet.'), 'Empty case');
assert.ok(app.includes('Jumping to your last bookmark'), 'Success reply');
assert.ok(app.includes('ThingsReader.jump'), 'Uses reader jump');

console.log('PASS: jump to last bookmark by voice wired');
