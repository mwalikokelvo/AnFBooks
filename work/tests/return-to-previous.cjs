'use strict';
const fs = require('fs');
const path = require('path');
const assert = require('assert/strict');

const reader = fs.readFileSync(path.join(__dirname, '../../outputs/ThingsBook/reader.js'), 'utf8');
assert.ok(reader.includes('returnPoint'), 'Stores return point on jump');
assert.ok(reader.includes('Back to previous spot'), 'Button text present');
assert.ok(reader.includes('showReturnButton'), 'Shows the reversible control');

console.log('PASS: back to previous spot after jump wired');
assert.ok(!reader.includes('progress.returnPoint'), 'return point is session-only, not persisted');
assert.ok(reader.includes('markReturnPoint()'), 'search/note/chapter jumps mark a return point');
