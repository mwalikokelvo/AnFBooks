'use strict';
const fs = require('fs');
const path = require('path');
const assert = require('assert/strict');

const app = fs.readFileSync(path.join(__dirname, '../../outputs/ThingsBook/app.js'), 'utf8');
assert.ok(app.includes('function spokenUnreadCount'), 'Function present');
assert.ok(app.includes('You have ${unread} unread books.'), 'Reply format');
assert.ok(app.includes('window.spokenUnreadCount = spokenUnreadCount'), 'Wired to window');

console.log('PASS: spoken unread count wired');
