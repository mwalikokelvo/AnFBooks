'use strict';
// Free read-aloud pipeline, round 1: durable reading position.
//
// Wraps ListeningCore (vendor/listening.js), which already checkpoints and
// resumes narration by (location, paragraph, chunk, character) with a text
// fingerprint. This module adds the store around it: where the checkpoint
// lives, and the promise that saving never throws and loading a stale or
// corrupt checkpoint returns "start from the beginning" instead of crashing
// the reader.
//
// The store is injected and synchronous — {get(), set(checkpoint|null)} —
// because the reader already saves asynchronously: in the app the store
// writes into session.progress.listening and the reader's scheduleSave()
// flow persists it with the book. set() must not call scheduleSave()
// itself: scheduleSave runs progress(), which calls captureListening(),
// which would save again — unbounded recursion. Tests use a plain object
// store. The reader calls save() on every chunk boundary, on pause, and
// when the book closes; that is what makes the position survive a crash
// or a restart.
//
// A checkpoint is only trusted when its fingerprint still matches the
// passage text: if the text changed (a new edition, a re-recognised page),
// the position is invalid and narration restarts at the top — never in the
// middle of the wrong sentence.
const ThingsReadAloudPosition = (() => {
  function core(listeningCore) {
    const found = listeningCore || (typeof window !== 'undefined' && window.ListeningCore);
    if (!found || typeof found.checkpoint !== 'function' || typeof found.resume !== 'function') {
      throw new Error('The reading position needs the listening checkpoint (ListeningCore).');
    }
    return found;
  }

  function validStore(store) {
    if (!store || typeof store.get !== 'function' || typeof store.set !== 'function') {
      throw new Error('The reading position needs a store with get and set.');
    }
    return store;
  }

  function createPositionStore(store, listeningCore) {
    const backend = validStore(store);
    const listening = core(listeningCore);
    // ListeningCore works on plain strings; this pipeline's chunks are the
    // objects groupSentences returns ({index, text, charOffset, ...}), so
    // normalize once here — passing objects through made resume return a
    // NaN character offset and remap throw.
    const texts = chunks => (Array.isArray(chunks) ? chunks : []).map(c => typeof c === 'string' ? c : (c && c.text) || '');
    return Object.freeze({
      // Save the position after a chunk finished, on pause, and on close.
      // position is {location, paragraph}; text is the passage text.
      // Saving never throws: a store that fails to write reports null.
      save(position, text) {
        if (!position || typeof text !== 'string') return null;
        const saved = listening.checkpoint({
          location: position.location || 0,
          paragraph: position.paragraph || 0,
          chunk: position.chunk || 0,
          character: position.character || 0,
        }, text);
        if (saved) {
          try { backend.set(saved); } catch { return null; }
        }
        return saved;
      },
      // Load the saved position for this passage, or {chunk: 0, character: 0,
      // valid: false} when there is none, it is stale, or it is corrupt.
      // Never throws: a bad checkpoint is a restart, not a crash.
      load(position, text, chunks) {
        try {
          const saved = backend.get();
          const at = {location: (position && position.location) || 0, paragraph: (position && position.paragraph) || 0};
          const resumed = listening.resume(saved, at, text, texts(chunks));
          return resumed && typeof resumed.chunk === 'number' ? resumed : {chunk: 0, character: 0, valid: false};
        } catch {
          return {chunk: 0, character: 0, valid: false};
        }
      },
      // Remap a saved position when the chunking changed (for example the
      // reader switched chunk sizes). Returns the remapped checkpoint.
      remap(saved, position, text, oldChunks, newChunks) {
        if (typeof listening.rechunk !== 'function') return saved;
        const at = {location: (position && position.location) || 0, paragraph: (position && position.paragraph) || 0};
        return listening.rechunk(saved, at, text, texts(oldChunks), texts(newChunks));
      },
      clear() {
        backend.set(null);
      },
    });
  }

  return Object.freeze({createPositionStore});
})();
if (typeof module !== 'undefined') module.exports = ThingsReadAloudPosition;
