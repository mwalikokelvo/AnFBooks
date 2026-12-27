'use strict';
/* Listen-first board: can-start verdict, unbroken ready buffer, render
 * order from the listener's chapter, and honest stall math. Estimates are
 * labelled; ready means the verified file is in the app, nothing else. */
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..', '..');
const core = require(path.join(root, 'outputs/ThingsBook/vendor/prerendered.js'));
const ch = (index, state, words = 1500) => ({index, state, words});

// Nothing ready: not startable, chapter one renders first.
let b = core.listenFirst([ch(0, 'queued'), ch(1, 'queued'), ch(2, 'exported')]);
assert.strictEqual(b.canStart, false);
assert.strictEqual(b.readyRun, 0);
assert.deepStrictEqual(b.renderOrder, [0, 1, 2]);
assert.match(b.verdict, /Not startable yet: chapter 1 is not ready\. Render chapter 1 first/);
assert.match(b.verdict, /unverified/);

// One ready chapter of 1500 words = about 10 listening minutes; the next
// chapter at the measured render pace takes far longer, so no keep-up lie.
b = core.listenFirst([ch(0, 'ready'), ch(1, 'rendering'), ch(2, 'queued')]);
assert.strictEqual(b.canStart, true);
assert.strictEqual(b.readyRun, 1);
assert.strictEqual(b.bufferMinutes, 10);
assert.strictEqual(b.nextIndex, 1);
assert.strictEqual(b.keepsUp, false);
assert.match(b.verdict, /Start now, but expect a wait/);
assert.match(b.verdict, /will not keep up live/);
assert.match(b.verdict, /estimate at 150 words a minute/);

// A ready chapter beyond a gap does not extend the buffer.
b = core.listenFirst([ch(0, 'ready'), ch(1, 'queued'), ch(2, 'ready'), ch(3, 'ready')]);
assert.strictEqual(b.readyRun, 1);
assert.deepStrictEqual(b.renderOrder, [1]);
assert.match(b.verdict, /beyond the gap do not extend this buffer/);

// All ready: no rendering left, empty order.
b = core.listenFirst([ch(0, 'ready'), ch(1, 'ready')]);
assert.strictEqual(b.allReady, true);
assert.deepStrictEqual(b.renderOrder, []);
assert.match(b.verdict, /Whole book ready/);

// Mid-book listener: order starts at the next needed chapter and wraps to
// earlier gaps last; buffer counts from the listener's chapter.
b = core.listenFirst(
  [ch(0, 'queued'), ch(1, 'ready'), ch(2, 'ready'), ch(3, 'queued'), ch(4, 'queued')], 1);
assert.strictEqual(b.canStart, true);
assert.strictEqual(b.readyRun, 2);
assert.deepStrictEqual(b.renderOrder, [3, 4, 0]);

// Tiny next chapter can keep up inside a long buffer — still an estimate.
b = core.listenFirst([ch(0, 'ready', 15000), ch(1, 'rendering', 10)]);
assert.strictEqual(b.keepsUp, true);
assert.match(b.verdict, /should finish rendering before you reach it/);
assert.match(b.verdict, /estimate/);

// Progress + stall point: receipt-verified ready only, stall named.
b = core.listenFirst([ch(0, 'ready'), ch(1, 'ready'), ch(2, 'queued'), ch(3, 'ready')]);
assert.strictEqual(b.readyCount, 3);
assert.strictEqual(b.totalChapters, 4);
assert.strictEqual(b.percentReady, 75);
assert.strictEqual(b.stallChapter, 2);
assert.strictEqual(b.stallAfterMinutes, 20);
assert.ok(b.remainingRenderSeconds > 0);
b = core.listenFirst([ch(0, 'ready'), ch(1, 'ready')]);
assert.strictEqual(b.percentReady, 100);
assert.strictEqual(b.stallChapter, null);

// Empty and malformed input never crash or claim startable.
assert.strictEqual(core.listenFirst([]).canStart, false);
assert.strictEqual(core.listenFirst(null).canStart, false);
assert.strictEqual(core.listenFirst([{state: 'ready'}]).bufferMinutes, 0);

// Wired into the shipped jobs dialog and the exported package, not test-only.
const source = fs.readFileSync(path.join(root, 'outputs/ThingsBook/vendor/prerendered.js'), 'utf8');
assert.match(source, /core\.listenFirst\(job\.chapters\)/);
assert.match(source, /listen-first/);
assert.match(source, /listenFirst: \{renderOrder/);

console.log('listen-first-board: all assertions passed');
