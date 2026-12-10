'use strict';
// Free read-aloud pipeline, round 3: offline downloads.
//
// A book's narration audio is generated once and cached (round 1); a
// download is the same work done ahead of time for the whole book, so the
// book plays offline with no synthesis at listen time. The job walks every
// location through the reader's own text provider, chunks each passage
// through the same pipeline live narration uses (clean + pronunciation +
// sentence chunking), and synthesises only the chunks the cache does not
// already have — never re-downloading what is cached.
//
// The job is sequential and cancellable, it never touches the screen, and it
// yields to live narration: starting to read aloud cancels it, and it will
// not start while narration is playing. A chunk that fails is counted and
// skipped, never aborting the book. The cache may prune its oldest entries
// when it fills up, so the reported counts are the ones the job actually
// saw, not a promise about what is still on disk.
const ThingsReadAloudDownload = (() => {
  function createDownload(options) {
    const engine = options && options.engine;
    const cache = options && options.cache;
    const scheduler = options && options.scheduler;
    const pipelineText = options && options.pipelineText;
    const splitSentences = options && options.splitSentences;
    const groupSentences = options && options.groupSentences;
    const offsetsFor = options && options.offsetsFor;
    const textAt = options && options.textAt;
    const count = options && options.count;
    const voiceId = options && options.voiceId;
    const onProgress = (options && options.onProgress) || (() => {});
    if (!engine || typeof engine.synthesize !== 'function' || typeof engine.id !== 'string') throw new Error('An offline download needs a voice engine with an id and synthesize.');
    if (!cache || typeof cache.get !== 'function' || typeof cache.has !== 'function' || typeof cache.put !== 'function') throw new Error('An offline download needs an audio cache.');
    if (!scheduler || typeof scheduler.setChunks !== 'function' || typeof scheduler.get !== 'function') throw new Error('An offline download needs a narration scheduler.');
    if (typeof pipelineText !== 'function' || typeof splitSentences !== 'function' || typeof groupSentences !== 'function' || typeof offsetsFor !== 'function') throw new Error('An offline download needs the narration pipeline (clean, split, chunk).');
    if (typeof textAt !== 'function' || !Number.isInteger(count) || count < 0) throw new Error('An offline download needs the book text, location by location.');
    if (typeof voiceId !== 'string' || !voiceId) throw new Error('An offline download needs a voice id to cache under.');
    let cancelled = false;
    let running = false;

    async function start() {
      if (running) throw new Error('An offline download is already running.');
      running = true;
      cancelled = false;
      const state = {totalChunks: 0, alreadyCached: 0, synthesized: 0, failed: 0, locations: 0, complete: false};
      try {
        for (let location = 0; location < count; location++) {
          if (cancelled) break;
          const rows = (await textAt(location)) || [];
          state.locations = location + 1;
          for (const row of rows) {
            if (cancelled) break;
            const pipeline = await pipelineText(row.text || '');
            const spoken = (pipeline && pipeline.spokenText) || '';
            if (!spoken.trim()) continue;
            // The reader's pipeline may hand back its own chunks (round 4:
            // one speaker per chunk, each with its voice id) — use them so
            // the download caches exactly what live narration will play. A
            // pipeline that only returns spoken text chunks the old way.
            const chunks = (pipeline && Array.isArray(pipeline.chunks) && pipeline.chunks.length)
              ? pipeline.chunks
              : (() => { const sentences = splitSentences(spoken); const offsets = offsetsFor(spoken, sentences); return groupSentences(sentences.map((text, i) => ({text, offset: offsets[i]}))); })();
            scheduler.setChunks(chunks, voiceId);
            for (let i = 0; i < chunks.length; i++) {
              if (cancelled) break;
              state.totalChunks++;
              if (await cache.has(chunks[i].voiceId || voiceId, chunks[i].text)) { state.alreadyCached++; continue; }
              // The scheduler retries a failed chunk once on demand; a
              // second failure is counted and the book carries on. A chunk
              // cancelled mid-synthesis is neither retried nor counted as
              // failed — the job was stopped, the chunk did not fail.
              try { await scheduler.get(i); state.synthesized++; }
              catch { if (cancelled) break; try { await scheduler.get(i); state.synthesized++; } catch { if (!cancelled) state.failed++; } }
            }
          }
          onProgress({...state, location, done: false});
        }
      } finally { running = false; }
      state.complete = !cancelled;
      onProgress({...state, done: true});
      return state;
    }

    function cancel() {
      cancelled = true;
      if (scheduler && typeof scheduler.cancel === 'function') scheduler.cancel();
    }

    return Object.freeze({start, cancel, isRunning: () => running});
  }

  return Object.freeze({createDownload});
})();
if (typeof module !== 'undefined') module.exports = ThingsReadAloudDownload;
