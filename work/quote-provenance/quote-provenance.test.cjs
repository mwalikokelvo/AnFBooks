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

console.log('quote-provenance: all tests pass');
