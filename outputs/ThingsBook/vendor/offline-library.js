'use strict';
/* Offline Library core: Kiwix/ZIM packs, in-app pack downloads, ZIM reading.
 * Original code written from the open ZIM file-format specification.
 * No Kiwix code is copied. Catalogue sizes/URLs/SHA-256 below were verified
 * 2026-12-28 against https://library.kiwix.org/catalog/v2/entries (OPDS)
 * and each file's publisher .sha256 sidecar on lb.download.kiwix.org.
 * Pack downloads always happen inside this app (progress/pause/resume/
 * cancel/SHA-256/install); the user is never sent to a browser or a
 * download site. The Kiwix CDN is only the pipe under the hood.
 * Loaded lazily on first open; also loadable by node tests. */
const ThingsOfflineLibrary = (() => {
  const CHECKED_AT = '2026-12-28';
  const GB = 1000 ** 3, FAT32_MAX = 4294967295; // 4 GiB - 1
  const CONFIRM_BYTES = GB; // >1 GB (or unknown size) needs explicit confirm
  const ALLOWED_HOSTS = new Set(['lb.download.kiwix.org']);

  const GUT = 'Mostly public domain in the USA; Project Gutenberg licence and trademark terms apply, per-book notices inside the pack govern.';
  const WIKI = 'CC BY-SA 4.0 (some media other licences); attribution: Wikipedia contributors, via openZIM/Kiwix.';
  const pack = (id, title, group, lang, articles, sizeBytes, url, sha256, licence, attribution, updated, note) =>
    ({ id, title, group, lang, articles, sizeBytes, url, sha256, shaSource: 'publisher', licence, attribution, updated, checkedAt: CHECKED_AT, note: note || '' });
  const CATALOGUE = [
    pack('gutenberg-en-all', 'Project Gutenberg — all English books', 'Books', 'en', 80656, 221251590584,
      'https://lb.download.kiwix.org/zim/gutenberg/gutenberg_en_all_2025-11.zim',
      '01677c8d554a1cab2cbfd020ac99ebca7dd6c74d3ce0d13f266a2ba603dfaf28', GUT, 'Project Gutenberg (gutenberg.org), via openZIM/Kiwix', '2025-11-25',
      'The full English shelf (~221 GB): needs a 256 GB+ USB drive formatted exFAT. Subject packs below are the same library in smaller pieces.'),
    pack('gutenberg-en-fiction', 'Project Gutenberg — Fiction & juvenile', 'Books', 'en', 8670, 14537394839,
      'https://lb.download.kiwix.org/zim/books/gutenberg_en_lcc-pz_2026-11a.zim',
      '16d7e9701cac844c464395bfb20044d2ccbbbe586533446ca1092be7dbd55719', GUT, 'Project Gutenberg, via openZIM/Kiwix', '2026-11-13'),
    pack('gutenberg-en-philosophy-religion', 'Project Gutenberg — Philosophy, psychology, religion', 'Books', 'en', 6259, 5416888340,
      'https://lb.download.kiwix.org/zim/books/gutenberg_en_lcc-b_2026-11a.zim',
      'f8ba75544ad3f31ea0cfe82541683ea86d6b596da0e19eaf2329540a30b02163', GUT, 'Project Gutenberg, via openZIM/Kiwix', '2026-11-13'),
    pack('gutenberg-en-science', 'Project Gutenberg — Science', 'Books', 'en', 3657, 12882717578,
      'https://lb.download.kiwix.org/zim/books/gutenberg_en_lcc-q_2026-11a.zim',
      'd756ecb7266cc2e7401af7072ca699368fb4c53b02fbcf25ab67efd8eb9bf1d5', GUT, 'Project Gutenberg, via openZIM/Kiwix', '2026-11-13'),
    pack('gutenberg-en-medicine', 'Project Gutenberg — Medicine (historical)', 'Books', 'en', 1126, 1533201598,
      'https://lb.download.kiwix.org/zim/books/gutenberg_en_lcc-r_2026-11a.zim',
      '63ff0912fbdcc9f46d4b29513579cbb444e151abc2f46580085390444309434f', GUT, 'Project Gutenberg, via openZIM/Kiwix', '2026-11-13',
      'Historical medical books. For current care use WikiMed / LibreTexts below, and a clinician.'),
    pack('gutenberg-en-agriculture', 'Project Gutenberg — Agriculture', 'Books', 'en', 1294, 3422461894,
      'https://lb.download.kiwix.org/zim/books/gutenberg_en_lcc-s_2026-11a.zim',
      'fb137f3e18be7e654f09846cc77f005b822329790e247f829f9bb4437fd95f79', GUT, 'Project Gutenberg, via openZIM/Kiwix', '2026-11-13'),
    pack('gutenberg-es-all', 'Project Gutenberg — libros en español', 'Books', 'es', 1330, 1490972963,
      'https://lb.download.kiwix.org/zim/books/gutenberg_es_all_2026-11a.zim',
      'c57765ae108b035b3d826da2f92f81e0ffbfacaf9acb7c9dd1ae744d29223a75', GUT, 'Project Gutenberg, via openZIM/Kiwix', '2026-11-13'),
    pack('gutenberg-fr-all', 'Project Gutenberg — livres en français', 'Books', 'fr', 5719, 8446413730,
      'https://lb.download.kiwix.org/zim/books/gutenberg_fr_all_2026-11a.zim',
      '354a505d6bb934c3df4796d0e92a54aa581f7909a796509662966ff611837895', GUT, 'Project Gutenberg, via openZIM/Kiwix', '2026-11-13'),
    pack('wikipedia-en-maxi', 'Wikipedia English — maxi (full, with pictures)', 'Reference', 'en', 21854368, 129997918840,
      'https://lb.download.kiwix.org/zim/wikipedia/wikipedia_en_all_maxi_2026-12.zim',
      '58f0fde55ce82e97b8a8b5e2c6504e2b5c61f620883c91be036639f35dd757f1', WIKI, 'Wikipedia contributors, via openZIM/Kiwix', '2026-12-11'),
    pack('wikipedia-en-nopic', 'Wikipedia English — nopic (full text, no pictures)', 'Reference', 'en', 19191219, 52690706555,
      'https://lb.download.kiwix.org/zim/wikipedia/wikipedia_en_all_nopic_2026-06.zim',
      '441a56d9e05b2d98f8ae9acb7986a513ed47904d73852c92dc6b7d50baa122e5', WIKI, 'Wikipedia contributors, via openZIM/Kiwix', '2026-06-17'),
    pack('wikipedia-en-mini', 'Wikipedia English — mini (intro sections)', 'Reference', 'en', 18095848, 14386799064,
      'https://lb.download.kiwix.org/zim/wikipedia/wikipedia_en_all_mini_2026-09.zim',
      '350d8956ee3d7abe2839c464c3a983f93d6934a16c7f04b10715b49439dfd349', WIKI, 'Wikipedia contributors, via openZIM/Kiwix', '2026-09-09'),
    pack('wikipedia-es-maxi', 'Wikipedia en español — maxi', 'Reference', 'es', 4232639, 36516617102,
      'https://lb.download.kiwix.org/zim/wikipedia/wikipedia_es_all_maxi_2026-10.zim',
      'dd96a58ae11b11dd017df04abfea4a1ee70436bcf937ba0f46e2e6300c656e69', WIKI, 'Wikipedia contributors, via openZIM/Kiwix', '2026-10-09'),
    pack('wikipedia-es-mini', 'Wikipedia en español — mini', 'Reference', 'es', 4205442, 4114469175,
      'https://lb.download.kiwix.org/zim/wikipedia/wikipedia_es_all_mini_2026-10.zim',
      '132e9182656bcdde34429a1f09ab0c7284305c5afef19918ffd0a833d6c5a94c', WIKI, 'Wikipedia contributors, via openZIM/Kiwix', '2026-10-09'),
    pack('wikimed-en-maxi', 'WikiMed Medical Encyclopedia — maxi', 'Medicine & farming', 'en', 371615, 1864210320,
      'https://lb.download.kiwix.org/zim/wikipedia/wikipedia_en_medicine_maxi_2026-10.zim',
      '9a1570f2f346aa18694ee520e0483f19b7447f69e0970e2f727c53ccf0dcc7d6', WIKI, 'Wikipedia medical contributors, via openZIM/Kiwix', '2026-10-10',
      'Reference only, not medical advice.'),
    pack('wikimed-en-mini', 'WikiMed Medical Encyclopedia — mini', 'Medicine & farming', 'en', 340299, 174350854,
      'https://lb.download.kiwix.org/zim/wikipedia/wikipedia_en_medicine_mini_2026-10.zim',
      'c66f27274775870cec7e0c230c7e7626d367633b1f26c4a74499c249ddac0822', WIKI, 'Wikipedia medical contributors, via openZIM/Kiwix', '2026-10-10',
      'Reference only, not medical advice.'),
    pack('libretexts-medicine', 'Medicine LibreTexts (courses & bookshelves)', 'Medicine & farming', 'en', 23171, 1192567339,
      'https://lb.download.kiwix.org/zim/libretexts/libretexts.org_en_med_2025-01.zim',
      '1def4fb3c76d347cfd2af9eabd8f8edefd24086cc17b476130f710214a5bbc1e',
      'Open licences vary by page (mostly CC BY); per-page notices inside the pack govern.',
      'LibreTexts contributors, via openZIM/Kiwix', '2025-01-16', 'Reference only, not medical advice.'),
    pack('khan-en-all', 'Khan Academy English (US curriculum, video)', 'Learning', 'en', 34291, 180007047736,
      'https://lb.download.kiwix.org/zim/other/khanacademy_en_all_2023-03.zim',
      '3b8f4d286c6206a1c00c2252ac33187d30d4e146b8666ae2039d00f0d91eee3a',
      'CC BY-NC-SA 3.0 US (non-commercial); attribution: Khan Academy.',
      'Khan Academy, via openZIM/Kiwix', '2023-03-01', 'Video-heavy: ~180 GB, 2023 snapshot.'),
    pack('khan-es-all', 'Khan Academy Español (video)', 'Learning', 'es', 27221, 161106428128,
      'https://lb.download.kiwix.org/zim/other/khanacademy_es_all_2023-03.zim',
      'c24a7d1e0f94f3b817be9a302e716cc0b38564cf4faced70c1ed334df5dbf8c1',
      'CC BY-NC-SA 3.0 US (non-commercial); attribution: Khan Academy.',
      'Khan Academy, via openZIM/Kiwix', '2023-03-01', 'Video-heavy: ~161 GB, 2023 snapshot.'),
  ];

  function formatBytes(n) {
    if (n == null || !Number.isFinite(n)) return 'size unknown';
    if (n < 1000) return n + ' B';
    const units = ['kB', 'MB', 'GB', 'TB']; let v = n, u = -1;
    while (v >= 1000 && u < units.length - 1) { v /= 1000; u++; }
    return (v >= 100 ? Math.round(v) : v.toFixed(1)) + ' ' + units[u];
  }
  const fileNameOf = url => decodeURIComponent(new URL(url).pathname.split('/').pop() || 'pack.zim');
  function safeFileName(name) {
    const base = String(name || 'pack.zim').split(/[\\/]/).pop().replace(/^\.+/, '')
      .replace(/[^A-Za-z0-9._-]+/g, '-').slice(0, 120);
    return base && base !== '.' && base !== '..' ? base : 'pack.zim';
  }
  function validatePackUrl(url) {
    let u; try { u = new URL(url); } catch { throw Error('Pack address is not a valid URL.'); }
    if (u.protocol !== 'https:' || !ALLOWED_HOSTS.has(u.hostname) || u.username || u.password)
      throw Error('Pack address is not an allowed Kiwix download host; refusing.');
    if (!/\.zim$/.test(u.pathname)) throw Error('Pack address does not end in .zim; refusing.');
    return u.href;
  }
  const needsConfirm = p => p.sizeBytes == null || p.sizeBytes > CONFIRM_BYTES;

  /* ---- incremental SHA-256 (original implementation, FIPS 180-4) ---- */
  const K256 = [0x428a2f98,0x71374491,0xb5c0fbcf,0xe9b5dba5,0x3956c25b,0x59f111f1,0x923f82a4,0xab1c5ed5,0xd807aa98,0x12835b01,0x243185be,0x550c7dc3,0x72be5d74,0x80deb1fe,0x9bdc06a7,0xc19bf174,0xe49b69c1,0xefbe4786,0x0fc19dc6,0x240ca1cc,0x2de92c6f,0x4a7484aa,0x5cb0a9dc,0x76f988da,0x983e5152,0xa831c66d,0xb00327c8,0xbf597fc7,0xc6e00bf3,0xd5a79147,0x06ca6351,0x14292967,0x27b70a85,0x2e1b2138,0x4d2c6dfc,0x53380d13,0x650a7354,0x766a0abb,0x81c2c92e,0x92722c85,0xa2bfe8a1,0xa81a664b,0xc24b8b70,0xc76c51a3,0xd192e819,0xd6990624,0xf40e3585,0x106aa070,0x19a4c116,0x1e376c08,0x2748774c,0x34b0bcb5,0x391c0cb3,0x4ed8aa4a,0x5b9cca4f,0x682e6ff3,0x748f82ee,0x78a5636f,0x84c87814,0x8cc70208,0x90befffa,0xa4506ceb,0xbef9a3f7,0xc67178f2];
  class Sha256 {
    constructor() {
      this.h = [0x6a09e667,0xbb67ae85,0x3c6ef372,0xa54ff53a,0x510e527f,0x9b05688c,0x1f83d9ab,0x5be0cd19];
      this.buf = new Uint8Array(64); this.bufLen = 0; this.total = 0;
    }
    _block(b, off) {
      const w = new Uint32Array(64), dv = new DataView(b.buffer, b.byteOffset + off, 64);
      for (let i = 0; i < 16; i++) w[i] = dv.getUint32(i * 4);
      for (let i = 16; i < 64; i++) {
        const s0 = ((w[i-15] >>> 7) | (w[i-15] << 25)) ^ ((w[i-15] >>> 18) | (w[i-15] << 14)) ^ (w[i-15] >>> 3);
        const s1 = ((w[i-2] >>> 17) | (w[i-2] << 15)) ^ ((w[i-2] >>> 19) | (w[i-2] << 13)) ^ (w[i-2] >>> 10);
        w[i] = (w[i-16] + s0 + w[i-7] + s1) >>> 0;
      }
      let [a,b2,c,d,e,f,g,h] = this.h;
      for (let i = 0; i < 64; i++) {
        const S1 = ((e >>> 6) | (e << 26)) ^ ((e >>> 11) | (e << 21)) ^ ((e >>> 25) | (e << 7));
        const ch = (e & f) ^ (~e & g);
        const t1 = (h + S1 + ch + K256[i] + w[i]) >>> 0;
        const S0 = ((a >>> 2) | (a << 30)) ^ ((a >>> 13) | (a << 19)) ^ ((a >>> 22) | (a << 10));
        const maj = (a & b2) ^ (a & c) ^ (b2 & c);
        const t2 = (S0 + maj) >>> 0;
        h = g; g = f; f = e; e = (d + t1) >>> 0; d = c; c = b2; b2 = a; a = (t1 + t2) >>> 0;
      }
      this.h = [(this.h[0]+a)>>>0,(this.h[1]+b2)>>>0,(this.h[2]+c)>>>0,(this.h[3]+d)>>>0,
                (this.h[4]+e)>>>0,(this.h[5]+f)>>>0,(this.h[6]+g)>>>0,(this.h[7]+h)>>>0];
    }
    update(chunk) {
      this.total += chunk.length; let off = 0;
      if (this.bufLen) {
        const take = Math.min(64 - this.bufLen, chunk.length);
        this.buf.set(chunk.subarray(0, take), this.bufLen); this.bufLen += take; off = take;
        if (this.bufLen === 64) { this._block(this.buf, 0); this.bufLen = 0; }
      }
      while (off + 64 <= chunk.length) { this._block(chunk, off); off += 64; }
      if (off < chunk.length) { this.buf.set(chunk.subarray(off)); this.bufLen = chunk.length - off; }
      return this;
    }
    digestHex() {
      const clone = new Sha256(); clone.h = [...this.h];
      clone.buf.set(this.buf); clone.bufLen = this.bufLen; clone.total = this.total;
      const bitLenHi = Math.floor(this.total / 0x20000000), bitLenLo = (this.total << 3) >>> 0;
      const padLen = clone.bufLen < 56 ? 56 - clone.bufLen : 120 - clone.bufLen;
      const tail = new Uint8Array(padLen + 8); tail[0] = 0x80;
      const dv = new DataView(tail.buffer);
      dv.setUint32(padLen, bitLenHi); dv.setUint32(padLen + 4, bitLenLo);
      clone.update(tail);
      return clone.h.map(x => x.toString(16).padStart(8, '0')).join('');
    }
  }
  const sha256Hex = bytes => new Sha256().update(bytes).digestHex();

  /* ---- download manager ----
   * Sink contract: { write(chunk, offset), truncate(size)?, close(), abort?() }
   * fetchFn(url, {headers, signal}) -> Response-like {status, headers.get, body.getReader}
   * State machine: idle -> downloading <-> paused -> verifying -> done
   *                                  \-> error (resumable) / cancelled        */
  class PackDownload {
    constructor(packDef, { fetchFn, sink, onEvent } = {}) {
      this.pack = packDef; this.fetchFn = fetchFn; this.sink = sink;
      this.onEvent = onEvent || (() => {});
      this.state = 'idle'; this.received = 0; this.total = packDef.sizeBytes;
      this.hash = new Sha256(); this.controller = null; this.error = null;
      this.receipt = null; this.restarted = false;
    }
    async _closeSink() { if (!this._sinkClosed) { this._sinkClosed = true;
      try { await this.sink.close(); } catch { /* already closed */ } } }
    _emit(type) { this.onEvent({ type, state: this.state, received: this.received, total: this.total,
      percent: this.total ? Math.min(100, Math.floor(this.received * 100 / this.total)) : null, error: this.error }); }
    async _reset() {
      this.received = 0; this.hash = new Sha256(); this.restarted = true;
      if (this.sink.truncate) await this.sink.truncate(0);
    }
    /* Re-hash bytes already on disk so a resumed download can still verify. */
    async primeFromExisting(readChunk, size) {
      this.hash = new Sha256(); this.received = 0;
      for await (const chunk of readChunk()) { this.hash.update(chunk); this.received += chunk.length; }
      if (size != null && this.received !== size)
        throw Error('Existing partial file size does not match its record; start again.');
      this.state = 'paused'; this._emit('primed');
    }
    pause() { if (this.state === 'downloading') { this.state = 'paused'; this.controller?.abort(); this._emit('paused'); } }
    cancel() { this.state = 'cancelled'; this.controller?.abort(); this._emit('cancelled'); }
    async start({ confirmed = false } = {}) {
      if (this.state === 'downloading' || this.state === 'verifying') throw Error('Download already running.');
      if (needsConfirm(this.pack) && !confirmed)
        throw Error('Large pack (' + formatBytes(this.pack.sizeBytes) + ') needs explicit confirmation showing its size.');
      validatePackUrl(this.pack.url);
      this.state = 'downloading'; this.error = null; this._sinkClosed = false; this._emit('started');
      this.controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
      try {
        const headers = {};
        if (this.received > 0) headers.Range = 'bytes=' + this.received + '-';
        const res = await this.fetchFn(this.pack.url, { headers, signal: this.controller?.signal });
        if (res.status === 416 && this.total && this.received >= this.total) return this._verify();
        if (res.status === 200 && this.received > 0) await this._reset(); // server ignored Range: restart honestly
        else if (res.status !== 200 && res.status !== 206)
          throw Error('Download server answered ' + res.status + '. Nothing was installed; retry resumes.');
        if (res.status === 206) {
          const cr = res.headers?.get?.('content-range') || '';
          const m = /^bytes (\d+)-/.exec(cr);
          if (m && Number(m[1]) !== this.received) throw Error('Server resumed at the wrong offset; refusing to corrupt the pack.');
        }
        const declared = Number(res.headers?.get?.('content-length')) || null;
        if (declared && this.received === 0 && !this.total) this.total = declared;
        const reader = res.body.getReader();
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          if (this.state !== 'downloading') { try { await reader.cancel(); } catch { /* closed */ } await this._closeSink(); return this; }
          await this.sink.write(value, this.received);
          this.hash.update(value); this.received += value.length;
          this._emit('progress');
        }
        if (this.state !== 'downloading') { await this._closeSink(); return this; }
        if (this.total && this.received < this.total) {
          this.state = 'error';
          this.error = 'Download stopped early (' + formatBytes(this.received) + ' of ' + formatBytes(this.total) + '). Retry resumes where it stopped.';
          await this._closeSink(); this._emit('error'); return this;
        }
        return this._verify();
      } catch (err) {
        if (this.state === 'paused' || this.state === 'cancelled') { await this._closeSink(); this._emit(this.state); return this; }
        this.state = 'error'; this.error = String(err?.message || err); await this._closeSink(); this._emit('error'); return this;
      }
    }
    async _verify() {
      this.state = 'verifying'; this._emit('verifying');
      const actual = this.hash.digestHex();
      const expected = (this.pack.sha256 || '').toLowerCase() || null;
      const ok = expected ? actual === expected : true;
      this.receipt = { packId: this.pack.id, fileName: safeFileName(fileNameOf(this.pack.url)),
        sizeBytes: this.received, sha256: actual, expectedSha256: expected,
        shaSource: expected ? (this.pack.shaSource || 'publisher') : 'computed-and-recorded',
        ok, verifiedAt: new Date().toISOString() };
      if (!ok) {
        this.state = 'error';
        this.error = 'SHA-256 mismatch: the downloaded file does not match the publisher hash. It is NOT installed as verified; delete and retry.';
        this._emit('error'); return this;
      }
      await this._closeSink();
      this.state = 'done'; this._emit('done'); return this;
    }
  }

  function checkSpace(estimate, sizeBytes) {
    if (!estimate || estimate.quota == null || estimate.usage == null)
      return { status: 'unknown', freeBytes: null, note: 'Free space unknown on this browser; check the drive yourself before a large pack.' };
    const free = estimate.quota - estimate.usage;
    if (sizeBytes != null && free < sizeBytes)
      return { status: 'insufficient', freeBytes: free, note: 'Only ' + formatBytes(free) + ' free here; this pack needs ' + formatBytes(sizeBytes) + '. Use a USB/folder target or free space first.' };
    return { status: 'ok', freeBytes: free, note: formatBytes(free) + ' free here.' };
  }
  function connectionWarning(conn, sizeBytes) {
    if (!sizeBytes || sizeBytes <= 100 * 1000 * 1000) return null;
    if (!conn) return 'Large pack (' + formatBytes(sizeBytes) + '): use Wi-Fi or wired internet, not mobile data.';
    if (conn.saveData) return 'Data Saver is on and this pack is ' + formatBytes(sizeBytes) + '. Use Wi-Fi.';
    if (['slow-2g', '2g', '3g'].includes(conn.effectiveType) || conn.type === 'cellular')
      return 'This connection looks like mobile/slow data and the pack is ' + formatBytes(sizeBytes) + '. Use Wi-Fi.';
    return 'Large pack (' + formatBytes(sizeBytes) + '): Wi-Fi or wired internet recommended.';
  }

  /* Generated kit files (manifest/README) save through the same manager
   * shape: progress + SHA-256 receipt, generated in-app, no network. */
  async function saveGeneratedFile(name, text, sink, onEvent) {
    const bytes = new TextEncoder().encode(text), hash = new Sha256();
    const step = 65536; let written = 0;
    for (let off = 0; off < bytes.length; off += step) {
      const chunk = bytes.subarray(off, off + step);
      await sink.write(chunk, written); hash.update(chunk); written += chunk.length;
      onEvent?.({ type: 'progress', received: written, total: bytes.length,
        percent: Math.floor(written * 100 / bytes.length) });
    }
    await sink.close();
    return { fileName: safeFileName(name), sizeBytes: written, sha256: hash.digestHex(),
      shaSource: 'computed-and-recorded', ok: true, verifiedAt: new Date().toISOString() };
  }

  /* ---- ZIM reader (open spec, original implementation) ----
   * Reader contract: { size, read(offset, length) -> Promise<Uint8Array> } */
  const bytesReader = bytes => ({ size: bytes.length,
    read: async (off, len) => bytes.subarray(off, Math.min(bytes.length, off + len)) });
  const COMPRESSION = { 0: 'none', 1: 'none', 2: 'zlib (removed)', 3: 'bzip2 (removed)', 4: 'lzma/xz', 5: 'zstd' };
  class ZimError extends Error { constructor(code, message) { super(message); this.code = code; } }

  async function openZim(reader) {
    if (!reader || reader.size < 80) throw new ZimError('corrupt', 'File is too small to be a ZIM archive.');
    const head = await reader.read(0, 80);
    const dv = new DataView(head.buffer, head.byteOffset, 80);
    if (dv.getUint32(0, true) !== 0x044D495A) throw new ZimError('corrupt', 'Not a ZIM file (bad magic number).');
    const u64 = off => { const v = dv.getBigUint64(off, true);
      if (v > BigInt(Number.MAX_SAFE_INTEGER)) throw new ZimError('corrupt', 'ZIM offset too large.'); return Number(v); };
    const header = { major: dv.getUint16(4, true), minor: dv.getUint16(6, true),
      entryCount: dv.getUint32(24, true), clusterCount: dv.getUint32(28, true),
      urlPtrPos: u64(32), titlePtrPos: u64(40), clusterPtrPos: u64(48), mimeListPos: u64(56),
      mainPage: dv.getUint32(64, true), checksumPos: u64(72) };
    if (header.entryCount > 100_000_000 || header.clusterCount > 100_000_000)
      throw new ZimError('corrupt', 'ZIM header counts are implausible; refusing.');
    for (const [name, pos] of [['urlPtrPos', header.urlPtrPos], ['clusterPtrPos', header.clusterPtrPos], ['mimeListPos', header.mimeListPos]])
      if (pos >= reader.size) throw new ZimError('corrupt', 'ZIM header points outside the file (' + name + ').');
    // MIME list: NUL-terminated strings, empty string ends it.
    const mimeTypes = []; let pos = header.mimeListPos;
    for (let guard = 0; guard < 10000; guard++) {
      const chunk = await reader.read(pos, Math.min(4096, reader.size - pos));
      const end = chunk.indexOf(0);
      if (end === -1) throw new ZimError('corrupt', 'ZIM MIME list is not terminated.');
      if (end === 0) break;
      mimeTypes.push(new TextDecoder().decode(chunk.subarray(0, end))); pos += end + 1;
    }
    const zim = { reader, header, mimeTypes };
    zim.metadata = await readMetadata(zim).catch(() => ({}));
    return zim;
  }
  async function readCString(reader, pos, cap = 8192) {
    let out = new Uint8Array(0);
    while (out.length < cap) {
      const chunk = await reader.read(pos + out.length, Math.min(1024, cap - out.length));
      if (!chunk.length) throw new ZimError('corrupt', 'Unexpected end of ZIM file inside a string.');
      const end = chunk.indexOf(0);
      const merged = new Uint8Array(out.length + (end === -1 ? chunk.length : end));
      merged.set(out); merged.set(chunk.subarray(0, end === -1 ? chunk.length : end), out.length);
      out = merged;
      if (end !== -1) return { text: new TextDecoder().decode(out), next: pos + out.length + 1 };
    }
    throw new ZimError('corrupt', 'ZIM string is implausibly long; refusing.');
  }
  async function direntAt(zim, index) {
    const { reader, header, mimeTypes } = zim;
    if (index < 0 || index >= header.entryCount) throw new ZimError('corrupt', 'Entry index out of range.');
    const ptr = await reader.read(header.urlPtrPos + index * 8, 8);
    if (ptr.length < 8) throw new ZimError('corrupt', 'Truncated ZIM entry pointer list.');
    const offBig = new DataView(ptr.buffer, ptr.byteOffset, 8).getBigUint64(0, true);
    if (offBig > BigInt(reader.size)) throw new ZimError('corrupt', 'ZIM entry points outside the file.');
    let pos = Number(offBig);
    const fixed = await reader.read(pos, 16);
    if (fixed.length < 12) throw new ZimError('corrupt', 'Truncated ZIM directory entry.');
    const dv = new DataView(fixed.buffer, fixed.byteOffset, fixed.length);
    const mimeIndex = dv.getUint16(0, true), paramLen = fixed[2];
    const namespace = String.fromCharCode(fixed[3]);
    const entry = { index, mimeIndex, namespace, redirect: mimeIndex === 0xFFFF,
      mimeType: mimeIndex < mimeTypes.length ? mimeTypes[mimeIndex] : null };
    pos += 8; // mime(2) paramLen(1) namespace(1) revision(4)
    if (entry.redirect) { entry.redirectIndex = dv.getUint32(8, true); pos += 4; }
    else { entry.clusterNumber = dv.getUint32(8, true); entry.blobNumber = dv.getUint32(12, true); pos += 8; }
    const url = await readCString(reader, pos); entry.url = url.text; pos = url.next;
    const title = await readCString(reader, pos); entry.title = title.text || entry.url; pos = title.next + paramLen;
    return entry;
  }
  async function readMetadata(zim) {
    const meta = {};
    // Entries are sorted by namespace+url: binary-search to the M block
    // instead of scanning a multi-million-entry pack from the start.
    let lo = 0, hi = zim.header.entryCount;
    while (lo < hi) { const mid = (lo + hi) >> 1;
      const e = await direntAt(zim, mid);
      if (e.namespace < 'M') lo = mid + 1; else hi = mid; }
    for (let i = lo; i < Math.min(zim.header.entryCount, lo + 128); i++) {
      const e = await direntAt(zim, i);
      if (e.namespace !== 'M') break;
      if (e.redirect) continue;
      try { const blob = await readBlob(zim, e); meta[e.url] = new TextDecoder().decode(blob).slice(0, 500); }
      catch { /* compressed metadata: leave blank, never fake it */ }
      if (Object.keys(meta).length >= 32) break;
    }
    return meta;
  }
  const normalize = s => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const isArticle = e => !e.redirect && (e.namespace === 'C' || e.namespace === 'A') &&
    (!e.mimeType || e.mimeType.startsWith('text/html'));
  async function searchTitles(zim, query, { limit = 50, maxScan = 200000 } = {}) {
    const q = normalize(query).trim(), results = [];
    const scan = Math.min(zim.header.entryCount, maxScan);
    for (let i = 0; i < scan && results.length < limit; i++) {
      const e = await direntAt(zim, i);
      if (!isArticle(e)) continue;
      if (!q || normalize(e.title).includes(q) || normalize(e.url).includes(q)) results.push(e);
    }
    return { results, scanned: scan, totalEntries: zim.header.entryCount,
      truncated: scan < zim.header.entryCount };
  }
  async function readBlob(zim, entry, hops = 0) {
    if (hops > 5) throw new ZimError('corrupt', 'ZIM redirect loop.');
    if (entry.redirect) return readBlob(zim, await direntAt(zim, entry.redirectIndex), hops + 1);
    const { reader, header } = zim;
    if (entry.clusterNumber >= header.clusterCount)
      throw new ZimError('corrupt', 'ZIM entry points at a missing cluster.');
    const ptr = await reader.read(header.clusterPtrPos + entry.clusterNumber * 8, 8);
    if (ptr.length < 8) throw new ZimError('corrupt', 'Truncated ZIM cluster pointer list.');
    const clusterOffBig = new DataView(ptr.buffer, ptr.byteOffset, 8).getBigUint64(0, true);
    if (clusterOffBig >= BigInt(reader.size)) throw new ZimError('corrupt', 'ZIM cluster points outside the file.');
    const clusterOff = Number(clusterOffBig);
    const info = (await reader.read(clusterOff, 1))[0];
    const compression = COMPRESSION[info & 0x0F] || ('unknown (' + (info & 0x0F) + ')');
    if (compression !== 'none') {
      const err = new ZimError('compressed',
        'This article is in a ' + compression + '-compressed cluster, which this in-app reader cannot decode yet. ' +
        'The pack itself is fine: open the same .zim file with a Kiwix reader (desktop/mobile) to read it, ' +
        'or import an uncompressed ZIM here. Nothing was faked or half-rendered.');
      err.compression = compression; throw err;
    }
    const extended = (info & 0x10) !== 0, width = extended ? 8 : 4;
    const firstBytes = await reader.read(clusterOff + 1, width);
    if (firstBytes.length < width) throw new ZimError('corrupt', 'Truncated ZIM cluster.');
    const readOff = bytes => extended
      ? Number(new DataView(bytes.buffer, bytes.byteOffset, 8).getBigUint64(0, true))
      : new DataView(bytes.buffer, bytes.byteOffset, 4).getUint32(0, true);
    const firstOffset = readOff(firstBytes);
    const blobCount = firstOffset / width - 1;
    if (!Number.isInteger(blobCount) || blobCount < 0 || entry.blobNumber >= blobCount)
      throw new ZimError('corrupt', 'ZIM cluster blob table is inconsistent.');
    const table = await reader.read(clusterOff + 1 + entry.blobNumber * width, width * 2);
    if (table.length < width * 2) throw new ZimError('corrupt', 'Truncated ZIM cluster blob table.');
    const start = readOff(table.subarray(0, width)), end = readOff(table.subarray(width, width * 2));
    if (end < start || clusterOff + 1 + end > reader.size)
      throw new ZimError('corrupt', 'ZIM blob points outside the file.');
    if (end - start > 64 * 1024 * 1024) throw new ZimError('corrupt', 'ZIM article is implausibly large; refusing.');
    return reader.read(clusterOff + 1 + start, end - start);
  }
  async function readArticle(zim, entry) {
    const bytes = await readBlob(zim, entry);
    return { title: entry.title, url: entry.url, mimeType: entry.mimeType,
      html: sanitizeArticleHtml(new TextDecoder().decode(bytes)) };
  }
  /* Strip anything that can run, phone home, or load externally. The UI also
   * renders in a sandboxed iframe (sandbox="") as a second wall. Relative
   * links become data-zim-path for in-app navigation; external links are
   * neutralised, never followed. */
  function sanitizeArticleHtml(html) {
    let out = String(html || '');
    out = out.replace(/<!--[\s\S]*?-->/g, '');
    out = out.replace(/<(script|style|iframe|object|embed|form|link|meta|base|title|noscript|template|svg|math|video|audio|source|track)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, '');
    out = out.replace(/<(script|style|iframe|object|embed|form|link|meta|base|input|button|video|audio|source|track)\b[^>]*\/?>/gi, '');
    out = out.replace(/\son\w+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '');
    out = out.replace(/\s(style|srcset|poster|background|ping|formaction|action)\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '');
    out = out.replace(/\s(href|src)\s*=\s*("([^"]*)"|'([^']*)'|([^\s>]+))/gi, (m, attr, _q, dq, sq, uq) => {
      const value = (dq ?? sq ?? uq ?? '').trim();
      if (/^(https?:)?\/\//i.test(value) || /^(javascript|data|vbscript|file):/i.test(value))
        return ' data-offline-blocked="external"';
      if (attr.toLowerCase() === 'href' && value && !value.startsWith('#'))
        return ' href="#" data-zim-path="' + value.replace(/"/g, '&quot;') + '"';
      if (attr.toLowerCase() === 'src') return ' data-offline-blocked="media"';
      return ' href="' + value.replace(/"/g, '&quot;') + '"';
    });
    return out;
  }

  /* ---- backup verify + airplane proof + gift kit ---- */
  const BACKUP_NOTE = '3-2-1 backup: keep 3 copies, on 2 kinds of storage, with 1 copy elsewhere. ' +
    'A verified hash proves this copy matches the publisher file today; it does not replace a second copy. ' +
    'For the library backup itself, use Export encrypted backup in the sidebar' +
    ' (a separate backup-verification tool is tracked in PR #236; this panel verifies packs, it does not duplicate that tool).';
  function verifyReceipt(record, computedSha256, sizeBytes) {
    const expected = (record?.sha256 || record?.expectedSha256 || '').toLowerCase() || null;
    const actual = String(computedSha256 || '').toLowerCase();
    return { packId: record?.packId || record?.id || null, ok: !!expected && actual === expected,
      expectedSha256: expected, actualSha256: actual,
      shaSource: record?.shaSource || 'publisher', sizeBytes: sizeBytes ?? record?.sizeBytes ?? null,
      checkedAt: new Date().toISOString(),
      verdict: !expected ? 'No recorded hash to compare against — computed hash recorded, not verified.'
        : actual === expected ? 'Verified: this copy matches the recorded hash.'
        : 'MISMATCH: this copy does not match the recorded hash. Do not gift or rely on it; download again.' };
  }
  const offlineReady = records => Object.values(records || {})
    .filter(r => r && r.state === 'done' && r.receipt?.ok)
    .map(r => ({ packId: r.receipt.packId, fileName: r.receipt.fileName, sizeBytes: r.receipt.sizeBytes,
      sha256: r.receipt.sha256, verifiedAt: r.receipt.verifiedAt }));
  const AIRPLANE_CHECKLIST = [
    'Format the USB drive as exFAT (FAT32 cannot hold files over 4 GB).',
    'Copy every .zim file in this kit onto the USB drive.',
    'Run "Verify a file against this kit" here for each file and keep the receipts.',
    'Turn on airplane mode / Wi-Fi off.',
    'Open one article or book from each pack with the network still off.',
    'Search for a title you did not open before, still offline.',
    'Write the pack names and date on the drive label.',
    'Keep a second copy somewhere else (3-2-1).',
  ];
  function buildKit(packs, { generatedAt = new Date().toISOString() } = {}) {
    const items = packs.map(p => ({ id: p.id, title: p.title, fileName: safeFileName(fileNameOf(p.url)),
      sizeBytes: p.sizeBytes, sha256: p.sha256 || null, shaSource: p.sha256 ? 'publisher' : 'unknown',
      licence: p.licence, attribution: p.attribution, url: p.url,
      fat32TooBig: p.sizeBytes != null && p.sizeBytes > FAT32_MAX }));
    const known = items.filter(i => i.sizeBytes != null);
    const totalBytes = known.reduce((s, i) => s + i.sizeBytes, 0);
    const manifest = { kind: 'thingsbook-offline-kit', version: 1, generatedAt, checkedAt: CHECKED_AT,
      totalBytes, unknownSizeCount: items.length - known.length,
      fitsUsbGB: [32, 64, 128, 256, 512].filter(gb => totalBytes <= gb * GB * 0.93),
      fat32Warning: items.some(i => i.fat32TooBig)
        ? 'At least one pack is over 4 GB: the USB drive MUST be exFAT (or NTFS/ext4), never FAT32.' : null,
      items, airplaneChecklist: AIRPLANE_CHECKLIST, backupNote: BACKUP_NOTE };
    const readme = [
      'Offline Library gift kit', 'Generated ' + generatedAt + ' · catalogue checked ' + CHECKED_AT, '',
      'Total size: ' + formatBytes(totalBytes) + (manifest.unknownSizeCount ? ' (+' + manifest.unknownSizeCount + ' pack(s) of unknown size)' : ''),
      manifest.fat32Warning || 'All packs fit FAT32, but exFAT is still recommended.',
      'Smallest listed USB size that fits (with headroom): ' +
        (manifest.fitsUsbGB.length ? manifest.fitsUsbGB[0] + ' GB' : 'over 512 GB — split the kit'), '',
      'Packs:',
      ...items.map(i => '- ' + i.title + '\n  file: ' + i.fileName + ' · ' + formatBytes(i.sizeBytes) +
        '\n  sha256 (' + i.shaSource + '): ' + (i.sha256 || 'unknown') +
        '\n  licence: ' + i.licence + '\n  attribution: ' + i.attribution),
      '', 'How to read these files:',
      '- In this app: Offline Library panel → Import a .zim file (uncompressed packs read here;',
      '  compressed packs are labelled honestly and open in a Kiwix reader).',
      '- Windows/macOS/Linux/Android/iOS: install a Kiwix reader from its official store/site,',
      '  then open the .zim files from the USB drive. (Manual step: this app never sends you',
      '  to a download site for packs; reader installation is your choice on your device.)',
      '- No account and no network are needed to read a downloaded pack.', '',
      'Airplane-mode proof checklist:',
      ...AIRPLANE_CHECKLIST.map((s, i) => (i + 1) + '. [ ] ' + s),
      '', BACKUP_NOTE, '',
    ].join('\n');
    return { manifest, manifestJson: JSON.stringify(manifest, null, 2), readme };
  }

  return { CHECKED_AT, CATALOGUE, CONFIRM_BYTES, FAT32_MAX, formatBytes, fileNameOf, safeFileName,
    validatePackUrl, needsConfirm, Sha256, sha256Hex, PackDownload, checkSpace, connectionWarning,
    saveGeneratedFile, bytesReader, openZim, direntAt, searchTitles, readArticle, readBlob,
    sanitizeArticleHtml, ZimError, BACKUP_NOTE, verifyReceipt, offlineReady, AIRPLANE_CHECKLIST, buildKit };
})();
if (typeof window !== 'undefined') window.ThingsOfflineLibrary = ThingsOfflineLibrary;
if (typeof module !== 'undefined' && module.exports) module.exports = ThingsOfflineLibrary;
