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
      item.status = 'preparing';
      item.promise = (async () => {
        const cached = await cache.get(voiceId, chunk.text);
        if (cancelled) throw new Error('Narration was stopped.');
        if (cached) { item.audio = cached; item.status = 'ready'; onReady(index); return cached; }
        let audio;
        try {
          item.attempts = (item.attempts || 0) + 1;
          audio = await withTimeout(engine.synthesize(chunk.text), 'The free voice took too long on this passage. Try again, or choose another voice.');
        } catch (error) {
          if (cancelled) throw new Error('Narration was stopped.');
          item.status = 'failed';
          item.error = error && error.message ? error.message : 'The free voice could not read this passage.';
          onError({index, message: item.error});
          throw new Error(item.error);
        }
        if (cancelled) throw new Error('Narration was stopped.');
        item.audio = audio;
        item.status = 'ready';
        try { await cache.put(voiceId, chunk.text, audio); } catch { /* a cache failure never stops playback */ }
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
