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

  console.log('PASS: read-aloud scheduler plays ahead from the cache, times out a hung voice, reports failures, and cancels cleanly.');
})().catch(error => { console.error(error); process.exit(1); });
