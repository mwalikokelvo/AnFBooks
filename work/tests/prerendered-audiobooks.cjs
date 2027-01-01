'use strict';
/* Pre-rendered audiobooks: truthful narrator labels, receipt verification,
 * M4B chapter marks, and the local render tool end to end with a fake engine
 * (checkpoint/resume, narrator-change refusal, real ffmpeg assembly when
 * ffmpeg is present). No model, sample or book is involved. */
const assert = require('node:assert');
const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {spawnSync} = require('node:child_process');

const root = path.resolve(__dirname, '..', '..');
const core = require(path.join(root, 'outputs/ThingsBook/vendor/prerendered.js'));

// --- magic bytes, not file names ---
assert.strictEqual(core.sniff(Buffer.from('\0\0\0\x1cftypM4A \0\0\0\0', 'latin1')), 'm4b');
assert.strictEqual(core.sniff(Buffer.from('\0\0\0\x1cftypisom\0\0\0\0', 'latin1')), 'm4b');
assert.strictEqual(core.sniff(Buffer.from('ID3\x04\0\0\0\0\0\0', 'latin1')), 'mp3');
assert.strictEqual(core.sniff(Buffer.from('PK\x03\x04epub-in-disguise', 'latin1')), null, 'a renamed EPUB is not audio');
assert.strictEqual(core.sniff(Buffer.from('\0\0\0\x1cftypqt  \0\0\0\0', 'latin1')), null);

// --- chpl chapters: bytes laid out exactly as ffmpeg writes them ---
function box(type, body) {
  const head = Buffer.alloc(8); head.writeUInt32BE(body.length + 8); head.write(type, 4, 'latin1');
  return Buffer.concat([head, body]);
}
function chpl(chapters) {
  const head = Buffer.alloc(9); head[0] = 1; head.writeUInt32BE(chapters.length, 5);
  const parts = [head];
  for (const c of chapters) {
    const title = Buffer.from(c.title, 'utf8'), entry = Buffer.alloc(9);
    entry.writeBigUInt64BE(BigInt(Math.round(c.start * 1e7))); entry[8] = title.length;
    parts.push(entry, title);
  }
  return box('moov', box('udta', box('chpl', Buffer.concat(parts))));
}
const marked = core.chaptersFromMoov(new Uint8Array(chpl([
  {start: 0, title: 'Chapter One'}, {start: 2, title: 'Chapter Two — café'}, {start: 2, title: 'duplicate'}])));
assert.deepStrictEqual(marked, [{start: 0, title: 'Chapter One'}, {start: 2, title: 'Chapter Two — café'}]);
assert.deepStrictEqual(core.chaptersFromMoov(new Uint8Array(box('moov', Buffer.alloc(0)))), [], 'no marks, no invented chapters');
assert.deepStrictEqual(core.chaptersFromMoov(new Uint8Array(Buffer.from('not mp4 at all'))), []);

// --- a narrator name is earned by matching bytes, never assumed ---
const audio = Buffer.from('the exact rendered bytes');
const sha = crypto.createHash('sha256').update(audio).digest('hex');
const receipt = {schema: core.SCHEMA, title: 'My Book', narrator: {label: 'Burt', id: 'burt-deep-smooth'},
  engine: {name: 'VoxCPM2', detail: 'dry'}, audio: {bytes: audio.length, sha256: sha},
  chapters: [{start: 0, title: 'One'}]};
const checked = core.verifyReceipt(receipt, {bytes: audio.length, sha256: sha});
assert.strictEqual(checked.ok, true);
assert.strictEqual(core.verifyReceipt(receipt, {bytes: audio.length, sha256: '0'.repeat(64)}).reason, 'receipt-mismatch');
assert.strictEqual(core.verifyReceipt(receipt, {bytes: audio.length + 1, sha256: sha}).ok, false);
assert.strictEqual(core.verifyReceipt({...receipt, schema: 'trust-me/1'}, {bytes: audio.length, sha256: sha}).ok, false);
assert.strictEqual(core.verifyReceipt({...receipt, narrator: {label: ''}}, {bytes: audio.length, sha256: sha}).ok, false);
assert.strictEqual(core.verifyReceipt(null, {bytes: 1, sha256: sha}).reason, 'no-receipt');

