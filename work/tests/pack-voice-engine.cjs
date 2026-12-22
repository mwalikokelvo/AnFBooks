// Pack voice engine selectable: Auto (Pocket when installed, else the warned
// device fallback) or Pocket. Choosing Pocket when it is not installed warns
// honestly and never silently substitutes another engine; picker labels name
// the engine that will speak. A saved choice naming the removed Chatterbox
// engine reads as Auto. Phone/desktop speed and the user's ears stay UNVERIFIED.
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
const installed = {pocket: {installed: true}};
const absent = {pocket: {installed: false}};

assert.equal(pack.resolveEngine('auto', installed), 'pocket', 'Auto uses Pocket when installed');
assert.equal(pack.resolveEngine('auto', absent), 'device', 'Auto without Pocket is the device fallback');
assert.equal(pack.resolveEngine(undefined, installed), 'pocket', 'missing choice defaults to Auto');
assert.equal(pack.resolveEngine('bogus', installed), 'pocket', 'unknown choice defaults to Auto');
assert.equal(pack.engineChoice('pocket'), 'pocket');
assert.equal(pack.engineChoice('nope'), 'auto');
assert.equal(pack.engineChoice('chatterbox'), 'auto', 'saved choice for the removed engine reads as Auto');
assert.equal(pack.resolveEngine('chatterbox', installed), 'pocket', 'removed engine never resolves');
assert.equal(pack.resolveEngine('chatterbox', absent), 'device', 'removed engine never resolves');
assert.equal(pack.resolveEngine('pocket', installed), 'pocket');
assert.equal(pack.resolveEngine('pocket', absent), 'device', 'Pocket chosen but absent: device fallback');
assert.match(pack.engineWarning('pocket', absent), /Pocket is not installed/, 'honest Pocket warning');
assert.equal(pack.engineWarning('auto', absent), null, 'Auto fallback is labelled, not an engine warning');
assert.equal(pack.engineWarning('pocket', installed), null);

const list = [{id: 'android:en', label: 'English', language: 'en-US'},
  ...pack.profiles.map(p => ({id: 'custom:pack-' + p.id, label: p.name}))];
for (const [choice, status, suffix] of [
  ['auto', installed, ' · Pocket'],
  ['auto', absent, ' · device fallback'],
  ['pocket', installed, ' · Pocket'],
  ['pocket', absent, ' · device fallback'],
  ['chatterbox', installed, ' · Pocket'],
]) {
  const labels = pack.options(list, choice, status).map(v => v.label);
  assert.equal(labels.length, 18);
  assert(labels.every(label => label.startsWith('Kevo pack: ') && label.endsWith(suffix)),
    `${choice} labels end with ${suffix}: ${labels[0]}`);
  const ordered = pack.order(list, 'en', choice, status).filter(v => v.id.startsWith('pack:'));
  assert(ordered.every(v => v.label.endsWith(suffix)), `ordered ${choice} labels end with ${suffix}`);
}

const html = read(app, 'index.html');
assert.match(html, /id="narrator-pack-engine"/, 'pack engine selector in the narrator bar');
for (const value of ['auto', 'pocket'])
  assert(html.includes(`<option value="${value}"`), 'selector option ' + value);
assert(!html.includes('<option value="chatterbox"'), 'removed engine has no selector option');
const reader = read(app, 'reader.js');
assert.match(reader, /localStorage\.getItem\('thingsbook-pack-voice-engine'\)/, 'selector restored from storage');
assert.match(reader, /localStorage\.setItem\('thingsbook-pack-voice-engine',packEngineChoice\(\)\)/, 'selector persisted');
assert.match(reader, /packEngineStatus = \{pocket:\{installed:false\}\}/, 'Pocket installed state tracked');
assert.match(reader, /personalBridge\(\)\?\.packEngineStatus\?\.\(\)/, 'status refreshed from the bridge');
assert.match(reader, /order\(voiceOptions,bookLanguage\(\),packEngineChoice\(\),packEngineStatus\)/,
  'picker labels use choice + status');
assert.match(reader, /packEngine\(\)!=='device'/, 'neural route only when Pocket will speak');
assert.match(reader, /engineWarning\(packEngineChoice\(\),packEngineStatus\)/, 'unavailable choice warns');
assert.match(reader, /not a substitute engine/, 'warning says no silent substitute');
assert.match(reader, /warmCustom\?\.\(warm,engineForCustom\(warm\)\)/, 'warm carries the chosen engine');
assert.match(reader, /streamCustom\(spokenText\(text\),selected\.slice\(7\),kind,engineForCustom\(selected\.slice\(7\)\)\)/,
  'synthesize carries the chosen engine');
assert.match(reader, /slot\.engine/, 'prepare-ahead slots are keyed by engine');
assert.doesNotMatch(reader, /chatterbox/i, 'reader names no removed engine');

