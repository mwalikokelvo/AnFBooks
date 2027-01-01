'use strict';
/* PDF tools + local photo library (original, local-only).
   Ideas studied from Stirling-PDF / Immich class tools; no code, assets,
   wording or server copied. Nothing leaves this device: no network, no
   account, no face recognition, no cloud sync (a server is not bundled,
   so sync is manual export/import of your own files — labelled as such).
   PDF page operations re-render pages to images through the bundled
   PDF engine, then write a fresh PDF: layout is kept, selectable text
   is not. That limit is stated in the UI before anyone runs it. */
const ThingsPdfPhoto = (() => {
  const enc = new TextEncoder();
  const MAX_FILE = 60 * 1024 * 1024, MAX_PAGES = 300, MAX_PHOTOS = 2000;

  // ---- pure helpers (unit-tested) ----
  function parsePageRange(spec, total) {
    if (!Number.isInteger(total) || total < 1) throw new Error('No pages.');
    const out = [], seen = new Set();
    for (const part of String(spec || '').split(',')) {
      const p = part.trim(); if (!p) continue;
      const m = p.match(/^(\d+)(?:\s*-\s*(\d+))?$/);
      if (!m) throw new Error('Bad page range: ' + p);
      let a = +m[1], b = m[2] ? +m[2] : a;
      if (a < 1 || b < 1 || a > total || b > total) throw new Error('Page out of range: ' + p + ' (document has ' + total + ')');
      const step = a <= b ? 1 : -1;
      for (let i = a; ; i += step) { if (!seen.has(i)) { seen.add(i); out.push(i); } if (i === b) break; }
    }
    if (!out.length) throw new Error('Choose at least one page.');
    if (out.length > MAX_PAGES) throw new Error('Too many pages (max ' + MAX_PAGES + ').');
    return out;
  }
  function inspectPdf(bytes) {
    const head = new TextDecoder('latin1').decode(bytes.slice(0, 1024));
    if (!head.startsWith('%PDF-')) throw new Error('Not a PDF file.');
    const all = new TextDecoder('latin1').decode(bytes);
    const pages = (all.match(/\/Type\s*\/Page(?![s\w])/g) || []).length;
    const title = (all.match(/\/Title\s*\(([^)]{0,200})\)/) || [])[1] || '';
    return { version: head.slice(5, 8), pages, title, encrypted: /\/Encrypt\b/.test(all), bytes: bytes.length };
  }
  // Minimal PDF writer: one JPEG image per page, exact xref offsets.
  function pdfFromJpegs(images) {
    if (!Array.isArray(images) || !images.length) throw new Error('No pages to write.');
    if (images.length > MAX_PAGES) throw new Error('Too many pages (max ' + MAX_PAGES + ').');
    const chunks = []; let len = 0;
    const push = (d) => { const b = typeof d === 'string' ? enc.encode(d) : d; chunks.push(b); len += b.length; };
    const offsets = [];
    push('%PDF-1.4\n%\xe2\xe3\xcf\xd3\n');
    const pageIds = images.map((_, i) => 3 + i * 3);
    const obj = (id, body) => { offsets[id] = len; push(id + ' 0 obj\n'); if (typeof body === 'function') body(); else push(body); push('\nendobj\n'); };
    obj(1, '<< /Type /Catalog /Pages 2 0 R >>');
    obj(2, '<< /Type /Pages /Kids [' + pageIds.map(id => id + ' 0 R').join(' ') + '] /Count ' + images.length + ' >>');
    images.forEach((im, i) => {
      if (!im || !im.jpeg || im.jpeg[0] !== 0xff || im.jpeg[1] !== 0xd8) throw new Error('Page ' + (i + 1) + ' is not a JPEG image.');
      const w = Math.max(1, Math.round(im.width)), h = Math.max(1, Math.round(im.height));
      const pw = Math.min(1440, Math.max(72, Math.round(im.pageWidth || w * 72 / 150)));
      const ph = Math.round(pw * h / w);
      obj(pageIds[i], '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ' + pw + ' ' + ph + '] /Resources << /XObject << /Im ' + (pageIds[i] + 1) + ' 0 R >> >> /Contents ' + (pageIds[i] + 2) + ' 0 R >>');
      obj(pageIds[i] + 1, () => {
        push('<< /Type /XObject /Subtype /Image /Width ' + w + ' /Height ' + h + ' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ' + im.jpeg.length + ' >>\nstream\n');
        push(im.jpeg); push('\nendstream');
      });
      const content = 'q ' + pw + ' 0 0 ' + ph + ' 0 0 cm /Im Do Q';
      obj(pageIds[i] + 2, '<< /Length ' + content.length + ' >>\nstream\n' + content + '\nendstream');
    });
    const xref = len, count = 3 + images.length * 3;
    push('xref\n0 ' + count + '\n0000000000 65535 f \n');
    for (let id = 1; id < count; id++) push(String(offsets[id]).padStart(10, '0') + ' 00000 n \n');
    push('trailer\n<< /Size ' + count + ' /Root 1 0 R >>\nstartxref\n' + xref + '\n%%EOF\n');
    const out = new Uint8Array(len); let at = 0;
    for (const c of chunks) { out.set(c, at); at += c.length; }
    return out;
  }
  function wrapText(text, width) {
    const lines = [];
    for (const para of String(text || '').split(/\r?\n/)) {
      let line = '';
      for (const word of para.split(/\s+/).filter(Boolean)) {
        if ((line + ' ' + word).trim().length > width && line) { lines.push(line); line = word; }
        else line = (line + ' ' + word).trim();
        while (line.length > width) { lines.push(line.slice(0, width)); line = line.slice(width); }
      }
      lines.push(line);
    }
    return lines;
  }
  // Photo catalogue logic (pure): dedupe by hash, search, albums, timeline.
  function photoKey(meta) { return meta.hash; }
  function addPhotos(existing, incoming) {
    const byHash = new Map(existing.map(p => [p.hash, p])); let added = 0, duplicates = 0;
    for (const p of incoming) {
      if (!p.hash || !p.name) throw new Error('Photo is missing its fingerprint or name.');
      if (byHash.has(p.hash)) { duplicates++; continue; }
      if (byHash.size >= MAX_PHOTOS) throw new Error('Photo library is full (' + MAX_PHOTOS + '). Export or delete some first.');
      byHash.set(p.hash, Object.assign({ favourite: false, album: '', tags: [] }, p)); added++;
    }
    return { photos: [...byHash.values()], added, duplicates };
  }
  function searchPhotos(photos, query, album) {
    const q = String(query || '').trim().toLowerCase();
    return photos.filter(p => (!album || p.album === album) &&
      (!q || p.name.toLowerCase().includes(q) || (p.tags || []).some(t => t.toLowerCase().includes(q)) || (p.album || '').toLowerCase().includes(q)))
      .sort((a, b) => (b.takenAt || 0) - (a.takenAt || 0));
  }
  function albumsOf(photos) { return [...new Set(photos.map(p => p.album).filter(Boolean))].sort(); }
  // Minimal EXIF DateTimeOriginal (JPEG APP1) — returns epoch ms or 0.
  function exifTakenAt(bytes) {
    try {
      if (bytes[0] !== 0xff || bytes[1] !== 0xd8) return 0;
      let at = 2;
      while (at + 4 < bytes.length && bytes[at] === 0xff) {
        const marker = bytes[at + 1], size = (bytes[at + 2] << 8) + bytes[at + 3];
        if (marker === 0xe1 && new TextDecoder('latin1').decode(bytes.slice(at + 4, at + 10)) === 'Exif\0\0') {
          const tiff = at + 10, le = bytes[tiff] === 0x49;
          const u16 = o => le ? bytes[o] | bytes[o + 1] << 8 : bytes[o] << 8 | bytes[o + 1];
          const u32 = o => le ? (bytes[o] | bytes[o + 1] << 8 | bytes[o + 2] << 16 | bytes[o + 3] << 24) >>> 0
                               : ((bytes[o] << 24 | bytes[o + 1] << 16 | bytes[o + 2] << 8 | bytes[o + 3]) >>> 0);
          const scan = (dirAt) => {
            const n = u16(dirAt);
            for (let i = 0; i < n; i++) {
              const e = dirAt + 2 + i * 12, tag = u16(e);
              if (tag === 0x8769) { const r = scan(tiff + u32(e + 8)); if (r) return r; }
              if (tag === 0x9003 || tag === 0x0132) {
                const count = u32(e + 4), off = count <= 4 ? e + 8 : tiff + u32(e + 8);
                const s = new TextDecoder('latin1').decode(bytes.slice(off, off + Math.min(count, 20)));
                const m = s.match(/(\d{4}):(\d{2}):(\d{2}) (\d{2}):(\d{2}):(\d{2})/);
                if (m) return new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +m[6]).getTime();
              }
            }
            return 0;
          };
          return scan(tiff + u32(tiff + 4));
        }
        if (marker === 0xda) break;
        at += 2 + size;
      }
    } catch (_) { /* a bad EXIF block must never block import */ }
    return 0;
  }

  // ---- browser side ----
  async function sha256Hex(buf) {
    const d = await crypto.subtle.digest('SHA-256', buf);
    return [...new Uint8Array(d)].map(b => b.toString(16).padStart(2, '0')).join('');
  }
  // Save truth: in the Android shell a blob anchor saves nothing, so route
  // through the user-picker export and resolve only when the shell reports
  // the file actually saved; cancellation/failure reject, never claim Done.
  // Each transfer carries a JS-generated id the shell echoes back, so a
  // stale/late result can never settle the next save; a lost callback
  // rejects honestly after a generous bound (the picker is user-paced).
  // In a browser the blob anchor download is unchanged.
  const TRANSFER_TIMEOUT_MS = 10 * 60 * 1000;
  function transferId() {
    try { return crypto.randomUUID(); } catch (_) { /* older WebView */ }
    return 't-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 12);
  }
  // Types the shell picker accepts, normalised from aliases/extension so a
  // photo is never refused for a spelling (image/jpg, image/x-png, an
  // empty type) the user cannot see or fix.
  function saveType(name, type) {
    const alias = {'image/jpg':'image/jpeg','image/pjpeg':'image/jpeg','image/x-png':'image/png',
      'image/x-ms-bmp':'image/bmp','image/svg':'image/svg+xml','audio/mp3':'audio/mpeg',
      'audio/x-mp3':'audio/mpeg','audio/wave':'audio/wav','audio/x-wav':'audio/wav',
      'text/x-markdown':'text/markdown'};
    const clean = String(type || '').split(';')[0].trim().toLowerCase();
    // A known filename extension wins over a wrong clean type (see
    // save-transfer.js): the extension is what the user sees.
    const byExt = {jpg:'image/jpeg',jpeg:'image/jpeg',png:'image/png',gif:'image/gif',webp:'image/webp',
      heic:'image/heic',heif:'image/heif',svg:'image/svg+xml',bmp:'image/bmp',avif:'image/avif',
      jxl:'image/jxl',ico:'image/x-icon',tif:'image/tiff',tiff:'image/tiff',mp3:'audio/mpeg',
      wav:'audio/wav',pdf:'application/pdf',epub:'application/epub+zip',txt:'text/plain',
      md:'text/markdown',csv:'text/csv',json:'application/json',zip:'application/zip',
      opml:'text/x-opml',html:'text/html',htm:'text/html'};
    const ext = String(name || '').split('.').pop().toLowerCase();
    if (byExt[ext]) return byExt[ext];
    if (alias[clean]) return alias[clean];
    return (clean && clean !== 'application/octet-stream' ? clean : '')
      || 'application/octet-stream';
  }
  async function download(bytes, name, type, options) {
    const bridge = globalThis.ThingsBookAndroid;
    if (bridge && bridge.beginTransfer) {
      const data = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
      const id = transferId(), mime = saveType(name, type);
      const begun = bridge.beginTransfer(name, mime, 'export', id);
      if (begun === 'type')
        throw new Error('This file type (' + mime + ') cannot be saved in the app. Nothing was saved.');
      if (begun !== 'ok') throw new Error('Finish the current file save first.');
      let pickerOpen = false;
      const bound = (options && options.timeoutMs) || TRANSFER_TIMEOUT_MS;
      try {
        // Staging bound (checked per chunk): crossing it cancels staging.
        const stagingStart = Date.now();
        for (let offset = 0; offset < data.length; offset += 96 * 1024) {
          if (Date.now() - stagingStart > bound)
            throw new Error('Staging this file took too long. Nothing was saved; try again.');
          let binary = '';
          const chunk = data.subarray(offset, offset + 96 * 1024);
          for (let i = 0; i < chunk.length; i += 32768)
            binary += String.fromCharCode(...chunk.subarray(i, i + 32768));
          if (!bridge.writeChunk(btoa(binary)))
            throw new Error('Could not stage this file. Check free space.');
        }
        await new Promise((resolve, reject) => {
          let settled = false;
          const finish = fn => { if (settled) return; settled = true; clearTimeout(timer);
            if (globalThis.ThingsTransferResult === handler) globalThis.ThingsTransferResult = null; fn(); };
          const handler = (state, resultId) => { if (resultId !== id) return;
            finish(() => state === 'saved' ? resolve()
              : reject(new Error(state === 'cancelled'
                ? 'Save cancelled. Nothing was saved.'
                : 'Could not save this file. Check free space and try again.'))); };
          // Fresh bound from picker launch; on timeout the staged file
          // stays open for the picker/copy to settle, never cancelled
          // under the user. Later saves honestly say busy until it ends.
          const timer = setTimeout(() => finish(() => reject(new Error(
            'Save result unknown after a long wait. The save was left open: ' +
            'finish it in the picker if it is still showing, then check the ' +
            'location you chose. A new save will say busy until this one ends.'))),
            bound);
          globalThis.ThingsTransferResult = handler;
          try {
            if (bridge.finishTransfer()) pickerOpen = true;
            else finish(() => reject(new Error('Could not open the save picker. Nothing was saved.')));
          } catch (e) { finish(() => reject(e)); }
        });
      } catch (e) {
        if (!pickerOpen) { try { bridge.cancelTransfer(); } catch (_) { /* shell already ended it */ } }
        throw e;
      }
      return;
    }
    const url = URL.createObjectURL(new Blob([bytes], { type }));
    const a = document.createElement('a'); a.href = url; a.download = name; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  }
  async function canvasJpeg(canvas, rotate) {
    let c = canvas;
    if (rotate) {
      c = document.createElement('canvas');
      const swap = rotate % 180 !== 0;
      c.width = swap ? canvas.height : canvas.width; c.height = swap ? canvas.width : canvas.height;
      const ctx = c.getContext('2d');
      ctx.translate(c.width / 2, c.height / 2); ctx.rotate(rotate * Math.PI / 180);
      ctx.drawImage(canvas, -canvas.width / 2, -canvas.height / 2);
    }
    const blob = await new Promise(r => c.toBlob(r, 'image/jpeg', 0.88));
    if (!blob) throw new Error('Could not render a page image.');
    return { jpeg: new Uint8Array(await blob.arrayBuffer()), width: c.width, height: c.height };
  }
  async function loadPdfJs() {
    if (globalThis.ThingsReaderLib && ThingsReaderLib.pdfjs) return ThingsReaderLib.pdfjs;
    await new Promise((resolve, reject) => {
      const s = document.createElement('script'); s.src = 'vendor/reader-libs.js';
      s.onload = resolve; s.onerror = () => reject(new Error('Bundled PDF engine could not load. Images-to-PDF and photo tools still work.'));
      document.head.append(s);
    });
    if (!globalThis.ThingsReaderLib || !ThingsReaderLib.pdfjs) throw new Error('Bundled PDF engine is unavailable in this build.');
    ThingsReaderLib.pdfjs.GlobalWorkerOptions.workerSrc = 'pdf.worker.mjs';
    return ThingsReaderLib.pdfjs;
  }
  // Render chosen pages of one or more PDFs -> fresh PDF (split/merge/rotate/reorder).
  async function pdfPagesToPdf(files, spec, rotate) {
    const pdfjs = await loadPdfJs(); const images = []; const receipts = [];
    for (const file of files) {
      if (file.size > MAX_FILE) throw new Error(file.name + ' is over 60 MB.');
      const data = new Uint8Array(await file.arrayBuffer());
      const info = inspectPdf(data);
      if (info.encrypted) throw new Error(file.name + ' is password-protected; enter its password in the reader first. Nothing was written.');
      const doc = await pdfjs.getDocument({ data }).promise;
      try {
        const wanted = files.length === 1 && spec ? parsePageRange(spec, doc.numPages)
          : Array.from({ length: doc.numPages }, (_, i) => i + 1);
        if (images.length + wanted.length > MAX_PAGES) throw new Error('Too many pages (max ' + MAX_PAGES + ').');
        for (const n of wanted) {
          const page = await doc.getPage(n);
          const view = page.getViewport({ scale: 2 });
          const canvas = document.createElement('canvas');
          canvas.width = Math.ceil(view.width); canvas.height = Math.ceil(view.height);
          await page.render({ canvasContext: canvas.getContext('2d'), viewport: view }).promise;
          const im = await canvasJpeg(canvas, rotate || 0);
          im.pageWidth = view.width / 2; images.push(im);
        }
        receipts.push(file.name + ': ' + wanted.length + ' of ' + doc.numPages + ' pages');
      } finally { await doc.destroy(); }
    }
    return { bytes: pdfFromJpegs(images), receipts, pages: images.length };
  }
  async function imagesToPdf(files) {
    const images = [];
    for (const file of files) {
      if (!/^image\//.test(file.type)) throw new Error(file.name + ' is not an image.');
      if (file.size > MAX_FILE) throw new Error(file.name + ' is over 60 MB.');
      const bmp = await createImageBitmap(file);
      const canvas = document.createElement('canvas'); canvas.width = bmp.width; canvas.height = bmp.height;
      canvas.getContext('2d').drawImage(bmp, 0, 0); bmp.close();
      images.push(await canvasJpeg(canvas, 0));
    }
    return { bytes: pdfFromJpegs(images), pages: images.length };
  }
  function textToPdf(text, title) {
    const lines = wrapText(text, 92).slice(0, 4000);
    const per = 46, pages = [];
    for (let i = 0; i < lines.length; i += per) pages.push(lines.slice(i, i + per));
    if (!pages.length) pages.push(['']);
    // Text pages as real PDF text (Helvetica), not images.
    const chunks = []; let len = 0; const offsets = [];
    const push = d => { const b = enc.encode(d); chunks.push(b); len += b.length; };
    const esc = s => s.replace(/[\\()]/g, '\\$&').replace(/[^\x20-\x7e]/g, '?');
    push('%PDF-1.4\n');
    const ids = pages.map((_, i) => 3 + i * 2);
    const obj = (id, body) => { offsets[id] = len; push(id + ' 0 obj\n' + body + '\nendobj\n'); };
    obj(1, '<< /Type /Catalog /Pages 2 0 R >>');
    obj(2, '<< /Type /Pages /Kids [' + ids.map(id => id + ' 0 R').join(' ') + '] /Count ' + pages.length + ' >>');
    pages.forEach((page, i) => {
      obj(ids[i], '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F /Helvetica >> >> /Contents ' + (ids[i] + 1) + ' 0 R >>'.replace('/F /Helvetica', '/F << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>'));
      const body = 'BT /F 11 Tf 56 736 Td 15 TL ' + page.map(l => '(' + esc(l) + ') Tj T*').join(' ') + ' ET';
      obj(ids[i] + 1, '<< /Length ' + body.length + ' >>\nstream\n' + body + '\nendstream');
    });
    const xref = len, count = 3 + pages.length * 2;
    push('xref\n0 ' + count + '\n0000000000 65535 f \n');
    for (let id = 1; id < count; id++) push(String(offsets[id]).padStart(10, '0') + ' 00000 n \n');
    push('trailer\n<< /Size ' + count + ' /Root 1 0 R >>\nstartxref\n' + xref + '\n%%EOF\n');
    const out = new Uint8Array(len); let at = 0;
    for (const c of chunks) { out.set(c, at); at += c.length; }
    return { bytes: out, pages: pages.length, title: title || '' };
  }

  // Photo store: IndexedDB, blobs stay on this device.
  function photoDb() {
    return new Promise((resolve, reject) => {
      const req = indexedDB.open('thingsbook-photos', 1);
      req.onupgradeneeded = () => req.result.createObjectStore('photos', { keyPath: 'hash' });
      req.onsuccess = () => resolve(req.result); req.onerror = () => reject(req.error);
    });
  }
  async function photoStore(mode, run) {
    const db = await photoDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction('photos', mode), store = tx.objectStore('photos');
      const req = run(store);
      tx.oncomplete = () => resolve(req && req.result); tx.onerror = () => reject(tx.error);
    });
  }
  const listPhotos = async () => (await photoStore('readonly', s => s.getAll())) || [];
  async function importPhotos(files) {
    const incoming = [];
    for (const file of files) {
      if (!/^image\//.test(file.type)) throw new Error(file.name + ' is not an image. Nothing imported.');
      if (file.size > MAX_FILE) throw new Error(file.name + ' is over 60 MB. Nothing imported.');
      const buf = await file.arrayBuffer();
      incoming.push({ hash: await sha256Hex(buf), name: file.name, type: file.type, size: file.size,
        takenAt: exifTakenAt(new Uint8Array(buf)) || file.lastModified || Date.now(), blob: file });
    }
    const merged = addPhotos(await listPhotos(), incoming);
    for (const p of merged.photos) await photoStore('readwrite', s => s.put(p));
    return merged;
  }

  return Object.freeze({ parsePageRange, inspectPdf, pdfFromJpegs, wrapText, addPhotos, searchPhotos,
    albumsOf, exifTakenAt, pdfPagesToPdf, imagesToPdf, textToPdf, listPhotos, importPhotos,
    savePhoto: p => photoStore('readwrite', s => s.put(p)),
    deletePhoto: hash => photoStore('readwrite', s => s.delete(hash)), download, photoKey, saveType });
})();
if (typeof module !== 'undefined') module.exports = ThingsPdfPhoto;
