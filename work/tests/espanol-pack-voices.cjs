// Español pack voices + the Aust/Kevo corrections (Dec 17, 2026): the pack is 18
// user-supplied recordings pinned by manifest.json (SHA-256, seconds, language,
// reference quality), Aust is the lossless WAV original every loader can open,
// Kevo is "Young & Deep" again, and an Español voice never falls back to an
// English device voice or a substitute labelled as the pack. Ears UNVERIFIED.
'use strict';
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.resolve(__dirname, '../..');
const app = path.join(root, 'outputs/ThingsBook');
const dir = path.join(app, 'vendor/voice-pack');
const read = (...p) => fs.readFileSync(path.join(...p), 'utf8');

const window = {};
vm.runInNewContext(read(app, 'vendor/voice-pack.js'), {window});
const pack = window.ThingsVoicePack;
const manifest = JSON.parse(read(dir, 'manifest.json'));

assert.equal(manifest.voices.length, 18, 'manifest pins all 18 voices');
assert.equal(pack.profiles.length, 18);
for (const v of manifest.voices) {
  const p = pack.profiles.find(x => x.id === v.id);
  assert(p, 'profile for ' + v.id);
  assert.equal(p.name, v.label, v.id + ' label');
  assert.equal(p.file, v.file, v.id + ' file');
  assert.equal(p.accent, v.lang, v.id + ' language');
  assert(v.seconds > 0 && ['short', 'fair', 'good'].includes(v.referenceQuality), v.id + ' seconds/quality');
  const bytes = fs.readFileSync(path.join(dir, v.file));
  assert.equal(crypto.createHash('sha256').update(bytes).digest('hex'), v.sha256,
    v.file + ' matches its pinned SHA-256');
  // Real audio, right container: WAV is RIFF/WAVE, MP3 is ID3 or an MPEG frame sync.
  if (v.file.endsWith('.wav')) {
    assert.equal(bytes.subarray(0, 4).toString(), 'RIFF');
    assert.equal(bytes.subarray(8, 12).toString(), 'WAVE');
  } else {
    assert(bytes.subarray(0, 3).toString() === 'ID3' ||
      (bytes[0] === 0xff && (bytes[1] & 0xe0) === 0xe0), v.file + ' is MP3 audio');
  }
  assert.equal(decodeURIComponent(pack.sampleUrl('pack:' + v.id)), 'vendor/voice-pack/' + v.file,
    v.id + ' preview points at the shipped recording');
}
const onDisk = fs.readdirSync(dir).filter(f => /\.(mp3|wav)$/.test(f)).sort();
assert.deepEqual(onDisk, manifest.voices.map(v => v.file).sort(), 'no stray or missing recordings');

// The five Español voices, honestly labelled; Flo's short sample says so.
const es = manifest.voices.filter(v => v.lang === 'es');
assert.deepEqual(es.map(v => v.id).sort(),
  ['flo-espanol', 'llive-espanol', 'rosa-espanol', 'thili-espanol', 'yil-espanol']);
for (const v of es) assert.match(v.label, /Español/, v.id + ' labelled Español');
const flo = es.find(v => v.id === 'flo-espanol');
assert.equal(flo.referenceQuality, 'short');
assert.match(flo.label, /short sample/, 'Flo short reference is in the label, not buried');
assert(es.filter(v => v.id !== 'flo-espanol').every(v => v.seconds >= 12), 'the other four are 12-24 s');

