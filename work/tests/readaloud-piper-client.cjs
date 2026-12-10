'use strict';
// Free read-aloud pipeline, round 1: Piper voice engine (reader side).
// The desktop bridge method arrives with the wiring step; until then the
// client must say so plainly instead of failing silently.
const assert = require('assert/strict');
const path = require('path');
const Piper = require(path.join(__dirname, '../../outputs/ThingsBook/vendor/readaloud-piper.js'));

function wav(bytes = 20) {
  const out = Buffer.alloc(44 + bytes);
  out.write('RIFF'); out.writeUInt32LE(36 + bytes, 4); out.write('WAVEfmt ', 8);
  out.writeUInt32LE(16, 16); out.writeUInt16LE(1, 20); out.writeUInt16LE(1, 22);
  out.writeUInt32LE(22050, 24); out.writeUInt32LE(44100, 28); out.writeUInt16LE(2, 32); out.writeUInt16LE(16, 34);
  out.write('data', 36); out.writeUInt32LE(bytes, 40);
  return out;
}

(async () => {
  // No bridge at all: unavailable, and the failure names the missing piece.
  const absent = Piper.createPiperEngine({bridge: null});
  assert.equal(absent.id, 'piper:' + Piper.DEFAULT_VOICE_ID);
  assert.equal(absent.isAvailable(), false);
  await assert.rejects(() => absent.synthesize('Hello.'), error => error.message === Piper.NOT_CONNECTED);
  const noMethod = Piper.createPiperEngine({bridge: {}});
  assert.equal(noMethod.isAvailable(), false);
  await assert.rejects(() => noMethod.synthesize('Hello.'), /not connected yet/);

  // A bridge that answers: audio comes through, and the voice id is passed.
  let seen = null;
  const bridge = {
    async piperSynthesize(text, voiceId) { seen = {text, voiceId}; return wav(); },
  };
  const engine = Piper.createPiperEngine({bridge, voiceId: 'en_US-lessac-medium'});
  assert.equal(engine.isAvailable(), true);
  const audio = await engine.synthesize('The garden was quiet.');
  assert.ok(audio.equals(wav()));
  assert.deepEqual(seen, {text: 'The garden was quiet.', voiceId: 'en_US-lessac-medium'});

  // A bridge that fails: the failure surfaces, not swallowed.
  const failing = Piper.createPiperEngine({bridge: {async piperSynthesize() { throw new Error('The free voice could not start.'); }}});
  await assert.rejects(() => failing.synthesize('Hello.'), /could not start/);

  // A bridge that returns nothing is an error, not silence.
  const empty = Piper.createPiperEngine({bridge: {async piperSynthesize() { return new Uint8Array(0); }}});
  await assert.rejects(() => empty.synthesize('Hello.'), /produced no audio/);

  // Validation happens before the bridge is touched.
  let touched = false;
  const guarded = Piper.createPiperEngine({bridge: {async piperSynthesize() { touched = true; return wav(); }}});
  await assert.rejects(() => guarded.synthesize('   '), /no text to read aloud/);
  await assert.rejects(() => guarded.synthesize('x'.repeat(4001)), /too long to read in one go/);
  assert.equal(touched, false, 'invalid text never reaches the bridge');

  // A character voice (round 4): the model's id is passed to the bridge,
  // and a missing model file is reported as a fallback to the narrator
  // voice — not swallowed, and not retried as the same voice.
  const characterBridge = {
    async piperSynthesize(text, voiceId) { seen = {text, voiceId}; return wav(); },
  };
  const character = Piper.createCharacterEngine({bridge: characterBridge, voiceId: 'en_US-amy-medium', fallbackVoiceId: 'piper:en_US-lessac-medium'});
  assert.equal(character.id, 'piper:en_US-amy-medium');
  assert.equal(character.isAvailable(), true);
  await character.synthesize('It is a fine morning.');
  assert.deepEqual(seen, {text: 'It is a fine morning.', voiceId: 'en_US-amy-medium'}, 'the character model id reaches the bridge');
  const missingBridge = {
    async piperSynthesize() { throw new Error('The free voice file is missing. ' + 'Install it first.'); },
  };
  const missing = Piper.createCharacterEngine({bridge: missingBridge, voiceId: 'en_US-amy-medium', fallbackVoiceId: 'piper:en_US-lessac-medium'});
  await assert.rejects(() => missing.synthesize('Hello.'), error => error.fallbackVoiceId === 'piper:en_US-lessac-medium' && /free voice file is missing/.test(error.message));
  const missingInstallBridge = {
    async piperSynthesize() { throw new Error('The free Piper voice is not installed yet. Download Piper first.'); },
  };
  const missingInstall = Piper.createCharacterEngine({bridge: missingInstallBridge, voiceId: 'en_US-amy-medium', fallbackVoiceId: 'piper:en_US-lessac-medium'});
  await assert.rejects(() => missingInstall.synthesize('Hello.'), error => error.fallbackVoiceId === 'piper:en_US-lessac-medium', 'no model file at all also falls back');
  // Any other failure surfaces as-is, with no fallback attached.
  const brokenBridge = {
    async piperSynthesize() { throw new Error('The free voice could not start.'); },
  };
  const broken = Piper.createCharacterEngine({bridge: brokenBridge, voiceId: 'en_US-amy-medium', fallbackVoiceId: 'piper:en_US-lessac-medium'});
  await assert.rejects(() => broken.synthesize('Hello.'), error => error.fallbackVoiceId === undefined && /could not start/.test(error.message));

  console.log('PASS: Piper reader client uses the bridge when present and says plainly when it is not connected.');
})().catch(error => { console.error(error); process.exit(1); });
