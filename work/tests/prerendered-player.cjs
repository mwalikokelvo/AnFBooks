'use strict';
/* Pre-rendered player extras (Namida-pattern slice, original): bookmark
 * CRUD shape, sleep-by-chapters counting with the queue left untouched
 * when sleep wins, honest volume/keep-pitch preset clamping, waveform
 * peak bucketing on synthetic samples, and the lazy-load wiring that
 * keeps startup inside its budget. Synthetic data only; the voice pack
 * and receipt truth are untouched. */
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const core = require('../../outputs/ThingsBook/vendor/prerendered-player.js');

// Bookmarks: sorted, deduped by place, capped, junk dropped.
let result = core.addBookmark([], 65.24, 'Chapter Two');
assert.strictEqual(result.added, true);
assert.deepStrictEqual(result.bookmarks, [{at: 65.2, chapter: 'Chapter Two', label: ''}]);
result = core.addBookmark(result.bookmarks, 12, 'Chapter One');
assert.deepStrictEqual(result.bookmarks.map(mark => mark.at), [12, 65.2]);
const dupe = core.addBookmark(result.bookmarks, 65.24, 'Chapter Two');
assert.strictEqual(dupe.added, false);
assert.strictEqual(dupe.reason, 'already-there');
assert.strictEqual(core.addBookmark(result.bookmarks, -5, '').reason, 'no-place');
assert.deepStrictEqual(core.cleanBookmarks([{at: 'x'}, {at: 3, chapter: ' A  B '}, null, {at: 3}]),
  [{at: 3, chapter: 'A B', label: ''}]);
const full = Array.from({length: core.MAX_BOOKMARKS}, (_, i) => ({at: i + 1, chapter: '', label: ''}));
assert.strictEqual(core.addBookmark(full, 9999, '').reason, 'full');

// Queue: only real chapter indexes survive, order and repeats kept.
assert.deepStrictEqual(core.cleanQueue([2, 0, 2, 9, -1, 1.5, '1'], 3), [2, 0, 2]);
assert.deepStrictEqual(core.cleanQueue([0, 1], 0), []);

// Sleep-by-chapters: counts down, queue plays while chapters remain,
// and when sleep is spent the queue is preserved for tomorrow.
assert.deepStrictEqual(core.chapterFinished({queue: [4, 5], chaptersLeft: 2}),
  {action: 'queue', chaptersLeft: 1, queue: [5], next: 4});
assert.deepStrictEqual(core.chapterFinished({queue: [5], chaptersLeft: 1}),
  {action: 'sleep', chaptersLeft: 0, queue: [5]});
assert.deepStrictEqual(core.chapterFinished({queue: [], chaptersLeft: 1}),
  {action: 'sleep', chaptersLeft: 0, queue: []});
assert.deepStrictEqual(core.chapterFinished({queue: [3], chaptersLeft: null}),
  {action: 'queue', chaptersLeft: null, queue: [], next: 3});
assert.deepStrictEqual(core.chapterFinished({queue: [], chaptersLeft: null}),
  {action: 'continue', chaptersLeft: null, queue: [], next: null});

// Sleep plans and the fade: unknown values are off, never guessed.
assert.deepStrictEqual(core.sleepPlan('chapters:2'), {kind: 'chapters', amount: 2});
assert.deepStrictEqual(core.sleepPlan('minutes:30'), {kind: 'minutes', amount: 30});
for (const bad of ['off', '', 'chapters:0', 'chapters:99', 'minutes:0', 'minutes:9999', 'soon', null])
  assert.strictEqual(core.sleepPlan(bad), null, `sleepPlan(${bad}) is off`);
assert.strictEqual(core.fadeGain(20, 15, 0.8), 0.8);
assert.strictEqual(core.fadeGain(7.5, 15, 0.8), 0.4);
assert.strictEqual(core.fadeGain(0, 15, 0.8), 0);
assert.strictEqual(core.fadeGain(-3, 15, 0.8), 0);

// Preset: volume clamped, keep-pitch defaults on, explicit off kept.
assert.deepStrictEqual(core.cleanPreset({}), {volume: 1, keepPitch: true});
assert.deepStrictEqual(core.cleanPreset({volume: 2, keepPitch: false}), {volume: 1, keepPitch: false});
assert.deepStrictEqual(core.cleanPreset({volume: -1}), {volume: 0, keepPitch: true});
assert.deepStrictEqual(core.cleanPreset({volume: 0.35, keepPitch: true}), {volume: 0.35, keepPitch: true});

// Waveform peaks: synthetic samples, normalised, silence stays flat.
assert.deepStrictEqual(core.peaks(new Float32Array([0, 0.5, -1, 0.25]), 2), [0.5, 1]);
assert.deepStrictEqual(core.peaks(new Float32Array(8), 4), [0, 0, 0, 0]);
assert.deepStrictEqual(core.peaks([], 3), [0, 0, 0]);
assert.strictEqual(core.peaks(new Float32Array(1000).fill(0.1), 240).length, 240);

// Waveform budget: decoded PCM is the bound, not compressed size; a
// long low-bitrate book is refused, unknown duration is never guessed.
assert.strictEqual(core.waveformPlan({bytes: 5e6, duration: 600}).ok, true);
assert.strictEqual(core.waveformPlan({bytes: 5e6, duration: 3600}).reason, 'too-long-to-decode');
assert.strictEqual(core.waveformPlan({bytes: 5e6, duration: NaN}).reason, 'unknown-duration');
assert.strictEqual(core.waveformPlan({bytes: 5e6}).reason, 'unknown-duration');
assert.strictEqual(core.waveformPlan({bytes: 90e6, duration: 60}).reason, 'too-large-file');
assert.ok(core.waveformPlan({bytes: 5e6, duration: 3600}).decodedBytes > core.WAVEFORM_MAX_DECODED);

// Wiring: extras load lazily on first play (never in index.html, so the
// eager budget holds), clear on lock, and persist through the sealed
// meta save that already carries position and speed.
const app = path.resolve(__dirname, '..', '..', 'outputs', 'ThingsBook');
const html = fs.readFileSync(path.join(app, 'index.html'), 'utf8');
assert.ok(!html.includes('prerendered-player.js'), 'player extras must not load at startup');
const player = fs.readFileSync(path.join(app, 'vendor', 'prerendered.js'), 'utf8');
assert.match(player, /s\.src = 'vendor\/prerendered-player\.js'/);
assert.match(player, /syncChapter\(\); extras\(item\);/);
assert.match(player, /window\.ThingsPrerenderedPlayer\?\.clear\(\)/);
const extras = fs.readFileSync(path.join(app, 'vendor', 'prerendered-player.js'), 'utf8');
assert.match(extras, /item\.bookmarks = result\.bookmarks/);
assert.match(extras, /preservesPitch/);
assert.ok(!/fetch\(|XMLHttpRequest|https?:\/\//.test(extras), 'extras make no network calls');

console.log('PASS prerendered-player: bookmarks, sleep-by-chapters, queue, preset, waveform peaks, lazy wiring');
