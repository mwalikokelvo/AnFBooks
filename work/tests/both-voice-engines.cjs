// Both pack voice engines selectable: Auto (Pocket first, else Chatterbox, else the
// warned device fallback), Pocket, or Chatterbox. Choosing an unavailable engine warns
// honestly and never silently substitutes the other engine; picker labels name the
// engine that will speak. Phone/desktop speed and the user's ears stay UNVERIFIED.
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

const both = {pocket: {installed: true}, chatterbox: {installed: true}};
const pocketOnly = {pocket: {installed: true}, chatterbox: {installed: false}};
const chatterboxOnly = {pocket: {installed: false}, chatterbox: {installed: true}};
const neither = {pocket: {installed: false}, chatterbox: {installed: false}};

// Auto default: Pocket first, then Chatterbox, then warned device fallback.
assert.equal(pack.resolveEngine('auto', both), 'pocket', 'Auto prefers Pocket when both installed');
assert.equal(pack.resolveEngine('auto', pocketOnly), 'pocket');
assert.equal(pack.resolveEngine('auto', chatterboxOnly), 'chatterbox', 'Auto uses Chatterbox without Pocket');
assert.equal(pack.resolveEngine('auto', neither), 'device', 'Auto with neither is the device fallback');
assert.equal(pack.resolveEngine(undefined, both), 'pocket', 'missing choice defaults to Auto');
assert.equal(pack.resolveEngine('bogus', chatterboxOnly), 'chatterbox', 'unknown choice defaults to Auto');
assert.equal(pack.engineChoice('pocket'), 'pocket');
assert.equal(pack.engineChoice('nope'), 'auto');

// Explicit choices honoured; unavailable never substitutes the other engine.
assert.equal(pack.resolveEngine('pocket', both), 'pocket');
assert.equal(pack.resolveEngine('chatterbox', both), 'chatterbox', 'Chatterbox selectable even with Pocket installed');
assert.equal(pack.resolveEngine('pocket', chatterboxOnly), 'device', 'Pocket chosen but absent: device, not Chatterbox');
assert.equal(pack.resolveEngine('chatterbox', pocketOnly), 'device', 'Chatterbox chosen but absent: device, not Pocket');
assert.match(pack.engineWarning('pocket', chatterboxOnly), /Pocket is not installed/, 'honest Pocket warning');
assert.match(pack.engineWarning('chatterbox', pocketOnly), /Chatterbox is not installed/, 'honest Chatterbox warning');
assert.equal(pack.engineWarning('auto', neither), null, 'Auto fallback is labelled, not an engine warning');
assert.equal(pack.engineWarning('pocket', both), null);
assert.equal(pack.engineWarning('chatterbox', both), null);

// Picker labels show the engine that will speak.
const list = [{id: 'android:en', label: 'English', language: 'en-US'},
  ...pack.profiles.map(p => ({id: 'custom:pack-' + p.id, label: p.name}))];
for (const [choice, status, suffix] of [
  ['auto', both, ' · Pocket'],
  ['auto', chatterboxOnly, ' · Chatterbox'],
  ['auto', neither, ' · device fallback'],
  ['chatterbox', both, ' · Chatterbox'],
  ['pocket', chatterboxOnly, ' · device fallback'],
  ['chatterbox', pocketOnly, ' · device fallback'],
]) {
  const labels = pack.options(list, choice, status).map(v => v.label);
  assert.equal(labels.length, 18);
  assert(labels.every(label => label.startsWith('Kevo pack: ') && label.endsWith(suffix)),
    `${choice} labels end with ${suffix}: ${labels[0]}`);
  const ordered = pack.order(list, 'en', choice, status).filter(v => v.id.startsWith('pack:'));
  assert(ordered.every(v => v.label.endsWith(suffix)), `ordered ${choice} labels end with ${suffix}`);
}

// Narrator-bar selector: Auto/Pocket/Chatterbox, persisted, warns on unavailable.
const html = read(app, 'index.html');
assert.match(html, /id="narrator-pack-engine"/, 'pack engine selector in the narrator bar');
for (const value of ['auto', 'pocket', 'chatterbox'])
  assert(html.includes(`<option value="${value}"`), 'selector option ' + value);
const reader = read(app, 'reader.js');
assert.match(reader, /localStorage\.getItem\('thingsbook-pack-voice-engine'\)/, 'selector restored from storage');
assert.match(reader, /localStorage\.setItem\('thingsbook-pack-voice-engine',packEngineChoice\(\)\)/, 'selector persisted');
assert.match(reader, /packEngineStatus = \{pocket:\{installed:false\},chatterbox:\{installed:false\}\}/,
  'both installed states tracked');
assert.match(reader, /personalBridge\(\)\?\.packEngineStatus\?\.\(\)/, 'status refreshed from the bridge');
assert.match(reader, /order\(voiceOptions,bookLanguage\(\),packEngineChoice\(\),packEngineStatus\)/,
  'picker labels use choice + status');
