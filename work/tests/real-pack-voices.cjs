// Real Kevo pack voices: with the local voice model installed, a pack choice routes through
// the personal-voice engine as custom:pack-<id> and the voice is derived from the shipped
// sample; without the model it falls back to a clearly labelled device voice. The user
// rejected the pitch/rate device-voice substitute (Dec 14), so switching Cart/Grandpa/Dav/
// Burt must switch distinct neural ids, never delivery tweaks of one device voice.
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const vm = require('node:vm');
const {spawn, spawnSync} = require('node:child_process');
const root = path.resolve(__dirname, '../..');
const app = path.join(root, 'outputs/ThingsBook');

const window = {};
vm.runInNewContext(fs.readFileSync(path.join(app, 'vendor/voice-pack.js'), 'utf8'), {window});
const pack = window.ThingsVoicePack;

// Distinct neural ids for every profile, Cart/Grandpa/Dav/Burt included.
const neural = pack.profiles.map(p => pack.neuralId('pack:' + p.id));
assert.equal(new Set(neural).size, 18, 'every pack voice has its own neural id');
for (const id of ['pack:cart-rugged', 'pack:grandpa', 'pack:dav-movie-trailer', 'pack:burt-deep-smooth'])
  assert.equal(pack.neuralId(id), 'custom:pack-' + id.slice(5));
assert.equal(pack.neuralId('windows:x'), null);
assert.equal(pack.profile('pack:cart-rugged').name, 'Cart (Rich, Smooth & Rugged)');

// Routing signal: neural only when the engine lists that exact custom:pack-<id> entry
// (which Android/desktop do only when the voice model is installed).
const withModel = [{id:'android:en', label:'English', language:'en-US'},
  ...pack.profiles.map(p => ({id:'custom:pack-' + p.id, label:p.name}))];
const withoutModel = [{id:'android:en', label:'English', language:'en-US'},
  {id:'custom:always-forever', label:'Always & Forever'}];
assert(pack.neuralAvailable('pack:cart-rugged', withModel), 'model installed: real pack voice');
assert(!pack.neuralAvailable('pack:cart-rugged', withoutModel), 'no model: labelled fallback');
assert(!pack.neuralAvailable('pack:cart-rugged', []), 'no voices: no neural route');

// Picker: pack offered on neural alone, custom:pack-* never listed twice, neural default.
assert.equal(pack.options(withModel.filter(v => v.id.startsWith('custom:pack-'))).length, 18,
  'pack offered when only the model can read it');
const ordered = pack.order(withModel, 'en');
assert.equal(ordered.filter(v => v.id.startsWith('custom:pack-')).length, 0, 'no duplicate pack entries');
assert.equal(ordered.filter(v => v.id.startsWith('pack:')).length, 18);
assert.equal(pack.defaultVoice(withModel.filter(v => v.id.startsWith('custom:')), 'en'), 'pack:owner',
  'neural-only default is the pack');

// Reader wiring: neural routing, 100-char chunks like custom voices, no pitch/rate shift
// on the real voice, honest status lines for both routes.
const reader = fs.readFileSync(path.join(app, 'reader.js'), 'utf8');
assert.match(reader, /function neuralPackVoice\(\)\{[^}]*neuralAvailable\(chosen,voiceOptions\)[^}]*neuralId\(chosen\)/,
  'pack routes neural only when the engine lists it');
assert.match(reader, /return neuralPackVoice\(\)\|\|window\.ThingsVoicePack\?\.resolve/,
  'spokenVoice prefers the real pack voice over the device match');
assert.match(reader, /startsWith\('custom:'\)\|\|neuralPackVoice\(\)\)return 100/,
  'neural pack chunks at the custom-voice limit');
assert.match(reader, /chosen\.startsWith\('pack:'\)&&!neuralPackVoice\(\)\?\(window\.ThingsVoicePack\?\.delivery/,
  'pitch/rate delivery only on the device fallback, never the real voice');
assert.match(reader, /audio\.playbackRate=rate;/, 'user speed still applies to neural audio');
assert.match(reader, /'Reading in '\+profile\.name\+' \('.*'Pocket'.*'Chatterbox'/, 'status names the real pack voice and its engine');
assert.match(reader, /fallback — not the real pack voice;.*download the real pack voices, about 496 MB once/,
  'fallback is labelled, says it is not the real voice, and what the real voice needs');
assert.match(reader, /packFallbackWarnedFor!==fallbackKey\)\{packFallbackWarnedFor=fallbackKey;say\(packFallbackMessage/,
  'fallback warning is shown before narration starts, once per chosen pack voice and engine');
assert.match(reader, /selected\.slice\(7\)/, 'prepare-ahead synthesizes the neural id');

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

// Desktop worker with a stand-in model: a pack voice derives its state from the shipped
// MP3 sample (once, then cached in memory), distinct per voice, even with no personal
// catalog — the model plus samples are enough.
const python = ['python3', 'python'].find(cmd => spawnSync(cmd, ['--version']).status === 0);
if (!python) { console.log('SKIP worker check: Python 3 is not installed.'); process.exit(0); }
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'tb-real-pack-'));
const stubs = path.join(tmp, 'stubs'), voicePack = path.join(tmp, 'pack');
for (const dir of [stubs, path.join(voicePack, 'models')]) fs.mkdirSync(dir, {recursive:true});
fs.writeFileSync(path.join(voicePack, 'models/config.yaml'),
  JSON.stringify({weights_path:'model.safetensors', flow_lm:{lookup_table:{tokenizer_path:'tokenizer.json'}}}));
