// Real Kevo pack voices via the downloadable Chatterbox Nano model (Android):
// the pinned manifest, the download/verify/resume rules, the synthesis pipeline
// constants, the honest download warning, and the labelled fallback. The model
// was proofed off-device first (q4 graphs cloned the shipped Cart and Grandpa
// samples into distinct voices); phone speed and the user's ears stay UNVERIFIED
// until heard on a real device.
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {spawnSync} = require('node:child_process');
const root = path.resolve(__dirname, '../..');
const app = path.join(root, 'outputs/ThingsBook');
const javaDir = path.join(app, 'android/java/com/thingsbook/library');
const read = name => fs.readFileSync(path.join(javaDir, name), 'utf8');

// --- Pinned model manifest: exactly the proofed revision, files, sizes, hashes ---
const model = read('ChatterboxModel.java');
assert.match(model, /REVISION = "dd54e272a5706eebebcd781d69cfb47463441218"/, 'pinned revision');
assert.match(model, /https:\/\/huggingface\.co\/Masterx\/chatterbox-nano-ONNX\/resolve\//,
  'ungated MIT model source, no gated weights');
const files = [...model.matchAll(/\{"([^"]+)", "(\d+)",\s*"([a-f0-9]{64})"\}/g)]
  .map(m => ({path: m[1], bytes: Number(m[2]), sha256: m[3]}));
assert.deepEqual(files, [
  {path: 'tokenizer.json', bytes: 3562272, sha256: '3f04e34bea22f9144d1a19151154095bc9ce0430bf421304f5797e716288a906'},
  {path: 'onnx/embed_tokens_q4.onnx', bytes: 3197, sha256: 'c506a66346fdd64cd43c15bb1ce3815a21839017a6bc37a76578e7d1fc44ab3a'},
  {path: 'onnx/embed_tokens_q4.onnx_data', bytes: 27964788, sha256: '0e872b16aa420b3113767e1520535b3959063584bc3499a2a4bcf2d5359b193f'},
  {path: 'onnx/language_model_q4.onnx', bytes: 108402, sha256: '1949cc7ffbd240f6d2aada650655e628bbdc49adb786c8c7a6fcceffa463f059'},
  {path: 'onnx/language_model_q4.onnx_data', bytes: 83330000, sha256: '22cb15777c54596b4676a84036ddf20cf0d1bdb3ad66b2527b4817ec011851f7'},
  {path: 'onnx/speech_encoder_q4.onnx', bytes: 1105930, sha256: '6baedcdbab54c07bcad345a343b8dceecfeb5893c955096ceb7e2024513ea283'},
  {path: 'onnx/speech_encoder_q4.onnx_data', bytes: 130857924, sha256: '15f4e52b0bd202275c5d70e922b8f9eeb9fec3ce1f7a3410144e68c45b6a2900'},
  {path: 'onnx/conditional_decoder_q4.onnx', bytes: 2179022, sha256: 'dccb7a6cea3472dc7f7d070eeb70ade18e6327fb4ec61a3d62cf211bfed90ea2'},
  {path: 'onnx/conditional_decoder_q4.onnx_data', bytes: 246397384, sha256: 'b5c5317e0b79a1a19dd3d5e2b2091ea06b15716716ab801a54eaeb906c6971ec'},
], 'the nine pinned model files, nothing else is fetched');
assert.equal(files.reduce((sum, f) => sum + f.bytes, 0), 495508919, 'about 496 MB total');
// Download rules: resume with Range, verify before install, delete on mismatch.
assert.match(model, /setRequestProperty\("Range", "bytes=" \+ have \+ "-"\)/, 'resumable download');
assert.match(model, /HTTP_PARTIAL/, 'resume only on a partial-content answer');
assert.match(model, /if \(!sha256\(part\)\.equals\(entry\[2\]\)\) \{\s*part\.delete\(\);/,
  'checksum mismatch deletes the file, never installs it');
assert.match(model, /have > size/, 'oversized download refused');
assert.match(model, /boolean installed\(\)/, 'installed means every pinned file at pinned size');

// --- Synthesis pipeline constants match the proofed recipe ---
const engine = read('ChatterboxEngine.java');
for (const [pattern, label] of [
  [/START = 6561/, 'start token'],
  [/STOP = 6562/, 'stop token'],
  [/SILENCE = 4299/, 'silence token'],
  [/REPETITION_PENALTY = 1\.2f/, 'repetition penalty 1.2'],
  [/speech_encoder_q4\.onnx/, 'speech encoder graph'],
  [/embed_tokens_q4\.onnx/, 'embed graph'],
  [/language_model_q4\.onnx/, 'language model graph'],
  [/conditional_decoder_q4\.onnx/, 'conditional decoder graph'],
  [/"audio_values"/, 'encoder input'],
  [/"past_key_values\." \+ layer/, 'KV cache wiring'],
  [/"speech_tokens"/, 'decoder tokens'],
  [/"speaker_embeddings"/, 'speaker embeddings'],
  [/"speaker_features"/, 'speaker features'],
  [/decodeTo24kMono/, 'sample decoded and resampled to 24 kHz mono'],
  [/MediaCodec\.createDecoderByType/, 'device codec decodes the shipped MP3 sample'],
  [/conditions\.put\(voice, condition\)/, 'per-voice conditioning cached'],
  [/cancelled\.cancelled\(\)/, 'cancellation checked between steps'],
]) assert.match(engine, pattern, label);

// --- Tokenizer: added tokens pinned, end-of-text appended twice ---
const tokenizer = read('ChatterboxTokenizer.java');
for (const added of ['<|endoftext|>', '[angry]', '[laugh]', '[clear throat]', '[advertisement]'])
  assert(tokenizer.includes('"' + added + '"'), 'added token ' + added);
assert.match(tokenizer, /ids\.add\(END_OF_TEXT\);\s*ids\.add\(END_OF_TEXT\);/,
  'two end-of-text ids appended, as the reference tokenizer does');

// --- Android routing: pack voices listed/routed when the model is installed ---
const personal = read('PersonalVoices.java');
assert.match(personal, /pocketInstalled\(\)\|\|chatterbox\.installed\(\)/,
  'pack voices listed when either engine is installed, even with no private pack');
assert.match(personal, /"chatterbox"\.equals\(packEngine\(message\.optString\("engine"\)\)\)\)\{pcm=chatterboxReady\(current\)\.synthesize\(voice,packSampleFile\(voice\),text/,
  'pack narration synthesises from the shipped sample through Chatterbox when that engine is chosen');
assert.match(personal, /chatterbox\.verify\(\)/, 'full checksum pass before first use');
assert.match(personal, /"downloadChatterbox"/, 'download action');
assert.match(personal, /"cancelChatterboxDownload"/, 'cancel action');
assert.match(personal, /downloadWorker/, 'download never blocks the narration worker');
assert.match(personal, /put\("chatterbox",model\)/, 'status reports the model state');

// --- Reader + bridge UI: honest warning, progress, cancel, long deadlines ---
const bridge = fs.readFileSync(path.join(app, 'vendor/android-neural.js'), 'utf8');
assert.match(bridge, /Download real pack voices \(496 MB\)/, 'download button names the size');
assert.match(bridge, /about 496 MB, once/, 'warning names the one-time size');
assert.match(bridge, /Nothing is uploaded/, 'warning says nothing is uploaded');
assert.match(bridge, /pauses between passages/, 'warning is honest about preparation pauses');
assert.match(bridge, /labelled device-voice fallback/, 'warning names the fallback until installed');
assert.match(bridge, /window\.confirm\(warning\)/, 'download only after the warning is confirmed');
assert.match(bridge, /tap to cancel/, 'progress button cancels');
assert.match(bridge, /chatterboxProgress\(done, total\)/, 'progress pushed from native, not polled');
assert.doesNotMatch(bridge, /setInterval/, 'no polling loop');
assert.match(bridge, /CALL_TIMEOUT_MS = 300000/, 'synthesis calls allow on-phone preparation time');
const reader = fs.readFileSync(path.join(app, 'reader.js'), 'utf8');
assert.match(reader, /neuralPackVoice\(\)\?240000:60000/,
  'reader deadline allows first-use verify/load and on-phone synthesis for pack voices');

// --- Build: pinned ONNX Runtime AAR, arm64 libs stored in the APK ---
const build = fs.readFileSync(path.join(root, 'work/build-apps.py'), 'utf8');
assert.match(build, /ORT_ANDROID_VERSION = '1\.32\.0'/, 'pinned ORT version');
assert.match(build, /8e8dbb412ed4939675a157702f0c1e3621b436a645af7f7244536ac20bfad628/,
  'pinned ORT AAR hash');
assert.match(build, /lib\/arm64-v8a\/\{lib\.name\}/, 'arm64 ORT libraries packaged');
const ci = fs.readFileSync(path.join(root, '.github/workflows/ci.yml'), 'utf8');
assert.match(ci, /onnxruntime-android-1\.32\.0\.aar/, 'CI compiles Android Java against ORT');
assert.match(ci, /ChatterboxTokenizerCheck/, 'CI runs the tokenizer id check');

// --- Tokenizer ids on a desktop JVM when available (CI always runs this) ---
const tokenizerJson = process.env.THINGSBOOK_TOKENIZER_JSON;
const javac = spawnSync('javac', ['-version']);
if (tokenizerJson && fs.existsSync(tokenizerJson) && javac.status === 0) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'tb-chatterbox-'));
  try {
    const compile = spawnSync('javac', ['-encoding', 'UTF-8', '--release', '8', '-d', tmp,
      path.join(javaDir, 'ChatterboxTokenizer.java'),
      path.join(root, 'work/tests/ChatterboxTokenizerCheck.java')], {encoding: 'utf8'});
    assert.equal(compile.status, 0, compile.stderr);
    const run = spawnSync('java', ['-cp', tmp,
      'com.thingsbook.library.ChatterboxTokenizerCheck', tokenizerJson], {encoding: 'utf8'});
    assert.equal(run.status, 0, run.stderr + run.stdout);
    assert.match(run.stdout, /PASS Chatterbox tokenizer/);
  } finally {
    fs.rmSync(tmp, {recursive: true, force: true});
  }
} else {
  console.log('SKIP tokenizer JVM check locally (CI runs it): set THINGSBOOK_TOKENIZER_JSON ' +
    'to the pinned tokenizer.json with a JDK installed to run it here.');
}

console.log('PASS Chatterbox pack voices: pinned 496 MB manifest, resume+verify download, ' +
  'proofed synthesis constants, honest warning, labelled fallback, pinned ORT build');
