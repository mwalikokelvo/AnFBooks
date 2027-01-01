'use strict';
/* Offline share packet: round-trip, checksum catches mangling,
   chunks reassemble out of order with missing parts named, queue
   dedupes / marks sent / removes, receipt-only import, lazy load,
   blanked on lock, no network path. Synthetic data only. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.join(__dirname, '..', '..');
const sandbox = { console, btoa, atob };
vm.createContext(sandbox);
vm.runInNewContext(fs.readFileSync(path.join(root, 'outputs/ThingsBook/vendor/offline-share.js'), 'utf8'), sandbox);
const S = sandbox.ThingsOfflineShare;
assert.ok(S && S.encodePacket, 'module exposes encodePacket');

const made = S.encodePacket({ title: 'Café Stories — ñandú', author: 'A. Writer', percent: 42.6, note: 'Chapter 4 got me.', made: '2026-12-24' });
assert.ok(made.packet.startsWith('ANFB1.'), 'packet prefix');
const back = S.decodePacket(made.packet);
assert.equal(back.body.title, 'Café Stories — ñandú', 'unicode title round-trips');
assert.equal(back.body.percent, 43);
assert.match(back.receipt, /Packet [0-9a-f]{6}/);
assert.ok(S.encodePacket({ title: '  ' }).error, 'empty title refused');
assert.equal(S.encodePacket({ title: 'T', note: 'x'.repeat(500) }).body.note.length, 280, 'note capped');
assert.match(S.decodePacket('hello').error, /not an AnF Books share packet/);
const mangled = made.packet.slice(0, -2) + (made.packet.endsWith('00') ? '11' : '00');
assert.match(S.decodePacket(mangled).error, /Checksum mismatch/, 'mangled copy caught');

const chunks = S.chunkPacket(made.packet);
assert.ok(chunks.length >= 2 && chunks.every((c, i) => c.startsWith('ANFB1/' + (i + 1) + '/' + chunks.length + ':')));
const shuffled = [...chunks].reverse().join('\n') + '\n' + chunks[0]; // out of order + duplicate
assert.equal(S.reassemble(shuffled).body.title, 'Café Stories — ñandú', 'chunks reassemble any order');
const missing = S.reassemble(chunks.slice(1).join('\n'));
assert.match(missing.error, /Missing chunk 1 of/, 'missing part named exactly');
assert.deepEqual([...missing.missing], [1]);
assert.equal(S.reassemble(made.packet).body.percent, 43, 'whole packet also accepted');

/* Sealed-queue bridge fake: stands in for the vault bridge (app.js
   seals with the library key); the module must persist ONLY through
   load/save here, never plaintext storage. */
function fakeBridge() {
  let sealed = null;
  return { raw: () => sealed,
    async load() { return sealed ? JSON.parse(sealed) : []; },
    async save(q) { sealed = JSON.stringify(q); } };
}
async function queueTests() {
  const store = fakeBridge();
  let r = await S.enqueue(store, { packet: made.packet, label: 'Café Stories', state: 'waiting' });
  assert.equal(r.duplicate, false); assert.equal(r.queue.length, 1);
  r = await S.enqueue(store, { packet: made.packet, label: 'Café Stories', state: 'waiting' });
  assert.equal(r.duplicate, true, 'queue dedupes identical waiting packet');
  assert.equal((await S.markSent(store, made.packet))[0].state, 'sent');
  assert.equal((await S.removeFromQueue(store, made.packet)).length, 0);
  assert.deepEqual([...await S.loadQueue({ async load() { return 'not a queue'; }, async save() {} })], [], 'corrupt sealed queue reads empty');
  await assert.rejects(() => S.loadQueue(null), /sealed with your library key/, 'no bridge, no queue access');
  await assert.rejects(() => S.enqueue(null, { packet: made.packet }), /sealed/, 'no bridge, no enqueue');
  // Persistence failure propagates; success is never faked.
  const failing = { async load() { return []; }, async save() { throw new Error('QuotaExceededError'); } };
  await assert.rejects(() => S.enqueue(failing, { packet: made.packet, label: 'X' }), /Quota/, 'save failure rejects');
  await assert.rejects(() => S.markSent(failing, made.packet), /Quota/, 'mark-sent failure rejects');
  await assert.rejects(() => S.removeFromQueue(failing, made.packet), /Quota/, 'remove failure rejects');
  // Legacy plaintext queue migrates into the sealed bridge, then is removed.
  const legacyMem = new Map([[S.QUEUE_KEY, JSON.stringify([{ packet: made.packet, label: 'Café Stories', state: 'waiting', day: '2026-12-24' }])]]);
  const legacy = { getItem: k => legacyMem.get(k) ?? null, removeItem: k => legacyMem.delete(k) };
  const migrated = await S.migrateLegacyQueue(store, legacy);
  assert.equal(migrated.migrated, 1);
  assert.equal(legacyMem.has(S.QUEUE_KEY), false, 'plaintext copy removed after sealed save');
  assert.equal((await S.loadQueue(store))[0].label, 'Café Stories', 'migrated entry readable via bridge');
  // Concurrent enqueues serialize: neither acknowledged change is lost.
  const other = S.encodePacket({ title: 'Second Synthetic', made: '2026-12-24' }).packet;
  await Promise.all([S.enqueue(store, { packet: other, label: 'Second', state: 'waiting' }),
    S.enqueue(store, { packet: S.encodePacket({ title: 'Third Synthetic', made: '2026-12-24' }).packet, label: 'Third', state: 'waiting' })]);
  assert.equal((await S.loadQueue(store)).length, 3, 'concurrent enqueues both persist');
  // Owner fence: bridge rejects a stale owner token.
  const fenced = { owner: () => 'current', async load(o) { if (o !== 'current') throw new Error('Library changed.'); return []; },
    async save(q, o) { if (o !== 'current') throw new Error('Library changed.'); } };
  await assert.rejects(() => S.enqueue({ load: () => fenced.load('stale'), save: q => fenced.save(q, 'stale') },
    { packet: made.packet }), /Library changed/, 'stale owner cannot write queue');
  // Failed migration leaves the legacy copy untouched.
  const legacy2Mem = new Map([[S.QUEUE_KEY, JSON.stringify([{ packet: made.packet, label: 'Y', state: 'waiting' }])]]);
  const legacy2 = { getItem: k => legacy2Mem.get(k) ?? null, removeItem: k => legacy2Mem.delete(k) };
  await assert.rejects(() => S.migrateLegacyQueue(failing, legacy2), /Quota/);
  assert.equal(legacy2Mem.has(S.QUEUE_KEY), true, 'legacy kept when sealed save fails');
}