assert.match(reader, /packEngine\(\)!=='device'/, 'neural route only when an engine will speak');
assert.match(reader, /engineWarning\(packEngineChoice\(\),packEngineStatus\)/, 'unavailable choice warns');
assert.match(reader, /not the other engine/, 'warning says no silent substitute');
assert.match(reader, /warmCustom\?\.\(warm,engineForCustom\(warm\)\)/, 'warm carries the chosen engine');
assert.match(reader, /streamCustom\(spokenText\(text\),selected\.slice\(7\),kind,engineForCustom\(selected\.slice\(7\)\)\)/,
  'synthesize carries the chosen engine');
assert.match(reader, /slot\.engine/, 'prepare-ahead slots are keyed by engine');

// Android bridge: engine carried, both states exposed.
const bridge = read(app, 'vendor/android-neural.js');
assert.match(bridge, /action: 'synthesize', text, voice, kind, engine: engine \|\| 'auto'/, 'bridge synthesize engine');
assert.match(bridge, /action: 'warm', voice: voice \|\| '', engine: engine \|\| 'auto'/, 'bridge warm engine');
assert.match(bridge, /packEngineStatus:/, 'bridge exposes both engine states');
assert.match(bridge, /pocket: s\.pocket/, 'bridge pocket state');
assert.match(bridge, /chatterbox: s\.chatterbox/, 'bridge chatterbox state');

// Android native: status exposes both, routing honours the choice, strict errors.
const java = read(app, 'android/java/com/thingsbook/library/PersonalVoices.java');
assert.match(java, /pocketInstalled\(\)\{return SUPPORTED&&pack\.installed\(\);\}/, 'Pocket installed state');
assert.match(java, /put\("pocket",new JSONObject\(\)\.put\("installed",pocketInstalled\(\)\)\)/, 'status pocket');
assert.match(java, /put\("chatterbox",model\)/, 'status chatterbox');
assert.match(java, /if\(pocketInstalled\(\)\|\|chatterbox\.installed\(\)\)/, 'pack listed when either engine installed');
assert.doesNotMatch(java, /PACK\.containsKey\((warmVoice|voice)\)&&chatterbox\.installed\(\)/,
  'no silent Chatterbox preference left in warm/synthesize');
assert.match(java, /"chatterbox"\.equals\(packEngine\(message\.optString\("engine"\)\)\)\)\{chatterboxReady\(current\)\.warm/,
  'warm honours the chosen engine');
assert.match(java, /"chatterbox"\.equals\(packEngine\(message\.optString\("engine"\)\)\)\)\{pcm=chatterboxReady\(current\)\.synthesize/,
  'synthesize honours the chosen engine');
assert.match(java, /if\(pocketInstalled\(\)\)return "pocket";if\(chatterbox\.installed\(\)\)return "chatterbox";/,
  'native Auto is Pocket first');
assert.match(java, /Pocket is not installed on this device/, 'native Pocket-unavailable error');
assert.match(java, /Chatterbox is not installed on this device/, 'native Chatterbox-unavailable error');
assert.match(java, /Unknown pack voice engine/, 'native unknown-engine error');
const packJava = read(app, 'android/java/com/thingsbook/library/PersonalVoicePack.java');
assert.match(packJava, /synchronized boolean installed\(\)/, 'private pack installed probe');

// Desktop: Pocket-only, status exposed, Chatterbox choice refused plainly.
const preload = read(root, 'work/thingsbook-desktop/preload.cjs');
assert.match(preload, /packEngineStatus:/, 'desktop status bridge');
assert.match(preload, /synthesizeCustom:\(text,voice,kind='prose',engine\)/, 'desktop synthesize engine');
assert.match(preload, /streamCustom:\(text,voice,kind='prose',engine\)/, 'desktop stream engine');
assert.match(preload, /warmCustom:\(voice,engine\)/, 'desktop warm engine');
const main = read(root, 'work/thingsbook-desktop/main.cjs');
assert.match(main, /async function packEngineStatus\(\)/, 'desktop engine status');
assert.match(main, /chatterbox:\{installed:false\}/, 'desktop Chatterbox honestly absent');
assert.match(main, /thingsbook:pack-engine-status/, 'desktop status IPC');
assert.match(main, /Chatterbox is not installed on desktop/, 'desktop refuses Chatterbox, no Pocket substitute');
assert.match(main, /checkPackEngine\(voice,engine\)/, 'desktop warm/synthesize check the engine');

console.log('PASS both voice engines: Auto Pocket-first, explicit Pocket/Chatterbox, ' +
  'unavailable warns with no silent substitute, labels name the speaking engine, ' +
  'Android + desktop routing honour the choice');
