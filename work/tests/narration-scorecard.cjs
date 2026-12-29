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

function runRaw(raw, args = ['--json']) {
  const file = path.join(tmp, 'scores.json');
  fs.writeFileSync(file, raw);
  return spawnSync('python3', [tool, file, ...args], { encoding: 'utf8' });
}
function run(entries) {
  const r = runRaw(JSON.stringify(entries));
  return { status: r.status, out: JSON.parse(r.stdout) };
}
function invalid(raw, args) {
  const r = runRaw(raw, args);
  assert.strictEqual(r.status, 2, 'invalid evidence is an input error');
  assert.strictEqual(r.stdout, '', 'no clean report for invalid evidence');
  assert.match(r.stderr, /^Input error:/);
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

// Typography and Unicode evidence must not inflate or erase the score.
// Word boundaries are approximate for scripts without spaces.
const typography = run([
  { chunk: 'apostrophes', expected: "Don't stop. It's fine.", heard: 'Don’t stop. It’s fine.' },
  { chunk: 'accent', expected: 'Café', heard: 'Cafe\u0301' },
  { chunk: 'marks', expected: 'नमस्ते दुनिया', heard: 'नमस्ते दुनिया' },
  { chunk: 'chinese', expected: '火车慢慢地过了河。', heard: '火车慢慢地过了河。' },
  { chunk: 'canonical-greek', expected: 'α\u0345\u0301', heard: 'ᾴ' }
]);
assert.strictEqual(typography.status, 0);
assert.deepStrictEqual(typography.out.perChunk.map(c => c.wer), [0, 0, 0, 0, 0]);
const missingHeard = run([{ chunk: 'cjk-drop', expected: '火车慢慢地过了河。', heard: '' }]);
assert.strictEqual(missingHeard.status, 1);
assert.strictEqual(missingHeard.out.perChunk[0].wer, 1);
assert.strictEqual(missingHeard.out.perChunk[0].coverage, 0);
assert.strictEqual(missingHeard.out.perChunk[0].silentDrop, true);

// WER/word-count ratio may legitimately exceed 1 on repetitions.
const repeated = run([
  { chunk: 'text', expected: 'one', heard: 'one one one' },
  { chunk: 'measured', wer: 1.75, coverage: 2.75 }
]);
assert.strictEqual(repeated.status, 1);
assert.deepStrictEqual(repeated.out.perChunk.map(c => c.wer), [2, 1.75]);
assert.deepStrictEqual(repeated.out.perChunk.map(c => c.coverage), [3, 2.75]);
const huge = run([{ chunk: 'a', wer: 1e308 }, { chunk: 'b', wer: 1e308 }]);
assert.strictEqual(huge.status, 1);
assert.strictEqual(huge.out.medianWer, 1e308);
assert.strictEqual(huge.out.meanWer, 1e308);

// Incomplete exports and invalid measurements must fail closed.
for (const value of [
  [], {}, null, ['chunk'], [{ chunk: 'missing' }],
  [{ expected: 'one', heard: 'one' }], [{ chunk: ' ', wer: 0 }],
  [{ chunk: 'a', expected: 'one' }], [{ chunk: 'a', heard: 'one' }],
  [{ chunk: 'a', expected: '', heard: '' }], [{ chunk: 'a', expected: "… '", heard: '' }],
  [{ chunk: 'a', expected: 42, heard: '42' }],
  [{ chunk: 'a', expected: 'one', heard: null }],
  [{ chunk: 'a', wer: -1 }], [{ chunk: 'a', wer: '-Infinity' }],
  [{ chunk: 'a', wer: '0' }], [{ chunk: 'a', wer: true }], [{ chunk: 'a', wer: null }],
  [{ chunk: 'a', wer: 0, coverage: -1 }], [{ chunk: 'a', wer: 0, coverage: '0.5' }],
  [{ chunk: 'a', wer: 0 }, { chunk: 'bad' }]
]) invalid(JSON.stringify(value));
for (const raw of [
  '[{"chunk":"a","wer":NaN}]', '[{"chunk":"a","wer":-Infinity}]',
  '[{"chunk":"a","wer":1e309}]', '[{"chunk":"a","wer":0,"coverage":Infinity}]',
  '[{"chunk":"a","wer":0,"coverage":1e309}]', 'not-json'
]) invalid(raw);
invalid('[]', []); // human-readable mode must also refuse.

fs.rmSync(tmp, { recursive: true, force: true });
console.log('narration-scorecard ok: bands, median/worst, rebuild queue, silent drop');
