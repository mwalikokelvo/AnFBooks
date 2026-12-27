// Pack voice truth gate (user's ears, Dec 23, 2026): live pack voices were
// "nothing close to the originals", so there is no pack engine any more.
// A pack voice never narrates live — not through Pocket, not through a
// pitch/rate device voice under the pack name. Preview plays the original
// sample; pack narration is pre-rendered audio with a verified receipt
// (Narrate with…); device voices speak only under their own names.
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.resolve(__dirname, '../..');
const app = path.join(root, 'outputs/ThingsBook');
const read = (...parts) => fs.readFileSync(path.join(...parts), 'utf8');

const window = {};
vm.runInNewContext(read(app, 'vendor/voice-pack.js'), {window});
const pack = window.ThingsVoicePack;

// No engine surface remains to select, resolve or warn about.
for (const gone of ['engineChoice', 'engineInstalled', 'resolveEngine', 'engineLabel',
    'engineWarning', 'neuralId', 'neuralAvailable', 'resolve', 'delivery'])
  assert.equal(pack[gone], undefined, gone + ' is retired');

// Labels: preview only, whatever is installed.
const list = [{id: 'android:en', label: 'English', language: 'en-US'},
  ...pack.profiles.map(p => ({id: 'custom:pack-' + p.id, label: p.name}))];
const labels = pack.options(list).map(v => v.label);
assert.equal(labels.length, 18);
assert(labels.every(label => label.startsWith('Kevo pack sample: ') &&
  label.endsWith(' · preview only — pre-render to narrate')), labels[0]);
const ordered = pack.order(list, 'en');
assert.equal(ordered.filter(v => v.id.startsWith('custom:pack-')).length, 0,
  'retired clone entries never listed');
assert.equal(ordered[0].group, 'Kevo voice pack — sample previews (pre-render to narrate)');
assert(ordered.some(v => v.id === 'android:en'), 'device voice listed under its own name');
assert.equal(pack.defaultVoice(list, 'en').startsWith('pack:'), false,
  'default is never a pack sample');

// Refusal names the next step for every voice; device voices pass.
for (const p of pack.profiles) {
  const refusal = pack.narrationRefusal('pack:' + p.id);
  assert.match(refusal, /cannot read live on this device/);
  assert.match(refusal, /Hear this voice plays the original recording/);
  assert.match(refusal, /Narrate with…/);
}
assert.equal(pack.narrationRefusal('android:en'), null);

// Reader: gate before synthesis, saved clone ids refused, no engine wiring.
const reader = read(app, 'reader.js');
assert.match(reader, /function packRefusal\(\)/);
assert.match(reader, /chosen\.startsWith\('custom:pack-'\)/);
assert.match(reader, /const refusal=packRefusal\(\);if\(refusal\)\{session\.proof="pack-unavailable";stop\(\);sayVoiceNotice\(refusal\);return;\}/);
assert.doesNotMatch(reader, /neuralPackVoice|packEngine|packDelivery|packFallback|narrator-pack-engine/);
assert.match(reader, /sampleUrl\(q\('narrator-voice'\)\.value\)/, 'preview uses the sample file');
assert.match(reader, /if\(playing&&paused\)\{const refusal=packRefusal\(\);if\(refusal\)\{session\.proof="pack-unavailable";stop\(\);sayVoiceNotice\(refusal\);return;\}/,
  'paused resume refuses under a pack name instead of finishing the chunk');
assert.match(reader, /\(pending\|\|choice\|\|''\)\.startsWith\('custom:pack-'\)/,
  'saved clone choice is migrated in renderVoiceOptions, not kept pending');
const html = read(app, 'index.html');
assert.doesNotMatch(html, /narrator-pack-engine/, 'no pack engine selector in the narrator bar');
assert.match(html, /id="narrator-sample"/, 'Hear this voice stays');

// Pre-rendered narration still earns the narrator name only on a verified
// receipt — that is now the only pack narration route.
const prerendered = read(app, 'vendor/prerendered.js');
assert.match(prerendered, /verifyReceipt/, 'receipt verification intact');
assert.match(prerendered, /Unknown narrator/, 'unverified audio names nobody');
assert.match(prerendered, /Narrate with/, 'queue-a-chapter route intact');

console.log('PASS pack voice truth gate: no live pack engine, preview-only labels, ' +
  'refusal with pre-render next step, device voices separate, receipt route intact');
