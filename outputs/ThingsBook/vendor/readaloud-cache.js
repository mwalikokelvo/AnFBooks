'use strict';
// Free read-aloud pipeline, round 1: per-chunk audio cache.
//
// Synthesised audio is cached by (voice + text), so a passage is generated
// once and replayed from disk after that: instant resume, offline listening,
// and no re-generation when the reader turns a page and comes back. The key
// is the voice id plus the text fingerprint — the same fingerprint
// ListeningCore uses for reading positions, so a chunk and its cached audio
// can never drift apart.
//
// The store is injected: any object with async get(key)/put(key, bytes)/
// delete(key)/keys(). The Electron main process provides a file store (see
// work/thingsbook-desktop/readaloud-file-store.cjs); tests use an in-memory
// store. The cache itself never touches the filesystem or the network.
//
// Rules: only WAV audio is stored (bytes must start with RIFF....WAVE);
// entries larger than maxEntryBytes are refused; the cache prunes
// least-recently-used entries when it passes maxBytes; a corrupt stored
// entry is deleted and reported as a miss, never thrown. Nothing here is
// silent: put() rejects with a plain message when audio is invalid.
const ThingsReadAloudCache = (() => {
  const DEFAULT_MAX_BYTES = 256 * 1024 * 1024; // ~1.5 hours of Piper WAV
  const DEFAULT_MAX_ENTRY_BYTES = 16 * 1024 * 1024; // matches the speech IPC cap

  // FNV-1a, the same fingerprint ListeningCore uses, so cache keys and
  // reading-position fingerprints agree on what "the same text" means.
  function fnv1a(text) {
    let hash = 2166136261;
    for (let i = 0; i < text.length; i++) hash = Math.imul(hash ^ text.charCodeAt(i), 16777619);
    return text.length + ':' + (hash >>> 0).toString(16);
  }

  function fingerprint(text) {
    const fn = (typeof window !== 'undefined' && window.ListeningCore && window.ListeningCore.fingerprint) || fnv1a;
    return fn(String(text ?? ''));
  }

  function keyFor(voiceId, text) {
    if (typeof voiceId !== 'string' || !voiceId) throw new Error('A voice id is required to cache narration audio.');
    if (typeof text !== 'string' || !text.trim()) throw new Error('Empty text cannot be cached as narration audio.');
    return voiceId + ':' + fingerprint(text);
  }

  function isWav(bytes) {
    return !!bytes && bytes.length >= 12 && bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46
      && bytes[8] === 0x57 && bytes[9] === 0x41 && bytes[10] === 0x56 && bytes[11] === 0x45;
  }

  function createCache(store, options) {
    if (!store || typeof store.get !== 'function' || typeof store.put !== 'function' || typeof store.delete !== 'function' || typeof store.keys !== 'function') {
      throw new Error('The narration audio cache needs a store with get, put, delete and keys.');
    }
    const maxBytes = (options && Number(options.maxBytes)) || DEFAULT_MAX_BYTES;
    const maxEntryBytes = (options && Number(options.maxEntryBytes)) || DEFAULT_MAX_ENTRY_BYTES;
    const order = new Map(); // key -> {when, bytes}; when is the last access, or the file time after a restart
    let bytes = 0;
    let known = false;

    async function refresh() {
      if (known) return;
      const entries = await store.keys();
      for (const entry of entries) {
        const key = typeof entry === 'string' ? entry : entry.key;
        const size = typeof entry === 'string' ? 0 : (entry.bytes || 0);
        const when = typeof entry === 'string' ? 0 : (entry.mtimeMs || 0);
        order.set(key, {when, bytes: size});
        bytes += size;
      }
      known = true;
    }

    async function prune() {
      await refresh();
      while (bytes > maxBytes && order.size) {
        // Evict the least recently used entry by its recorded time, not by
        // map order: after a restart the map order is the store's key order,
        // not recency, so the first key may be the newest entry.
        let oldest = null, oldestWhen = Infinity;
        for (const [key, recorded] of order) { if (recorded.when < oldestWhen) { oldestWhen = recorded.when; oldest = key; } }
        const recorded = order.get(oldest);
        await store.delete(oldest);
        order.delete(oldest);
        bytes = Math.max(0, bytes - (recorded ? recorded.bytes : 0));
      }
    }

    return Object.freeze({
      keyFor,
      async get(voiceId, text) {
        const key = keyFor(voiceId, text);
        const found = await store.get(key);
        if (!found) return null;
        if (!isWav(found)) {
          // A corrupt entry is deleted and reported as a miss; its recorded
          // size leaves the byte count too, or pruning would over-count.
          const recorded = order.get(key);
          await store.delete(key);
          order.delete(key);
          bytes = Math.max(0, bytes - (recorded ? recorded.bytes : 0));
          return null;
        }
        order.delete(key);
        order.set(key, {when: Date.now(), bytes: found.length});
        return found;
      },
      async put(voiceId, text, audio) {
        if (!audio || audio.length > maxEntryBytes) throw new Error('Narration audio was too large to keep. It will be generated again next time.');
        if (!isWav(audio)) throw new Error('The voice produced audio that is not a sound file. It was not kept.');
        const key = keyFor(voiceId, text);
        await refresh();
        const previous = await store.get(key);
        await store.put(key, audio);
        order.delete(key);
        order.set(key, {when: Date.now(), bytes: audio.length});
        bytes += audio.length - (previous ? previous.length : 0);
        await prune();
        return key;
      },
      // A read-only existence check: it must not refresh recency the way
      // get() does, and it leaves a corrupt entry for get() to clean up.
      async has(voiceId, text) {
        const key = keyFor(voiceId, text);
        const found = await store.get(key);
        return !!found && isWav(found);
      },
      async remove(voiceId, text) {
        const key = keyFor(voiceId, text);
        const recorded = order.get(key);
        await store.delete(key);
        order.delete(key);
        bytes = Math.max(0, bytes - (recorded ? recorded.bytes : 0));
      },
      async clear() {
        for (const key of [...order.keys()]) await store.delete(key);
        order.clear();
        bytes = 0;
      },
      async stats() {
        await refresh();
        return {entries: order.size, bytes, maxBytes};
      },
    });
  }

  return Object.freeze({keyFor, createCache, isWav, fingerprint, DEFAULT_MAX_BYTES, DEFAULT_MAX_ENTRY_BYTES});
})();
if (typeof module !== 'undefined') module.exports = ThingsReadAloudCache;
