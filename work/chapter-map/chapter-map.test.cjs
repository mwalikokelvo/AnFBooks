'use strict';
const assert = require('assert');
const { chapterMap } = require('./chapter-map.cjs');

let r = chapterMap({ toc: [] }, null);
assert.strictEqual(r.empty, true);

r = chapterMap({ toc: [{ title: 'Start', href: 'c1' }, { href: 'c2' }, { title: 'End' }] }, { chapterIndex: 1 });
assert.strictEqual(r.chapters.length, 3);
assert.strictEqual(r.chapters[0].state, 'read');
assert.strictEqual(r.chapters[1].state, 'current');
assert.strictEqual(r.chapters[1].missingTitle, true);
assert.match(r.chapters[1].label, /title missing/);
assert.strictEqual(r.chapters[2].state, 'ahead');
assert.strictEqual(r.chapters[2].jumpable, false);

// Unknown position stays unknown, never guessed
r = chapterMap({ toc: [{ title: 'A' }] }, null);
assert.strictEqual(r.chapters[0].state, 'unknown');

// No book / no toc is honest empty
assert.strictEqual(chapterMap(null, null).empty, true);
assert.strictEqual(chapterMap({}, null).empty, true);

console.log('chapter-map: all tests pass');
