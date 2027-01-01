'use strict';
const assert = require('assert');
const { compare } = require('./verify-export.cjs');

const before = { books: [{ id: 'a', title: 'A' }, { id: 'b', title: 'B' }], notes: [{ id: 'n1', text: 'x' }] };
const same = JSON.parse(JSON.stringify(before));
let r = compare(before, same);
assert.strictEqual(r.lost, 0); assert.strictEqual(r.added, 0); assert.strictEqual(r.changed, 0);

const lossy = { books: [{ id: 'a', title: 'A' }], notes: [{ id: 'n1', text: 'x' }] };
r = compare(before, lossy);
assert.strictEqual(r.lost, 1);
assert.deepStrictEqual(r.collections.books.removed, ['b']);

const grown = { books: [...before.books, { id: 'c', title: 'C' }], notes: [{ id: 'n1', text: 'y' }] };
r = compare(before, grown);
assert.strictEqual(r.added, 1); assert.strictEqual(r.changed, 1); assert.strictEqual(r.lost, 0);

const nested = { state: { highlights: [{ id: 'h1' }] } };
r = compare(nested, { state: { highlights: [] } });
assert.strictEqual(r.lost, 1);
assert.ok(r.collections['state.highlights']);

console.log('verify-export: all tests pass');

// Duplicate ids must not collapse into silent loss
r = compare({ books: [{ id: 'a' }, { id: 'a' }] }, { books: [{ id: 'a' }] });
assert.strictEqual(r.lost, 1);
assert.strictEqual(r.collections.books.before, 2);

// Primitive arrays are counted, not invisible
r = compare({ tags: ['x', 'y'] }, { tags: [] });
assert.strictEqual(r.lost, 2);

// Key-order-only difference is not a change
r = compare({ books: [{ id: 'a', x: 1, y: 2 }] }, { books: [{ y: 2, id: 'a', x: 1 }] });
assert.strictEqual(r.changed, 0);

console.log('verify-export: gap fixtures pass');
