'use strict';
// Free read-aloud pipeline, round 1: Piper voice engine (node side).
// A fake Piper (a small script) covers failure modes deterministically;
// the real binary is exercised too when PIPER_TEST_DIR points at a folder
// holding the piper program and the en_US-lessac-medium voice.
const assert = require('assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {createPiperEngine, synthesizeWithPiper, findPiper, findVoiceModel, INSTALL_HELP, DEFAULT_VOICE_ID} = require(path.join(__dirname, '../thingsbook-desktop/piper-engine.cjs'));

function wav(bytes = 20) {
  const out = Buffer.alloc(44 + bytes);
  out.write('RIFF'); out.writeUInt32LE(36 + bytes, 4); out.write('WAVEfmt ', 8);
  out.writeUInt32LE(16, 16); out.writeUInt16LE(1, 20); out.writeUInt16LE(1, 22);
  out.writeUInt32LE(22050, 24); out.writeUInt32LE(44100, 28); out.writeUInt16LE(2, 32); out.writeUInt16LE(16, 34);
  out.write('data', 36); out.writeUInt32LE(bytes, 40);
  return out;
}

// A stand-in for the Piper program: reads stdin, then behaves by mode.
const FAKE_PIPER = `#!/usr/bin/env node
'use strict';
const mode = process.env.FAKE_PIPER_MODE || 'ok';
let input = '';
process.stdin.setEncoding('utf8');
process.stdin.on('data', c => { input += c; });
process.stdin.on('end', () => {
  if (mode === 'hang') { setInterval(() => {}, 1000); return; } // never answers, stays alive: the timeout must cut it off
  if (mode === 'fail') { process.stderr.write("Model file doesn't exist\\n"); process.exit(1); }
  if (mode === 'garbage') { process.stdout.write('this is not audio'); process.exit(0); }
  const header = Buffer.alloc(44);
  header.write('RIFF'); header.writeUInt32LE(36 + 20, 4); header.write('WAVEfmt ', 8);
  header.writeUInt32LE(16, 16); header.writeUInt16LE(1, 20); header.writeUInt16LE(1, 22);
  header.writeUInt32LE(22050, 24); header.writeUInt32LE(44100, 28); header.writeUInt16LE(2, 32); header.writeUInt16LE(16, 34);
  header.write('data', 36); header.writeUInt32LE(20, 40);
  process.stdout.write(Buffer.concat([header, Buffer.alloc(20)]));
  process.exit(0);
});
`;

(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'readaloud-piper-'));
  const fakePath = path.join(dir, process.platform === 'win32' ? 'piper.exe' : 'piper');
  fs.writeFileSync(fakePath, FAKE_PIPER, {mode: 0o755});
  const modelPath = path.join(dir, DEFAULT_VOICE_ID + '.onnx');
  fs.writeFileSync(modelPath, 'fake model bytes');
  fs.writeFileSync(modelPath + '.json', '{}');

  // Finding the program and the voice.
  assert.equal(findPiper([dir]), fakePath);
  assert.equal(findPiper([path.join(dir, 'missing')]), null);
  assert.deepEqual(findVoiceModel(dir, DEFAULT_VOICE_ID), {model: modelPath, settings: modelPath + '.json'});
  assert.equal(findVoiceModel(dir, 'no-such-voice'), null);
  assert.equal(findVoiceModel(dir, '../escape'), null, 'a voice id cannot escape the folder');

  // Spawning the stand-in only works where a script can be executed
  // directly (Linux/macOS). On Windows the same code path is exercised
  // against the real piper.exe when it is installed (live check below),
  // and the validation checks after this block run everywhere.
  if (process.platform === 'win32') {
    console.log('NOTE: fake-Piper spawn checks run on Linux/macOS only; on Windows use the real piper.exe (see the live check below).');
  } else {
    // The happy path returns real WAV bytes.
    process.env.FAKE_PIPER_MODE = 'ok';
    const audio = await synthesizeWithPiper({piperPath: fakePath, modelPath, text: 'The garden was quiet.'});
    assert.ok(audio.equals(wav()), 'fake Piper audio comes back byte for byte');

    // A hung Piper is cut off by the timeout and reported plainly.
    process.env.FAKE_PIPER_MODE = 'hang';
    await assert.rejects(
      () => synthesizeWithPiper({piperPath: fakePath, modelPath, text: 'Hello.', timeoutMs: 200}),
      /took too long/);

    // A failing Piper and a garbage answer are plain errors, not crashes.
    process.env.FAKE_PIPER_MODE = 'fail';
    await assert.rejects(
      () => synthesizeWithPiper({piperPath: fakePath, modelPath, text: 'Hello.'}),
      /could not read this passage/);
    process.env.FAKE_PIPER_MODE = 'garbage';
    await assert.rejects(
      () => synthesizeWithPiper({piperPath: fakePath, modelPath, text: 'Hello.'}),
      /produced no audio/);

    // The engine interface speaks through the stand-in too.
    process.env.FAKE_PIPER_MODE = 'ok';
    const engine = createPiperEngine({piperPath: fakePath, modelPath, voiceId: DEFAULT_VOICE_ID});
    assert.ok((await engine.synthesize('Hello.')).equals(wav()));
  }

  // Missing pieces are install instructions, not a stack trace.
  await assert.rejects(
    () => synthesizeWithPiper({piperPath: null, modelPath, text: 'Hello.'}),
    error => error.message === INSTALL_HELP);
  await assert.rejects(
    () => synthesizeWithPiper({piperPath: fakePath, modelPath: path.join(dir, 'missing.onnx'), text: 'Hello.'}),
    /voice file is missing/);
  await assert.rejects(
    () => synthesizeWithPiper({piperPath: fakePath, modelPath, text: '   '}),
    /no text to read aloud/);
  await assert.rejects(
    () => synthesizeWithPiper({piperPath: fakePath, modelPath, text: 'x'.repeat(4001)}),
    /too long to read in one go/);

  // Called with no argument at all, both entry points answer with install
  // help instead of throwing a raw TypeError on destructuring.
  await assert.rejects(
    () => synthesizeWithPiper(),
    error => error.message === INSTALL_HELP);
  assert.equal(createPiperEngine().isAvailable(), false);
  await assert.rejects(() => createPiperEngine().synthesize('Hello.'), error => error.message === INSTALL_HELP);

  // The engine interface: availability follows the files on disk.
  const engine = createPiperEngine({piperPath: fakePath, modelPath, voiceId: DEFAULT_VOICE_ID});
  assert.equal(engine.id, 'piper:' + DEFAULT_VOICE_ID);
  assert.equal(engine.isAvailable(), true);
  assert.equal(createPiperEngine({piperPath: null, modelPath, voiceId: DEFAULT_VOICE_ID}).isAvailable(), false);

  // The real binary, when the test folder is provided: proof the adapter
  // drives actual Piper, not only the stand-in.
  const liveDir = process.env.PIPER_TEST_DIR;
  if (liveDir) {
    const livePiper = findPiper([path.join(liveDir, 'piper'), liveDir]);
    const liveModel = liveDir && findVoiceModel(liveDir, DEFAULT_VOICE_ID);
    if (livePiper && liveModel) {
      const live = await synthesizeWithPiper({piperPath: livePiper, modelPath: liveModel.model, text: 'The garden was quiet. A blackbird sang once.', timeoutMs: 60000});
      assert.ok(live.length > 44 && live.subarray(0, 4).toString() === 'RIFF' && live.subarray(8, 12).toString() === 'WAVE', 'real Piper returned a WAV');
      assert.ok(live.readUInt32LE(24) === 22050, 'real Piper voice is 22050 Hz');
      console.log('PASS: Piper engine drove the real binary and voice.');
    } else {
      console.log('NOTE: PIPER_TEST_DIR set but the binary or voice was not found there; live check skipped.');
    }
  } else {
    console.log('NOTE: set PIPER_TEST_DIR to a folder with piper + en_US-lessac-medium to run the live check.');
  }

  delete process.env.FAKE_PIPER_MODE;
  fs.rmSync(dir, {recursive: true, force: true});
  console.log('PASS: Piper engine finds, runs, times out, and reports failures with plain messages.');
})().catch(error => { console.error(error); process.exit(1); });
