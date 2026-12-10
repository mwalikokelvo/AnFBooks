'use strict';
// Free read-aloud pipeline, round 1: synthesise-ahead scheduler.
//
// The reader plays one chunk while the next ones are already being
// generated: playback never waits on synthesis after the first chunk, and
// generated audio lands in the cache, so turning back a page replays from
// disk instead of generating again. This is the whole performance trick
// ElevenReader uses, rebuilt here for a free offline engine.
//
// The scheduler is engine-agnostic. An engine is {id, displayName,
// synthesize(text) -> Promise<Uint8Array>, isAvailable()}. The Piper engine
// (work/thingsbook-desktop/piper-engine.cjs, via the desktop bridge) is the
// default; the reader's existing voices can be wrapped the same way later.
//
// A chunk may carry its own voiceId (character voices, round 4): the cache
// is then keyed by that voice, and the engine comes from engineFor, a
// function from voice id to engine — without it, a chunk naming another
// voice is a plain error, never silently read in the wrong voice. An engine
// may throw an error carrying fallbackVoiceId (a character voice whose model
// file is not installed): the chunk is then synthesised with the fallback
// voice and cached under the fallback voice, so the cache never holds one
// voice's audio under another voice's key, and the onVoiceFallback callback
// lets the reader say so once.
//
// Synthesis runs one chunk at a time, in order: Piper is CPU-bound, so
// parallel synthesis would thrash and slow the chunk that is playing. A
// chunk that fails is reported through onError with a plain message and
// never blocks the chunks after it; a chunk that never answers is cut off
// by the timeout and reported the same way. A failed chunk is retried once
// on demand — two attempts in total — and after that the stored failure is
// reported without calling the voice again, so a broken voice is not
// hammered. Nothing here hangs, and nothing fails silently: every failure
// reaches onError and rejects the matching get().
const ThingsReadAloudScheduler = (() => {
  const DEFAULT_LOOKAHEAD = 2; // chunks prepared ahead, like the reader today
  const DEFAULT_TIMEOUT_MS = 30000; // a hung voice becomes an error, not a stall

  function createScheduler(options) {
    const engine = options && options.engine;
    const cache = options && options.cache;
    if (!engine || typeof engine.synthesize !== 'function' || typeof engine.id !== 'string') {
      throw new Error('The narration scheduler needs a voice engine with an id and synthesize.');
    }
    if (!cache || typeof cache.get !== 'function' || typeof cache.put !== 'function') {
      throw new Error('The narration scheduler needs an audio cache.');
    }
    const lookahead = Math.max(0, (options && Number(options.lookahead)) ?? DEFAULT_LOOKAHEAD);
    const timeoutMs = Math.max(1000, (options && Number(options.synthesizeTimeoutMs)) || DEFAULT_TIMEOUT_MS);
    const onError = (options && options.onError) || (() => {});
    const onReady = (options && options.onReady) || (() => {});
    const engineFor = (options && typeof options.engineFor === 'function') ? options.engineFor : null;
    const onVoiceFallback = (options && typeof options.onVoiceFallback === 'function') ? options.onVoiceFallback : null;
    let chunks = [];
    let voiceId = engine.id;
    let cancelled = false;
    let queue = Promise.resolve();
    const state = new Map(); // index -> {status, audio, error, promise}

    function slot(index) {
      if (!state.has(index)) state.set(index, {status: 'idle', audio: null, error: null, promise: null, attempts: 0});
      return state.get(index);
    }

    function withTimeout(promise, message) {
      let timer;
      const timeout = new Promise((_, reject) => { timer = setTimeout(() => reject(new Error(message)), timeoutMs); });
      return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
    }

    async function synthesizeOne(index) {
      const item = slot(index);
      if (item.status === 'ready' || item.status === 'preparing') return item.promise;
      const chunk = chunks[index];
      if (!chunk) return Promise.reject(new Error('There is no passage chunk ' + index + ' to read.'));
      const chunkVoiceId = (chunk && typeof chunk.voiceId === 'string' && chunk.voiceId) || voiceId;
      const chunkEngine = (engineFor && engineFor(chunkVoiceId)) || engine;
      if (chunkVoiceId !== voiceId && !engineFor) return Promise.reject(new Error('The narration scheduler needs a voice engine for ' + chunkVoiceId + '.'));
      item.status = 'preparing';
      item.promise = (async () => {
        let effectiveVoiceId = chunkVoiceId;
        let effectiveEngine = chunkEngine;
        const cached = await cache.get(effectiveVoiceId, chunk.text);
        if (cancelled) throw new Error('Narration was stopped.');
        if (cached) { item.audio = cached; item.status = 'ready'; onReady(index); return cached; }
        let audio;
        try {
          item.attempts = (item.attempts || 0) + 1;
          audio = await withTimeout(effectiveEngine.synthesize(chunk.text), 'The free voice took too long on this passage. Try again, or choose another voice.');
        } catch (error) {
          // A voice whose model file is not installed names its fallback:
          // try that voice instead, cached under the fallback voice, and
          // tell the reader once — the passage still reads, and the cache
          // stays honest about whose audio it holds.
          const fallbackVoiceId = error && typeof error.fallbackVoiceId === 'string' ? error.fallbackVoiceId : null;
          if (fallbackVoiceId && fallbackVoiceId !== effectiveVoiceId) {
            try { if (onVoiceFallback) onVoiceFallback({index, voiceId: effectiveVoiceId, fallbackVoiceId}); } catch { /* a reporting failure never stops playback */ }
            const fallbackEngine = (engineFor && engineFor(fallbackVoiceId)) || engine;
            const fallbackCached = await cache.get(fallbackVoiceId, chunk.text);
            if (cancelled) throw new Error('Narration was stopped.');
            if (fallbackCached) { item.audio = fallbackCached; item.status = 'ready'; onReady(index); return fallbackCached; }
            try {
              item.attempts = (item.attempts || 0) + 1;
              audio = await withTimeout(fallbackEngine.synthesize(chunk.text), 'The free voice took too long on this passage. Try again, or choose another voice.');
              effectiveVoiceId = fallbackVoiceId;
            } catch (fallbackError) {
              if (cancelled) throw new Error('Narration was stopped.');
              item.status = 'failed';
              item.error = fallbackError && fallbackError.message ? fallbackError.message : 'The free voice could not read this passage.';
              onError({index, message: item.error});
              throw new Error(item.error);
            }
          } else {
            if (cancelled) throw new Error('Narration was stopped.');
            item.status = 'failed';
            item.error = error && error.message ? error.message : 'The free voice could not read this passage.';
            onError({index, message: item.error});
            throw new Error(item.error);
          }
        }
        if (cancelled) throw new Error('Narration was stopped.');
        item.audio = audio;
        item.status = 'ready';
        try { await cache.put(effectiveVoiceId, chunk.text, audio); } catch { /* a cache failure never stops playback */ }
        onReady(index);
        return audio;
      })();
      // Keep the rejection attached so an un-awaited background failure is
      // never an unhandled rejection; get() re-throws it on demand.
      item.promise.catch(() => {});
      return item.promise;
    }

    function prepare(index) {
      if (cancelled) return;
      for (let i = index; i <= index + lookahead && i < chunks.length; i++) {
        const item = slot(i);
        if (item.status === 'idle') {
          queue = queue.then(() => { if (!cancelled && slot(i).status === 'idle') return synthesizeOne(i).catch(() => {}); return null; });
        }
      }
    }

    return Object.freeze({
      setChunks(nextChunks, nextVoiceId) {
        chunks = Array.isArray(nextChunks) ? nextChunks : [];
        if (typeof nextVoiceId === 'string' && nextVoiceId) voiceId = nextVoiceId;
        cancelled = false;
        queue = Promise.resolve();
        state.clear();
      },
      prepare,
      async get(index) {
        const item = slot(index);
        if (item.status === 'ready') return item.audio;
        if (item.status === 'failed' && item.error) {
          // A failed chunk is tried once more on demand — two attempts in
          // total. After that the stored failure is reported without
          // calling the voice again, so a broken voice is not hammered.
          if ((item.attempts || 0) >= 2) throw new Error(item.error);
          item.status = 'idle';
          item.error = null;
          item.promise = null;
        }
        // On-demand synthesis goes through the same queue as lookahead
        // preparation, so only one chunk is ever synthesised at a time.
        // The chain itself never stays rejected: the caller sees the
        // failure through run while queue moves on.
        const run = queue.then(() => synthesizeOne(index));
        queue = run.catch(() => {});
        const audio = await run;
        prepare(index + 1);
        return audio;
      },
      status(index) {
        return slot(index).status;
      },
      cancel() {
        cancelled = true;
        queue = Promise.resolve();
        for (const item of state.values()) { if (item.status === 'preparing') item.status = 'idle'; item.promise = null; }
      },
    });
  }

  return Object.freeze({createScheduler, DEFAULT_LOOKAHEAD, DEFAULT_TIMEOUT_MS});
})();
if (typeof module !== 'undefined') module.exports = ThingsReadAloudScheduler;
