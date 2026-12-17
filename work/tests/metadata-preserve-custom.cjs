// Test that re-scan preserves reader-edited title/author even without import baseline.
'use strict';
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const assert = require('node:assert/strict');

const app = path.join(__dirname, '../../outputs/ThingsBook');
const context = {window: {}};
vm.createContext(context);
vm.runInContext(fs.readFileSync(path.join(app, 'vendor/metadata.js'), 'utf8').replace('window.ThingsMetadata', 'globalThis.ThingsMetadata'), context);
const {rescan} = context.ThingsMetadata;

// Synthetic book with custom title/author, no imported* baseline, embedded differs.
const book = {title: 'My annotated edition', author: 'A. Reader', filename: 'lantern.epub', format: 'EPUB'};
const embedded = {title: 'The Lantern Keeper', author: 'Ana Ruiz'};
const changes = rescan(book, embedded);
assert.equal(changes.title, undefined, 'custom title kept');
assert.equal(changes.author, undefined, 'custom author kept');

// Custom title, unknown author: fill only author.
const book2 = {title: 'My annotated edition', author: 'Unknown author', filename: 'lantern.epub'};
const changes2 = rescan(book2, embedded);
assert.equal(changes2.title, undefined, 'custom title kept');
assert.equal(changes2.author, 'Ana Ruiz', 'missing author filled');

// Older import, no baseline, title still derived from the file name: re-read it from the file.
const legacy = {title: 'lantern (z-library)', author: 'Unknown author', filename: 'lantern.epub'};
const changes3 = rescan(legacy, embedded, 'lantern');
assert.equal(changes3.title, 'The Lantern Keeper', 'stale file-name title re-read');
assert.equal(changes3.author, 'Ana Ruiz', 'missing author filled');

// Known untouched imported field still updates; a later reader edit on a tracked book is kept.
const tracked = {title: 'The Lantern Keeper', author: 'Ana Ruiz', filename: 'lantern.epub', importedTitle: 'The Lantern Keeper', importedAuthor: 'Ana Ruiz'};
assert.equal(rescan(tracked, {title: 'The Lantern Keeper, Revised', author: 'Ana Ruiz'}).title, 'The Lantern Keeper, Revised', 'untouched imported title updates');
const edited = {...tracked, title: 'My lantern book'};
assert.equal(rescan(edited, embedded), null, 'tracked reader edit kept, nothing changes');

console.log('metadata-preserve-custom: passed');
