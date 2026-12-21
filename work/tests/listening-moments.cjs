// Fell-asleep moments: recorded locally every 30s of listening, resume lands
// in the moment's chunk, storage capped/pruned/deletable, nothing leaves the
// device (no network calls, not stored in the book record).
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.resolve(__dirname, '../..');
const Moments = require(path.join(root, 'outputs/ThingsBook/vendor/listening-moments.js'));

const memory = () => {
  const data = new Map();
  return { getItem: k => data.get(k) ?? null, setItem: (k, v) => data.set(k, String(v)), data };
};
const place = (over = {}) => ({ bookId: 'book-a', title: 'Synthetic', location: 2, paragraph: 5, chunk: 3, character: 40, snippet: 'The harbour bell rang twice.', ...over });
const T0 = 1_700_000_000_000;

// Recorded locally, spaced 30s, grouped into sessions.
{
  const storage = memory();
  const store = Moments.createStore(storage);
  assert.ok(store.record(place(), T0), 'first moment recorded');
  assert.equal(store.record(place({ chunk: 4 }), T0 + 10_000), null, 'inside 30s spacing: not recorded');
  assert.ok(store.record(place({ chunk: 4 }), T0 + 30_000), 'at 30s: recorded');
  const later = store.record(place({ chunk: 9 }), T0 + 30_000 + Moments.SESSION_GAP_MS + 60_000);
  assert.ok(later.session > T0, 'a long silence starts a new session');
  const list = store.list('book-a', later.at);
  assert.equal(list.length, 3);
  assert.equal(list[0].session, list[1].session, 'first two share a session');
  assert.notEqual(list[1].session, list[2].session);
  assert.ok(storage.data.has(Moments.STORAGE_KEY), 'kept in local storage only');
  assert.equal(store.list('other-book', later.at).length, 0, 'moments are per book');
}

// Resume lands within the moment: the checkpoint the reader writes from a
// moment resolves, through ListeningCore, to the same chunk and character.
{
  const sandbox = { window: {} };
  vm.runInNewContext(fs.readFileSync(path.join(root, 'outputs/ThingsBook/vendor/listening.js'), 'utf8'), sandbox);
  const ListeningCore = sandbox.window.ListeningCore;
  const passage = 'One two three. Four five six. Seven eight nine ten eleven twelve.';
  const chunks = ['One two three. ', 'Four five six. ', 'Seven eight nine ten eleven twelve.'];
  const moment = place({ location: 2, paragraph: 5, chunk: 2, character: 6 });
  const checkpoint = ListeningCore.checkpoint(moment, passage);
  const resumed = ListeningCore.resume(checkpoint, { location: 2, paragraph: 5 }, passage, chunks);
  assert.deepEqual({ chunk: resumed.chunk, character: resumed.character, valid: resumed.valid },
    { chunk: 2, character: 6, valid: true }, 'resume lands in the moment chunk');
}

// Capped and pruned honestly: per-book cap, total cap, 30-day age, oldest first.
{
  const storage = memory();
  const store = Moments.createStore(storage);
  const total = Moments.PER_BOOK_CAP + 25;
  for (let i = 0; i < total; i++) store.record(place({ chunk: i }), T0 + i * Moments.INTERVAL_MS);
  const kept = store.list('book-a', T0 + total * Moments.INTERVAL_MS);
  assert.equal(kept.length, Moments.PER_BOOK_CAP, 'per-book cap holds');
  assert.equal(kept[0].chunk, 25, 'the oldest moments were pruned, newest kept');

  const many = [];
  for (let b = 0; b < 4; b++) for (let i = 0; i < Moments.PER_BOOK_CAP; i++)
    many.push(Moments.clean({ ...place({ bookId: 'book-' + b }), at: T0 + (b * Moments.PER_BOOK_CAP + i) * 1000 }));
  assert.equal(Moments.prune(many, T0 + many.length * 1000).length, Moments.TOTAL_CAP, 'total cap holds');

  const aged = Moments.prune([Moments.clean({ ...place(), at: T0 })], T0 + Moments.MAX_AGE_MS + 1);
  assert.equal(aged.length, 0, 'moments older than 30 days are removed');
}

// Deletable, and corrupt storage never breaks listening.
{
  const storage = memory();
  const store = Moments.createStore(storage);
  const a = store.record(place(), T0);
  store.record(place({ bookId: 'book-b' }), T0);
  store.remove(a.id, T0);
  assert.equal(store.list('book-a', T0).length, 0, 'one moment deleted');
  assert.equal(store.list('book-b', T0).length, 1, 'other book untouched');
  store.clear('book-b', T0);
  assert.equal(store.list(null, T0).length, 0, 'clear removes the book moments');
  storage.setItem(Moments.STORAGE_KEY, '{not json');
  assert.deepEqual(store.list('book-a', T0), [], 'corrupt storage reads as empty');
  storage.setItem(Moments.STORAGE_KEY, JSON.stringify([{ nope: true }, null, 'x']));
  assert.deepEqual(store.list('book-a', T0), [], 'hostile entries are dropped');
}

// Wiring: shipped in the app, event-driven (no polling), no network, and the
// reader resume path is the shared saved-place jump bookmarks already use.
{
  const html = fs.readFileSync(path.join(root, 'outputs/ThingsBook/index.html'), 'utf8');
  assert.ok(!html.includes('vendor/listening-moments.js'), 'moments script is not eager (performance budget)');
  assert.ok(html.includes('id="narrator-moments"'), 'Moments button ships in index.html');
  const reader = fs.readFileSync(path.join(root, 'outputs/ThingsBook/reader.js'), 'utf8');
  assert.ok(reader.includes("s.src='vendor/listening-moments.js'"), 'reader lazy-loads moments on first use');
  assert.ok(reader.includes('momentsNote();'), 'reader narration events record moments');
  assert.ok(reader.includes('resumeAt:async(item)=>{await jumpToSavedPlace(item);await playPause();}'),
    'resume reuses the saved-place jump, then plays');
  assert.ok(reader.includes('jump.onclick=()=>{jumpToSavedPlace(item);};'), 'bookmarks use the same jump');
  const source = fs.readFileSync(path.join(root, 'outputs/ThingsBook/vendor/listening-moments.js'), 'utf8');
  assert.ok(!/fetch\(|XMLHttpRequest|WebSocket|sendBeacon/.test(source), 'moments never leave the device');
  assert.ok(!source.includes('setInterval'), 'no polling loop');
  assert.ok(!source.includes('progress.listening'), 'moments are not stored in the book record');
  assert.ok(!source.includes('snippet'), 'no book text stored in plaintext localStorage');
  assert.ok(source.includes("currentBook()?.id !== moment.bookId"), 'stale panel never resumes another book');
  assert.ok(!/title:\s*book\.title/.test(source), 'no book title stored in plaintext localStorage');
}
console.log('PASS: listening moments recorded locally, resume in-chunk, capped/pruned/deletable');
