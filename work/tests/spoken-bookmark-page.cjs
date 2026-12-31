'use strict';
const fs = require('fs');
const path = require('path');
const assert = require('assert/strict');

const app = fs.readFileSync(path.join(__dirname, '../../outputs/ThingsBook/app.js'), 'utf8');
assert.ok(app.includes('function spokenBookmarkPage'), 'Function present');
assert.ok(app.includes('window.spokenBookmarkPage = spokenBookmarkPage'), 'Wired to window');
assert.ok(app.includes('No bookmark matching'), 'No-match case');
assert.ok(app.includes('The bookmark about'), 'Success reply');

console.log('PASS: spoken bookmark page wired');
