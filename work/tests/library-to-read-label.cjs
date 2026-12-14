// The user's decision (Dec 13 2026): the sidebar status shortcut says "To read", the same name
// the book's status menu in Book details uses, not "Unread". The view title and heading of that
// status view use the same name. Node only.
'use strict';
const fs = require('node:fs'), path = require('node:path');
const assert = require('node:assert/strict');
const app = path.resolve(__dirname, '../../outputs/ThingsBook');
const html = fs.readFileSync(path.join(app, 'index.html'), 'utf8');
const js = fs.readFileSync(path.join(app, 'app.js'), 'utf8');

const button = /<button id="unread-filter"[^>]*>(.*?)<\/button>/.exec(html);
assert.ok(button, 'the sidebar has the unread-filter shortcut');
const label = button[1].replace(/<span>[^<]*<\/span>/, '').replace(/<[^>]*>/g, '').trim();
assert.equal(label, 'To read', `sidebar shortcut label is "${label}"`);
assert.doesNotMatch(html, />\s*Unread\s*</, 'no "Unread" label in the page');

assert.match(js, /\['unread','To read'\]/, 'Book details calls the unread status "To read"');
const view = /unread:\{name:'([^']*)'/.exec(js);
assert.ok(view, 'STATUS_VIEWS names the unread view');
assert.equal(view[1], 'To read', `the unread status view is named "${view[1]}"`);
console.log('PASS the sidebar shortcut and its view say "To read", like Book details');
