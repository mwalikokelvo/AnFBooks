'use strict';
// Free read-aloud pipeline, round 1: Piper voice engine (reader side).
//
// The scheduler's engine interface, backed by the desktop bridge. The
// bridge method (window.ThingsBookDesktop.piperSynthesize) is added by the
// wiring step, after the read-aloud fix lands; until then this engine
// reports itself unavailable and every call fails with a plain message
// explaining what is missing — never silence, never a hang.
//
// ElevenLabs voices are never part of this engine. If a paid voice path is
// ever added, it is a separate engine that only activates with the user's
// own API key; this file stays free-only.
const ThingsReadAloudPiper = (() => {
  const DEFAULT_VOICE_ID = 'en_US-lessac-medium';
  const NOT_CONNECTED = 'The free Piper voice is not connected yet. Install Piper and reopen the reader.';
  // The desktop engine reports a missing voice file two ways: 'The free
  // voice file is missing' when the file was there at lookup and is gone at
  // synthesis, and the install instructions when no model file was found
  // at all (work/thingsbook-desktop/piper-engine.cjs). Either means the
  // voice cannot read — never any other failure, which must surface as-is.
  const MISSING_VOICE_FILE = 'The free voice file is missing';
  const MISSING_VOICE_INSTALL = 'The free Piper voice is not installed yet';

  function createPiperEngine(options) {
    const bridge = (options && options.bridge) || (typeof window !== 'undefined' ? window.ThingsBookDesktop : null);
    const voiceId = (options && options.voiceId) || DEFAULT_VOICE_ID;
    return Object.freeze({
      id: 'piper:' + voiceId,
      displayName: 'Piper — free offline voice (' + voiceId + ')',
      isAvailable() {
        return !!(bridge && typeof bridge.piperSynthesize === 'function');
      },
      async synthesize(text) {
        if (typeof text !== 'string' || !text.trim()) throw new Error('There is no text to read aloud.');
        if (text.length > 4000) throw new Error('This passage is too long to read in one go.');
        if (!bridge || typeof bridge.piperSynthesize !== 'function') throw new Error(NOT_CONNECTED);
        const audio = await bridge.piperSynthesize(text, voiceId);
        if (!audio || !audio.length) throw new Error('The free voice produced no audio for this passage. Try again.');
        return audio;
      },
    });
  }

  // A character voice (round 4): the same bridge call as the narrator
  // engine, with the character's model id. When that model's files are not
  // installed, the failure is not swallowed and not retried as the same
  // voice: the thrown error carries fallbackVoiceId (the narrator voice),
  // so the scheduler can read the passage with the narrator instead and
  // cache it under the narrator voice. Any other failure surfaces as-is.
  function createCharacterEngine(options) {
    const bridge = (options && options.bridge) || (typeof window !== 'undefined' ? window.ThingsBookDesktop : null);
    const voiceId = (options && options.voiceId) || DEFAULT_VOICE_ID;
    const fallbackVoiceId = options && options.fallbackVoiceId;
    return Object.freeze({
      id: 'piper:' + voiceId,
      displayName: 'Piper — free offline voice (' + voiceId + ')',
      isAvailable() {
        return !!(bridge && typeof bridge.piperSynthesize === 'function');
      },
      async synthesize(text) {
        if (typeof text !== 'string' || !text.trim()) throw new Error('There is no text to read aloud.');
        if (text.length > 4000) throw new Error('This passage is too long to read in one go.');
        if (!bridge || typeof bridge.piperSynthesize !== 'function') throw new Error(NOT_CONNECTED);
        let audio;
        try {
          audio = await bridge.piperSynthesize(text, voiceId);
        } catch (error) {
          const message = error && error.message ? error.message : '';
          if (fallbackVoiceId && (message.startsWith(MISSING_VOICE_FILE) || message.startsWith(MISSING_VOICE_INSTALL))) {
            const fallback = new Error(message);
            fallback.fallbackVoiceId = fallbackVoiceId;
            throw fallback;
          }
          throw error;
        }
        if (!audio || !audio.length) throw new Error('The free voice produced no audio for this passage. Try again.');
        return audio;
      },
    });
  }

  return Object.freeze({createPiperEngine, createCharacterEngine, DEFAULT_VOICE_ID, NOT_CONNECTED, MISSING_VOICE_FILE, MISSING_VOICE_INSTALL});
})();
if (typeof module !== 'undefined') module.exports = ThingsReadAloudPiper;
