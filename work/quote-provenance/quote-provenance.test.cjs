'use strict';
const assert = require('assert');
const { quoteProvenance } = require('./quote-provenance.cjs');

let r = quoteProvenance({ text: 'x', bookTitle: 'Dune', chapterTitle: 'One', position: 42 });
assert.strictEqual(r.state, 'sourced');
assert.match(r.label, /Dune/);
assert.match(r.label, /position 42/);

r = quoteProvenance({ text: 'x' });
assert.strictEqual(r.state, 'orphan');
assert.match(r.label, /unknown/);

r = quoteProvenance(null);
assert.strictEqual(r.state, 'unknown');

r = quoteProvenance({ bookTitle: '  ', position: -5 });
assert.strictEqual(r.state, 'orphan');
assert.strictEqual(r.position, null);

r = quoteProvenance({ bookTitle: 'Dune', position: 1.5 });
assert.strictEqual(r.position, null);
r = quoteProvenance({ bookTitle: 'Dune', position: 1e21 });
assert.strictEqual(r.position, null);
r = quoteProvenance({ bookId: 'abc123' });
assert.match(r.label, /Book id abc123 \(title missing\)/);

console.log('quote-provenance: all tests pass');