const src = fs.readFileSync(path.join(root, 'outputs/ThingsBook/vendor/offline-share.js'), 'utf8');
assert.doesNotMatch(src, /fetch\(|XMLHttpRequest|WebSocket|sendBeacon/, 'no network/send path');
assert.match(src, /adds no book and changes no progress/, 'receipt-only import stated');
assert.match(src, /never contains the book/, 'packet scope stated');
const index = fs.readFileSync(path.join(root, 'outputs/ThingsBook/index.html'), 'utf8');
assert.match(index, /id="offline-share"/);
assert.doesNotMatch(index, /offline-share\.js/, 'loads lazily, not eagerly');
const app = fs.readFileSync(path.join(root, 'outputs/ThingsBook/app.js'), 'utf8');
assert.match(app, /vendor\/offline-share\.js/);
assert.match(app, /ThingsOfflineShare\?\.reset/, 'panel blanks on lock');
assert.match(app, /ThingsShareSource/);
assert.match(app, /ThingsVault\.sealJSON\(q,k\)/, 'queue sealed with library key'); assert.match(app, /shareQueueSealed:s/, 'sealed queue in vault settings');
assert.match(src, /migrateLegacyQueue/, 'legacy plaintext queue migrated then removed');
assert.doesNotMatch(src, /setItem\(QUEUE_KEY/, 'queue never written to plaintext storage');
assert.match(src, /validated = \{ body: r\.body/, 'confirm captures the validated packet');
assert.match(src, /incoming\.oninput/, 'editing after check invalidates the preview');
assert.match(src, /Open packet/, 'saved queue entries can be reopened/copied');
assert.match(src, /could NOT be queued/, 'persistence failure reported, not faked');
assert.match(src, /Move into sealed queue/, 'migration is explicit user choice, never automatic');
assert.match(src, /Sealed queue could not be verified; plain copy kept/, 'verified readback before plain copy removal');
assert.match(app, /ThingsOfflineShare\?\.reset\?\.\(\);cancelImport/, 'panel invalidated at lock initiation');
assert.match(app, /if\(key!==k\)throw/, 'lock/library change during sealing rejects');
assert.ok((app.match(/settingsWrite/g)||[]).length>=4, 'queue, shelves and settings share one serialized vault writer');
const backup = fs.readFileSync(path.join(root, 'outputs/ThingsBook/vendor/backup.js'), 'utf8');
assert.match(backup, /SEALED = \['recovery', 'syllabusPlanSealed', 'shareQueueSealed', 'writingCourseSealed', 'linkAudioSealed', 'linkJobsSealed', 'studyPlanSealed', 'accountSyncStateSealed', 'accountSyncDeletedSealed', 'orbitScopesSealed', 'readingSources', 'plainSettingsSealed', 'aiReadingPathSealed', 'onboardingSealed'\]/, 'backup pack/unpack/size preserve sealed queue');
const snap = app.split('\n').find(l => l.includes('percent:b.progress'));
assert.ok(snap && !/highlights|notes|file/.test(snap), 'snapshot exposes only packet fields');
queueTests().then(() => console.log('offline-share: all assertions passed'))
  .catch(e => { console.error(e); process.exit(1); });
