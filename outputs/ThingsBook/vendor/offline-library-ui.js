'use strict';
/* Offline Library panel (lazy-loaded on first sidebar click).
 * Everything here either does the work in-app or is labelled manual:
 *  - pack downloads run in-app with progress/pause/resume/cancel/SHA-256;
 *  - compressed-ZIM reading and reader installation are labelled manual
 *    bridges, never faked;
 *  - folder/USB targets need the File System Access API; where the browser
 *    lacks it the panel says so instead of pretending. */
window.ThingsOfflineLibraryUI = (() => {
  const STORE_KEY = 'things-offline-library-v1';
  let L = null, dialog = null, body = null, zim = null, zimName = '';
  const downloads = new Map(); // packId -> PackDownload (live, this session)
  const el = (tag, cls, text) => { const n = document.createElement(tag);
    if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };
  const loadStore = () => { try { return JSON.parse(localStorage.getItem(STORE_KEY)) || {}; } catch { return {}; } };
  const saveStore = s => { try { localStorage.setItem(STORE_KEY, JSON.stringify(s)); } catch { /* quota: panel still works this session */ } };
  async function loadCore() {
    if (window.ThingsOfflineLibrary) return window.ThingsOfflineLibrary;
    await new Promise((res, rej) => { const s = document.createElement('script');
      s.src = 'vendor/offline-library.js'; s.onload = res; s.onerror = rej; document.head.append(s); });
    return window.ThingsOfflineLibrary;
  }
  const supportsFolder = () => typeof window.showDirectoryPicker === 'function';
  const supportsOpfs = () => !!(navigator.storage && navigator.storage.getDirectory);

  async function opfsSink(fileName) {
    const root = await navigator.storage.getDirectory();
    const dir = await root.getDirectoryHandle('offline-library', { create: true });
    const handle = await dir.getFileHandle(fileName, { create: true });
    const writable = await handle.createWritable({ keepExistingData: true });
    return { handle, writable,
      write: (chunk, offset) => writable.write({ type: 'write', position: offset, data: chunk }),
      truncate: size => writable.truncate(size),
      close: () => writable.close(), abort: () => writable.abort() };
  }
  async function folderSink(dirHandle, fileName) {
    const handle = await dirHandle.getFileHandle(fileName, { create: true });
    const writable = await handle.createWritable({ keepExistingData: true });
    return { handle, writable,
      write: (chunk, offset) => writable.write({ type: 'write', position: offset, data: chunk }),
      truncate: size => writable.truncate(size),
      close: () => writable.close(), abort: () => writable.abort() };
  }
  async function pickSaveSink(fileName) {
    if (typeof window.showSaveFilePicker === 'function') {
      const handle = await window.showSaveFilePicker({ suggestedName: fileName });
      const writable = await handle.createWritable();
      return { write: (chunk, offset) => writable.write({ type: 'write', position: offset, data: chunk }),
        truncate: size => writable.truncate(size), close: () => writable.close(), abort: () => writable.abort() };
    }
    // Generated-file fallback: collect in memory (kit files are small) and
    // save via the app save path (Android picker awaited to a real save; a
    // blob anchor saves nothing there). In-app generated file, not a pack
    // download rerouted to a website. Cancel/failure reject from close().
    const chunks = [];
    return { write: async chunk => { chunks.push(chunk.slice()); },
      close: async () => { await window.ThingsDownloadBlob(
        new Blob(chunks, { type: fileName.endsWith('.json') ? 'application/json' : 'text/plain' }),
        fileName); },
      abort: async () => {} };
  }

  function section(title, note) {
    const s = el('section', 'offline-lib-section');
    s.append(el('h3', '', title));
    if (note) s.append(el('p', 'fine', note));
    return s;
  }

  function renderAirplane(host) {
    const store = loadStore(), ready = L.offlineReady(store.records || {});
    const s = section('Airplane proof — readable offline now',
      'A pack counts here only after a finished in-app download whose SHA-256 matched. ' +
      'Test it yourself: airplane mode on, then import/open the pack below.');
    if (!ready.length) s.append(el('p', '', 'Nothing verified yet. Download a pack below, or import a .zim you already have.'));
    for (const r of ready) s.append(el('p', 'fine',
      '✓ ' + r.fileName + ' · ' + L.formatBytes(r.sizeBytes) + ' · verified ' + (r.verifiedAt || '').slice(0, 10) +
      ' · sha256 ' + r.sha256.slice(0, 16) + '…'));
    host.append(s);
  }

  function renderCatalogue(host) {
    const s = section('Pack catalogue — one click downloads inside this app',
      'Sizes, addresses and publisher SHA-256 hashes checked ' + L.CHECKED_AT +
      ' against the Kiwix OPDS catalogue. Clicking Download starts the download here ' +
      '(progress, pause/resume, cancel, SHA-256 verify, install) — never in a browser. ' +
      'Packs over 1 GB ask you to confirm the exact size first.');
    const filter = el('input'); filter.type = 'search'; filter.placeholder = 'Filter packs…';
    filter.setAttribute('aria-label', 'Filter packs');
    const list = el('div', 'offline-lib-list');
    s.append(filter, list); host.append(s);
    const draw = () => {
      list.replaceChildren();
      const q = filter.value.toLowerCase();
      for (const pack of L.CATALOGUE) {
        if (q && !(pack.title + ' ' + pack.group + ' ' + pack.lang).toLowerCase().includes(q)) continue;
        list.append(packCard(pack));
      }
      if (!list.children.length) list.append(el('p', 'fine', 'No packs match that filter.'));
    };
    filter.oninput = draw; draw();
  }

  function packCard(pack) {
    const card = el('article', 'catalog-result offline-lib-card');
    const store = loadStore(), record = (store.records || {})[pack.id];
    card.append(el('h4', '', pack.title));
    card.append(el('p', 'fine', pack.group + ' · ' + pack.lang + ' · ' +
      (pack.articles ? pack.articles.toLocaleString() + ' articles/books · ' : '') +
      L.formatBytes(pack.sizeBytes) + ' · pack dated ' + pack.updated + ' · checked ' + pack.checkedAt));
    card.append(el('p', 'fine', 'Licence: ' + pack.licence));
    card.append(el('p', 'fine', 'Attribution: ' + pack.attribution));
    if (pack.note) card.append(el('p', 'fine', pack.note));
    if (record?.state === 'done' && record.receipt?.ok)
      card.append(el('p', 'fine', '✓ Downloaded and SHA-256 verified ' +
        (record.receipt.verifiedAt || '').slice(0, 10) + ' (' + record.receipt.shaSource + ' hash).'));
    const status = el('p', 'fine'); status.setAttribute('role', 'status');
    const bar = el('progress'); bar.max = 100; bar.value = 0; bar.hidden = true;
    bar.setAttribute('aria-label', 'Download progress for ' + pack.title);
    const row = el('div', 'offline-lib-row');
    const target = el('select'); target.setAttribute('aria-label', 'Download target for ' + pack.title);
    const optApp = el('option', '', supportsOpfs() ? 'Save in this app (browser storage)' : 'Save in this app — NOT available in this browser');
    optApp.value = 'app'; optApp.disabled = !supportsOpfs();
    const optUsb = el('option', '', supportsFolder() ? 'Save to a folder / USB drive I pick' : 'Folder / USB target — NOT available in this browser (manual: use desktop Chrome/Edge, or import after copying)');
    optUsb.value = 'folder'; optUsb.disabled = !supportsFolder();
    target.append(optApp, optUsb);
    if (!supportsOpfs() && supportsFolder()) target.value = 'folder';
    const downloadBtn = el('button', 'primary', 'Download in app'); downloadBtn.type = 'button';
    const pauseBtn = el('button', 'secondary', 'Pause'); pauseBtn.type = 'button'; pauseBtn.hidden = true;
    const cancelBtn = el('button', 'secondary', 'Cancel'); cancelBtn.type = 'button'; cancelBtn.hidden = true;
    const verifyBtn = el('button', 'secondary', 'Verify a copy I have'); verifyBtn.type = 'button';
    row.append(target, downloadBtn, pauseBtn, cancelBtn, verifyBtn);
    card.append(row, bar, status);

    downloadBtn.onclick = async () => {
      try {
        if (L.needsConfirm(pack) &&
            !window.confirm('Download "' + pack.title + '" inside this app?\n\nSize: ' +
              L.formatBytes(pack.sizeBytes) + ' (' + pack.sizeBytes.toLocaleString() + ' bytes)\nLicence: ' +
              pack.licence + '\n\nUse Wi-Fi or wired internet. You can pause and resume.'))
          { status.textContent = 'Not started. Nothing was downloaded.'; return; }
        const warn = L.connectionWarning(navigator.connection, pack.sizeBytes);
        let estimate = null;
        try { estimate = navigator.storage?.estimate ? await navigator.storage.estimate() : null; } catch { /* honest unknown below */ }
        const space = target.value === 'app' ? L.checkSpace(estimate, pack.sizeBytes)
          : { status: 'unknown', note: 'Free space on the picked folder/USB cannot be read by the browser; check the drive shows at least ' + L.formatBytes(pack.sizeBytes) + ' free.' };
        if (space.status === 'insufficient') { status.textContent = space.note; return; }
        status.textContent = [warn, space.note].filter(Boolean).join(' ');
        let sink, existingFile = null;
        const fileName = L.safeFileName(L.fileNameOf(pack.url));
        if (target.value === 'folder') {
          const dir = await window.showDirectoryPicker({ mode: 'readwrite' });
          try { existingFile = await (await dir.getFileHandle(fileName)).getFile(); } catch { /* fresh */ }
          sink = await folderSink(dir, fileName);
        } else {
          try { const root = await navigator.storage.getDirectory();
            const dir = await root.getDirectoryHandle('offline-library');
            existingFile = await (await dir.getFileHandle(fileName)).getFile(); } catch { /* fresh */ }
          sink = await opfsSink(fileName);
        }
        let dl = downloads.get(pack.id);
        if (!dl || dl.state === 'done' || dl.state === 'cancelled') {
          dl = new L.PackDownload(pack, { fetchFn: (u, o) => { if (!u.startsWith('https://lb.download.kiwix.org/zim/')) throw Error('Pack address is not an allowed Kiwix download host; refusing.'); return fetch('https://lb.download.kiwix.org/zim/' + u.split('/zim/')[1], { ...o, credentials: 'omit', referrerPolicy: 'no-referrer' }); },
            sink, onEvent: ev => {
              bar.hidden = false;
              if (ev.percent != null) bar.value = ev.percent;
              status.textContent = ev.state === 'done'
                ? '✓ Done and SHA-256 verified (' + dl.receipt.shaSource + ' hash). Readable offline.'
                : ev.state === 'error' ? '✗ ' + ev.error
                : ev.state + ' — ' + L.formatBytes(ev.received) + ' of ' + L.formatBytes(ev.total) +
                  (ev.percent != null ? ' (' + ev.percent + '%)' : '');
              pauseBtn.hidden = ev.state !== 'downloading';
              cancelBtn.hidden = !(ev.state === 'downloading' || ev.state === 'paused');
              downloadBtn.textContent = ev.state === 'paused' || ev.state === 'error' ? 'Resume in app' : 'Download in app';
              if (ev.state === 'done' || ev.state === 'error' || ev.state === 'paused') {
                const st = loadStore(); st.records = st.records || {};
                st.records[pack.id] = { state: dl.state, received: dl.received, receipt: dl.receipt };
                saveStore(st);
              }
            } });
          downloads.set(pack.id, dl);
          // Resume across sessions: re-hash the partial file already on
          // disk, then Range-resume from its exact size.
          const rec = (loadStore().records || {})[pack.id];
          if (existingFile && existingFile.size > 0 && rec && rec.state !== 'done' &&
              existingFile.size === rec.received) {
            status.textContent = 'Found partial download (' + L.formatBytes(existingFile.size) + '); re-hashing to resume safely…';
            await dl.primeFromExisting(async function* () {
              const step = 4 * 1024 * 1024;
              for (let off = 0; off < existingFile.size; off += step)
                yield new Uint8Array(await existingFile.slice(off, off + step).arrayBuffer());
            }, existingFile.size);
          }
        } else dl.sink = sink;
        downloadBtn.disabled = true;
        await dl.start({ confirmed: true });
        downloadBtn.disabled = false;
      } catch (err) {
        downloadBtn.disabled = false;
        status.textContent = '✗ ' + String(err?.message || err);
      }
    };
    pauseBtn.onclick = () => downloads.get(pack.id)?.pause();
    cancelBtn.onclick = () => { downloads.get(pack.id)?.cancel();
      status.textContent = 'Cancelled. The partial file was not installed as verified.'; };
    verifyBtn.onclick = () => verifyPickedFile(pack, status);
    return card;
  }

  async function hashFile(file, status) {
    const hash = new L.Sha256(); const step = 4 * 1024 * 1024;
    for (let off = 0; off < file.size; off += step) {
      hash.update(new Uint8Array(await file.slice(off, off + step).arrayBuffer()));
      if (status) status.textContent = 'Hashing… ' + Math.floor(Math.min(file.size, off + step) * 100 / file.size) + '%';
    }
    return hash.digestHex();
  }
  function pickFile(accept) {
    return new Promise(resolve => { const input = el('input'); input.type = 'file'; input.accept = accept;
      input.onchange = () => resolve(input.files[0] || null); input.click(); });
  }
  async function verifyPickedFile(pack, status) {
    const file = await pickFile('.zim'); if (!file) return;
    const computed = await hashFile(file, status);
    const receipt = L.verifyReceipt({ id: pack.id, sha256: pack.sha256, shaSource: 'publisher' }, computed, file.size);
    status.textContent = (receipt.ok ? '✓ ' : '✗ ') + receipt.verdict +
      ' Expected ' + (receipt.expectedSha256 || 'unknown') + ' · this file ' + receipt.actualSha256;
    if (receipt.ok) { const st = loadStore(); st.records = st.records || {};
      st.records[pack.id] = { state: 'done', received: file.size,
        receipt: { packId: pack.id, fileName: file.name, sizeBytes: file.size, sha256: computed,
          shaSource: 'publisher', ok: true, verifiedAt: receipt.checkedAt } };
      saveStore(st); }
  }

  function renderImport(host) {
    const s = section('Import & read a .zim pack you already have',
      'Pick or drop a .zim file (from USB, a download, anywhere). Titles and metadata are read here; ' +
      'uncompressed articles open here with scripts and external loads stripped. Compressed clusters ' +
      '(zstd/lzma — most current Kiwix packs) are labelled honestly with the Kiwix-reader bridge; never faked.');
    const drop = el('div', 'offline-lib-drop', 'Drop a .zim file here, or use the button.');
    const pick = el('button', 'secondary', 'Import a .zim file'); pick.type = 'button';
    const status = el('p', 'fine'); status.setAttribute('role', 'status');
    const searchRow = el('div', 'offline-lib-row');
    const query = el('input'); query.type = 'search'; query.placeholder = 'Search article titles…';
    query.setAttribute('aria-label', 'Search article titles');
    const searchBtn = el('button', 'primary', 'Search titles'); searchBtn.type = 'button';
    searchRow.append(query, searchBtn);
    const results = el('div', 'offline-lib-list');
    const readerBox = el('div', 'offline-lib-reader');
    s.append(drop, pick, status, searchRow, results, readerBox); host.append(s);

    async function importFile(file) {
      if (!file) return;
      try {
        status.textContent = 'Reading ' + file.name + ' (' + L.formatBytes(file.size) + ')…';
        const reader = { size: file.size,
          read: async (off, len) => new Uint8Array(await file.slice(off, off + len).arrayBuffer()) };
        zim = await L.openZim(reader); zimName = file.name;
        const meta = zim.metadata || {};
        status.textContent = '✓ ' + (meta.Title || file.name) + ' — ' +
          zim.header.entryCount.toLocaleString() + ' entries' +
          (meta.Language ? ' · ' + meta.Language : '') + (meta.Creator ? ' · ' + meta.Creator : '') +
          '. Search titles below; reading works with the network off.';
        await runSearch('');
      } catch (err) { zim = null; status.textContent = '✗ ' + String(err?.message || err); }
    }
    async function runSearch(q) {
      if (!zim) { status.textContent = 'Import a .zim file first.'; return; }
      const { results: found, scanned, totalEntries, truncated } =
        await L.searchTitles(zim, q, { limit: 50, maxScan: 200000 });
      results.replaceChildren();
      for (const entry of found) {
        const b = el('button', 'secondary offline-lib-title', entry.title); b.type = 'button';
        b.onclick = () => openArticle(entry, readerBox, status);
        results.append(b);
      }
      status.textContent = found.length + ' title(s) shown · scanned ' + scanned.toLocaleString() +
        ' of ' + totalEntries.toLocaleString() + ' entries' +
        (truncated ? ' (scan capped here for speed; a Kiwix reader searches the full index — manual bridge).' : '.');
    }
    pick.onclick = async () => importFile(await pickFile('.zim'));
    drop.ondragover = e => { e.preventDefault(); drop.classList.add('drag'); };
    drop.ondragleave = () => drop.classList.remove('drag');
    drop.ondrop = e => { e.preventDefault(); drop.classList.remove('drag');
      importFile(e.dataTransfer.files[0]); };
    searchBtn.onclick = () => runSearch(query.value);
    query.onkeydown = e => { if (e.key === 'Enter') runSearch(query.value); };
  }
  async function openArticle(entry, readerBox, status) {
    try {
      const article = await L.readArticle(zim, entry);
      readerBox.replaceChildren(el('h4', '', article.title));
      // DOM text view: parse in an inert document, then rebuild only
      // headings/paragraphs/lists as text nodes. No markup is assigned,
      // no scripts/links/media can run or load (CSP frame-src is none).
      const view = el('div', 'offline-lib-article');
      const parsed = new DOMParser().parseFromString(article.html, 'text/html');
      const blocks = parsed.querySelectorAll('h1,h2,h3,h4,h5,h6,p,li,pre,blockquote');
      if (blocks.length) {
        for (const b of blocks) {
          const text = b.textContent.replace(/\s+/g, ' ').trim();
          if (text) view.append(el(b.tagName.toLowerCase(), '', text));
        }
      } else {
        view.append(el('p', '', parsed.body ? parsed.body.textContent.trim() : ''));
      }
      readerBox.append(view);
      status.textContent = 'Reading offline from ' + zimName + ' as formatted text. Links/media were stripped.';
    } catch (err) {
      readerBox.replaceChildren();
      status.textContent = (err.code === 'compressed' ? 'Manual bridge: ' : '✗ ') + String(err?.message || err);
    }
  }

  function renderKit(host) {
    const s = section('Gift USB kit builder',
      'Tick packs, then save the kit manifest (JSON) and README. Saving runs through the in-app ' +
      'download manager shape (progress + SHA-256 receipt) and the files are generated here — no website. ' +
      'Download the packs themselves with the buttons above, onto an exFAT USB drive.');
    const boxes = [];
    for (const pack of L.CATALOGUE) {
      const label = el('label', 'offline-lib-check');
      const box = el('input'); box.type = 'checkbox'; box.value = pack.id;
      label.append(box, document.createTextNode(' ' + pack.title + ' — ' + L.formatBytes(pack.sizeBytes)));
      boxes.push(box); s.append(label);
    }
    const total = el('p', 'fine'); total.setAttribute('role', 'status');
    const row = el('div', 'offline-lib-row');
    const manifestBtn = el('button', 'primary', 'Save kit manifest (JSON)'); manifestBtn.type = 'button';
    const readmeBtn = el('button', 'secondary', 'Save kit README (txt)'); readmeBtn.type = 'button';
    const verifyBtn = el('button', 'secondary', 'Verify a file against this kit'); verifyBtn.type = 'button';
    row.append(manifestBtn, readmeBtn, verifyBtn);
    const checklistBox = el('div');
    s.append(total, row, el('h4', '', 'Airplane-mode proof checklist (ticks are saved on this device)'), checklistBox);
    host.append(s);
    const selected = () => L.CATALOGUE.filter(p => boxes.find(b => b.value === p.id)?.checked);
    const drawTotal = () => { const kit = L.buildKit(selected());
      total.textContent = selected().length + ' pack(s) · total ' + L.formatBytes(kit.manifest.totalBytes) +
        (kit.manifest.fat32Warning ? ' · ⚠ ' + kit.manifest.fat32Warning : '') +
        ' · smallest fitting USB (with headroom): ' +
        (kit.manifest.fitsUsbGB.length ? kit.manifest.fitsUsbGB[0] + ' GB' : 'over 512 GB — split the kit'); };
    boxes.forEach(b => { b.onchange = drawTotal; }); drawTotal();
    const saveKitFile = async (name, text) => {
      if (!selected().length) { total.textContent = 'Tick at least one pack first.'; return; }
      const sink = await pickSaveSink(name);
      const receipt = await L.saveGeneratedFile(name, text, sink,
        ev => { total.textContent = 'Saving ' + name + ' in app… ' + ev.percent + '%'; });
      total.textContent = '✓ Saved ' + receipt.fileName + ' (' + L.formatBytes(receipt.sizeBytes) +
        ') · sha256 ' + receipt.sha256.slice(0, 16) + '… (computed-and-recorded).';
    };
    manifestBtn.onclick = () => saveKitFile('offline-kit-manifest.json', L.buildKit(selected()).manifestJson)
      .catch(err => { total.textContent = '✗ ' + String(err?.message || err); });
    readmeBtn.onclick = () => saveKitFile('offline-kit-README.txt', L.buildKit(selected()).readme)
      .catch(err => { total.textContent = '✗ ' + String(err?.message || err); });
    verifyBtn.onclick = async () => {
      const packs = selected();
      if (!packs.length) { total.textContent = 'Tick the pack(s) in this kit first, then verify a file.'; return; }
      const file = await pickFile('.zim'); if (!file) return;
      const computed = await hashFile(file, total);
      const match = packs.find(p => p.sha256 === computed);
      total.textContent = match
        ? '✓ ' + file.name + ' matches "' + match.title + '" (publisher SHA-256). Safe to gift.'
        : '✗ ' + file.name + ' does not match any ticked pack (sha256 ' + computed + '). Do not gift it as this kit.';
      const st = loadStore(); st.checklist = st.checklist || {};
      if (match) { st.checklist['verify'] = true; saveStore(st); drawChecklist(); }
    };
    function drawChecklist() {
      const store = loadStore(); checklistBox.replaceChildren();
      L.AIRPLANE_CHECKLIST.forEach((step, i) => {
        const label = el('label', 'offline-lib-check');
        const box = el('input'); box.type = 'checkbox';
        box.checked = !!(store.checklist || {})[i] || (i === 2 && !!(store.checklist || {}).verify);
        box.onchange = () => { const st = loadStore(); st.checklist = st.checklist || {};
          st.checklist[i] = box.checked; saveStore(st); };
        label.append(box, document.createTextNode(' ' + step));
        checklistBox.append(label);
      });
    }
    drawChecklist();
  }

  async function open() {
    L = await loadCore();
    if (!dialog) {
      dialog = el('dialog', 'sanctuary-dialog offline-lib-dialog');
      dialog.id = 'offline-library-dialog';
      const heading = el('div', 'dialog-heading');
      const close = el('button', 'secondary', 'Close'); close.type = 'button';
      close.onclick = () => dialog.close();
      heading.append(el('h2', '', 'Offline Library — packs that work with no internet'), close);
      body = el('div', 'offline-lib-body');
      dialog.append(heading, body); document.body.append(dialog);
    }
    if (!document.getElementById('offline-lib-style')) {
      const style = el('style'); style.id = 'offline-lib-style';
      style.textContent = '.offline-lib-dialog{max-width:min(920px,94vw)}.offline-lib-section{margin:1.2rem 0}' +
        '.offline-lib-row{display:flex;flex-wrap:wrap;gap:.5rem;align-items:center;margin:.5rem 0}' +
        '.offline-lib-check{display:block;margin:.3rem 0}.offline-lib-drop{border:2px dashed currentColor;' +
        'border-radius:.6rem;padding:1rem;text-align:center;opacity:.85}.offline-lib-drop.drag{opacity:1}' +
        '.offline-lib-title{display:block;margin:.25rem 0;text-align:left}' +
        '.offline-lib-frame{width:100%;min-height:480px;border:1px solid currentColor;border-radius:.5rem;background:#fff}' +
        '.offline-lib-card progress{width:100%}@media(max-width:640px){.offline-lib-row>*{flex:1 1 100%}}';
      document.head.append(style);
    }
    body.replaceChildren();
    body.append(el('p', 'fine',
      'Whole libraries on a USB drive: Project Gutenberg, Wikipedia, WikiMed, Khan Academy. ' +
      'Download inside this app, verify by SHA-256, read in airplane mode. ' +
      'Pack download records (names/hashes only, no library content) are kept in this browser profile. ' + L.BACKUP_NOTE));
    renderAirplane(body); renderCatalogue(body); renderImport(body); renderKit(body);
    if (!dialog.open) dialog.showModal();
  }
  return { open, _test: { loadStore, saveStore } };
})();
