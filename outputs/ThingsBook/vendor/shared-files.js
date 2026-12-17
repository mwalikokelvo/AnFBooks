'use strict';
// Books opened with, or shared to, ThingsBook on Android ("Open with", the share sheet). MainActivity keeps
// each incoming file as a one-time ticket; once the library is unlocked and idle, they are fetched from
// /shared-file (streamed from the sending app, readable once) and the usual import dialog opens with them
// selected, so shelf and details can still be chosen. Nothing is imported without that confirmation.
const ThingsSharedFiles = (() => {
  const MAX = 20;
  // The largest book import accepts at all (a 500 MB PDF, app.js). A
  // shared file is judged against it BEFORE and WHILE it streams in:
  // before this, another app could share multi-gigabyte files and the
  // size check only ran after the whole blob was in memory. The native
  // side caps the same stream too (MainActivity.sharedFile).
  const MAX_BYTES = 500 * 1024 * 1024;
  async function cappedBlob(response, limit = MAX_BYTES) {
    if (!response.body?.getReader) { const blob = await response.blob(); if (blob.size > limit) throw new Error('shared file too large'); return blob; }
    const reader = response.body.getReader(), parts = []; let total = 0;
    for (;;) {
      const {done, value} = await reader.read();
      if (done) break;
      total += value.length;
      if (total > limit) { await reader.cancel().catch(() => {}); throw new Error('shared file too large'); }
      parts.push(value);
    }
    return new Blob(parts);
  }
  const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
  const ready = () => typeof key !== 'undefined' && !!key && !busy && !document.getElementById('upload-dialog')?.open;
  let native = null, running = false, again = false;

  async function receive() {
    if (!native) return;
    if (running) { again = true; return; }  // files that arrive meanwhile are picked up right after
    running = true; again = false;
    try {
      while (!ready()) await wait(500);  // locked, saving, or another import open: try again shortly
      let list = [];
      try { list = JSON.parse(native.sharedFiles() || '[]'); } catch { list = []; }
      if (!Array.isArray(list) || !list.length) return;
      const files = [], failed = [];
      for (const item of list.slice(0, MAX)) {
        const name = String(item?.name || 'Shared book').slice(0, 200);
        try {
          if (!/^[a-f0-9-]{36}$/.test(String(item?.ticket))) throw new Error('invalid ticket');
          if (Number(item?.size) > MAX_BYTES) throw new Error('shared file too large'); // declared size; the stream is capped too
          const response = await fetch('/shared-file?ticket=' + encodeURIComponent(item.ticket), {credentials:'omit', cache:'no-store', referrerPolicy:'no-referrer'});
          if (!response.ok) throw new Error(String(response.status));
          files.push(new File([await cappedBlob(response)], name));
        } catch { failed.push(name); }
      }
      while (!ready()) await wait(500);
      if (files.length) openUpload(files);
      if (failed.length) toast(`Could not open ${failed.length === 1 ? 'this shared file' : 'these shared files'}: ${failed.slice(0, 5).join(', ')}. Share ${failed.length === 1 ? 'it' : 'them'} again.`);
    } finally {
      running = false;
      if (again) setTimeout(receive, 0);
    }
  }

  function attach(bridge) {
    if (!bridge?.sharedFiles) return false;
    native = bridge;
    window.nativeSharedFiles = receive;  // called by MainActivity when files arrive while the app is open
    setTimeout(receive, 0);              // files that started the app
    return true;
  }

  attach(window.ThingsBookAndroid);
  return Object.freeze({attach, receive, cappedBlob, MAX_BYTES});
})();
if (typeof module !== 'undefined') module.exports = ThingsSharedFiles;
