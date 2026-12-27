'use strict';
// Namida-pattern slice: sleep by chapters, pitch preset, chapter queue,
// waveform peaks/seek. Pure ListeningCore + wiring pins. Synthetic only.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.resolve(__dirname, '../..');
const sandbox = { window: {} };
vm.runInNewContext(fs.readFileSync(path.join(root, 'outputs/ThingsBook/vendor/listening.js'), 'utf8'), sandbox);
const C = sandbox.window.ListeningCore;

// Sleep by chapters: parse + countdown stops exactly at zero.
assert.equal(C.sleepChapters('chapter'), 1);
assert.equal(C.sleepChapters('chapter2'), 2);
assert.equal(C.sleepChapters('chapter3'), 3);
assert.equal(C.sleepChapters('30'), 0);
assert.deepEqual({ ...C.chapterEnded(2) }, { stop: false, left: 1 });
assert.deepEqual({ ...C.chapterEnded(1) }, { stop: true, left: 0 });

// Pitch preset clamps to a sane device-voice range.
assert.equal(C.pitch(1.1), 1.1);
assert.equal(C.pitch(9), 2);
assert.equal(C.pitch('x'), 1);
assert.equal(C.pitch(''), 1);
assert.equal(C.pitch(null), 1);

// Chapter queue: deduped, bounded, persistent-shape, FIFO.
let q = C.queueAdd([], 2, 10);
q = C.queueAdd(q, 2, 10);
q = C.queueAdd(q, 5, 10);
q = C.queueAdd(q, 99, 10);
assert.deepEqual([...q], [2, 5]);
const next = C.queueNext(q, 10);
assert.equal(next.location, 2);
assert.deepEqual([...next.queue], [5]);
assert.equal(C.queueNext([], 10), null);
assert.deepEqual([...C.sanitizeQueue([1, 1, -3, 4], 3)], [1]);

// Waveform peaks from synthetic samples; seek fraction clamps.
const peaks = C.peaks(new Float32Array([0, 0.5, -1, 0.25, 0, 0, 0.8, 0]), 4);
assert.equal(peaks.length, 4);
assert.ok(peaks[1] >= 0.99 && peaks[0] === 0.5);
assert.equal(C.seekTime(0.5, 100), 50);
assert.equal(C.seekTime(2, 100), 99.95);
assert.equal(C.seekTime(0.5, NaN), null);

// Wiring pins: options, per-book persistence, queue jump, waveform, pitch.
const reader = fs.readFileSync(path.join(root, 'outputs/ThingsBook/reader.js'), 'utf8');
const index = fs.readFileSync(path.join(root, 'outputs/ThingsBook/index.html'), 'utf8');
const ui = fs.readFileSync(path.join(root, 'outputs/ThingsBook/vendor/listening-ui.js'), 'utf8');
assert.match(index, /value="chapter2"/);
assert.match(index, /value="chapter3"/);
assert.match(reader, /chapterQueue:window\.ListeningCore/);
assert.match(reader, /pitch:window\.ListeningCore/);
assert.match(reader, /queueNext\(session\.chapterQueue/);
assert.match(reader, /chapterTitle:q\('reader-location'\)/);
assert.match(ui, /narrator-waveform/);
assert.match(ui, /Queue chapter/);
assert.match(ui, /narrator-pitch/);
assert.match(reader, /ThingsBookAndroid\.speak\(text,selected\.slice\(8\),rate,String\(myEpoch\),window\.ListeningCore/);
// Voice truth preserved: pitch never touches pack preview/refusal paths.
assert.doesNotMatch(ui, /pack/i);
console.log('audio-bookmarks-sleep-presets PASS');
