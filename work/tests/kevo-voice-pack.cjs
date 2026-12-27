// The Kevo voice pack (vendor/voice-pack.js): all 18 original recordings ship with the app as
// sample previews. Truth gate (user's ears, Dec 23, 2026): a pack voice never narrates live —
// not through Pocket, not through a device voice under the pack name. Pack narration is
// pre-rendered audio with a verified receipt; device voices speak under their own names.
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const app = path.resolve(__dirname, '../../outputs/ThingsBook');

const window = {};
vm.runInNewContext(fs.readFileSync(path.join(app, 'vendor/voice-pack.js'), 'utf8'), {window});
const pack = window.ThingsVoicePack;

assert.equal(pack.profiles.length, 18, 'all 18 Kevo voices');
assert.equal(new Set(pack.profiles.map(p => p.id)).size, 18, 'ids are unique');
for (const p of pack.profiles) {
  const file = path.join(app, 'vendor/voice-pack', p.file);
  assert(fs.statSync(file).size > 10000, `${p.file} is bundled`);
  assert.equal(decodeURIComponent(pack.sampleUrl('pack:' + p.id)), 'vendor/voice-pack/' + p.file);
}
const files = fs.readdirSync(path.join(app, 'vendor/voice-pack')).filter(f => /\.(mp3|wav)$/.test(f));
assert.equal(files.length, 18, 'no stray recordings beside the 18');

assert.equal(pack.options().length, 18, 'previews offered even with no device voice');
assert(pack.options().every(v => v.label.startsWith('Kevo pack sample: ') &&
  v.label.endsWith(' · preview only — pre-render to narrate')), 'every pack label says preview only');
assert.equal(pack.sampleUrl('windows:x'), null);
assert.equal(pack.resolve, undefined, 'no device-voice resolution under a pack name');
assert.equal(pack.delivery, undefined, 'no pitch/rate delivery under a pack name');
assert.equal(pack.neuralId, undefined, 'no live clone route under a pack name');
for (const prof of pack.profiles) {
  const refusal = pack.narrationRefusal('pack:' + prof.id);
  assert.match(refusal, /cannot read live on this device/, prof.id + ' refuses live narration');
  assert.match(refusal, /Narrate with…/, prof.id + ' names the pre-render next step');
  assert.match(refusal, /device voice below under its own name/, prof.id + ' keeps device voices separate');
}
assert.equal(pack.narrationRefusal('android:x'), null, 'device voices are not refused');

const html = fs.readFileSync(path.join(app, 'index.html'), 'utf8');
assert.match(html, /<script src="vendor\/voice-pack\.js" defer><\/script>[\s\S]*<script src="reader\.js"/, 'loaded before the reader');
assert.match(html, /id="narrator-sample"/, 'Hear this voice button');
console.log('PASS Kevo voice pack: 18 bundled original samples, preview-only labels, live narration refused');

// Picker order + default: pack first, book-language before other languages,
// never the raw system order (Assamese-first) the user hit on Android.
const mixed = [
  {id:'android:as', label:'Assamese (India)', language:'as-IN'},
  {id:'android:en', label:'English (United States)', language:'en-US'},
  {id:'android:fr', label:'Français', language:'fr-FR'},
  {id:'custom:always-forever', label:'Always & Forever'},
];
const ordered = pack.order(mixed, 'en');
assert.equal(ordered[0].group, 'Kevo voice pack — sample previews (pre-render to narrate)', 'pack preview group first');
assert.equal(ordered[0].id, 'pack:owner');
assert(ordered.findIndex(v=>v.id==='custom:always-forever') < ordered.findIndex(v=>v.id==='android:en'), 'personal before device');
assert(ordered.findIndex(v=>v.id==='android:en') < ordered.findIndex(v=>v.id==='android:as'), 'book language before Assamese');
assert.equal(pack.defaultVoice(mixed, 'en'), 'custom:always-forever', 'default is a speaking voice, never a pack sample');
assert.equal(pack.defaultVoice([{id:'android:as',label:'Assamese (India)',language:'as-IN'},{id:'android:es',label:'Español',language:'es-ES'}], 'es'), 'android:es', 'book-language device default');
const reader = fs.readFileSync(path.join(app, 'reader.js'), 'utf8');
assert.match(reader, /Recognizing this scanned page so I can read it aloud/, 'read aloud auto-recognizes scans');
assert.doesNotMatch(reader, /Use Recognize page to read it aloud/, 'no separate-step instruction remains');
assert.match(html, /id="narrator-voice-search"/, 'voice search filter');
console.log('PASS voice order/default + auto-OCR read aloud wiring');
assert.equal(pack.defaultVoice([{id:'android:fr',label:'Français',language:'fr-FR'}], 'en'), 'android:fr', 'pack sample is never the default');
assert.equal(pack.defaultVoice([], 'en'), '', 'no speaking voice, no default');

// The retired live-clone entries never appear as voices, and no pack entry
// can be mistaken for a speaking voice.
const withClone = pack.order([{id:'custom:pack-owner', label:'Kevo (Young & Deep)'},
  {id:'android:en', label:'English', language:'en-US'}], 'en');
assert.equal(withClone.filter(v => v.id.startsWith('custom:pack-')).length, 0, 'clone entries hidden');
assert.equal(withClone.filter(v => v.id.startsWith('pack:')).length, 18, 'previews still listed');
assert.doesNotMatch(reader, /neuralPackVoice|packDelivery|packFallback/, 'reader has no pack narration route');
assert.match(reader, /const refusal=packRefusal\(\);if\(refusal\)\{session\.proof="pack-unavailable";stop\(\);sayVoiceNotice\(refusal\);return;\}/,
  'Read aloud refuses under a pack name before any synthesis');
console.log('PASS pack truth gate: previews only, clone entries hidden, reader refuses live pack narration');
