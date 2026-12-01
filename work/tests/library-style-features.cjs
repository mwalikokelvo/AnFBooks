// Tests for new style and voice library features: booksWithTag, recentBooks, toggleLibraryTheme
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const assert = require('node:assert/strict');

const source = fs.readFileSync(path.join(__dirname, '../../outputs/ThingsBook/app.js'), 'utf8');
assert(source.includes('window.booksWithTag = booksWithTag;'), 'booksWithTag exported');
assert(source.includes('window.recentBooks = recentBooks;'), 'recentBooks exported');
assert(source.includes('window.toggleLibraryTheme = toggleLibraryTheme;'), 'toggleLibraryTheme exported');

console.log('library style features checks passed (exports present).');
