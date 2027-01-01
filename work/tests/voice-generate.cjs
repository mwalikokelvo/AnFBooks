'use strict';
// Voice Studio hostile tests: key never persisted, byte math, free-truth
// labels, exact-host gate, waveform peaks, demo honesty, PWA pack zip.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '../..');
const app = path.join(root, 'outputs/ThingsBook');
const src = fs.readFileSync(path.join(app, 'vendor/voice-generate.js'), 'utf8');
const vs = require(path.join(app, 'vendor/voice-generate.js'));

// Key persistence: no storage surface anywhere in the module.
for (const banned of ['localStorage', 'sessionStorage', 'indexedDB', 'document.cookie', 'console.'])
  assert(!src.includes(banned), banned + ' must not appear (key memory-only, never logged)');
assert(src.includes("let apiKey = ''"), 'key held in closure variable');
assert(src.includes('Forget key now'), 'explicit forget-key control');
assert(src.includes('Authorization'), 'key sent only as Authorization header');

// Exact host: only https://openrouter.ai/api/v1/audio/speech survives.
assert.equal(vs.assertEndpoint(vs.ENDPOINT), vs.ENDPOINT);
for (const evil of ['https://openrouter.ai.evil.example/api/v1/audio/speech',
  'https://evil.example/api/v1/audio/speech', 'http://openrouter.ai/api/v1/audio/speech',
  'https://openrouter.ai/api/v1/chat/completions', 'https://user:pass@openrouter.ai.evil.example/'])
  assert.throws(() => vs.assertEndpoint(evil), /refusing/, evil);
