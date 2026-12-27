'use strict';
/* Narration chunk scorecard: per-chunk bands, median vs mean, worst
   chunk, rebuild queue, silent-drop coverage. Synthetic text only. */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

const root = path.resolve(__dirname, '..', '..');
const tool = path.join(root, 'work', 'prerender', 'scorecard.py');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'anf-scorecard-'));

function run(entries) {
  const file = path.join(tmp, 'scores.json');
  fs.writeFileSync(file, JSON.stringify(entries));
  const r = spawnSync('python3', [tool, file, '--json'], { encoding: 'utf8' });
  return { status: r.status, out: JSON.parse(r.stdout) };
}

// Mostly perfect, one fluent repetition in the tail: mean looks fine,
// the scorecard must still name the bad chunk for rebuild.
const tail = run([
  { chunk: 'a', expected: 'the train crossed the river slowly', heard: 'the train crossed the river slowly' },
  { chunk: 'b', expected: 'maria opened the letter again', heard: 'maria opened the letter again' },
  { chunk: 'c', expected: 'she read the last line twice', heard: 'she read the last line twice she read the last line twice' },
  { chunk: 'd', expected: 'the town held its breath', heard: 'the town held its breath' }
]);
assert.strictEqual(tail.out.medianWer, 0, 'median chunk is word-perfect');
assert.strictEqual(tail.out.worst.chunk, 'c');
assert.deepStrictEqual(tail.out.rebuild, ['c']);
assert.strictEqual(tail.status, 1, 'rebuild queue exits 1 so assembly can stop');

// Silent drop: perfect words, half the chunk never spoken.
const drop = run([
  { chunk: 'x', expected: 'one two three four five six seven eight nine ten', heard: 'one two three four' }
]);
assert.strictEqual(drop.out.perChunk[0].silentDrop, true);
assert.deepStrictEqual(drop.out.rebuild, ['x']);

// Bands: clean under 5%, touch to 15%, rebuild over.
const bands = run([
  { chunk: 'clean', wer: 0.04 }, { chunk: 'touch', wer: 0.15 }, { chunk: 'bad', wer: 0.16 }
]);
assert.deepStrictEqual(bands.out.bands, { clean: 1, touch: 1, rebuild: 1 });
assert.deepStrictEqual(bands.out.touch, ['touch']);

// All clean exits 0.
const ok = run([{ chunk: 'a', wer: 0 }, { chunk: 'b', wer: 0.02 }]);
assert.strictEqual(ok.status, 0);
assert.strictEqual(ok.out.verdict, 'no chunk over the rebuild line');

fs.rmSync(tmp, { recursive: true, force: true });
console.log('narration-scorecard ok: bands, median/worst, rebuild queue, silent drop');
