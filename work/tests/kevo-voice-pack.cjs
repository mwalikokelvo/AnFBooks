// The Kevo voice pack (vendor/voice-pack.js): all 18 recordings ship with the app, the Voice list offers
// them only when a device voice can read them, and each one reads with the device voice that best
// matches its accent and gender on Windows, Android and in the browser.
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

assert.equal(pack.options([{id:'unavailable', label:'No offline device voice installed'}]).length, 0, 'no device voice, no pack entries');
assert.equal(pack.options([{id:'custom:always-forever', label:'Always & Forever'}]).length, 0, 'personal voices cannot read pack voices');
assert.equal(pack.options([{id:'android:x', label:'x', language:'en-US'}]).length, 18);
assert.equal(pack.sampleUrl('windows:x'), null);
assert.equal(pack.resolve('windows:abc', []), 'windows:abc', 'other choices pass through');

const windows = [
  {id:'windows:zira', label:'Microsoft Zira Desktop - English (United States)'},
  {id:'windows:david', label:'Microsoft David Desktop - English (United States)'},
  {id:'windows:hazel', label:'Microsoft Hazel Desktop - English (Great Britain)'},
  {id:'windows:george', label:'Microsoft George - English (United Kingdom)'},
  {id:'windows:hortense', label:'Microsoft Hortense Desktop - French'},
];
assert.equal(pack.resolve('pack:jean-audiobook', windows), 'windows:zira', 'female US voice');
assert.equal(pack.resolve('pack:burt-deep-smooth', windows), 'windows:david', 'male US voice');
assert.equal(pack.resolve('pack:nath-british-calm', windows), 'windows:george', 'male British voice');

const android = [
  {id:'android:en-us-x-iob-local', label:'English (United States) iob', language:'en-US'},
  {id:'android:fr-fr-x-local', label:'Français', language:'fr-FR'},
];
assert.equal(pack.resolve('pack:grandpa', android), 'android:en-us-x-iob-local', 'Android: the English voice, never French');
assert.equal(pack.resolve('pack:grandpa', [{id:'android:fr', label:'Français', language:'fr-FR'}]), 'unavailable', 'no English voice');

const device = [{id:'device:a', label:'Samantha', voice:{lang:'en-US'}}, {id:'device:b', label:'Daniel', voice:{lang:'en-GB'}}];
assert.equal(pack.resolve('pack:lil-velvety', device), 'device:a');
assert.equal(pack.resolve('pack:nath-british-calm', device), 'device:b');

const html = fs.readFileSync(path.join(app, 'index.html'), 'utf8');
assert.match(html, /<script src="vendor\/voice-pack\.js" defer><\/script>[\s\S]*<script src="reader\.js"/, 'loaded before the reader');
assert.match(html, /id="narrator-sample"/, 'Hear this voice button');
console.log('PASS Kevo voice pack: 18 bundled voices, offered with a device voice, each read by the best accent and gender match');

// Picker order + default: pack first, book-language before other languages,
// never the raw system order (Assamese-first) the user hit on Android.
const mixed = [
  {id:'android:as', label:'Assamese (India)', language:'as-IN'},
  {id:'android:en', label:'English (United States)', language:'en-US'},
  {id:'android:fr', label:'Français', language:'fr-FR'},
  {id:'custom:always-forever', label:'Always & Forever'},
];
const ordered = pack.order(mixed, 'en');
assert.equal(ordered[0].group, 'Kevo voice pack', 'pack group first');
assert.equal(ordered[0].id, 'pack:owner');
assert(ordered.findIndex(v=>v.id==='custom:always-forever') < ordered.findIndex(v=>v.id==='android:en'), 'personal before device');
assert(ordered.findIndex(v=>v.id==='android:en') < ordered.findIndex(v=>v.id==='android:as'), 'book language before Assamese');
assert.equal(pack.defaultVoice(mixed, 'en'), 'pack:owner', 'default is Kevo pack');
assert.equal(pack.defaultVoice([{id:'android:as',label:'Assamese (India)',language:'as-IN'},{id:'android:es',label:'Español',language:'es-ES'}], 'es'), 'android:es', 'pack unresolvable: book-language default');
const reader = fs.readFileSync(path.join(app, 'reader.js'), 'utf8');
assert.match(reader, /Recognizing this scanned page so I can read it aloud/, 'read aloud auto-recognizes scans');
assert.doesNotMatch(reader, /Use Recognize page to read it aloud/, 'no separate-step instruction remains');
assert.match(html, /id="narrator-voice-search"/, 'voice search filter');
console.log('PASS voice order/default + auto-OCR read aloud wiring');
assert.equal(pack.defaultVoice([{id:'android:fr',label:'Français',language:'fr-FR'}], 'en'), 'android:fr', 'unresolvable pack is not the default');

// Switching pack voices must be audible (user ears Dec 14: Cart/Grandpa/Dav/Burt all sounded
// identical). Equally-scored device voices are dealt out per profile, and every profile has
// distinct pitch/rate delivery for devices with a single English voice.
const many = ['iob','iom','iol','iog','iof'].map(v=>({id:'android:en-us-x-'+v+'-local',label:'English (United States) '+v,language:'en-US'}));
const dealt = ['pack:cart-rugged','pack:grandpa','pack:dav-movie-trailer','pack:burt-deep-smooth'].map(id=>pack.resolve(id,many));
assert(new Set(dealt).size>=3,'same accent+gender pack voices use different device voices: '+dealt.join(','));
const deliveries = pack.profiles.map(p=>pack.delivery('pack:'+p.id));
assert.equal(new Set(deliveries.map(d=>d.pitch+'/'+d.rate)).size,18,'every pack voice has distinct pitch/rate');
for(const d of deliveries){assert(d.pitch>=0.5&&d.pitch<=2&&d.rate>=0.5&&d.rate<=1.5,'delivery in engine range');}
const neutral=pack.delivery('android:x');assert(neutral.pitch===1&&neutral.rate===1&&neutral.name===null,'non-pack delivery is neutral');
assert.match(reader,/packDelivery\(\)/,'reader applies pack delivery');
assert.match(reader,/delivery\.pitch/,'pitch reaches the engine');
console.log('PASS pack voice switching is audible: dealt device voices + distinct pitch/rate per profile');

// Real pack voices: with the voice model installed the engine lists custom:pack-<id> and
// the pack is offered/routed neural; the device match above is only the labelled fallback.
assert.equal(pack.options([{id:'custom:pack-owner', label:'Kevo (Young & Deep)'}]).length, 18,
  'pack offered when the model can read it, even with no device voice');
assert(pack.neuralAvailable('pack:owner', [{id:'custom:pack-owner', label:'x'}]));
assert(!pack.neuralAvailable('pack:owner', windows), 'device voices alone never claim the real voice');
console.log('PASS pack voices route neural with the model, device match is fallback only');
