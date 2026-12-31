'use strict';
/* Thumb gate regression test: the shipped CSS/HTML/JS must carry no
 * unlabelled under-48px hit-area declaration (44px is a labelled
 * floor only), and the checker must prove it can fail on seeded
 * violations. Static gate only; device UNVERIFIED. */
const assert = require('node:assert');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const root = path.resolve(__dirname, '..', '..');
const checker = path.join(root, 'work', 'thumb-gate', 'check-thumb.cjs');
const { scanSources, selfTest, TARGET_PX, FLOOR_PX } = require(checker);

assert.strictEqual(TARGET_PX, 48, 'thumb target is 48px');
assert.strictEqual(FLOOR_PX, 44, 'labelled floor is 44px');
assert.ok(selfTest(), 'seeded violations must fail the gate');

const seeded44 = scanSources({
  css: [{ file: 'outputs/ThingsBook/style.css', text: '.x button{min-height:44px}' }],
  allowlist: [], requiredFloors: [],
});
assert.ok(seeded44.failures.length >= 1, 'unlabelled 44px button must fail');

const out = execFileSync(process.execPath, [checker, root], { encoding: 'utf8' });
assert.match(out, /thumb-gate: pass/, 'shipped sources pass the thumb gate');
assert.match(out, /0 at the 44px floor/, 'no declaration sits at the 44px floor');
console.log('thumb-gate: OK');