const verified = core.truthLabel({receipt: {verified: true, narrator: 'Burt', engine: 'VoxCPM2'}});
assert.strictEqual(verified.narrator, 'Burt (pre-rendered · VoxCPM2)');
for (const meta of [{}, {receipt: {verified: false, reason: 'no-receipt'}},
                    {receipt: {verified: false, reason: 'receipt-mismatch', narrator: 'Burt'}},
                    {receipt: {verified: true}}]) {
  const label = core.truthLabel(meta);
  assert.match(label.narrator, /^Unknown narrator/, 'no verified receipt, no narrator name');
  assert.doesNotMatch(label.narrator, /Burt/);
}
assert.match(core.truthLabel({receipt: {reason: 'receipt-mismatch'}}).detail, /did not match/);

// --- playback arithmetic ---
assert.strictEqual(core.chapterAt(marked, 0), 0);
assert.strictEqual(core.chapterAt(marked, 1.9), 0);
assert.strictEqual(core.chapterAt(marked, 2), 1);
assert.strictEqual(core.resumeAt(90, 3600), 90);
assert.strictEqual(core.resumeAt(3599, 3600), 0, 'a finished book starts over');
assert.strictEqual(core.resumeAt(-5, 3600), 0);
assert.strictEqual(core.formatTime(3725), '1:02:05');

// --- wiring: shipped, sealed, cleared on lock, no polling ---
const read = name => fs.readFileSync(path.join(root, name), 'utf8');
assert.match(read('outputs/ThingsBook/index.html'), /vendor\/prerendered\.js/, 'module ships');
const app = read('outputs/ThingsBook/app.js'), module_ = read('outputs/ThingsBook/vendor/prerendered.js');
assert.match(app, /\['audiobooks','id'\]/); assert.match(app, /\['audiochunks',\['book','index'\]\]/); assert.match(app, /createObjectStore\(n,k\?\{keyPath:k\}:undefined\)/);
assert.match(app, /ThingsPrerendered\?\.clear\(\)/, 'lock clears audiobook playback');
assert.match(app, /ThingsPrerendered\?\.isPlaying\(\)/, 'idle lock does not fire mid-audiobook');
assert.match(module_, /ThingsChunks\.write/, 'audio sealed with the library key, like books');
assert.doesNotMatch(module_, /setInterval|requestAnimationFrame/, 'events, not polling');
assert.doesNotMatch(module_, /https?:\/\//, 'no network in the player');

// --- the render tool, with a fake engine standing in for the local model ---
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'anf-prerender-'));
const python = process.platform === 'win32' ? 'python' : 'python3';
fs.writeFileSync(path.join(tmp, 'book.md'),
  '# Chapter One\n\nThe first sentence is here. The second sentence follows it, calmly and clearly, so the chunker has real work to do.\n\n' +
  '# Chapter Two — café\n\nAnother chapter begins. It also has more than one sentence in it, for the same reason as before.\n');
fs.writeFileSync(path.join(tmp, 'reference.wav'), 'a local reference the tool must only hash');
fs.writeFileSync(path.join(tmp, 'fake-engine.py'), [
  'import sys, wave, struct',
  'text = open(sys.argv[1], encoding="utf-8").read()',
  'open(sys.argv[3], "a").write("called\\n")',
  'frames = int(8000 * (0.4 + len(text) / 200))',
  'w = wave.open(sys.argv[2], "wb"); w.setnchannels(1); w.setsampwidth(2); w.setframerate(8000)',
  'w.writeframes(b"".join(struct.pack("<h", 1000) for _ in range(frames))); w.close()',
].join('\n'));
const tool = path.join(root, 'work/prerender/prerender.py');
const base = ['--input', path.join(tmp, 'book.md'), '--title', 'My Book', '--narrator', 'Burt',
  '--narrator-id', 'burt-deep-smooth', '--engine-name', 'VoxCPM2', '--engine-detail', 'dry, original reference',
  '--reference', path.join(tmp, 'reference.wav'), '--job', path.join(tmp, 'job'),
  '--out', path.join(tmp, 'My-Book.m4b'), '--chunk-chars', '80',
  '--engine-cmd', `${python} ${path.join(tmp, 'fake-engine.py')} {text} {out} ${path.join(tmp, 'calls.txt')}`];