fs.writeFileSync(path.join(stubs, 'torch.py'), 'def set_num_threads(n):\n    pass\n');
fs.writeFileSync(path.join(stubs, 'yaml.py'), 'import json\ndef safe_load(text):\n    return json.loads(text)\n');
fs.writeFileSync(path.join(stubs, 'numpy.py'), [
  'class A:', '    def __mul__(self, other): return self', '    def astype(self, kind): return self',
  '    def tobytes(self): return bytes(200)', '    def all(self): return True',
  'def isfinite(a): return A()', 'def clip(a, low, high): return a', ''].join('\n'));
const prompts = path.join(tmp, 'prompts.txt');
fs.writeFileSync(path.join(stubs, 'pocket_tts.py'), [
  'class Chunk:', '    def detach(self): return self', '    def cpu(self): return self',
  '    def numpy(self):', '        import numpy', '        return numpy.A()',
  'class TTSModel:', '    sample_rate = 24000',
  '    @staticmethod', '    def load_model(config): return TTSModel()',
  '    def get_state_for_audio_prompt(self, path):',
  `        open(${JSON.stringify(prompts)}, 'a', encoding='utf-8').write(str(path) + '\\n')`,
  '        return "state:" + str(path)',
  '    def generate_audio_stream(self, state, text):', '        yield Chunk()', ''].join('\n'));

async function runWorker(requests) {
  const worker = spawn(python, ['-u', path.join(root, 'work/thingsbook-desktop/custom-voice.py'),
    voicePack, path.join(app, 'vendor/voice-pack')],
    {env:{...process.env, PYTHONPATH:stubs}, stdio:['pipe', 'pipe', 'inherit']});
  const events = []; let buffer = '';
  worker.stdout.on('data', chunk => { buffer += chunk; let end;
    while ((end = buffer.indexOf('\n')) >= 0) { const line = buffer.slice(0, end);
      buffer = buffer.slice(end + 1); if (line.trim()) events.push(JSON.parse(line)); } });
  for (const request of requests) worker.stdin.write(JSON.stringify(request) + '\n');
  const until = async check => { const end = Date.now() + 15000;
    while (!check()) { if (Date.now() > end) throw new Error('worker timed out: ' + JSON.stringify(events));
      await new Promise(r => setTimeout(r, 20)); } };
  await until(() => requests.every(r => events.some(e => e.id === r.id && (e.done || e.ready || e.error))));
  worker.stdin.end(); await new Promise(r => worker.once('exit', r));
  return events;
}

(async () => {
  try {
    // No ready.json at all: pack voices still derive from samples with the model present.
    const events = await runWorker([
      {id:1, mode:'warm', voice:'pack-cart-rugged', text:''},
      {id:2, mode:'stream', voice:'pack-grandpa', text:'Next passage.'},
      {id:3, mode:'stream', voice:'pack-cart-rugged', text:'Again.'},
      {id:4, mode:'stream', voice:'pack-nope', text:'Nope.'},
    ]);
    assert.equal(events.find(e => e.id === 1).ready, true, 'warm derives the pack voice');
    assert(events.some(e => e.id === 2 && e.done), 'Grandpa stream done');
    assert(events.some(e => e.id === 3 && e.done), 'Cart stream done');
    assert(events.find(e => e.id === 4).error, 'unknown pack voice refused');
    const derived = fs.readFileSync(prompts, 'utf8').trim().split('\n');
    assert.equal(derived.length, 2, 'each pack voice derived once, then cached: ' + derived.join(', '));
    assert(derived[0].endsWith('Cart - rich, smooth and rugged.mp3'), 'Cart derives from its sample');
    assert(derived[1].endsWith('grandpa.mp3'), 'Grandpa derives from its sample');
    // Parseable-but-invalid catalogs: the desktop listing still offers the pack voices
    // (main.cjs swallows the catalog error), so the worker must agree — pack-only, plain
    // answers, never exit-and-hang. Personal entries from a bad catalog stay refused.
    const badCatalogs = [
      ['wrong engine', {engine:'other', validated:true, voices:[{id:'mine', name:'Mine'}]}],
      ['unvalidated', {engine:'pocket-tts', validated:false, voices:[{id:'mine', name:'Mine'}]}],
      ['oversized', {engine:'pocket-tts', validated:true,
        voices:Array.from({length:65}, (_, i) => ({id:'v' + i, name:'V' + i}))}],
      ['one invalid entry', {engine:'pocket-tts', validated:true,
        voices:[{id:'mine', name:'Mine'}, {id:'Bad Id!', name:'Bad'}]}],
      ['not an object', ['pocket-tts']],
    ];
    for (const [label, catalog] of badCatalogs) {
      fs.writeFileSync(path.join(voicePack, 'ready.json'), JSON.stringify(catalog));
      const bad = await runWorker([
        {id:1, mode:'warm', voice:'pack-cart-rugged', text:''},
        {id:2, mode:'stream', voice:'mine', text:'Mine.'},
      ]);
      assert.equal(bad.find(e => e.id === 1).ready, true,
        label + ' catalog: pack voice still warms instead of hanging');
      assert(bad.find(e => e.id === 2).error,
        label + ' catalog: personal entry refused with a plain error');
    }
    // Unparseable catalog: same pack-only agreement.
    fs.writeFileSync(path.join(voicePack, 'ready.json'), '{not json');
    const broken = await runWorker([{id:1, mode:'warm', voice:'pack-grandpa', text:''}]);
    assert.equal(broken.find(e => e.id === 1).ready, true, 'unparseable catalog: pack-only');
    console.log('PASS real pack voices: distinct neural ids, model-gated routing, labelled fallback, ' +
      'no pitch/rate on the real voice, Android/desktop parity, worker derives from shipped samples');
  } finally { fs.rmSync(tmp, {recursive:true, force:true}); }
})().catch(error => { console.error(error); process.exit(1); });