const bridge = read(app, 'vendor/android-neural.js');
assert.match(bridge, /action: 'synthesize', text, voice, kind, engine: engine \|\| 'auto'/, 'bridge synthesize engine');
assert.match(bridge, /action: 'warm', voice: voice \|\| '', engine: engine \|\| 'auto'/, 'bridge warm engine');
assert.match(bridge, /packEngineStatus:/, 'bridge exposes Pocket state');
assert.match(bridge, /pocket: s\.pocket/, 'bridge pocket state');
assert.doesNotMatch(bridge, /chatterbox|downloadChatterbox|496 MB/i, 'no removed-engine download in the bridge');

// The bridge must actually load on Android (executing it, not just matching
// text): a missing narrator-bar declaration once threw here and killed every
// Pocket/personal voice on the phone.
{
  const appended = [];
  const barEl = {append: el => appended.push(el)};
  const bridgeWindow = {
    ThingsBookAndroid: {
      personalRequest() {}, cancelPersonal() {},
      personalStatus: () => JSON.stringify({voices: [], pocket: {installed: true}}),
      choosePersonalPack() {},
    },
  };
  vm.runInNewContext(bridge, {
    window: bridgeWindow,
    document: {
      querySelector: sel => sel === '.narrator-bar' ? barEl : null,
      createElement: () => ({}),
    },
    crypto: require('node:crypto').webcrypto,
    setTimeout, clearTimeout, URL,
  });
  assert(bridgeWindow.ThingsAndroidNeural, 'bridge assigns ThingsAndroidNeural on load');
  assert.equal(bridgeWindow.ThingsAndroidNeural.packEngineStatus().pocket.installed, true,
    'bridge reports Pocket installed state');
  assert.equal(appended.length, 1, 'install-private-voices button lands in the narrator bar');
  assert.equal(appended[0].textContent, 'Install private Android voices');
}

const java = read(app, 'android/java/com/thingsbook/library/PersonalVoices.java');
assert.match(java, /pocketInstalled\(\)\{return SUPPORTED&&pack\.installed\(\);\}/, 'Pocket installed state');
assert.match(java, /put\("pocket",new JSONObject\(\)\.put\("installed",pocketInstalled\(\)\)\)/, 'status pocket');
assert.match(java, /if\(pocketInstalled\(\)\)for\(Map\.Entry/, 'pack listed when Pocket installed');
assert.match(java, /PACK\.containsKey\(warmVoice\)\)packEngine\(message\.optString\("engine"\)\)/,
  'warm honours the chosen engine');
assert.match(java, /PACK\.containsKey\(voice\)\)packEngine\(message\.optString\("engine"\)\)/,
  'synthesize honours the chosen engine');
assert.match(java, /Pocket is not installed on this device/, 'native Pocket-unavailable error');
assert.match(java, /Unknown pack voice engine/, 'native unknown-engine error');
assert.doesNotMatch(java, /chatterbox/i, 'native names no removed engine');
for (const gone of ['ChatterboxEngine.java', 'ChatterboxModel.java', 'ChatterboxTokenizer.java'])
  assert(!fs.existsSync(path.join(app, 'android/java/com/thingsbook/library', gone)),
    gone + ' removed from the APK sources');
assert.doesNotMatch(read(root, 'work/build-apps.py'), /onnx|ort_classes|ort_libs/i,
  'no ONNX Runtime packaged into the APK (its arm64-only libs broke other phones)');
assert.match(read(app, 'android/java/com/thingsbook/library/PersonalVoicePack.java'),
  /synchronized boolean installed\(\)/, 'private pack installed probe');

const preload = read(root, 'work/thingsbook-desktop/preload.cjs');
assert.match(preload, /packEngineStatus:/, 'desktop status bridge');
assert.match(preload, /synthesizeCustom:\(text,voice,kind='prose',engine\)/, 'desktop synthesize engine');
assert.match(preload, /streamCustom:\(text,voice,kind='prose',engine\)/, 'desktop stream engine');
assert.match(preload, /warmCustom:\(voice,engine\)/, 'desktop warm engine');
const main = read(root, 'work/thingsbook-desktop/main.cjs');
assert.match(main, /async function packEngineStatus\(\)/, 'desktop engine status');
assert.match(main, /thingsbook:pack-engine-status/, 'desktop status IPC');
assert.match(main, /Unknown pack voice engine/, 'desktop refuses unknown engines, no substitute');
assert.match(main, /checkPackEngine\(voice,engine\)/, 'desktop warm/synthesize check the engine');
assert.doesNotMatch(main, /chatterbox/i, 'desktop names no removed engine');

console.log('PASS pack voice engine: Auto/Pocket, unavailable warns with no silent ' +
  'substitute, labels name the speaking engine, removed engine gone from ' +
  'Android + desktop, saved choice for it reads as Auto');
