'use strict';
const fs = require('fs');
const path = require('path');
const assert = require('assert/strict');

const app = fs.readFileSync(path.join(__dirname, '../../outputs/ThingsBook/app.js'), 'utf8');
assert.ok(app.includes('recentBooks'), 'Tracks recent books');
assert.ok(app.includes('reader-switch-book'), 'Button handler present');
assert.ok(app.includes('Open two books to switch'), 'Honest message when fewer than two');

const html = fs.readFileSync(path.join(__dirname, '../../outputs/ThingsBook/index.html'), 'utf8');
assert.ok(html.includes('id="reader-switch-book"'), 'Button in reader UI');

console.log('PASS: one-tap switch between two most recent books wired');
assert.ok(app.includes('b.lastRead'), 'recent pair seeded from lastRead after restart');