// Aust: lossless PCM WAV original (48 kHz mono s16le, 4.08 s), parsed the way the
// Android Chatterbox loader parses it; no MP3 transcode left anywhere.
const aust = fs.readFileSync(path.join(dir, 'Aust - deep, raspy and authentic.wav'));
let fmt = null, data = null;
for (let at = 12; at + 8 <= aust.length;) {
  const chunk = aust.subarray(at, at + 4).toString(), size = aust.readUInt32LE(at + 4);
  if (chunk === 'fmt ') fmt = {format: aust.readUInt16LE(at + 8), channels: aust.readUInt16LE(at + 10),
    rate: aust.readUInt32LE(at + 12), bits: aust.readUInt16LE(at + 22)};
  if (chunk === 'data') data = {at: at + 8, bytes: Math.min(size, aust.length - at - 8)};
  at += 8 + size + (size % 2);
}
assert.deepEqual(fmt, {format: 1, channels: 1, rate: 48000, bits: 16}, 'Aust is PCM 48 kHz mono s16le');
assert(Math.abs(data.bytes / 2 / fmt.rate - 4.08) < 0.01, 'Aust is 4.08 s');
let peak = 0;
for (let i = 0; i + 1 < data.bytes; i += 2) peak = Math.max(peak, Math.abs(aust.readInt16LE(data.at + i)));
assert(peak > 1000, 'Aust WAV carries real speech, not silence');
assert(!fs.existsSync(path.join(dir, 'Aust - deep, raspy and authentic.mp3')), 'lossy Aust transcode gone');
const chatterbox = read(app, 'android/java/com/thingsbook/library/ChatterboxEngine.java');
assert.match(chatterbox, /decodePcmWav\(mp3\)/, 'Chatterbox tries the PCM WAV parser first');
assert.match(chatterbox, /format != 1 \|\| bits != 16/, 'only plain 16-bit PCM, else device codec');
const java = read(app, 'android/java/com/thingsbook/library/PersonalVoices.java');
assert.equal((java.match(/endsWith\("\.wav"\)\?"\.wav":".mp3"/g) || []).length, 2,
  'Android cache keeps the real extension for Pocket probing and Chatterbox');
assert.match(read(app, 'android/java/com/thingsbook/library/MainActivity.java'),
  /endsWith\("\.wav"\)\?"audio\/wav"/, 'Android preview serves WAV as audio');
assert.match(read(root, 'work/thingsbook-desktop/main.cjs'),
  /endsWith\('\.wav'\)\?'audio\/wav'/, 'desktop preview serves WAV as audio');

// Kevo restored; the old name survives nowhere in the wiring.
assert.equal(pack.profile('pack:owner').name, 'Kevo (Young & Deep)');
for (const [where, text] of [['voice-pack.js', read(app, 'vendor/voice-pack.js')], ['Java', java],
    ['desktop', read(root, 'work/thingsbook-desktop/main.cjs')],
    ['worker', read(root, 'work/thingsbook-desktop/narration_text.py')]])
  assert(!/gentle bass/i.test(text), where + ' has no "gentle bass" left');

// Fallback honesty: same language only, warned label, no engine = no real-voice claim.
const voices = [
  {id: 'android:en', label: 'English (United States)', language: 'en-US'},
  {id: 'android:es', label: 'Español (España)', language: 'es-ES'},
  {id: 'android:es-us', label: 'Español (Estados Unidos)', language: 'es-US'},
];
for (const v of es) assert.match(pack.resolve('pack:' + v.id, voices), /^android:es/,
  v.id + ' falls back to a Spanish device voice');
assert.equal(pack.resolve('pack:thili-espanol', [voices[0]]), 'unavailable',
  'no Spanish device voice: unavailable, never an English substitute');
assert.equal(pack.resolve('pack:cart-rugged', [voices[1]]), 'unavailable',
  'and the reverse for English pack voices');
const neither = {pocket: {installed: false}, chatterbox: {installed: false}};
const labels = pack.options(voices, 'auto', neither);
assert.equal(labels.length, 18);
assert(labels.every(v => v.label.endsWith(' · device fallback')),
  'with no engine every pack label says device fallback');
assert.match(labels.find(v => v.id === 'pack:flo-espanol').label, /Español.*short sample\) · device fallback$/);
assert(!pack.neuralAvailable('pack:thili-espanol', voices), 'device voices never claim the clone');
assert.equal(pack.neuralId('pack:thili-espanol'), 'custom:pack-thili-espanol',
  'the clone route is the existing Pocket/Chatterbox engine, per voice');

console.log('PASS Español pack: 18 hash-pinned voices, Aust lossless WAV loadable end to end, ' +
  'Kevo Young & Deep, same-language warned fallback only, Flo short sample labelled');
