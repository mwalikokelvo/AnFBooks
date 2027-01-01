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

// Unsafe / non-string hrefs are not jumpable
for (const href of ['javascript:alert(1)', 'data:text/html,x', '  ', 42, null]) {
  assert.strictEqual(chapterMap({ toc: [{ title: 'A', href }] }, null).chapters[0].jumpable, false, String(href));
}
assert.strictEqual(chapterMap({ toc: [{ title: 'A', href: ' c1 ' }] }, null).chapters[0].jumpable, true);

// Out-of-range / non-integer position stays unknown
for (const chapterIndex of [99, -1, 1.5]) {
  const rr = chapterMap({ toc: [{ title: 'A' }, { title: 'B' }] }, { chapterIndex });
  assert.ok(rr.chapters.every((c) => c.state === 'unknown'), String(chapterIndex));
}

// Invalid TOC entries are excluded and counted, not chapters
r = chapterMap({ toc: [null, 'str', 42, {}, []] }, null);
assert.strictEqual(r.chapters.length, 1);
assert.strictEqual(r.invalidCount, 4);

for (const href of ['java\tscript:alert(1)', 'java\nscript:alert(1)', '\u0001javascript:alert(1)', 'file:///etc/passwd', 'blob:x', 'about:blank', 'https://example.com', '//evil.example']) {
  assert.strictEqual(chapterMap({ toc: [{ title: 'A', href }] }, null).chapters[0].jumpable, false, JSON.stringify(href));
}
assert.strictEqual(chapterMap({ toc: [{ title: 'A', href: '#ch2' }] }, null).chapters[0].jumpable, true);
assert.strictEqual(chapterMap({ toc: [{ title: 'A', href: 'chapter2.xhtml' }] }, null).chapters[0].jumpable, true);

console.log('chapter-map: all tests pass');
