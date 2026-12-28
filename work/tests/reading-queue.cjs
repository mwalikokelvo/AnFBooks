'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { parseQueue, mergeQueue, CAP } = require('../../outputs/ThingsBook/vendor/reading-queue.js');

// Shapes: bare list, {queue}, {books}, {items}; strings and objects.
let r = parseQueue(JSON.stringify(['Dune', { title: 'Emma', author: 'Austen', url: 'https://example.invalid/x' }]));
assert.strictEqual(r.items.length, 2);
assert.strictEqual(r.items[1].source, 'https://example.invalid/x'); // kept as text, never fetched
for (const key of ['queue', 'books', 'items'])
  assert.strictEqual(parseQueue(JSON.stringify({ [key]: [{ name: 'X' }] })).items[0].title, 'X');
// Hostile / sloppy input.
assert.ok(parseQueue('not json').error);
assert.ok(parseQueue('{"nope":1}').error);
assert.ok(parseQueue('[]').error);
r = parseQueue(JSON.stringify([{ title: '  A   B  ' }, { title: 'a b' }, { title: '' }, 42, null,
  { title: '<img src=x onerror=alert(1)>' }]));
assert.strictEqual(r.items.length, 2); // dedupe + blanks skipped; markup stays inert text
assert.strictEqual(r.items[0].title, 'A B');
assert.strictEqual(r.skipped, 4);
r = parseQueue(JSON.stringify(Array.from({ length: CAP + 5 }, (_, i) => 'Book ' + i)));
assert.strictEqual(r.items.length, CAP);
// Merge dedupes against existing and respects the cap.
const m = mergeQueue([{ title: 'Dune', author: '' }], parseQueue('["Dune","Emma"]').items);
assert.strictEqual(m.added, 1); assert.strictEqual(m.queue.length, 2);
// Wiring: shipped page loads the module; module never fetches or links out.
const root = path.join(__dirname, '..', '..');
const html = fs.readFileSync(path.join(root, 'outputs/ThingsBook/index.html'), 'utf8');
assert.ok(!html.includes('vendor/reading-queue.js'), 'reading-queue is not eager in index.html (performance budget)');
const appJs = fs.readFileSync(path.join(root, 'outputs/ThingsBook/app.js'), 'utf8');
assert.ok(appJs.includes("sc.src='vendor/reading-queue.js'"), 'app.js lazy-loads reading-queue on library render');
// Honesty fences: blocked read, verified save, late-import generation.
for (const needle of ['blocked', 'localStorage.getItem(KEY) === raw', 'gen !== importGen', 'queue is unchanged'])
  assert.ok(fs.readFileSync(path.join(root, 'outputs/ThingsBook/vendor/reading-queue.js'), 'utf8').includes(needle), 'missing fence: ' + needle);
const src = fs.readFileSync(path.join(root, 'outputs/ThingsBook/vendor/reading-queue.js'), 'utf8');
assert.ok(!/fetch\s*\(|XMLHttpRequest|innerHTML/.test(src), 'no fetch/XHR/innerHTML in queue module');
console.log('reading-queue: all checks passed');
