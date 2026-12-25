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

const mem = new Map();
const store = { getItem: k => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, v) };
let r = S.enqueue(store, { packet: made.packet, label: 'Café Stories', state: 'waiting' });
assert.equal(r.duplicate, false); assert.equal(r.queue.length, 1);
r = S.enqueue(store, { packet: made.packet, label: 'Café Stories', state: 'waiting' });
assert.equal(r.duplicate, true, 'queue dedupes identical waiting packet');
assert.equal(S.markSent(store, made.packet)[0].state, 'sent');
assert.equal(S.removeFromQueue(store, made.packet).length, 0);
assert.deepEqual([...S.loadQueue({ getItem: () => 'not json', setItem() {} })], [], 'corrupt queue reads empty');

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
const snap = app.split('\n').find(l => l.includes('percent:b.progress'));
assert.ok(snap && !/highlights|notes|file/.test(snap), 'snapshot exposes only packet fields');
console.log('offline-share: all assertions passed');
