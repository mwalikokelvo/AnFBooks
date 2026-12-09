'use strict';
// Free read-aloud pipeline, round 1: per-chunk audio cache + file store.
const assert = require('assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const vm = require('node:vm');
const Cache = require(path.join(__dirname, '../../outputs/ThingsBook/vendor/readaloud-cache.js'));
const {createFileStore} = require(path.join(__dirname, '../thingsbook-desktop/readaloud-file-store.cjs'));

// A minimal valid WAV: RIFF header + a few silent samples.
function wav(bytes = 100) {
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

(async () => {
  // Keys are stable per voice+text, and agree with ListeningCore's fingerprint.
  const keyA = Cache.keyFor('piper:en_US-lessac-medium', 'The garden was quiet.');
  const keyB = Cache.keyFor('piper:en_US-lessac-medium', 'The garden was quiet.');
  const keyC = Cache.keyFor('piper:en_US-lessac-medium', 'The garden was loud.');
  const keyD = Cache.keyFor('piper:en_GB-alan-medium', 'The garden was quiet.');
  assert.equal(keyA, keyB, 'same voice and text give the same key');
  assert.notEqual(keyA, keyC, 'different text gives a different key');
  assert.notEqual(keyA, keyD, 'a different voice gives a different key');
  const ctx = {window: {}};
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(__dirname, '../../outputs/ThingsBook/vendor/listening.js'), 'utf8'), ctx);
  assert.equal(keyA.slice('piper:en_US-lessac-medium:'.length), ctx.window.ListeningCore.fingerprint('The garden was quiet.'), 'cache key uses the listening fingerprint');
  assert.throws(() => Cache.keyFor('', 'text'), /voice id is required/);
  assert.throws(() => Cache.keyFor('voice', '   '), /Empty text/);

  // Round-trip, miss, and has().
  const cache = Cache.createCache(memoryStore());
  assert.equal(await cache.get('v', 'Hello world.'), null, 'a miss is null, not an error');
  await cache.put('v', 'Hello world.', wav());
  const back = await cache.get('v', 'Hello world.');
  assert.ok(Buffer.isBuffer(back) && back.equals(wav()), 'stored audio comes back byte for byte');
  assert.equal(await cache.has('v', 'Hello world.'), true);
  assert.equal(await cache.has('v', 'Other text.'), false);

  // Only WAV is kept; oversize is refused with a plain message.
  await assert.rejects(() => cache.put('v', 'Bad audio.', Buffer.from('not a wav file at all')), /not a sound file/);
  const small = Cache.createCache(memoryStore(), {maxEntryBytes: 50});
  await assert.rejects(() => small.put('v', 'Too big.', wav(100)), /too large to keep/);

  // A corrupt stored entry is a miss, not a crash — and it is removed.
  const store = memoryStore();
  const cache2 = Cache.createCache(store);
  await store.put(Cache.keyFor('v', 'Corrupt.'), Buffer.from('not audio at all'));
  assert.equal(await cache2.get('v', 'Corrupt.'), null, 'corrupt audio reads as a miss');
  assert.equal((await store.keys()).length, 0, 'the corrupt entry was deleted');

  // A corrupt entry deleted on read also leaves the byte count, or pruning
  // would over-count and evict good audio early.
  const store3 = memoryStore();
  await store3.put(Cache.keyFor('v', 'Corrupt chunk.'), Buffer.from('not audio at all'));
  const cache3 = Cache.createCache(store3);
  await cache3.put('v', 'Good chunk text.', wav(100)); // refresh counts the corrupt 16 bytes: 160 total
  assert.equal((await cache3.stats()).bytes, 160);
  assert.equal(await cache3.get('v', 'Corrupt chunk.'), null);
  assert.equal((await cache3.stats()).bytes, 144, 'the corrupt entry left the byte count');

  // has() is a read-only check: it does not refresh recency, so the oldest
  // entry is still the one pruned when the cache fills up.
  const tiny2 = Cache.createCache(memoryStore(), {maxBytes: 300});
  await tiny2.put('v', 'First chunk text.', wav(100));
  await tiny2.put('v', 'Second chunk text.', wav(100));
  assert.equal(await tiny2.has('v', 'First chunk text.'), true);
  await tiny2.put('v', 'Third chunk text.', wav(100)); // 432 > 300: oldest goes
  assert.equal(await tiny2.has('v', 'First chunk text.'), false, 'has() did not save the oldest entry from pruning');
  assert.equal(await tiny2.has('v', 'Second chunk text.'), true);

  // Pruning after a restart evicts by file time, not by key order: the
  // oldest file goes first even when it is not listed first.
  const restartStore = (() => {
    const data = new Map([
      ['v:1:newest', {bytes: wav(100), mtimeMs: 3000}],
      ['v:1:oldest', {bytes: wav(100), mtimeMs: 1000}],
      ['v:1:middle', {bytes: wav(100), mtimeMs: 2000}],
    ]);
    return {
      async get(key) { return data.has(key) ? data.get(key).bytes : null; },
      async put(key, bytes) { data.set(key, {bytes: Buffer.from(bytes), mtimeMs: Date.now()}); },
      async delete(key) { data.delete(key); },
      async keys() { return [...data.entries()].map(([key, e]) => ({key, bytes: e.bytes.length, mtimeMs: e.mtimeMs})); },
    };
  })();
  const restartCache = Cache.createCache(restartStore, {maxBytes: 500});
  await restartCache.put('v', 'Fresh chunk text.', wav(100)); // 576 > 500: one entry goes, the oldest by time
  assert.equal(await restartStore.get('v:1:oldest'), null, 'the oldest file was evicted first');
  assert.ok(await restartStore.get('v:1:middle'), 'the middle file survived');
  assert.ok(await restartStore.get('v:1:newest'), 'the newest file survived');

  // Pruning drops the least-recently-used entry when over budget.
  const tiny = Cache.createCache(memoryStore(), {maxBytes: 250});
  await tiny.put('v', 'First chunk text.', wav(100)); // 144 bytes
  await tiny.put('v', 'Second chunk text.', wav(100)); // 288 > 250: first goes
  assert.equal(await tiny.has('v', 'First chunk text.'), false, 'oldest entry pruned');
  assert.equal(await tiny.has('v', 'Second chunk text.'), true);
  const stats = await tiny.stats();
  assert.equal(stats.entries, 1);
  assert.ok(stats.bytes <= 250);

  // File store: round-trip, keys come back as the original keys, and a key
  // with path characters cannot escape the folder.
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'readaloud-cache-'));
  const files = createFileStore(dir);
  await files.put('piper:en_US-lessac-medium:19:abc123', wav(50));
  await files.put('weird/../voice:5:def456', wav(50));
  assert.ok((await files.get('piper:en_US-lessac-medium:19:abc123')).equals(wav(50)));
  assert.equal(await files.get('missing:1:000'), null);
  const listed = (await files.keys()).map(e => e.key).sort();
  assert.deepEqual(listed, ['piper:en_US-lessac-medium:19:abc123', 'weird/../voice:5:def456'], 'listed keys are the original keys');
  assert.ok(!fs.existsSync(path.join(dir, 'weird')), 'no file escaped the cache folder');
  await files.delete('piper:en_US-lessac-medium:19:abc123');
  assert.equal(await files.get('piper:en_US-lessac-medium:19:abc123'), null);
  fs.rmSync(dir, {recursive: true, force: true});

  console.log('PASS: read-aloud cache keys by voice+text, keeps only WAV, prunes oldest-first, and the file store round-trips safely.');
})().catch(error => { console.error(error); process.exit(1); });
