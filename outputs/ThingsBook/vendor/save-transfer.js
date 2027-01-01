'use strict';
/* Android save transfer, loaded on first save so unlock stays lean.
   Each save carries a JS-generated id the shell echoes back: a stale or
   late result can never settle the next save. Staging is bounded and
   a staging timeout cancels it; once the picker is open the bound only
   stops the wait, never cancels the staged file under the user (the
   picker result settles it, later saves honestly say busy). "Saved" is
   reported only when the shell confirms this transfer's chosen file was fully
   written; cancellation/failure reject, never claim a save. */
(function (global) {
  const TRANSFER_TIMEOUT_MS = 10 * 60 * 1000;
  function transferId() {
    try { return crypto.randomUUID(); } catch (_) { /* older WebView */ }
    return 't-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 12);
  }
  // Normalise type aliases/extension to what the shell picker accepts,
  // so a photo or voice file is never refused for a spelling the user
  // cannot see or fix.
  function saveMime(filename, type) {
    const clean = String(type || '').split(';')[0].trim().toLowerCase();
    const alias = {'image/jpg':'image/jpeg','image/pjpeg':'image/jpeg','image/x-png':'image/png',
      'image/x-ms-bmp':'image/bmp','image/svg':'image/svg+xml','audio/mp3':'audio/mpeg',
      'audio/x-mp3':'audio/mpeg','audio/wave':'audio/wav','audio/x-wav':'audio/wav',
      'text/x-markdown':'text/markdown'};
    // A known filename extension wins over a wrong clean type (a fetched
    // .epub typed text/html, an .opml typed text/xml): the extension is
    // what the user sees and what the picker must accept.
    const ext = String(filename || '').split('.').pop().toLowerCase();
    const byExt = {jpg:'image/jpeg',jpeg:'image/jpeg',png:'image/png',gif:'image/gif',
      webp:'image/webp',heic:'image/heic',heif:'image/heif',bmp:'image/bmp',avif:'image/avif',
      jxl:'image/jxl',svg:'image/svg+xml',ico:'image/x-icon',
      tif:'image/tiff',tiff:'image/tiff',mp3:'audio/mpeg',wav:'audio/wav',pdf:'application/pdf',
      epub:'application/epub+zip',txt:'text/plain',md:'text/markdown',csv:'text/csv',
      json:'application/json',zip:'application/zip',opml:'text/x-opml',
      html:'text/html',htm:'text/html'};
    if (byExt[ext]) return byExt[ext];
    if (alias[clean]) return alias[clean];
    return (clean && clean !== 'application/octet-stream' ? clean : '')
      || 'application/octet-stream';
  }
  function b64(buffer) {
    const bytes = new Uint8Array(buffer); let binary = '';
    for (let i = 0; i < bytes.length; i += 32768)
      binary += String.fromCharCode(...bytes.subarray(i, i + 32768));
    return btoa(binary);
  }
  async function nativeTransfer(blob, filename, mode, current = () => true,
      timeoutMs = TRANSFER_TIMEOUT_MS) {
    if (!current()) throw new Error('File save cancelled.');
    const bridge = global.ThingsBookAndroid, id = transferId(), mime = saveMime(filename, blob.type);
    const begun = bridge.beginTransfer(filename, mime, mode, id);
    if (begun === 'type')
      throw new Error('This file type (' + mime + ') cannot be saved in the app. Nothing was saved.');
    if (begun !== 'ok') throw new Error('Finish the current file save first.');
    let pickerOpen = false;
    try {
      // Staging bound: a hung read rejects and cancels the staged file.
      let aborted = false, stageTimer;
      const staging = (async () => {
        for (let offset = 0; offset < blob.size; offset += 96 * 1024) {
          const chunk = await blob.slice(offset, offset + 96 * 1024).arrayBuffer();
          if (aborted || !current()) throw new Error('File save cancelled.');
          if (!bridge.writeChunk(b64(chunk)))
            throw new Error('Could not stage this file. Check free space.');
        }
        if (aborted || !current()) throw new Error('File save cancelled.');
      })();
      try {
        await Promise.race([staging, new Promise((_, reject) => {
          stageTimer = setTimeout(() => { aborted = true; reject(new Error(
            'Staging this file took too long. Nothing was saved; try again.')); }, timeoutMs);
        })]);
      } finally { clearTimeout(stageTimer); }
      // Fresh bound from picker launch. On timeout the staged file is
      // left open for the picker/copy to settle; cancelling here would
      // destroy a save the user may still complete.
      await new Promise((resolve, reject) => {
        let settled = false;
        const finish = fn => { if (settled) return; settled = true; clearTimeout(timer);
          if (global.ThingsTransferResult === handler) global.ThingsTransferResult = null; fn(); };
        const handler = (state, resultId) => { if (resultId !== id) return;
          finish(() => state === 'saved' ? resolve()
            : reject(new Error(state === 'cancelled' ? 'Save cancelled. Nothing was saved.'
              : 'Could not save this file. Check free space and try again.'))); };
        const timer = setTimeout(() => finish(() => reject(new Error(
          'Save result unknown after a long wait. The save was left open: ' +
          'finish it in the picker if it is still showing, then check the ' +
          'location you chose. A new save will say busy until this one ends.'))),
          timeoutMs);
        global.ThingsTransferResult = handler;
        try {
          if (bridge.finishTransfer()) pickerOpen = true;
          else finish(() => reject(new Error('Could not finish staging this file.')));
        } catch (e) { finish(() => reject(e)); }
      });
    } catch (e) {
      if (!pickerOpen) { try { bridge.cancelTransfer(); } catch (_) { /* keep real error */ } }
      throw e;
    }
  }
  const api = {nativeTransfer, saveMime};
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  global.ThingsSaveTransfer = api;
})(typeof window !== 'undefined' ? window : globalThis);