assert.equal((src.match(/await fetch\(/g) || []).length, 1, 'exactly one fetch site');
assert(src.includes('assertEndpoint(ENDPOINT); const res = await fetch(\'https://openrouter.ai/api/v1/audio/speech\''), 'fetch goes through host gate to the literal endpoint');

// Byte math: ASCII 1, accented 2, CJK 3, emoji 4; chars count code points.
assert.equal(vs.utf8Bytes('abc'), 3);
assert.equal(vs.utf8Bytes('é'), 2);
assert.equal(vs.utf8Bytes('漢'), 3);
assert.equal(vs.utf8Bytes('🎙'), 4);
assert.equal(vs.charCount('a🎙b'), 3);
const fish = vs.estimate('é'.repeat(1000), 'fish-audio/s3-pro');
assert.equal(fish.bytes, 2000); assert.equal(fish.chars, 1000);
assert.ok(Math.abs(fish.cost - 0.03) < 1e-9, 'Fish bills bytes: 2000/1e6*15');
assert.ok(Math.abs(fish.costWithCreditFee - 0.03 * 1.055) < 1e-9, '5.5% credit fee');
const eleven = vs.estimate('x'.repeat(10000), 'elevenlabs/eleven-v4');
assert.ok(Math.abs(eleven.cost - 0.8) < 1e-9, 'Eleven v4 $80/M chars');
const step = vs.estimate('x'.repeat(100000), 'stepfun/stepaudio-3-tts');
assert.ok(Math.abs(step.cost - 1.4) < 1e-9, 'StepAudio $14/M chars');
assert.ok(Math.abs(vs.estimate('x'.repeat(900), 'demo-tone').minutes - 1) < 1e-9);
assert.equal(vs.estimate('x'.repeat(vs.MAX_CHARS + 1), 'demo-tone').overCap, true);
assert.equal(vs.estimate('x'.repeat(1001), 'demo-tone').chapterSized, true);
assert.throws(() => vs.estimate('x', 'nope'), /unknown model/);

// Free-truth labels: free still needs account/key, fair-use, non-commercial.
const free = vs.MODELS.find(m => m.id === 'fish-audio/s3-pro-free');
for (const phrase of ['fair-use', 'account and key', 'non-commercial', 'UNVERIFIED'])
  assert(free.truth.includes(phrase), 'free truth label: ' + phrase);
const demo = vs.MODELS.find(m => m.id === 'demo-tone');
assert(/not speech/.test(demo.label + demo.truth), 'demo labelled not speech');
for (const m of vs.MODELS) assert(m.truth.length > 40, m.id + ' carries a truth label');
assert(vs.LOCAL_NOTES.join(' ').includes('preview-only'), 'pack preview-only intact');
assert(vs.LOCAL_NOTES.join(' ').includes('#107/#108'), 'ears FAILED cited');
assert(vs.LOCAL_NOTES.join(' ').includes('never uninstall'), 'install-over rule intact');
assert(!/clone/i.test(vs.MODELS.map(m => m.label).join(' ')), 'no clone sold as a voice');

// Creator break-even math.
const cmp = vs.creatorComparison();
assert.ok(Math.abs(cmp.perMillionChars - 22 / 121000 * 1e6) < 1e-6);
assert.ok(Math.abs(cmp.fishBytesFor22 - 22 / 15 * 1e6) < 1e-6);
assert.ok(cmp.note.includes('unused credits expire'));

// Disclosure before send: confirm copy names cost + leaves-device.
for (const phrase of ['off this device', 'Nothing is sent until you tap confirm',
  'rights to share', 'never stored'])
  assert(src.includes(phrase), 'disclosure: ' + phrase);

// Waveform: real peaks, silence stays flat, loud bucket saturates at 1.
assert.deepEqual(vs.waveformPeaks(new Float32Array(100), 4), [0, 0, 0, 0]);
const samples = new Float32Array(100); samples[10] = 0.5; samples[60] = -2;
const peaks = vs.waveformPeaks(samples, 4);
assert.equal(peaks[0], 0.5); assert.equal(peaks[2], 1); assert.equal(peaks[1], 0);
assert.deepEqual(vs.waveformPeaks([], 3), [0, 0, 0]);

// Demo WAV: real RIFF header, non-silent samples.
const wav = vs.demoToneWav(1);
assert.equal(String.fromCharCode(...wav.slice(0, 4)), 'RIFF');
assert.equal(String.fromCharCode(...wav.slice(8, 12)), 'WAVE');
assert.equal(wav.length, 44 + 22050 * 2);
assert(wav.slice(44).some(b => b !== 0), 'demo tone has samples');

const wp = vs.wavPeaks(wav, 60);
assert.equal(wp.length, 60); assert(Math.max(...wp) > 0.2, 'WAV peaks are real, non-flat');
assert.equal(vs.wavPeaks(new Uint8Array([1,2,3]), 4), null, 'non-WAV returns null, not fake peaks');

// Blob download in-app, no reroute.
assert(src.includes('URL.createObjectURL'), 'blob download');
assert(src.includes('a.download'), 'in-app download attribute');
assert(!/window\.open|location\.href\s*=/.test(src), 'never reroutes to another site');
assert(!/google-analytics|gtag|mixpanel|segment|hotjar/i.test(src), 'tracker-free');

// PWA pack: manifest + SW + README + index + icon, valid store zip.
const files = vs.pwaPackFiles();
assert.deepEqual(files.map(f => f.name),
  ['index.html', 'manifest.webmanifest', 'sw.js', 'README.md', 'icon.svg']);
const text = Object.fromEntries(files.map(f => [f.name, new TextDecoder().decode(f.data)]));
const manifest = JSON.parse(text['manifest.webmanifest']);
assert.equal(manifest.display, 'standalone');
assert(text['sw.js'].includes("addEventListener('fetch'"), 'service worker fetch handler');
assert(text['sw.js'].includes('openrouter.ai'), 'SW never caches speech calls');
assert(text['README.md'].includes('Nothing was deployed'), 'no-deploy honesty');
assert(text['README.md'].includes('Cloudflare Pages'), 'Pages instructions');
assert(text['index.html'].includes('manifest.webmanifest'), 'index links manifest');
assert(!/localStorage|sessionStorage/.test(text['index.html']), 'pack stores no key');
const zip = vs.zipStore(files);
assert.equal(new DataView(zip.buffer, zip.byteOffset).getUint32(0, true), 0x04034b50, 'zip local header');
const tail = new DataView(zip.buffer, zip.byteOffset + zip.length - 22);
assert.equal(tail.getUint32(0, true), 0x06054b50, 'zip end record');
assert.equal(tail.getUint16(10, true), files.length, 'zip entry count');
assert.equal(vs.crc32(new TextEncoder().encode('123456789')), 0xCBF43926, 'CRC32 known vector');

// Wired into the app shell.
const index = fs.readFileSync(path.join(app, 'index.html'), 'utf8');
assert(index.includes('id="voice-generate"'), 'section mounted in index');
assert(index.includes('id="voice-generate-nav"'), 'sidebar entry present');
const css = fs.readFileSync(path.join(app, 'vendor/voice-generate.css'), 'utf8');
assert(css.includes('.vs-wave'), 'studio styles present in lazy sheet');
console.log('voice-generate: all hostile checks passed');

// Lazy wiring (correction -> check): generate panel loads on first use;
// the existing Voice Studio module/test are untouched.
const read2 = n => fs.readFileSync(path.join(root,n),'utf8');
assert.doesNotMatch(read2('outputs/ThingsBook/index.html'), /<script src="vendor\/voice-generate\.js"/, 'voice-generate loads on first use');
assert.match(read2('outputs/ThingsBook/app.js'), /sc\.src='vendor\/voice-generate\.js'/, 'app.js lazy-loads voice-generate');
