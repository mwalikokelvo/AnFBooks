'use strict';
// Auto-update popup: semver, skip/snooze, silent failures, checksum gate.
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const U = require('../../outputs/ThingsBook/vendor/update-check.js');

const asset = (name, size = 100) => ({ name, size,
  browser_download_url: `https://github.com/mwalikokelvo/AnFBooks/releases/download/v1.20.0/${name}` });
const release = (tag, extra = {}) => ({ tag_name: tag, published_at: '2026-12-29T00:00:00Z',
  body: '## Notes\nFaster **shelves** and <b>safer</b> backups.', assets: [
    asset('AnF-Books-1.20.0-SHA256SUMS.txt', 400), asset('AnF-Books-Android-1.20.0.apk', 41000000),
    asset('AnF-Books-Independent-1.20.0.exe', 90000000), asset('AnF-Books-Linux-1.20.0.tar.gz', 80000000)],
  ...extra });
const now = Date.parse('2026-12-29T12:00:00Z');

// Semver incl. prerelease precedence.
assert.equal(U.compareSemver('1.20.0', '1.19.0'), 1);
assert.equal(U.compareSemver('1.19.0', '1.19.0'), 0);
assert.equal(U.compareSemver('1.18.9', '1.19.0'), -1);
assert.equal(U.compareSemver('v1.20.0-beta.1', '1.20.0-beta.2'), -1);
assert.equal(U.compareSemver('1.20.0-beta.2', '1.20.0'), -1);
assert.equal(U.compareSemver('1.20.0', '1.20.0-rc.1'), 1);
assert.equal(U.compareSemver('banana', '1.19.0'), null);

// Newer pops with the right asset per platform; equal/older/draft/prerelease don't.
const newer = U.decide({ current: '1.19.0', release: release('v1.20.0'), now, platform: 'android' });
assert.equal(newer.show, true); assert.equal(newer.version, '1.20.0');
assert.equal(newer.asset.name, 'AnF-Books-Android-1.20.0.apk');
assert.equal(newer.sums.name, 'AnF-Books-1.20.0-SHA256SUMS.txt');
assert.ok(!newer.notes.includes('<') && !newer.notes.includes('#'));
assert.equal(U.decide({ current: '1.19.0', release: release('v1.20.0'), now, platform: 'windows' }).asset.name,
  'AnF-Books-Independent-1.20.0.exe');
assert.equal(U.decide({ current: '1.19.0', release: release('v1.20.0'), now, platform: 'linux' }).asset.name,
  'AnF-Books-Linux-1.20.0.tar.gz');
assert.equal(U.decide({ current: '1.20.0', release: release('v1.20.0'), now }).show, false);
assert.equal(U.decide({ current: '1.21.0', release: release('v1.20.0'), now }).show, false);
assert.equal(U.decide({ current: '1.19.0', release: release('v1.20.0', { prerelease: true }), now }).show, false);
assert.equal(U.decide({ current: '1.19.0', release: release('v1.20.0', { draft: true }), now }).show, false);
// A current prerelease still sees the final release as newer.
assert.equal(U.decide({ current: '1.20.0-beta.1', release: release('v1.20.0'), now }).show, true);

// Skip hides that version only; a still newer release pops again.
assert.equal(U.decide({ current: '1.19.0', release: release('v1.20.0'), now,
  prefs: { skipped: '1.20.0' } }).show, false);
assert.equal(U.decide({ current: '1.19.0', release: release('v1.21.0'), now,
  prefs: { skipped: '1.20.0' } }).show, true);
// Snooze hides for 24h, then pops; snoozing one version never hides a newer one.
assert.equal(U.decide({ current: '1.19.0', release: release('v1.20.0'), now,
  prefs: { snoozeVersion: '1.20.0', snoozeUntil: now + U.SNOOZE_MS } }).show, false);
assert.equal(U.decide({ current: '1.19.0', release: release('v1.20.0'), now: now + U.SNOOZE_MS + 1,
  prefs: { snoozeVersion: '1.20.0', snoozeUntil: now + U.SNOOZE_MS } }).show, true);
assert.equal(U.decide({ current: '1.19.0', release: release('v1.21.0'), now,
  prefs: { snoozeVersion: '1.20.0', snoozeUntil: now + U.SNOOZE_MS } }).show, true);

// Malformed releases and foreign download URLs never pop an installable asset.
for (const bad of [null, {}, { tag_name: 'soon' }, { tag_name: 7 }, 'x'])
  assert.equal(U.decide({ current: '1.19.0', release: bad, now }).show, false);
const foreign = release('v1.20.0');
foreign.assets = foreign.assets.map(a => ({ ...a, browser_download_url: 'https://evil.example/' + a.name }));
const foreignDecision = U.decide({ current: '1.19.0', release: foreign, now, platform: 'android' });
assert.equal(foreignDecision.asset, null); assert.equal(foreignDecision.sums, null);
assert.ok(U.truncateNotes('x'.repeat(5000)).length <= 600);

// Offline / rate-limited / malformed JSON: silent, never throws.
(async () => {
  const base = { current: '1.19.0', now, platform: 'android' };
  assert.equal((await U.check({ ...base, fetchFn: async () => { throw new Error('offline'); } })).show, false);
  assert.equal((await U.check({ ...base, fetchFn: async () => ({ ok: false, status: 403 }) })).show, false);
  assert.equal((await U.check({ ...base, fetchFn: async () => ({ ok: true,
    json: async () => { throw new Error('not json'); } }) })).show, false);
  let asked = '';
  const ok = await U.check({ ...base, fetchFn: async url => { asked = url;
    return { ok: true, json: async () => release('v1.20.0') }; } });
  assert.equal(ok.show, true);
  assert.equal(asked, 'https://api.github.com/repos/mwalikokelvo/AnFBooks/releases/latest');

  // Checksum gate: matching sums pass with truthful progress; mismatch blocks.
  const payload = new TextEncoder().encode('fake-apk-bytes');
  const good = crypto.createHash('sha256').update(payload).digest('hex');
  const sumsText = `${'0'.repeat(64)}  AnF-Books-Linux-1.20.0.tar.gz\n${good}  AnF-Books-Android-1.20.0.apk\n`;
  const fetchFor = sums => async url => url.endsWith('SHA256SUMS.txt')
    ? { ok: true, text: async () => sums }
    : { ok: true, headers: { get: () => String(payload.length) },
        body: new ReadableStream({ start(c) { c.enqueue(payload.subarray(0, 5));
          c.enqueue(payload.subarray(5)); c.close(); } }) };
  const progress = [];
  const done = await U.downloadAndVerify({ fetchFn: fetchFor(sumsText), asset: newer.asset,
    sums: newer.sums, onProgress: (got, total) => progress.push([got, total]) });
  assert.equal(done.sha256, good); assert.deepEqual([...done.bytes], [...payload]);
  assert.deepEqual(progress.at(-1), [payload.length, payload.length]);
  await assert.rejects(U.downloadAndVerify({ fetchFn: fetchFor(sumsText.replace(good, 'f'.repeat(64))),
    asset: newer.asset, sums: newer.sums }), /checksum-mismatch/);
  await assert.rejects(U.downloadAndVerify({ fetchFn: fetchFor('nothing here'),
    asset: newer.asset, sums: newer.sums }), /no-sums-entry/);
  await assert.rejects(U.downloadAndVerify({ fetchFn: fetchFor(sumsText),
    asset: newer.asset, sums: null }), /no-sums/);
  console.log('update-check ok');
})().catch(error => { console.error(error); process.exit(1); });
