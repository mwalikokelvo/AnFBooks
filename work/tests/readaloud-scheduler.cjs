'use strict';
// Free read-aloud pipeline, round 1: synthesise-ahead scheduler.
const assert = require('assert/strict');
const path = require('path');
const Scheduler = require(path.join(__dirname, '../../outputs/ThingsBook/vendor/readaloud-scheduler.js'));
const Cache = require(path.join(__dirname, '../../outputs/ThingsBook/vendor/readaloud-cache.js'));

function wav(bytes = 20) {
  const out = Buffer.alloc(44 + bytes);
  out.write('RIFF'); out.writeUInt32LE(36 + bytes, 4); out.write('WAVEfmt ', 8);
  out.writeUInt32LE(16, 16); out.writeUInt16LE(1, 20); out.writeUInt16LE(1, 22);
  out.writeUInt32LE(22050, 24); out.writeUInt32LE(44100, 28); out.writeUInt16LE(2, 32); out.writeUInt16LE(16, 34);
  out.write('data', 36); out.writeUInt32LE(bytes, 40);
  return out;
}

function memoryStore() {
  const data = new Map();
  return {
    async get(key) { return data.has(key) ? data.get(key) : null; },
    async put(key, bytes) { data.set(key, Buffer.from(bytes)); },
    async delete(key) { data.delete(key); },
    async keys() { return [...data.entries()].map(([key, bytes]) => ({key, bytes: bytes.length, mtimeMs: 0})); },
  };
}

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
const chunks = [
  {index: 0, text: 'First sentence.'},
  {index: 1, text: 'Second sentence.'},
  {index: 2, text: 'Third sentence.'},
  {index: 3, text: 'Fourth sentence.'},
];

