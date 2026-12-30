// Real Kevo pack voices, truth gate (user's ears, Dec 23, 2026: live pack
// voices were "nothing close to the originals"). The shipped samples are the
// originals; "Hear this voice" plays them. A pack voice never narrates live
// (Pocket clone and pitch/rate device fallback both retired from the reader);
// pack narration is pre-rendered audio imported with a verified receipt.
// Android/desktop sample tables stay in parity so previews and pre-render
// references name the same original file everywhere.
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.resolve(__dirname, '../..');
const app = path.join(root, 'outputs/ThingsBook');

const window = {};
vm.runInNewContext(fs.readFileSync(path.join(app, 'vendor/voice-pack.js'), 'utf8'), {window});
const pack = window.ThingsVoicePack;

assert.equal(pack.neuralId, undefined, 'no live clone id');
assert.equal(pack.resolve, undefined, 'no device fallback resolution');
assert.equal(pack.delivery, undefined, 'no pitch/rate delivery');
for (const prof of pack.profiles)
  assert.match(pack.narrationRefusal('pack:' + prof.id), /no substitute will speak under that name/);
assert(pack.options().every(v => v.label.includes('preview only — pre-render to narrate')));

// Reader wiring: refusal gate before synthesis, saved clone ids refused,
// preview plays the shipped sample, device voices keep their own names.
const reader = fs.readFileSync(path.join(app, 'reader.js'), 'utf8');
assert.match(reader, /function packRefusal\(\)/, 'reader has the truth gate');
assert.match(reader, /chosen\.startsWith\('custom:pack-'\)/, 'saved clone choice refused too');
assert.match(reader, /const refusal=packRefusal\(\);if\(refusal\)\{session\.proof="pack-unavailable";stop\(\);sayVoiceNotice\(refusal\);return;\}/,
  'gate runs in speakCurrent before synthesis');
assert.doesNotMatch(reader, /neuralPackVoice|packDelivery|packFallbackMessage|Reading in '\+profile\.name\+' \(Pocket\)/,
  'no Pocket/device narration under a pack name');
assert.match(reader, /new Audio\(url\)/, 'preview plays the sample file');
assert.match(reader, /Reading aloud with your offline Android voice\./, 'device voice under its own name');
const html = fs.readFileSync(path.join(app, 'index.html'), 'utf8');
assert.doesNotMatch(html, /narrator-pack-engine/, 'no pack engine selector');

// Android parity: the Java pack table mirrors voice-pack.js id -> sample file + name.
const java = fs.readFileSync(path.join(app, 'android/java/com/thingsbook/library/PersonalVoices.java'), 'utf8');
const javaPack = [...java.matchAll(/PACK\.put\("([^"]+)",new String\[\]\{"([^"]+)","([^"]+)"\}\)/g)]
  .map(m => ({id:m[1], file:m[2], name:m[3]}));
assert.equal(javaPack.length, 18, 'Android pack table has all 18 voices');
for (const p of pack.profiles) {
  const entry = javaPack.find(v => v.id === 'pack-' + p.id);
  assert(entry, `Android knows pack-${p.id}`);
  assert.equal(entry.file, p.file, `Android sample for pack-${p.id}`);
  assert.equal(entry.name, p.name, `Android name for pack-${p.id}`);
}
assert.match(java, /native byte\[\] deriveState\(String audioPath\)/, 'JNI deriveState declared');
assert.match(java, /catch\(UnsatisfiedLinkError missing\)/, 'old native library cannot crash derivation');
assert.match(java, /web\/vendor\/voice-pack\//, 'derives from the shipped sample asset');
const packJava = fs.readFileSync(path.join(app, 'android/java/com/thingsbook/library/PersonalVoicePack.java'), 'utf8');
assert.match(packJava, /derived:"\+MODEL_HASH\+":"\+sampleHash\+":"\+id/,
  'derived states sealed and keyed by model hash + sample hash, so a replaced sample re-derives');
assert.match(java, /MessageDigest\.getInstance\("SHA-256"\)/, 'sample hashed from the shipped asset');
assert.match(java, /pack\.derivedState\(voice,sampleHash\)/, 'sealed lookup uses the sample hash');
assert.match(java, /pack\.cacheDerivedState\(voice,sampleHash,sealed\)/, 'sealed store uses the sample hash');
// Android warm must populate first (like desktop): neuralPackVoice() reads the select,
// which on first open does not yet hold the saved/default pack voice.
const androidBranch = reader.slice(reader.indexOf('else if(window.ThingsAndroidNeural)'));
const androidWarm = androidBranch.indexOf('ThingsAndroidNeural.warmCustom');
assert(androidWarm > 0 && androidBranch.indexOf('populate(selected);') >= 0 &&
  androidBranch.indexOf('populate(selected);') < androidWarm,
  'Android populates the voice select before warming the selected pack voice');
// The pinned native library constants in PersonalVoices.java must match the shipped .so,
// or Android silently refuses the real pack voices at runtime.
const crypto = require('node:crypto');
const so = fs.readFileSync(path.join(app, 'android/jniLibs/arm64-v8a/libthingsbook_voices.so'));
const soHash = crypto.createHash('sha256').update(so).digest('hex');
const pinnedHashes = [...java.matchAll(/\b[a-f0-9]{64}\b/g)].map(m => m[0]);
assert(pinnedHashes.length >= 2 && pinnedHashes.every(h => h === soHash),
  'PersonalVoices.java pins the shipped .so SHA-256: ' + pinnedHashes.join(','));
const pinnedSizes = [...java.matchAll(/\b\d{7,}\b/g)].map(m => Number(m[0]));
assert(pinnedSizes.length >= 2 && pinnedSizes.every(n => n === so.length),
  'PersonalVoices.java pins the shipped .so size: ' + pinnedSizes.join(','));
const rust = fs.readFileSync(path.join(root, 'core/personal-voices/src/lib.rs'), 'utf8');
assert.match(rust, /PersonalVoices_deriveState/, 'Rust deriveState JNI export');
assert.match(rust, /get_state_for_audio_prompt\(&audio,true\)/, 'derives from the sample audio');
const model = fs.readFileSync(path.join(root, 'core/personal-voices/src/model.rs'), 'utf8');
assert.match(model, /pub fn export_bytes/, 'state bytes export for sealing');

// Desktop parity: main.cjs pack table and narration_text samples mirror voice-pack.js.
const main = fs.readFileSync(path.join(root, 'work/thingsbook-desktop/main.cjs'), 'utf8');
const desktopPack = [...main.matchAll(/\['(pack-[^']+)','([^']+)','([^']+)'\]/g)]
  .map(m => ({id:m[1], name:m[2], file:m[3]}));
assert.equal(desktopPack.length, 18, 'desktop pack table has all 18 voices');
for (const p of pack.profiles) {
  const entry = desktopPack.find(v => v.id === 'pack-' + p.id);
  assert(entry && entry.file === p.file && entry.name === p.name, `desktop parity pack-${p.id}`);
}
assert.match(main, /web','vendor','voice-pack'/, 'packaged sample dir candidate');
assert.match(main, /outputs','ThingsBook','vendor','voice-pack'/, 'development sample dir candidate');
const narration = fs.readFileSync(path.join(root, 'work/thingsbook-desktop/narration_text.py'), 'utf8');
for (const p of pack.profiles) {
  assert(narration.includes(`'pack-${p.id}': '${p.file}'`), `worker sample pack-${p.id}`);
  assert(narration.includes(`'pack-${p.id}': '${p.name}'`), `worker name pack-${p.id}`);
}

console.log('PASS real pack voices: original samples, preview-only truth gate, Android/desktop sample parity');
