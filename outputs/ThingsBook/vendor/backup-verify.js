'use strict';
// Backup verification: manifest hash checks, a synthetic restore drill,
// exact-duplicate reporting and honest 3-2-1 status. Original code, local
// only: nothing here uploads, syncs or deletes anything, and no copy on
// another device or service is ever claimed as seen. A copy counts toward
// 3-2-1 only when the user declares it AND its manifest root was verified
// recently; everything else is reported as declared-but-uncounted, with why.
const ThingsBackupVerify = (() => {
  const FORMAT = 'AnF Books backup manifest';
  const MAX_FILES = 100000;
  const MAX_NAME = 512;
  const HEX64 = /^[0-9a-f]{64}$/;
  const encoder = new TextEncoder(), decoder = new TextDecoder('utf-8', { fatal: true });

  // --- SHA-256 (incremental, so a large backup file is hashed in slices
  // instead of being held whole; WebCrypto has no incremental digest) ---
  const K = [
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2];
  const rotr = (x, n) => (x >>> n) | (x << (32 - n));
  class Sha256 {
    constructor() {
      this.h = [0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19];
      this.buf = new Uint8Array(0); this.total = 0; this.done = false;
    }
    update(chunk) {
      if (this.done) throw new Error('This hash is already finished.');
      const bytes = chunk instanceof Uint8Array ? chunk : new Uint8Array(chunk);
      this.total += bytes.length;
      const all = new Uint8Array(this.buf.length + bytes.length);
      all.set(this.buf); all.set(bytes, this.buf.length);
      let off = 0;
      while (all.length - off >= 64) { this.block(all.subarray(off, off + 64)); off += 64; }
      this.buf = all.slice(off);
      return this;
    }
    block(b) {
      const w = new Uint32Array(64), dv = new DataView(b.buffer, b.byteOffset, 64);
      for (let i = 0; i < 16; i++) w[i] = dv.getUint32(i * 4);
      for (let i = 16; i < 64; i++) {
        const s0 = rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >>> 3);
        const s1 = rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >>> 10);
        w[i] = (w[i - 16] + s0 + w[i - 7] + s1) | 0;
      }
      let [a, bb, c, d, e, f, g, h] = this.h;
      for (let i = 0; i < 64; i++) {
        const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
        const ch = (e & f) ^ (~e & g);
        const t1 = (h + S1 + ch + K[i] + w[i]) | 0;
        const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
        const maj = (a & bb) ^ (a & c) ^ (bb & c);
        const t2 = (S0 + maj) | 0;
        h = g; g = f; f = e; e = (d + t1) | 0; d = c; c = bb; bb = a; a = (t1 + t2) | 0;
      }
      this.h = this.h.map((v, i) => (v + [a, bb, c, d, e, f, g, h][i]) | 0);
    }
    hex() {
      if (this.done) throw new Error('This hash is already finished.');
      this.done = true;
      const bitLen = this.total * 8;
      const padLen = ((this.buf.length < 56 ? 56 : 120) - this.buf.length);
      const tail = new Uint8Array(this.buf.length + padLen + 8);
      tail.set(this.buf); tail[this.buf.length] = 0x80;
      const dv = new DataView(tail.buffer);
      dv.setUint32(tail.length - 4, bitLen >>> 0);
      dv.setUint32(tail.length - 8, Math.floor(bitLen / 4294967296));
      for (let off = 0; off < tail.length; off += 64) this.block(tail.subarray(off, off + 64));
      return this.h.map(v => (v >>> 0).toString(16).padStart(8, '0')).join('');
    }
  }
  const sha256Pure = bytes => new Sha256().update(bytes).hex();
  async function sha256Hex(bytes) {
    const data = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
    if (typeof crypto !== 'undefined' && crypto.subtle && crypto.subtle.digest) {
      const digest = await crypto.subtle.digest('SHA-256', data);
      return [...new Uint8Array(digest)].map(b => b.toString(16).padStart(2, '0')).join('');
    }
    return sha256Pure(data);
  }
  // Hash a Blob/File in 8 MiB slices; never holds the whole file.
  async function hashBlob(blob) {
    if (!blob || typeof blob.slice !== 'function' || !Number.isInteger(blob.size) || blob.size < 0)
      throw new Error('Choose a file to hash first.');
    const hash = new Sha256(), step = 8 * 1024 * 1024;
    for (let off = 0; off < blob.size; off += step)
      hash.update(new Uint8Array(await blob.slice(off, Math.min(off + step, blob.size)).arrayBuffer()));
    return hash.hex();
  }

  // --- names and entries ---
  function validName(name) {
    if (typeof name !== 'string' || !name.length || name.length > MAX_NAME) return false;
    if (name.includes('\0') || name.includes('\\') || name.startsWith('/')) return false;
    if (/^[a-zA-Z]:/.test(name)) return false;
    return name.split('/').every(part => part !== '' && part !== '.' && part !== '..');
  }
  function checkName(name) {
    if (!validName(name)) throw new Error('Unsafe or empty file name in the list: ' + JSON.stringify(String(name).slice(0, 80)));
    return name;
  }
  // Entry: {name, bytes} or {name, blob} or already-hashed {name, size, sha256}.
  async function normalize(entries) {
    if (!Array.isArray(entries)) throw new Error('A list of files is needed.');
    if (entries.length > MAX_FILES) throw new Error('Too many files (over ' + MAX_FILES + '); split the set.');
    const seen = new Set(), out = [];
    for (const entry of entries) {
      const name = checkName(entry && entry.name);
      if (seen.has(name)) throw new Error('Two files share the name ' + name + '; rename one so the manifest is unambiguous.');
      seen.add(name);
      if (entry.bytes !== undefined) {
        const bytes = entry.bytes instanceof Uint8Array ? entry.bytes : new Uint8Array(entry.bytes);
        out.push({ name, size: bytes.length, sha256: await sha256Hex(bytes) });
      } else if (entry.blob !== undefined) {
        out.push({ name, size: entry.blob.size, sha256: await hashBlob(entry.blob) });
      } else {
        if (!Number.isInteger(entry.size) || entry.size < 0 || !HEX64.test(entry.sha256 || ''))
          throw new Error('Entry ' + name + ' needs its bytes or a valid size and SHA-256 fingerprint.');
        out.push({ name, size: entry.size, sha256: entry.sha256 });
      }
    }
    return out.sort((x, y) => (x.name < y.name ? -1 : x.name > y.name ? 1 : 0));
  }
  const rootOf = async files =>
    sha256Hex(encoder.encode(files.map(f => f.sha256 + '  ' + f.size + '  ' + f.name).join('\n') + (files.length ? '\n' : '')));

  async function manifestFor(entries, created = new Date().toISOString()) {
    const files = await normalize(entries);
    return {
      format: FORMAT, version: 1, created, files,
      totalBytes: files.reduce((n, f) => n + f.size, 0),
      root: await rootOf(files),
    };
  }

  // Parse an untrusted manifest. Structural damage throws; a root that does
  // not match its own file list is reported (rootOk:false), not hidden, so a
  // tampered manifest still yields a readable receipt.
  async function parseManifest(value) {
    let m = value;
    if (typeof value === 'string') { try { m = JSON.parse(value); } catch { throw new Error('That manifest is not readable JSON.'); } }
    if (!m || typeof m !== 'object' || Array.isArray(m) || m.format !== FORMAT)
      throw new Error('That is not an AnF Books backup manifest.');
    if (!Number.isInteger(m.version)) throw new Error('That manifest has no readable version.');
    if (m.version > 1) throw new Error('That manifest was made by a newer AnF Books. Update the app, then verify again.');
    if (m.version !== 1 || !Array.isArray(m.files) || m.files.length > MAX_FILES)
      throw new Error('That manifest file list is damaged or too large.');
    const files = await normalize(m.files); // re-validates names, sizes, fingerprints, duplicates
    const totalBytes = files.reduce((n, f) => n + f.size, 0);
    if (m.totalBytes !== totalBytes) throw new Error('That manifest total does not match its file list; treat it as damaged.');
    const root = await rootOf(files);
    return { manifest: { format: FORMAT, version: 1, created: typeof m.created === 'string' ? m.created : '', files, totalBytes, root: m.root }, rootOk: HEX64.test(m.root || '') && m.root === root, computedRoot: root };
  }

  async function verifyManifest(value, entries) {
    const { manifest, rootOk, computedRoot } = await parseManifest(value);
    const actual = await normalize(entries);
    const want = new Map(manifest.files.map(f => [f.name, f]));
    const have = new Map(actual.map(f => [f.name, f]));
    const missing = [], changed = [], extra = [];
    let matched = 0;
    for (const [name, f] of want) {
      const got = have.get(name);
      if (!got) missing.push(name);
      else if (got.sha256 !== f.sha256 || got.size !== f.size) changed.push(name);
      else matched++;
    }
    for (const name of have.keys()) if (!want.has(name)) extra.push(name);
    const cap = list => list.slice(0, 1000);
    return {
      ok: rootOk && !missing.length && !changed.length && !extra.length,
      rootOk, root: manifest.root, computedRoot,
      matched, total: manifest.files.length,
      missing: cap(missing), missingCount: missing.length,
      changed: cap(changed), changedCount: changed.length,
      extra: cap(extra), extraCount: extra.length,
      totalBytes: manifest.totalBytes,
    };
  }

  // Exact duplicates only (same SHA-256). Similar-looking files are NOT
  // grouped: this app does not guess that two different files are the same.
  function dedupeReport(hashedEntries) {
    if (!Array.isArray(hashedEntries)) throw new Error('A list of fingerprinted files is needed.');
    const byHash = new Map();
    for (const entry of hashedEntries) {
      checkName(entry && entry.name);
      if (!Number.isInteger(entry.size) || entry.size < 0 || !HEX64.test(entry.sha256 || ''))
        throw new Error('Entry ' + entry.name + ' needs a valid size and SHA-256 fingerprint for the duplicate report.');
      if (!byHash.has(entry.sha256)) byHash.set(entry.sha256, []);
      byHash.get(entry.sha256).push(entry);
    }
    const groups = [...byHash.values()].filter(g => g.length > 1).map(g => ({
      sha256: g[0].sha256, size: g[0].size, copies: g.length,
      names: g.map(f => f.name).sort(), wastedBytes: g[0].size * (g.length - 1),
    })).sort((x, y) => y.wastedBytes - x.wastedBytes);
    return {
      files: hashedEntries.length, uniqueFiles: byHash.size,
      duplicateFiles: hashedEntries.length - byHash.size,
      wastedBytes: groups.reduce((n, g) => n + g.wastedBytes, 0),
      groups, exactOnly: true,
    };
  }
  async function dedupeFor(entries) { return dedupeReport(await normalize(entries)); }

  // --- honest 3-2-1 ---
  // copies: [{label, medium, offsite, verifiedAt, root}] as declared by the
  // user. A copy counts only with a matching root and a fresh verification.
  function threeTwoOne(copies, options = {}) {
    if (!Array.isArray(copies)) throw new Error('A list of declared copies is needed.');
    const now = options.now ? new Date(options.now) : new Date();
    const maxAgeDays = Number.isFinite(options.maxAgeDays) && options.maxAgeDays > 0 ? options.maxAgeDays : 90;
    const counted = [], excluded = [];
    for (const copy of copies) {
      const label = String((copy && copy.label) || 'unnamed copy').slice(0, 80);
      const medium = String((copy && copy.medium) || '').trim().toLowerCase();
      if (!medium) { excluded.push({ label, reason: 'no medium named (this device, external drive, cloud…)' }); continue; }
      if (options.root && copy.root !== options.root) { excluded.push({ label, reason: 'manifest root does not match the current manifest' }); continue; }
      if (!options.root && !HEX64.test(copy.root || '')) { excluded.push({ label, reason: 'no verified manifest root recorded' }); continue; }
      const verified = copy.verifiedAt ? new Date(copy.verifiedAt) : null;
      if (!verified || Number.isNaN(verified.getTime())) { excluded.push({ label, reason: 'never verified against a manifest' }); continue; }
      const ageDays = (now - verified) / 86400000;
      if (ageDays < -1) { excluded.push({ label, reason: 'verification date is in the future' }); continue; }
      if (ageDays > maxAgeDays) { excluded.push({ label, reason: 'last verified ' + Math.floor(ageDays) + ' days ago (over ' + maxAgeDays + '); verify again' }); continue; }
      counted.push({ label, medium, offsite: copy.offsite === true, verifiedAt: verified.toISOString() });
    }
    const media = new Set(counted.map(c => c.medium)).size;
    const offsite = counted.filter(c => c.offsite).length;
    const rule = (have, need) => ({ have, need, met: have >= need });
    const rules = { copies: rule(counted.length, 3), media: rule(media, 2), offsite: rule(offsite, 1) };
    return {
      counted, excluded, rules, metAll: rules.copies.met && rules.media.met && rules.offsite.met,
      honest: 'Counts only copies you declared here with a matching manifest root verified within ' +
        maxAgeDays + ' days. This app cannot see external drives or cloud copies, so it never claims they exist.',
    };
  }

  // --- synthetic restore drill ---
  const b64 = bytes => { let s = ''; for (let i = 0; i < bytes.length; i += 32768) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 32768)); return btoa(s); };
  const unb64 = text => { const s = atob(text); const out = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i); return out; };
  // Proves the manifest -> bundle -> verify -> restore path on made-up data,
  // including that a flipped byte and a forged root are both caught. It
  // touches no library, photo or real backup, and says so in its receipt.
  async function restoreDrill() {
    const pattern = new Uint8Array(5000);
    for (let i = 0; i < pattern.length; i++) pattern[i] = (i * 31 + 7) & 0xff;
    const source = [
      { name: 'notes.txt', bytes: encoder.encode('Restore drill — synthetic data only.\n') },
      { name: 'photos/drill-pattern.bin', bytes: pattern },
      { name: 'empty.txt', bytes: new Uint8Array(0) },
    ];
    const manifest = await manifestFor(source);
    const bundle = JSON.stringify({ manifest, payloads: Object.fromEntries(source.map(f => [f.name, b64(f.bytes)])) });
    const parsed = JSON.parse(bundle);
    const restoredEntries = Object.entries(parsed.payloads).map(([name, data]) => ({ name, bytes: unb64(data) }));
    const check = await verifyManifest(parsed.manifest, restoredEntries);
    const byteExact = restoredEntries.every(entry => {
      const original = source.find(f => f.name === entry.name).bytes;
      return entry.bytes.length === original.length && entry.bytes.every((b, i) => b === original[i]);
    });
    const tampered = restoredEntries.map(entry => ({ name: entry.name, bytes: entry.bytes.slice() }));
    tampered[1].bytes[123] ^= 0xff;
    const tamperCheck = await verifyManifest(parsed.manifest, tampered);
    const forged = { ...parsed.manifest, root: '0'.repeat(64) };
    const forgedCheck = await verifyManifest(forged, restoredEntries);
    const ok = check.ok && byteExact && !tamperCheck.ok && tamperCheck.changedCount === 1 && !forgedCheck.rootOk;
    return {
      ok, synthetic: true, files: manifest.files.length, totalBytes: manifest.totalBytes, root: manifest.root,
      restoredByteExact: byteExact,
      tamperDetected: !tamperCheck.ok && tamperCheck.changedCount === 1,
      forgedRootDetected: !forgedCheck.rootOk,
      label: 'Synthetic drill: made-up files only. Your library, photos and real backups were not touched, ' +
        'and this does not prove any real backup can be decrypted — only a real restore proves that.',
    };
  }

  // Structural check of a real AnF Books encrypted backup file plus its
  // whole-file fingerprint, without restoring or decrypting anything.
  async function checkBooksBackup(file, reader) {
    if (!file || !Number.isInteger(file.size) || file.size <= 0) throw new Error('Choose a backup file first.');
    if (!reader || typeof reader.read !== 'function') throw new Error('The backup reader is not loaded on this page.');
    const parsed = await reader.read(file, { lazy: true });
    return {
      books: parsed.books.length, bytes: file.size, sha256: await hashBlob(file),
      decryptProven: false,
      label: 'Structure and fingerprint checked; nothing was restored. This does not prove the passphrase ' +
        'or decryption — the sealed contents are only authenticated during a real restore.',
    };
  }

  return Object.freeze({
    FORMAT, Sha256, sha256Hex, sha256Pure, hashBlob, validName,
    manifestFor, parseManifest, verifyManifest, dedupeReport, dedupeFor,
    threeTwoOne, restoreDrill, checkBooksBackup,
  });
})();
if (typeof module !== 'undefined') module.exports = ThingsBackupVerify;
