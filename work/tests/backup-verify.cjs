'use strict';
const assert = require('node:assert');
const crypto = require('node:crypto');
const V = require('../../outputs/ThingsBook/vendor/backup-verify.js');
const enc = new TextEncoder();
const nodeSha = bytes => crypto.createHash('sha256').update(bytes).digest('hex');

(async () => {
  // SHA-256: known vectors, padding edges, incremental vs node, subtle vs pure
  assert.strictEqual(V.sha256Pure(new Uint8Array(0)),
    'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855');
  assert.strictEqual(V.sha256Pure(enc.encode('abc')),
    'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
  for (const size of [1, 55, 56, 57, 63, 64, 65, 119, 120, 128, 1000, 65537]) {
    const bytes = crypto.randomBytes(size);
    assert.strictEqual(V.sha256Pure(bytes), nodeSha(bytes), 'pure sha size ' + size);
    const inc = new V.Sha256();
    for (let off = 0; off < size; off += 7) inc.update(bytes.subarray(off, off + 7));
    assert.strictEqual(inc.hex(), nodeSha(bytes), 'incremental sha size ' + size);
    assert.strictEqual(await V.sha256Hex(bytes), nodeSha(bytes), 'sha256Hex size ' + size);
  }
  assert.throws(() => { const h = new V.Sha256(); h.hex(); h.update(new Uint8Array(1)); }, /already finished/);
  // hashBlob slices a large-ish blob without holding it whole
  const big = crypto.randomBytes(9 * 1024 * 1024 + 13);
  assert.strictEqual(await V.hashBlob(new Blob([big])), nodeSha(big));
  await assert.rejects(() => V.hashBlob(null), /Choose a file/);

  // Manifest + verify roundtrip
  const files = [
    { name: 'b/photo.jpg', bytes: enc.encode('jpeg-ish') },
    { name: 'a.txt', bytes: enc.encode('hello') },
    { name: 'empty', bytes: new Uint8Array(0) },
  ];
  const manifest = await V.manifestFor(files, '2026-12-27T00:00:00.000Z');
  assert.deepStrictEqual(manifest.files.map(f => f.name), ['a.txt', 'b/photo.jpg', 'empty']);
  assert.strictEqual(manifest.totalBytes, 5 + 8 + 0);
  assert.match(manifest.root, /^[0-9a-f]{64}$/);
  let r = await V.verifyManifest(JSON.stringify(manifest), files);
  assert.deepStrictEqual([r.ok, r.matched, r.missingCount, r.changedCount, r.extraCount], [true, 3, 0, 0, 0]);

  // Missing / changed / extra are each named, ok=false
  r = await V.verifyManifest(manifest, [
    { name: 'a.txt', bytes: enc.encode('HELLO') },
    { name: 'surprise.txt', bytes: enc.encode('x') },
  ]);
  assert.strictEqual(r.ok, false);
  assert.deepStrictEqual(r.changed, ['a.txt']);
  assert.deepStrictEqual(r.missing.sort(), ['b/photo.jpg', 'empty']);
  assert.deepStrictEqual(r.extra, ['surprise.txt']);

  // Tampered manifest: forged root and edited file list are caught
  r = await V.verifyManifest({ ...manifest, root: '0'.repeat(64) }, files);
  assert.deepStrictEqual([r.ok, r.rootOk], [false, false]);
  const edited = JSON.parse(JSON.stringify(manifest));
  edited.files[0].sha256 = nodeSha(enc.encode('forged'));
  r = await V.verifyManifest(edited, files);
  assert.strictEqual(r.rootOk, false);
  assert.deepStrictEqual(r.changed, ['a.txt']);

  // Hostile manifests and names fail closed
  await assert.rejects(() => V.verifyManifest('not json', files), /not readable JSON/);
  await assert.rejects(() => V.verifyManifest({ format: 'other', version: 1, files: [] }, files), /not an AnF Books backup manifest/);
  await assert.rejects(() => V.verifyManifest({ ...manifest, version: 99 }, files), /newer AnF Books/);
  await assert.rejects(() => V.verifyManifest({ ...manifest, totalBytes: 1 }, files), /total does not match/);
  for (const bad of ['../evil', '/abs', 'a//b', 'a/./b', 'C:\\evil', 'a\\b', '', 'x'.repeat(513)])
    await assert.rejects(() => V.manifestFor([{ name: bad, bytes: enc.encode('x') }]), /Unsafe or empty/, 'name ' + JSON.stringify(bad));
  await assert.rejects(() => V.manifestFor([
    { name: 'same.txt', bytes: enc.encode('1') }, { name: 'same.txt', bytes: enc.encode('2') },
  ]), /share the name/);
  await assert.rejects(() => V.manifestFor([{ name: 'x', size: -1, sha256: 'a'.repeat(64) }]), /valid size/);
  await assert.rejects(() => V.manifestFor([{ name: 'x', size: 1, sha256: 'ZZZ' }]), /valid size/);
  // Empty set is a valid manifest with the empty-string root
  const emptyManifest = await V.manifestFor([]);
  assert.strictEqual(emptyManifest.root, nodeSha(new Uint8Array(0)));
  assert.strictEqual((await V.verifyManifest(emptyManifest, [])).ok, true);

  // Dedupe report: exact hashes only, wasted bytes keep one copy
  const dup = await V.dedupeFor([
    { name: 'one.jpg', bytes: enc.encode('same-bytes') },
    { name: 'copy/two.jpg', bytes: enc.encode('same-bytes') },
    { name: 'three.jpg', bytes: enc.encode('same-bytes') },
    { name: 'different.jpg', bytes: enc.encode('same-byteS') },
  ]);
  assert.deepStrictEqual([dup.files, dup.uniqueFiles, dup.duplicateFiles, dup.wastedBytes], [4, 2, 2, 20]);
  assert.deepStrictEqual(dup.groups[0].names, ['copy/two.jpg', 'one.jpg', 'three.jpg']);
  assert.strictEqual(dup.exactOnly, true);
  assert.throws(() => V.dedupeReport([{ name: 'x', size: 1, sha256: 'nope' }]), /fingerprint/);

  // 3-2-1: only declared + root-matching + fresh copies count
  const now = '2026-12-27T12:00:00.000Z', root = manifest.root;
  const fresh = '2026-12-20T12:00:00.000Z';
  let status = V.threeTwoOne([
    { label: 'this device', medium: 'This device', offsite: false, verifiedAt: fresh, root },
    { label: 'usb drive', medium: 'external drive', offsite: false, verifiedAt: fresh, root },
    { label: 'cloud', medium: 'cloud', offsite: true, verifiedAt: fresh, root },
  ], { root, now });
  assert.strictEqual(status.metAll, true);
  assert.deepStrictEqual([status.rules.copies.have, status.rules.media.have, status.rules.offsite.have], [3, 3, 1]);
  status = V.threeTwoOne([
    { label: 'this device', medium: 'this device', offsite: false, verifiedAt: fresh, root },
    { label: 'stale cloud', medium: 'cloud', offsite: true, verifiedAt: '2026-01-01T00:00:00.000Z', root },
    { label: 'wrong root', medium: 'external drive', offsite: true, verifiedAt: fresh, root: '0'.repeat(64) },
    { label: 'never checked', medium: 'cloud', offsite: true, verifiedAt: null, root },
    { label: 'future', medium: 'cloud', offsite: true, verifiedAt: '2027-06-01T00:00:00.000Z', root },
    { label: 'no medium', medium: '', offsite: true, verifiedAt: fresh, root },
  ], { root, now });
  assert.strictEqual(status.metAll, false);
  assert.strictEqual(status.counted.length, 1);
  assert.strictEqual(status.excluded.length, 5);
  assert.match(status.excluded.find(e => e.label === 'stale cloud').reason, /verify again/);
  assert.match(status.honest, /cannot see external drives or cloud/);
  // Same medium twice is still one medium
  status = V.threeTwoOne([
    { label: 'a', medium: 'cloud', offsite: true, verifiedAt: fresh, root },
    { label: 'b', medium: 'Cloud ', offsite: true, verifiedAt: fresh, root },
    { label: 'c', medium: 'cloud', offsite: true, verifiedAt: fresh, root },
  ], { root, now });
  assert.deepStrictEqual([status.rules.copies.met, status.rules.media.met, status.metAll], [true, false, false]);

  // Restore drill: synthetic, byte-exact, tamper + forged root caught
  const drill = await V.restoreDrill();
  assert.deepStrictEqual(
    [drill.ok, drill.synthetic, drill.files, drill.restoredByteExact, drill.tamperDetected, drill.forgedRootDetected],
    [true, true, 3, true, true, true]);
  assert.match(drill.label, /not prove any real backup can be decrypted/);

  // Books backup structural check: reader injected, decrypt never claimed
  const fakeFile = new Blob([enc.encode('sealed-bytes')]);
  const receipt = await V.checkBooksBackup(fakeFile, { read: async () => ({ books: [{ id: '1' }, { id: '2' }] }) });
  assert.deepStrictEqual([receipt.books, receipt.bytes, receipt.decryptProven], [2, 12, false]);
  assert.strictEqual(receipt.sha256, nodeSha(enc.encode('sealed-bytes')));
  await assert.rejects(() => V.checkBooksBackup(fakeFile, null), /not loaded/);
  await assert.rejects(() => V.checkBooksBackup(new Blob([]), { read: async () => ({ books: [] }) }), /Choose a backup file/);

  console.log('backup-verify: all assertions passed');
})().catch(error => { console.error(error); process.exit(1); });