const run = extra => spawnSync(python, [tool, ...base, ...(extra || [])], {encoding: 'utf8'});
const calls = () => fs.existsSync(path.join(tmp, 'calls.txt')) ? fs.readFileSync(path.join(tmp, 'calls.txt'), 'utf8').trim().split('\n').filter(Boolean).length : 0;

const dry = run(['--dry-run']);
assert.strictEqual(dry.status, 0, dry.stderr);
assert.match(dry.stdout, /2 chapters, \d+ chunks/);
assert.strictEqual(calls(), 0, 'dry run renders nothing');
assert.ok(!fs.existsSync(path.join(tmp, 'job', 'job.json')), 'dry run writes no job');

const haveFfmpeg = spawnSync(process.platform === 'win32' ? 'where' : 'which', ['ffmpeg']).status === 0;
const first = run();
if (!haveFfmpeg) {
  assert.notStrictEqual(first.status, 0);
  assert.match(first.stderr + first.stdout, /ffmpeg is not installed/);
  assert.ok(calls() > 0, 'chunks still rendered and checkpointed');
  const before = calls(); run();
  assert.strictEqual(calls(), before, 'resume re-renders nothing');
  console.log('prerendered audiobooks: OK (ffmpeg absent here; assembly refusal and resume proven)');
  process.exit(0);
}
assert.strictEqual(first.status, 0, first.stderr + first.stdout);
const rendered = calls();
assert.ok(rendered >= 4, `several chunks rendered (${rendered})`);
const m4b = fs.readFileSync(path.join(tmp, 'My-Book.m4b'));
assert.strictEqual(core.sniff(m4b.subarray(0, 16)), 'm4b', 'real ffmpeg M4B sniffs as audio');
// The app's own parser reads the marks ffmpeg really wrote.
const moovAt = m4b.indexOf(Buffer.from('moov')) - 4;
const chapters = core.chaptersFromMoov(new Uint8Array(m4b.subarray(moovAt, moovAt + m4b.readUInt32BE(moovAt))));
assert.deepStrictEqual(chapters.map(c => c.title), ['Chapter One', 'Chapter Two — café']);
assert.strictEqual(chapters[0].start, 0); assert.ok(chapters[1].start > 0);
// The final receipt verifies in the app's own checker, and only for these bytes.
const final = JSON.parse(fs.readFileSync(path.join(tmp, 'My-Book.anf-receipt.json'), 'utf8'));
const digest = crypto.createHash('sha256').update(m4b).digest('hex');
assert.strictEqual(core.verifyReceipt(final, {bytes: m4b.length, sha256: digest}).ok, true);
assert.strictEqual(core.verifyReceipt(final, {bytes: m4b.length, sha256: sha}).ok, false);
assert.ok(!JSON.stringify(final).includes('reference.wav'), 'the reference recording is never copied or named in the receipt');

// Resume: same command, no engine calls, same book.
const second = run();
assert.strictEqual(second.status, 0, second.stderr);
assert.strictEqual(calls(), rendered, 'resume without re-TTS');
assert.match(second.stdout, /0 to go/);

// Narrator change refuses the old job instead of mixing voices.
const changed = spawnSync(python, [tool, ...base.map(a => a === 'Burt' ? 'Jean' : a)], {encoding: 'utf8'});
assert.notStrictEqual(changed.status, 0);
assert.match(changed.stderr + changed.stdout, /Refusing to reuse this job folder/);
assert.strictEqual(calls(), rendered, 'refusal renders nothing');

fs.rmSync(tmp, {recursive: true, force: true});
console.log('prerendered audiobooks: OK');