(async () => {
  // A chunk plays from the engine, then from the cache — the engine is not
  // called twice for the same words.
  let calls = [];
  const engine = {
    id: 'test-voice',
    async synthesize(text) { calls.push(text); return wav(); },
  };
  const cache = Cache.createCache(memoryStore());
  const scheduler = Scheduler.createScheduler({engine, cache, lookahead: 2});
  scheduler.setChunks(chunks);
  const first = await scheduler.get(0);
  assert.ok(first.equals(wav()), 'first chunk audio plays');
  assert.deepEqual(calls, ['First sentence.'], 'only the first chunk was synthesised on demand');
  await sleep(50);
  assert.ok(calls.includes('Second sentence.') && calls.includes('Third sentence.'), 'the next two chunks were prepared ahead');
  assert.equal(scheduler.status(1), 'ready');
  assert.equal(scheduler.status(2), 'ready');
  const again = await scheduler.get(0);
  assert.ok(again.equals(wav()));
  assert.equal(calls.filter(t => t === 'First sentence.').length, 1, 'a replayed chunk comes from the cache, not the engine');

  // A voice that never answers is cut off by the timeout: the chunk fails
  // visibly, and the chunks after it still play.
  const errors = [];
  const hanging = {
    id: 'hanging-voice',
    synthesize() { return new Promise(() => {}); }, // never resolves
  };
  const scheduler2 = Scheduler.createScheduler({engine: hanging, cache: Cache.createCache(memoryStore()), synthesizeTimeoutMs: 150, onError: e => errors.push(e)});
  scheduler2.setChunks(chunks);
  await assert.rejects(() => scheduler2.get(0), /took too long/);
  assert.equal(errors.length, 1, 'the timeout reached onError once');
  assert.equal(errors[0].index, 0);
  assert.match(errors[0].message, /took too long/);
  assert.equal(scheduler2.status(0), 'failed');

  // A voice that rejects is reported, not swallowed, and never hangs the queue.
  const failing = {
    id: 'failing-voice',
    async synthesize() { throw new Error('The voice model is missing.'); },
  };
  const errors2 = [];
  const scheduler3 = Scheduler.createScheduler({engine: failing, cache: Cache.createCache(memoryStore()), onError: e => errors2.push(e)});
  scheduler3.setChunks(chunks);
  await assert.rejects(() => scheduler3.get(1), /voice model is missing/);
  assert.equal(errors2.length, 1);
  assert.equal(errors2[0].index, 1);

  // Cancelling stops background preparation; the scheduler works again after.
  let slowCalls = 0;
  const slow = {
    id: 'slow-voice',
    async synthesize() { slowCalls++; await sleep(200); return wav(); },
  };
  const scheduler4 = Scheduler.createScheduler({engine: slow, cache: Cache.createCache(memoryStore())});
  scheduler4.setChunks(chunks);
  scheduler4.prepare(0);
  scheduler4.cancel();
  await sleep(300);
  assert.equal(slowCalls, 0, 'cancelled preparation never reached the engine');
  scheduler4.setChunks(chunks);
  const afterCancel = await scheduler4.get(0);
  assert.ok(afterCancel.equals(wav()), 'the scheduler works again after cancel');

  // No chunks is a plain error, not a hang.
  const scheduler5 = Scheduler.createScheduler({engine, cache: Cache.createCache(memoryStore())});
  scheduler5.setChunks([]);
  await assert.rejects(() => scheduler5.get(0), /no passage chunk 0/);

  // On-demand get() shares the queue with lookahead preparation: only one
  // chunk is ever synthesised at a time.
  let concurrent = 0, maxConcurrent = 0;
  const tracked = {
    id: 'tracked-voice',
    async synthesize() { concurrent++; maxConcurrent = Math.max(maxConcurrent, concurrent); await sleep(50); concurrent--; return wav(); },
  };
  const scheduler6 = Scheduler.createScheduler({engine: tracked, cache: Cache.createCache(memoryStore())});
  scheduler6.setChunks(chunks);
  scheduler6.prepare(0);
  await scheduler6.get(3);
  assert.equal(maxConcurrent, 1, 'a direct get never overlaps lookahead synthesis');

  // A failed chunk is retried once on demand — two attempts in total — and
  // after that the stored failure is reported without calling the voice again.
  let failCalls = 0;
  const failing2 = {
    id: 'failing-voice-2',
    async synthesize() { failCalls++; throw new Error('The voice model is missing.'); },
  };
  const errors3 = [];
  const scheduler7 = Scheduler.createScheduler({engine: failing2, cache: Cache.createCache(memoryStore()), onError: e => errors3.push(e)});
  scheduler7.setChunks(chunks);
  await assert.rejects(() => scheduler7.get(0), /voice model is missing/);
  await assert.rejects(() => scheduler7.get(0), /voice model is missing/);
  await assert.rejects(() => scheduler7.get(0), /voice model is missing/);
  assert.equal(failCalls, 2, 'the third get reports the stored failure without calling the voice');
  assert.equal(errors3.length, 2, 'onError fires once per attempt, not per get');

  // Character voices (round 4): a chunk carrying its own voice id is
  // synthesised by that voice's engine and cached under that voice — the
  // same words in two voices are two cache entries, never one overwriting
  // the other — and a chunk with no voice keeps the default engine.
  const voiceCalls = [];
  const narratorEngine = {id: 'piper:en_US-lessac-medium', async synthesize(text) { voiceCalls.push(['narrator', text]); return wav(11); }};
  const amyEngine = {id: 'piper:en_US-amy-medium', async synthesize(text) { voiceCalls.push(['amy', text]); return wav(22); }};
  const engines = {'piper:en_US-lessac-medium': narratorEngine, 'piper:en_US-amy-medium': amyEngine};
  const store8 = memoryStore();
  const cache8 = Cache.createCache(store8);
  const scheduler8 = Scheduler.createScheduler({engine: narratorEngine, cache: cache8, engineFor: voiceId => engines[voiceId], lookahead: 0});
  const voiced = [
    {index: 0, text: 'The garden was quiet.', voiceId: 'piper:en_US-lessac-medium'},
    {index: 1, text: '"It is a fine morning,"', voiceId: 'piper:en_US-amy-medium'},
    {index: 2, text: 'The garden was quiet.', voiceId: 'piper:en_US-amy-medium'},
    {index: 3, text: 'No voice on this chunk.'},
  ];
  scheduler8.setChunks(voiced, narratorEngine.id);
  const firstVoiced = await scheduler8.get(1);
  assert.equal(firstVoiced.length, 44 + 22, 'the dialogue chunk plays in the character voice');
  assert.deepEqual(voiceCalls, [['amy', '"It is a fine morning,"']], 'only the character engine was called');
  await scheduler8.get(0);
  await scheduler8.get(2);
  // Lookahead prepares the next chunks while the current one plays, so the
  // call order is not the chunk order — the set is what matters.
  assert.deepEqual([...voiceCalls].sort(), [['amy', '"It is a fine morning,"'], ['amy', 'The garden was quiet.'], ['narrator', 'The garden was quiet.']].sort(), 'the same words in two voices are synthesised twice, once per voice');
  assert.equal((await store8.keys()).length, 3, 'each voice keeps its own cache entry');
  await scheduler8.get(3);
  assert.deepEqual(voiceCalls[3], ['narrator', 'No voice on this chunk.'], 'a chunk with no voice uses the default engine');
  // A second scheduler over the same store replays every voice from the
  // cache without calling any engine.
  const scheduler8b = Scheduler.createScheduler({engine: narratorEngine, cache: Cache.createCache(store8), engineFor: voiceId => engines[voiceId], lookahead: 0});
  scheduler8b.setChunks(voiced, narratorEngine.id);
  voiceCalls.length = 0;
  await scheduler8b.get(1);
  await scheduler8b.get(2);
  assert.equal(voiceCalls.length, 0, 'both voices replay from the cache');

  // A chunk naming a voice with no engineFor is a plain error, never read
  // in the wrong voice.
  const scheduler9 = Scheduler.createScheduler({engine: narratorEngine, cache: Cache.createCache(memoryStore()), lookahead: 0});
  scheduler9.setChunks(voiced, narratorEngine.id);
  await assert.rejects(() => scheduler9.get(1), /needs a voice engine for piper:en_US-amy-medium/);

  // A voice whose model file is not installed names its fallback: the chunk
  // is read with the fallback voice, cached under the fallback voice, and
  // the reader is told through onVoiceFallback (once per chunk that falls
  // back — the reader dedupes the notice per voice).
  const fallbacks = [];
  const missingEngine = {
    id: 'piper:en_US-amy-medium',
    async synthesize() { const error = new Error('The free voice file is missing. Install it first.'); error.fallbackVoiceId = 'piper:en_US-lessac-medium'; throw error; },
  };
  const narratorCalls = [];
  const countingNarrator = {id: 'piper:en_US-lessac-medium', async synthesize(text) { narratorCalls.push(text); return wav(11); }};
  const engines2 = {'piper:en_US-lessac-medium': countingNarrator, 'piper:en_US-amy-medium': missingEngine};
  const store10 = memoryStore();
  const cache10 = Cache.createCache(store10);
  const scheduler10 = Scheduler.createScheduler({engine: countingNarrator, cache: cache10, engineFor: voiceId => engines2[voiceId], onVoiceFallback: e => fallbacks.push(e), lookahead: 0});
  scheduler10.setChunks(voiced, countingNarrator.id);
  const fallbackAudio = await scheduler10.get(1);
  assert.equal(fallbackAudio.length, 44 + 11, 'the missing character voice falls back to the narrator voice');
  assert.deepEqual(fallbacks[0], {index: 1, voiceId: 'piper:en_US-amy-medium', fallbackVoiceId: 'piper:en_US-lessac-medium'}, 'the fallback is reported, with both voices');
  assert.equal((await store10.keys()).length, 1, 'one cache entry so far: the fallback audio, under the narrator voice');
  assert.ok((await store10.keys())[0].key.startsWith('piper:en_US-lessac-medium:'), 'the cache key names the voice that was actually heard');
  // Lookahead prepares the next chunk the same way, so the whole passage
  // ends up cached under the narrator voice, never under the missing one.
  await sleep(50);
  assert.equal((await store10.keys()).length, 2, 'the next chunk fell back too, and was cached under the narrator voice');
  assert.ok((await store10.keys()).every(e => e.key.startsWith('piper:en_US-lessac-medium:')), 'no cache entry ever names the missing voice');
  // A new scheduler over the same store replays the fallback from the cache
  // without synthesising again — the missing voice is still reported (it
  // genuinely fell back), but no engine is called.
  const scheduler10b = Scheduler.createScheduler({engine: countingNarrator, cache: Cache.createCache(store10), engineFor: voiceId => engines2[voiceId], onVoiceFallback: e => fallbacks.push(e), lookahead: 0});
  scheduler10b.setChunks(voiced, countingNarrator.id);
  narratorCalls.length = 0;
  const replayed = await scheduler10b.get(1);
  assert.equal(replayed.length, 44 + 11, 'the fallback replays from the cache');
  assert.equal(narratorCalls.length, 0, 'the narrator engine was not called again');
  // When the fallback voice fails too, the chunk fails with the fallback's
  // message, not the first voice's.
  const brokenFallback = {id: 'piper:en_US-lessac-medium', async synthesize() { throw new Error('The free voice could not start.'); }};
  const errors4 = [];
  const scheduler11 = Scheduler.createScheduler({engine: brokenFallback, cache: Cache.createCache(memoryStore()), engineFor: voiceId => (voiceId === 'piper:en_US-lessac-medium' ? brokenFallback : missingEngine), onError: e => errors4.push(e), lookahead: 0});
  scheduler11.setChunks([{index: 0, text: '"Hello."', voiceId: 'piper:en_US-amy-medium'}], brokenFallback.id);
  await assert.rejects(() => scheduler11.get(0), /could not start/);

  console.log('PASS: read-aloud scheduler plays ahead from the cache, times out a hung voice, reports failures, and cancels cleanly.');
})().catch(error => { console.error(error); process.exit(1); });
