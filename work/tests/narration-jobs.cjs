'use strict';
/* Narration jobs: pick any pack voice for your own book. Pure job rules
 * (honest states, estimate, text chapters) plus the laptop renderer end to
 * end on an app-shaped job package with a fake engine: chapter one first,
 * resume without re-rendering, receipts pinned to job and chapter, a
 * tampered package or audio refused, a changed reference refused. */
const assert = require('node:assert');
const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {spawnSync} = require('node:child_process');

const root = path.resolve(__dirname, '..', '..');
const core = require(path.join(root, 'outputs/ThingsBook/vendor/prerendered.js'));
const python = process.platform === 'win32' ? 'python' : 'python3';
const sha = value => crypto.createHash('sha256').update(value).digest('hex');

// --- text chapters: headings kept, nothing dropped, parts otherwise ---
assert.deepStrictEqual(core.textChapters('# One\n\nAlpha text here.\n\n# Two\n\nBeta text here.\n')
  .map(c => c.title), ['One', 'Two']);
const long = Array.from({length: 12}, (_, i) => `Paragraph ${i} ` + 'word '.repeat(500)).join('\n\n');
const parts = core.textChapters(long);
assert.ok(parts.length >= 2 && parts.every((p, i) => p.title === `Part ${i + 1}`));
assert.strictEqual(parts.reduce((n, p) => n + core.wordsOf(p.text), 0), core.wordsOf(long), 'no words dropped');
assert.deepStrictEqual(core.textChapters('  \n\n '), []);

// --- the estimate is the measured pace, labelled unverified on a laptop ---
assert.strictEqual(core.SECONDS_PER_WORD, 11.15);
assert.match(core.estimate(80000).label, /days of non-stop.*unverified/);
assert.match(core.estimate(3000).label, /9\.3 hours/);
assert.strictEqual(core.shortName('Burt (Deep, Smooth & Clear)'), 'Burt');
assert.match(core.languageNote('es'), /Español reference/);

// --- states never guess and never go backwards ---
const job = {id: 'job-1', chapters: [
  {index: 0, state: 'ready'}, {index: 1, state: 'exported'}, {index: 2, state: 'exported'}]};
const status = {schema: core.STATUS_SCHEMA, jobId: 'job-1', chapters: [
  {index: 0, state: 'queued'}, {index: 1, state: 'rendering'}, {index: 2, state: 'ready'}, {index: 9, state: 'rendered'}]};
assert.strictEqual(core.applyStatus(job, status), 1);
assert.deepStrictEqual(job.chapters.map(c => c.state), ['ready', 'rendering', 'exported'],
  'a status file cannot un-ready a chapter, and never earns ready itself');
assert.strictEqual(core.applyStatus(job, {...status, jobId: 'other'}), 0);

// --- wiring: the book details offer it, jobs are sealed and cleared ---
const read = name => fs.readFileSync(path.join(root, name), 'utf8');
assert.match(read('outputs/ThingsBook/app.js'), /Narrate with…[\s\S]{0,300}ThingsPrerendered\?\.narrate\(id\)/);
assert.match(read('outputs/ThingsBook/app.js'), /delete\('narration-jobs'\)/, 'a restore clears jobs sealed under the old key');
const shipped = read('outputs/ThingsBook/vendor/prerendered.js');
assert.match(shipped, /ThingsVoicePack\?\.profiles/, 'the picker lists the pack the app already knows, nothing hardcoded here');
assert.match(shipped, /No voice pack is in this install/);
assert.doesNotMatch(shipped, /setInterval/, 'no polling for progress that cannot be known');

