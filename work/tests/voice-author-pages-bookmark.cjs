'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');

const appPath = path.join(__dirname, '../../outputs/ThingsBook/app.js');
const src = fs.readFileSync(appPath, 'utf8');

assert(src.includes('function spokenAuthor'), 'spokenAuthor function present');
assert(src.includes('window.spokenAuthor = spokenAuthor'), 'spokenAuthor exposed');
assert(src.includes('function spokenTotalPages'), 'spokenTotalPages function present');
assert(src.includes('window.spokenTotalPages = spokenTotalPages'), 'spokenTotalPages exposed');
assert(src.includes('function voiceBookmarkPage'), 'voiceBookmarkPage function present');
assert(src.includes('window.voiceBookmarkPage = voiceBookmarkPage'), 'voiceBookmarkPage exposed');
assert(src.includes('book.pages'), 'uses real book.pages shape');

console.log('ThingsBook voice author/pages/bookmark source checks passed');
