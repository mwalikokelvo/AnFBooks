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

// Honest pack label: catalogue + calculator only, never a working studio.
assert(text['index.html'].includes('cannot generate speech'), 'pack index says no generation');
assert(text['index.html'].includes('not a working Voice Studio'), 'pack index disclaims studio');
assert(text['README.md'].includes('catalogue and cost calculator only'), 'pack README honest');
assert.equal(manifest.name, 'AnF Books Voice Catalogue + Calculator');
assert(src.includes('Download voice catalogue + cost calculator pack'), 'button honestly labelled');
assert(!src.includes('Download Cloudflare Pages PWA pack'), 'old pack button label gone');
assert(src.includes('core.reset'), 'reset exported for lock');
assert(src.includes('pendingConfirm'), 'confirmation snapshot held');
assert(src.includes('shellBlocksCloud'), 'installed-shell cloud block present');
assert(src.includes('ThingsDownloadBlob'), 'saves route through the app download path');

// Behavioural: mount in a fake DOM. Lock/reset clears key, text, voice,
// audio and status; a late cloud result cannot repopulate after reset;
// confirm sends the disclosed snapshot even after edits; installed shells
// block cloud honestly and route saves through ThingsDownloadBlob.
const vm = require('node:vm');
function fakeElement(tag) {
  const node = { tag, children: [], dataset: {}, style: {}, className: '', textContent: '',
    value: '', hidden: false, disabled: false, handlers: {},
    append(...kids) { for (const kid of kids) { this.children.push(kid);
      if (this.tag === 'select' && kid.tag === 'option' && !this.value) this.value = kid.value; } },
    addEventListener(name, fn) { this.handlers[name] = fn; },
    setAttribute() {}, remove() {}, click() { if (this.onclick) this.onclick(); },
    pause() { this.paused = true; }, play() {}, load() {},
    removeAttribute(name) { delete this[name]; },
    getContext: () => ({ clearRect() { node._clears = (node._clears || 0) + 1; },
      fillRect(x, y, w, h) { (node._fills = node._fills || []).push(h); }, fillStyle: '' }),
    getBoundingClientRect: () => ({ left: 0, width: 720 }) };
  return node;
}
function loadStudio(extra) {
  const host = fakeElement('section');
  const downloads = [];
  const context = { console, TextEncoder, TextDecoder, Blob, URL, setTimeout, clearTimeout,
    document: { getElementById: () => host, createElement: fakeElement,
      body: fakeElement('body') },
    fetchCalls: [], fetchImpl: null,
    ThingsDownloadBlob: async (blob, name) => { downloads.push([blob, name]); },
    ...extra };
  context.window = context;
  context.fetch = (...args) => { context.fetchCalls.push(args); return context.fetchImpl(...args); };
  vm.createContext(context);
  vm.runInContext(src, context);
  context.ThingsVoiceGenerate.mount();
  const find = cls => { let hit = null;
    const walk = n => { if (n.className === cls) hit = n; n.children.forEach(walk); };
    walk(host); return hit; };
  const button = label => { let hit = null;
    const walk = n => { if (n.tag === 'button' && n.textContent === label) hit = n;
      n.children.forEach(walk); };
    walk(host); return hit; };
  return { context, host, downloads, find, button,
    text: find('vs-text'), picker: find('vs-picker'), voice: find('vs-voice'),
    key: find('vs-key'), audio: find('vs-audio'), confirm: find('vs-confirm') };
}
const tick = () => new Promise(r => setImmediate(r));
(async () => {
  const s = loadStudio({});
  const statusOf = () => { let hit = '';
    const walk = n => { if (n.tag === 'p' && /Generated with|Demo tone generated|Not saved|Saved |Download started/.test(n.textContent)) hit = n.textContent;
      n.children.forEach(walk); };
    walk(s.host); return hit; };
  // Demo generation, then reset clears everything typed/keyed/generated.
  s.text.value = 'A synthetic line'; s.text.handlers.input();
  s.key.value = 'sk-or-synthetic'; s.key.handlers.input();
  s.voice.value = 'voice-1';
  s.button('Generate').onclick(); await tick(); await tick();
  assert.ok(s.audio.src, 'demo audio set');
  assert.equal(s.button('Download audio in-app').disabled, false);
  s.context.ThingsVoiceGenerate.reset();
  assert.equal(s.text.value, '', 'reset clears text');
  assert.equal(s.key.value, '', 'reset clears key input');
  assert.equal(s.voice.value, '', 'reset clears voice ID');
  assert.ok(!s.audio.src, 'reset clears audio source');
  assert.equal(s.button('Download audio in-app').disabled, true, 'reset disables download');
  assert.equal(statusOf(), '', 'reset clears status');
  // Confirm snapshot: edits after the disclosure cannot change the send.
  s.picker.value = 'fish-audio/s3-pro'; s.picker.handlers.change();
  s.text.value = 'Original disclosed text'; s.text.handlers.input();
  s.voice.value = 'voice-original';
  s.key.value = 'sk-or-original'; s.key.handlers.input();
  let resolveFetch;
  s.context.fetchImpl = () => new Promise(r => { resolveFetch = r; });
  s.button('Generate').onclick();
  assert.equal(s.confirm.hidden, false, 'confirmation shown');
  s.text.value = 'Edited after confirm shown'; s.voice.value = 'voice-edited';
  s.picker.value = 'elevenlabs/eleven-v4';
  s.key.value = 'sk-or-edited'; s.key.handlers.input();
  const confirmBtn = s.confirm.children.find(n => n.textContent.startsWith('Yes'));
  const sent = confirmBtn.onclick();
  assert.equal(s.context.fetchCalls.length, 1);
  const body = JSON.parse(s.context.fetchCalls[0][1].body);
  assert.equal(body.input, 'Original disclosed text', 'confirm sends disclosed text');
  assert.equal(body.model, 'fish-audio/s3-pro', 'confirm sends disclosed model');
  assert.equal(body.voice, 'voice-original', 'confirm sends disclosed voice');
  assert.equal(s.context.fetchCalls[0][1].headers.Authorization, 'Bearer sk-or-original',
    'confirm sends disclosed key');
  // Lock while the fetch is in flight: the late result stays cleared.
  s.context.ThingsVoiceGenerate.reset();
  resolveFetch({ ok: true, blob: async () => new Blob([vs.demoToneWav(1)], { type: 'audio/wav' }) });
  await sent; await tick();
  assert.ok(!s.audio.src, 'late generation cannot repopulate audio after lock');
  assert.equal(s.button('Download audio in-app').disabled, true, 'late generation keeps download disabled');
  assert.equal(statusOf(), '', 'late generation cannot repopulate status after lock');
  assert.equal(s.text.value, '', 'text stays cleared');

  // Installed shell: cloud blocked honestly, saves via ThingsDownloadBlob,
  // cancellation wording never claims a save.
  const a = loadStudio({ ThingsBookAndroid: {} });
  a.picker.value = 'fish-audio/s3-pro';
  a.text.value = 'Cloud line'; a.text.handlers.input();
  a.key.value = 'sk-or-shell'; a.key.handlers.input(); a.voice.value = 'v';
  a.button('Generate').onclick();
  assert.equal(a.context.fetchCalls.length, 0, 'shell never fetches cloud speech');
  let shellStatus = '';
  const walkA = n => { if (/not available in this installed app/.test(n.textContent)) shellStatus = n.textContent;
    n.children.forEach(walkA); };
  walkA(a.host);
  assert.match(shellStatus, /network filter blocks openrouter\.ai/, 'shell block explained, key not blamed');
  const cloudOption = a.picker.children.find(o => o.value === 'fish-audio/s3-pro');
  assert.equal(cloudOption.disabled, true, 'cloud options disabled in shell');
  a.picker.value = 'demo-tone'; a.picker.handlers.change();
  a.button('Generate').onclick(); await tick(); await tick();
  a.context.ThingsDownloadBlob = async () => { throw new Error('Save cancelled. Nothing was saved.'); };
  await a.button('Download audio in-app').onclick(); await tick();
  let notSaved = '';
  const walkB = n => { if (/^Not saved:/.test(n.textContent)) notSaved = n.textContent;
    n.children.forEach(walkB); };
  walkB(a.host);
  assert.match(notSaved, /Save cancelled/, 'cancelled Android save is honest');

  // Electron/desktop shell: same honest cloud block as Android.
  const d = loadStudio({ ThingsBookDesktop: {} });
  d.picker.value = 'fish-audio/s3-pro';
  d.text.value = 'Cloud line'; d.text.handlers.input();
  d.key.value = 'sk-or-desktop'; d.key.handlers.input(); d.voice.value = 'v';
  d.button('Generate').onclick();
  assert.equal(d.context.fetchCalls.length, 0, 'desktop shell never fetches cloud speech');
  assert.equal(d.picker.children.find(o => o.value === 'fish-audio/s3-pro').disabled, true,
    'cloud options disabled in desktop shell');
  let desktopStatus = '';
  const walkD = n => { if (/not available in this installed app/.test(n.textContent)) desktopStatus = n.textContent;
    n.children.forEach(walkD); };
  walkD(d.host);
  assert.match(desktopStatus, /network filter blocks openrouter\.ai/, 'desktop block explained');

  // Forget key drops a shown confirmation (it holds the forgotten key):
  // confirming afterwards must send nothing.
  const f = loadStudio({});
  f.picker.value = 'fish-audio/s3-pro'; f.picker.handlers.change();
  f.text.value = 'Forget me'; f.text.handlers.input();
  f.key.value = 'sk-or-forget'; f.key.handlers.input(); f.voice.value = 'v';
  f.button('Generate').onclick();
  assert.equal(f.confirm.hidden, false, 'confirmation shown before forget');
  f.button('Forget key now').onclick();
  assert.equal(f.key.value, '', 'forget clears key input');
  assert.equal(f.confirm.hidden, true, 'forget hides the confirmation');
  const yesF = f.confirm.children.find(n => n.textContent.startsWith('Yes'));
  await yesF.onclick(); await tick();
  assert.equal(f.context.fetchCalls.length, 0, 'forgotten key is never sent');

  // Peaks are drawn from the demo audio; reset clears peaks, hides any
  // confirmation, and returns picker + calculator to the demo state.
  const g = loadStudio({});
  g.text.value = 'Peaks line'; g.text.handlers.input();
  g.button('Generate').onclick(); await tick(); await tick();
  const canvas = g.find('vs-wave');
  assert.ok((canvas._fills || []).length > 10, 'waveform peaks drawn');
  assert.ok(new Set(canvas._fills).size > 3, 'peak heights vary with the audio');
  g.picker.value = 'fish-audio/s3-pro'; g.picker.handlers.change();
  g.key.value = 'sk-or-g'; g.key.handlers.input(); g.voice.value = 'v';
  g.button('Generate').onclick();
  assert.equal(g.confirm.hidden, false, 'confirmation shown before reset');
  const fillsBeforeReset = canvas._fills.length;
  g.context.ThingsVoiceGenerate.reset();
  assert.equal(g.confirm.hidden, true, 'reset hides the confirmation');
  assert.equal(g.picker.value, 'demo-tone', 'reset returns picker to demo');
  assert.match(g.find('vs-calc').textContent, /^0 chars/, 'reset clears the calculator');
  assert.equal(canvas._fills.length, fillsBeforeReset, 'reset draws no peaks');
  assert.ok(canvas._clears > 0, 'reset clears the waveform canvas');

  // A save still in flight during reset must not write "Saved" into the
  // cleared status afterwards.
  const h = loadStudio({ ThingsBookAndroid: {} });
  h.text.value = 'Save line'; h.text.handlers.input();
  h.button('Generate').onclick(); await tick(); await tick();
  let releaseSave;
  h.context.ThingsDownloadBlob = () => new Promise(r => { releaseSave = r; });
  const saving = h.button('Download audio in-app').onclick();
  await tick();
  h.context.ThingsVoiceGenerate.reset();
  releaseSave(); await saving; await tick();
  let hStatus = 'unset';
  const walkH = n => { if (/Saved |Download started|Not saved/.test(n.textContent)) hStatus = n.textContent;
    n.children.forEach(walkH); };
  walkH(h.host);
  assert.equal(hStatus, 'unset', 'late save cannot write into cleared status');

  // Cloud blob with an empty type saves as audio/mpeg by filename.
  const m = loadStudio({});
  m.picker.value = 'fish-audio/s3-pro'; m.picker.handlers.change();
  m.text.value = 'Mime line'; m.text.handlers.input();
  m.key.value = 'sk-or-m'; m.key.handlers.input(); m.voice.value = 'v';
  m.context.fetchImpl = async () => ({ ok: true,
    blob: async () => new Blob([vs.demoToneWav(1)], { type: '' }) });
  m.button('Generate').onclick();
  const yesM = m.confirm.children.find(n => n.textContent.startsWith('Yes'));
  await yesM.onclick(); await tick(); await tick();
  await m.button('Download audio in-app').onclick(); await tick();
  assert.equal(m.downloads.length, 1, 'cloud audio handed to the save path');
  assert.match(m.downloads[0][1], /\.mp3$/, 'empty-type cloud audio named .mp3');
  assert.equal(m.downloads[0][0].type, 'audio/mpeg', 'empty-type cloud audio forced to audio/mpeg');
  console.log('voice-generate reset/snapshot/shell: passed');
})().catch(e => { console.error(e); process.exitCode = 1; });