// --- the renderer, chapter-first, with a fake fast engine ---
if (spawnSync(process.platform === 'win32' ? 'where' : 'which', ['ffmpeg']).status !== 0) {
  console.log('narration jobs: rules OK (ffmpeg absent, renderer journey not run)');
  process.exit(0);
}
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'anf-narration-'));
try {
  const texts = [
    'Chapter one opens by the harbour. ' + 'A calm synthetic sentence for the fake engine. '.repeat(5),
    'Chapter two crosses the water. ' + 'Another synthetic sentence, still in order. '.repeat(5),
    'Chapter three comes home. ' + 'The last synthetic sentence of the test book. '.repeat(5)];
  const pack = {schema: core.JOB_SCHEMA, jobId: '11111111-2222-3333-4444-555555555555',
    book: {id: 'book-1', title: 'The Synthetic Harbour', author: 'Test', language: 'en', format: 'TXT'},
    narrator: {id: 'burt-deep-smooth', label: 'Burt', fullName: 'Burt (Deep, Smooth & Clear)',
      accent: 'en-US', referenceFile: 'reference.wav'},
    chapters: texts.map((text, index) => ({index, title: ['The Harbour', 'The Crossing', 'Home'][index],
      words: core.wordsOf(text), sha256: sha(text), text}))};
  fs.writeFileSync(path.join(tmp, 'book.anf-job.json'), JSON.stringify(pack));
  fs.writeFileSync(path.join(tmp, 'reference.wav'), 'a synthetic stand-in, hashed and never copied');
  // The fake engine logs what it was asked to read, so order is proven.
  fs.writeFileSync(path.join(tmp, 'fake.py'), [
    'import sys, wave, struct, math, os',
    'text = open(sys.argv[1], encoding="utf-8").read()',
    'open(os.path.join(os.path.dirname(sys.argv[1]), "..", "..", "order.log"), "a", encoding="utf-8").write(text[:40] + "\\n")',
    'rate = 22050; frames = int(rate * 1.5)',
    'w = wave.open(sys.argv[2], "wb"); w.setnchannels(1); w.setsampwidth(2); w.setframerate(rate)',
    'w.writeframes(b"".join(struct.pack("<h", int(6000 * math.sin(i / 20))) for i in range(frames))); w.close()',
  ].join('\n'));
  const run = extra => spawnSync(python, [path.join(root, 'work/prerender/prerender.py'),
    '--job-package', path.join(tmp, 'book.anf-job.json'), '--engine-name', 'VoxCPM2',
    '--reference', path.join(tmp, 'reference.wav'), '--out-dir', path.join(tmp, 'out'),
    '--engine-cmd', `${python} ${path.join(tmp, 'fake.py')} {text} {out} {reference}`, ...extra],
    {encoding: 'utf8'});

  // Chapter one first, and only chapter one.
  let result = run(['--max-chapters', '1']);
  assert.strictEqual(result.status, 0, result.stderr + result.stdout);
  const out = fs.readdirSync(path.join(tmp, 'out'));
  assert.ok(out.includes('001-The-Harbour.m4b') && out.includes('001-The-Harbour.anf-receipt.json'));
  assert.ok(!out.some(f => f.startsWith('002-')), 'listening can start before chapter two exists');
  let state = JSON.parse(fs.readFileSync(path.join(tmp, 'out',
    out.find(f => f.endsWith('.anf-status.json'))), 'utf8'));
  assert.deepStrictEqual(state.chapters.map(c => c.state), ['rendered', 'queued', 'queued']);
  assert.strictEqual(state.jobId, pack.jobId);
  const receipt = JSON.parse(fs.readFileSync(path.join(tmp, 'out', '001-The-Harbour.anf-receipt.json'), 'utf8'));
  assert.deepStrictEqual({id: receipt.job.id, chapter: receipt.job.chapterIndex, hash: receipt.job.chapterSha256},
    {id: pack.jobId, chapter: 0, hash: pack.chapters[0].sha256});
  const audio = fs.readFileSync(path.join(tmp, 'out', '001-The-Harbour.m4b'));
  const checked = core.verifyReceipt(receipt, {bytes: audio.length, sha256: sha(audio)});
  assert.strictEqual(checked.ok, true);
  assert.strictEqual(core.truthLabel({receipt: {verified: true, narrator: checked.narrator, engine: checked.engine}}).narrator,
    'Burt (pre-rendered · VoxCPM2)');
  // Tampered audio: no name is claimed.
  const tampered = Buffer.from(audio); tampered[tampered.length - 1] ^= 1;
  assert.strictEqual(core.verifyReceipt(receipt, {bytes: tampered.length, sha256: sha(tampered)}).reason, 'receipt-mismatch');

  // Resume: the rest renders, chapter one is not re-done, order is kept.
  result = run([]);
  assert.strictEqual(result.status, 0, result.stderr + result.stdout);
  assert.match(result.stdout, /already rendered/);
  state = JSON.parse(fs.readFileSync(path.join(tmp, 'out',
    fs.readdirSync(path.join(tmp, 'out')).find(f => f.endsWith('.anf-status.json'))), 'utf8'));
  assert.deepStrictEqual(state.chapters.map(c => c.state), ['rendered', 'rendered', 'rendered']);
  const order = fs.readFileSync(path.join(tmp, 'out', 'order.log'), 'utf8');
  assert.ok(order.indexOf('Chapter one') < order.indexOf('Chapter two') &&
    order.indexOf('Chapter two') < order.indexOf('Chapter three'), `chapters rendered in order:\n${order}`);
  assert.strictEqual((order.match(/Chapter one/g) || []).length, 1, 'resume re-rendered nothing');

  // A changed reference against the same checkpoints refuses, and a
  // tampered package refuses before any rendering.
  fs.writeFileSync(path.join(tmp, 'other.wav'), 'a different voice entirely');
  result = spawnSync(python, [path.join(root, 'work/prerender/prerender.py'),
    '--job-package', path.join(tmp, 'book.anf-job.json'), '--engine-name', 'VoxCPM2',
    '--reference', path.join(tmp, 'other.wav'), '--out-dir', path.join(tmp, 'out'),
    '--engine-cmd', `${python} ${path.join(tmp, 'fake.py')} {text} {out}`], {encoding: 'utf8'});
  assert.notStrictEqual(result.status, 0);
  assert.match(result.stderr + result.stdout, /Refusing to reuse/);
  const damaged = {...pack, chapters: pack.chapters.map((c, i) => i ? c : {...c, text: c.text + ' sneaked in'})};
  fs.writeFileSync(path.join(tmp, 'damaged.anf-job.json'), JSON.stringify(damaged));
  result = spawnSync(python, [path.join(root, 'work/prerender/prerender.py'),
    '--job-package', path.join(tmp, 'damaged.anf-job.json'), '--engine-name', 'VoxCPM2',
    '--reference', path.join(tmp, 'reference.wav'), '--out-dir', path.join(tmp, 'out2'), '--dry-run'],
    {encoding: 'utf8'});
  assert.notStrictEqual(result.status, 0);
  assert.match(result.stderr + result.stdout, /checksum/);
  // A crafted job id cannot steer the checkpoint folder outside --out-dir.
  fs.writeFileSync(path.join(tmp, 'evil.anf-job.json'), JSON.stringify({...pack, jobId: '/../../elsewhere'}));
  result = spawnSync(python, [path.join(root, 'work/prerender/prerender.py'),
    '--job-package', path.join(tmp, 'evil.anf-job.json'), '--engine-name', 'VoxCPM2',
    '--reference', path.join(tmp, 'reference.wav'), '--out-dir', path.join(tmp, 'out3'), '--dry-run'],
    {encoding: 'utf8'});
  assert.notStrictEqual(result.status, 0);
  assert.match(result.stderr + result.stdout, /not an AnF Books narration job/);
  console.log('narration jobs: OK');
} finally { fs.rmSync(tmp, {recursive: true, force: true}); }
