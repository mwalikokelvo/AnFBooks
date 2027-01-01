'use strict';
// Encrypted backup containers. UI-independent; never decrypts anything.
//
// Version 1 is a single JSON document with base64 ciphertext. Browsers cap one
// string at ~512 Mi characters, so it cannot hold libraries over ~384 MB.
// It is still written whenever it fits, so older app versions can restore it.
//
// Version 2 streams: it is built and read one book at a time, so no single
// string or buffer ever holds the whole library.
//
//   "ThingsBook encrypted backup v2\n"
//   frame  header  {format, version:2, created, config, books:N}
//   N x  [frame  {id, meta, file:{segments:[{iv, size}]}}, then the raw ciphertext bytes of each segment]
//        (a chunked book adds chunks:{count, bytes} and has one segment per stored piece)
//   frame  trailer {end:true, books:N}
//
// A frame is a 4-byte little-endian length followed by that many bytes of UTF-8 JSON.
// Ciphertext is AES-GCM sealed exactly as stored, so contents stay authenticated;
// the trailer and exact file length detect truncation.
const ThingsBackup = (() => {
  const FORMAT = 'ThingsBook encrypted backup';
  const MAGIC = 'ThingsBook encrypted backup v2\n';
  const LEGACY_LIMIT = 256 * 1024 * 1024; // JSON characters; half the browser string cap
  // Read side: a version 1 file was one JSON string, so nothing this app
  // ever wrote can pass the browser string cap. Anything larger is not a
  // version 1 backup and is refused before it is read into memory whole.
  const MAX_LEGACY_FILE = 512 * 1024 * 1024;
  const MAX_FRAME = 32 * 1024 * 1024; // a book frame holds its sealed metadata, including a cover
  const MAX_SEGMENT = 1024 * 1024 * 1024;
  const MAX_BOOKS = 100000;
  const MAX_PARTS = 1000000;
  const encoder = new TextEncoder(), decoder = new TextDecoder('utf-8', {fatal:true});

  function failure(code, message) { const error = new Error(message); error.code = code; return error; }
  const invalid = () => failure('invalid', 'This is not a valid AnF Books encrypted backup.');
  const truncated = () => failure('truncated', 'This backup file is incomplete. Copy the whole file again and retry.');
  const newer = () => failure('newer', 'This backup was made by a newer AnF Books. Update the app, then restore again.');

  function b64(buffer) { const bytes = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer); let s = ''; for (let i = 0; i < bytes.length; i += 32768) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 32768)); return btoa(s); }
  function unb64(text) { if (typeof text !== 'string') throw invalid(); let s; try { s = atob(text); } catch { throw invalid(); } const result = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) result[i] = s.charCodeAt(i); return result; }
  const bytesOf = value => value instanceof Uint8Array ? value : new Uint8Array(value);
  const pack = record => ({iv:b64(record.iv), data:b64(record.data)});
  function unpack(record) {
    if (!record || typeof record.iv !== 'string' || typeof record.data !== 'string') throw invalid();
    const iv = unb64(record.iv), data = unb64(record.data);
    if (iv.length !== 12 || data.length < 16) throw invalid();
    return {iv, data:data.buffer};
  }
  const b64Length = n => 4 * Math.ceil(n / 3);

  // Plain (unsealed) vault-config preferences/data. They never travel as
  // plaintext inside an encrypted backup: app.js seals them with the library
  // key into plainSettingsSealed before backup and unseals on restore.
  // None of these holds a secret/token (audited Dec 29, 2026): user
  // pronunciation entries, reading goal/session/time, style and theme.
  const PLAIN = ['pronunciationDictionary', 'readingGoal', 'readingSession', 'readingTimeByDay', 'readAloudStyle', 'readingTheme', 'onboardingSeen'];
  const SEALED = ['recovery', 'syllabusPlanSealed', 'shareQueueSealed', 'writingCourseSealed', 'linkAudioSealed', 'linkJobsSealed', 'studyPlanSealed', 'accountSyncStateSealed', 'accountSyncDeletedSealed', 'orbitScopesSealed', 'readingSources', 'plainSettingsSealed', 'aiReadingPathSealed', 'onboardingSealed'];
  function packConfig(config) {
    const p = {version:1, salt:b64(config.salt), check:pack(config.check), library:pack(config.library)};
    for (const f of SEALED) if (config[f]) p[f] = pack(config[f]);
    return p;
  }
  function unpackConfig(value) {
    if (value?.version !== 1) throw invalid();
    const config = {version:1, salt:unb64(value.salt), check:unpack(value.check), library:unpack(value.library)};
    if (config.salt.length !== 16) throw invalid();
    for (const f of SEALED) if (value[f]) config[f] = unpack(value[f]);
    return config;
  }
  function validId(id) { if (typeof id !== 'string' || !id.length || id.length > 100) throw invalid(); return id; }
  function finish(config, books) {
    if (new Set(books.map(b => b.id)).size !== books.length) throw invalid();
    return {config, books};
  }

  // sizes: [{id, meta, file}] ciphertext byte lengths. True when version 1 fits comfortably.
  function fitsLegacy(sizes, config, limit = LEGACY_LIMIT) {
    let chars = 400 + b64Length(config.salt.byteLength ?? config.salt.length);
    for (const record of [config.check, config.library, ...SEALED.map(f => config[f])]) if (record) chars += 40 + b64Length(12) + b64Length(record.data.byteLength);
    for (const size of sizes) {
      chars += 80 + String(size.id).length + 2 * b64Length(12) + b64Length(size.meta) + b64Length(size.file);
      if (chars > limit) return false;
    }
    return chars <= limit;
  }

  // Version 1, byte-for-byte the format earlier releases wrote. It cannot hold chunked books.
  function legacy(records, config, created = new Date().toISOString()) {
    if (records.some(r => r.chunks || r.ocr?.length)) throw new Error('Chunked books and recognized text need backup version 2.');
    const payload = {format:FORMAT, version:1, created, config:packConfig(config), books:records.map(r => ({id:r.id, meta:pack(r.meta), file:pack(r.file)}))};
    return new Blob([JSON.stringify(payload)], {type:'application/json'});
  }

  function frame(value) {
    const json = encoder.encode(JSON.stringify(value));
    if (json.length > MAX_FRAME) throw new Error('A backup entry is too large.');
    const length = new Uint8Array(4); new DataView(length.buffer).setUint32(0, json.length, true);
    return [length, json];
  }

  // Recognized (OCR) page text travels after a book's bytes: the book frame says how many pages
  // ({ocr:N}), then N frames {page, iv, data}, each still sealed as stored.
  const recognizedCount = record => record.ocr?.length ? {ocr:record.ocr.length} : {};
  const recognizedFrames = record => (record.ocr || []).flatMap(r => frame({page:r.page, iv:b64(r.iv), data:b64(r.data)}));

  // Version 2. load(id) returns one stored record; only one is held at a time.
  async function stream(config, ids, load, created = new Date().toISOString()) {
    let blob = new Blob([MAGIC, ...frame({format:FORMAT, version:2, created, config:packConfig(config), books:ids.length})]);
    for (const id of ids) {
      const record = await load(id);
      if (!record || record.id !== id) throw new Error('A book changed while the backup was being written. Try again.');
      if (record.chunks) {
        // Chunked book: its stored pieces, in order, still sealed. Either record.parts holds them all, or
        // record.partInfo lists each piece's {book, index, iv, size} and record.partData(index) loads one
        // stored piece {iv, data}, so a large book is written without holding every piece at once.
        const info = record.partInfo ?? record.parts?.map(p => ({book:p.book, index:p.index, iv:p.iv, size:bytesOf(p.data).byteLength}));
        const data = record.partData ?? (async index => record.parts[index]);
        if (!Array.isArray(info) || info.length !== record.chunks.count || info.some((p, i) => p.book !== id || p.index !== i)) throw new Error('A book file is incomplete. Restore it from a backup before backing up.');
        blob = new Blob([blob, ...frame({id, meta:pack(record.meta), chunks:{count:record.chunks.count, bytes:record.chunks.bytes}, file:{segments:info.map(p => ({iv:b64(p.iv), size:p.size}))}, ...recognizedCount(record)})]);
        for (const [index, piece] of info.entries()) {
          const stored = await data(index), bytes = bytesOf(stored?.data ?? new ArrayBuffer(0)), iv = bytesOf(stored?.iv ?? new ArrayBuffer(0));
          if (bytes.byteLength !== piece.size || b64(iv) !== b64(piece.iv)) throw new Error('A book changed while the backup was being written. Try again.');
          blob = new Blob([blob, bytes]);
        }
        blob = new Blob([blob, ...recognizedFrames(record)]);
        continue;
      }
      const data = bytesOf(record.file.data);
      blob = new Blob([blob, ...frame({id, meta:pack(record.meta), file:{segments:[{iv:b64(record.file.iv), size:data.byteLength}]}, ...recognizedCount(record)}), data, ...recognizedFrames(record)]);
    }
    return new Blob([blob, ...frame({end:true, books:ids.length})], {type:'application/octet-stream'});
  }

  // lazy: record where each segment's bytes sit ({iv, offset, size}) instead of reading them, so a large
  // backup can be restored one piece at a time (load(file, segment) reads one later).
  async function readStream(file, lazy = false) {
    let position = MAGIC.length;
    const skip = length => { if (position + length > file.size) throw truncated(); const offset = position; position += length; return offset; };
    const bytes = async (length) => {
      if (position + length > file.size) throw truncated();
      const view = new Uint8Array(await file.slice(position, position + length).arrayBuffer());
      if (view.length !== length) throw truncated();
      position += length; return view;
    };
    const next = async () => {
      const length = new DataView((await bytes(4)).buffer).getUint32(0, true);
      if (!length || length > MAX_FRAME) throw invalid();
      const raw = await bytes(length); // may report truncation
      let value; try { value = JSON.parse(decoder.decode(raw)); } catch { throw invalid(); }
      if (!value || typeof value !== 'object' || Array.isArray(value)) throw invalid();
      return value;
    };
    const header = await next();
    if (header.format !== FORMAT || !Number.isInteger(header.version)) throw invalid();
    if (header.version > 2) throw newer();
    if (header.version !== 2) throw invalid();
    const count = header.books;
    if (!Number.isInteger(count) || count < 0 || count > MAX_BOOKS) throw invalid();
    const config = unpackConfig(header.config), books = [];
    const recognized = async total => {
      if (total === undefined) return [];
      if (!Number.isInteger(total) || total < 0 || total > MAX_PARTS) throw invalid();
      const pages = [];
      for (let n = 0; n < total; n++) { const item = await next(); if (!Number.isInteger(item.page) || item.page < 0) throw invalid(); pages.push({page:item.page, ...unpack(item)}); }
      return pages;
    };
    for (let i = 0; i < count; i++) {
      const entry = await next();
      const id = validId(entry.id), meta = unpack(entry.meta), segments = entry.file?.segments;
      if (!Array.isArray(segments) || !segments.length || segments.length > MAX_PARTS) throw invalid();
      const sealed = segments.map(segment => {
        const iv = unb64(segment?.iv);
        if (iv.length !== 12 || !Number.isInteger(segment.size) || segment.size < 16 || segment.size > MAX_SEGMENT) throw invalid();
        return {iv, size:segment.size};
      });
      if (entry.chunks !== undefined) {
        // Chunked book: one segment per stored piece; each piece carries a 16-byte AES-GCM tag.
        const {count, bytes:plain} = entry.chunks || {};
        if (!Number.isInteger(count) || count !== sealed.length || !Number.isInteger(plain) || plain < 0 || sealed.reduce((n, s) => n + s.size, 0) !== plain + 16 * count) throw invalid();
        const parts = [];
        for (const [index, {iv, size}] of sealed.entries()) parts.push(lazy ? {book:id, index, iv, size, offset:skip(size)} : {book:id, index, iv, data:(await bytes(size)).buffer});
        books.push({id, meta, chunks:{count, bytes:plain}, parts, ocr:await recognized(entry.ocr)});
        continue;
      }
      if (sealed.length > 1) throw newer(); // unknown multi-part layout
      books.push({id, meta, file:lazy ? {iv:sealed[0].iv, size:sealed[0].size, offset:skip(sealed[0].size)} : {iv:sealed[0].iv, data:(await bytes(sealed[0].size)).buffer}, ocr:await recognized(entry.ocr)});
    }
    const trailer = await next();
    if (trailer.end !== true || trailer.books !== count || position !== file.size) throw invalid();
    return finish(config, books);
  }

  function readLegacy(value) {
    if (value?.format !== FORMAT || !Number.isInteger(value.version)) throw invalid();
    if (value.version > 2) throw newer();
    if (value.version !== 1 || !Array.isArray(value.books) || value.books.length > MAX_BOOKS) throw invalid();
    const config = unpackConfig(value.config);
    return finish(config, value.books.map(r => ({id:validId(r?.id), meta:unpack(r.meta), file:unpack(r.file)})));
  }

  // Reads either version from a File or Blob; {lazy:true} indexes a version 2 backup without loading book bytes.
  async function read(file, {lazy = false} = {}) {
    if (!file || !(file.size > 0)) throw invalid();
    const head = new Uint8Array(await file.slice(0, MAGIC.length).arrayBuffer());
    if (head.length === MAGIC.length && head.every((b, i) => b === MAGIC.charCodeAt(i))) return readStream(file, lazy);
    let first = 0; while (first < head.length && (head[first] === 0x20 || head[first] === 0x0a || head[first] === 0x0d || head[first] === 0x09)) first++;
    if (head[first] !== 0x7b) throw invalid(); // version 1 is a JSON object
    if (file.size > MAX_LEGACY_FILE) throw invalid();
    let value; try { value = JSON.parse(await file.text()); } catch { throw invalid(); }
    return readLegacy(value);
  }

  // The bytes of one segment indexed by read(file, {lazy:true}).
  async function load(file, segment) {
    if (segment.data) return segment.data;
    const data = await file.slice(segment.offset, segment.offset + segment.size).arrayBuffer();
    if (data.byteLength !== segment.size) throw truncated();
    return data;
  }

  // A download click reports handoff, not the existence of a file on disk.
  function handoffLabel(receipt,now,android=false) {
    if (android) return 'Last saved backup: unknown on Android. Check the file in your chosen folder.';
    if (receipt===null) return 'No backup download recorded on this library yet. Check your own saved copies.';
    if (!receipt || !Number.isSafeInteger(receipt.handoff) || receipt.handoff<0 || receipt.handoff>now) return 'Last backup download: unknown. Check your saved copies.';
    const days=Math.floor((now-receipt.handoff)/86400000);
    const age=days===0?'today':days===1?'1 day ago':days+' days ago';
    return 'Last backup download requested '+age+' ('+new Date(receipt.handoff).toISOString().slice(0,10)+' UTC). File unverified.'+(days>=30?' Consider exporting a current copy now.':days>=7?' Consider making a fresh copy.':'');
  }
  return Object.freeze({fitsLegacy, legacy, stream, read, load, MAGIC,handoffLabel,PLAIN});
})();
if (typeof module !== 'undefined') module.exports = ThingsBackup;
