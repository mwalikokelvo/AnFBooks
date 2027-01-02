'use strict';
const $ = id => document.getElementById(id);
const DB_NAME = 'thingsbook-encrypted-v1', DB_VERSION = 4;
// PDFs are streamed at import and opened by byte range, so they may be larger; other formats are
// still read whole when imported and opened.
const MAX_FILE = 100 * 1024 * 1024, MAX_PDF = 500 * 1024 * 1024;
const isPdfFile = async file => { try { return new TextDecoder().decode(new Uint8Array(await file.slice(0,1024).arrayBuffer())).includes('%PDF-'); } catch { return false; } };
const encoder = new TextEncoder(), decoder = new TextDecoder();
const STATUS_VIEWS = {reading:{name:'Currently reading',group:'One chapter at a time',empty:'Open a book to begin your next chapter.'},unread:{name:'To read',group:'Waiting on your shelf',empty:'Every book here has been opened. Add a new one to read.'},finished:{name:'Finished',group:'Read and remembered',empty:'Books you finish will gather here.'}};
let db, config, key, books = [], shelves = [], filter = 'all', tagFilter = '', view = 'shelf',libraryPage=0,libraryQuery='';
let pendingBackup = null, activeBook = null, readerUrl = null, busy = false, idleTimer;
let metadataQueue = Promise.resolve(), pendingLock = null;
let storagePreview=0;
let libraryNeedsRender=false,searchTimer,importRun=null;
let hasDeviceAccess = false;
const palette = ['#31534a','#71564d','#8b754c','#5a637b','#747f59','#765668'];
function el(tag, className, text) { const node = document.createElement(tag); if (className) node.className = className; if (text !== undefined) node.textContent = text; return node; }
function toast(message) { $('toast').textContent = message; $('toast').classList.add('visible'); clearTimeout(toast.timer); toast.timer = setTimeout(() => $('toast').classList.remove('visible'), 5000); }
// error-guard:start
// Last-resort handler: an error nobody caught shows one short, generic toast instead of failing silently.
// Known harmless cases (a PDF page drawing that was cancelled on purpose, browser layout notices, aborted
// requests) are ignored. The toast never shows the error text, which could contain book content.
const BENIGN_ERROR_NAMES = new Set(['RenderingCancelledException', 'AbortException', 'AbortError']);
const BENIGN_ERROR_TEXT = /rendering cancelled|transport destroyed|worker was terminated|ResizeObserver loop|the operation was aborted/i;
function isBenignError(reason) {
  if (reason == null) return true;
  const name = typeof reason === 'object' ? String(reason.name || '') : '', message = typeof reason === 'object' ? String(reason.message || '') : String(reason);
  return BENIGN_ERROR_NAMES.has(name) || BENIGN_ERROR_TEXT.test(message);
}
let lastErrorToast = 0;
function reportUnexpectedError(reason) {
  if (isBenignError(reason)) return;
  try { console.error(reason); } catch {}
  const now = Date.now(); if (now - lastErrorToast < 10000) return; lastErrorToast = now;
  toast('Something went wrong. Your library is safe; if this keeps happening, lock and unlock AnF Books or restart it.');
}
if (typeof window.addEventListener === 'function') {
  window.addEventListener('unhandledrejection', e => reportUnexpectedError(e.reason));
  window.addEventListener('error', e => { if (e.target && e.target !== window) return; reportUnexpectedError(e.error || e.message); });
}
// error-guard:end
function size(bytes) { return bytes < 1024 ? `${bytes} B` : bytes < 1048576 ? `${(bytes / 1024).toFixed(1)} KB` : `${(bytes / 1048576).toFixed(1)} MB`; }
function b64(buffer) { const bytes = new Uint8Array(buffer); let s = ''; for (let i = 0; i < bytes.length; i += 32768) s += String.fromCharCode(...bytes.subarray(i, i + 32768)); return btoa(s); }
function unb64(text) { const s = atob(text), result = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) result[i] = s.charCodeAt(i); return result; }
const derive = ThingsVault.derive;
const seal = (data, vaultKey = key) => ThingsVault.seal(data, vaultKey);
const unseal = (record, vaultKey = key) => ThingsVault.unseal(record, vaultKey);
const sealJSON = value => ThingsVault.sealJSON(value, key);
const readJSON = (record, vaultKey = key) => ThingsVault.readJSON(record, vaultKey);
function request(req) { return new Promise((resolve,reject) => { req.onsuccess = () => resolve(req.result); req.onerror = () => reject(req.error); }); }
function transaction(stores, action) { return new Promise((resolve,reject) => { const tx = db.transaction(stores, 'readwrite'); tx.oncomplete = resolve; tx.onerror = event => reject(tx.error || event.target?.error || new Error('Storage transaction failed')); tx.onabort = () => reject(tx.error || new Error('Storage transaction cancelled')); try { action(tx); } catch (e) { tx.abort(); reject(e); } }); }
async function getRecord(id) { return request(db.transaction('books').objectStore('books').get(id)); }
async function allRecords() { return request(db.transaction('books').objectStore('books').getAll()); }
// Chunked books (ThingsChunks): pieces live in the "chunks" store under [bookId, index].
const chunkRange = id => IDBKeyRange.bound([id,0],[id,Number.MAX_SAFE_INTEGER]);
async function getChunk(id,index) { return request(db.transaction('chunks').objectStore('chunks').get([id,index])); }
async function removeChunks(id) { await transaction(['chunks'],tx => tx.objectStore('chunks').delete(chunkRange(id))); }
// Deletes a book record and its pieces together.
function deleteBooks(tx,ids) { for (const id of ids) { tx.objectStore('books').delete(id); tx.objectStore('chunks').delete(chunkRange(id)); if (tx.objectStoreNames?.contains?.('ocr') ?? true) tx.objectStore('ocr').delete(chunkRange(id)); } }
// Recognized (OCR) page text, kept per book and page and sealed with the library key. The book id and page are
// sealed inside and checked when read, so a record moved to another book or page is ignored.
async function saveRecognizedPage(id,page,value) { const vaultKey = key; if (!vaultKey || !books.some(b => b.id === id) || !Number.isInteger(page) || page < 0) return; const sealed = await ThingsVault.sealJSON({book:id,page,text:String(value?.text || '').slice(0,40000),confidence:Number(value?.confidence) || 0},vaultKey); if (key !== vaultKey) return; await transaction(['ocr'],tx => tx.objectStore('ocr').put({book:id,page,...sealed})); }
async function loadRecognizedPage(id,page) { const vaultKey = key; if (!vaultKey || !Number.isInteger(page)) return null; const record = await request(db.transaction('ocr').objectStore('ocr').get([id,page])); if (!record) return null; try { const value = await ThingsVault.readJSON(record,vaultKey); return value.book === id && value.page === page && typeof value.text === 'string' && value.text ? {text:value.text,confidence:value.confidence} : null; } catch { return null; } }
// Pieces whose book record never got written (an interrupted import) are removed after unlock.
// Books still being imported are skipped: their record is written only after their pieces.
const importingBooks = new Set();
// Recognized text whose book no longer exists is removed after unlock.
async function removeOrphanRecognizedText() { const keys = await request(db.transaction('ocr').objectStore('ocr').getAllKeys()), ids = new Set(await request(db.transaction('books').objectStore('books').getAllKeys())); const orphans = [...new Set(keys.map(k => k[0]))].filter(id => !ids.has(id)); if (orphans.length) await transaction(['books','ocr'],tx => { for (const id of orphans) { const check = tx.objectStore('books').get(id); check.onsuccess = () => { if (!check.result) tx.objectStore('ocr').delete(chunkRange(id)); }; } }); return orphans.length; }
async function removeOrphanChunks() { const keys = await request(db.transaction('chunks').objectStore('chunks').getAllKeys()), ids = await request(db.transaction('books').objectStore('books').getAllKeys()); const known = new Set(ids), candidates = [...new Set(keys.map(k => k[0]))].filter(id => !known.has(id) && !importingBooks.has(id)); let removed = 0;
  // Re-check inside one books+chunks transaction, which IndexedDB orders against an import's record write.
  if (candidates.length) await transaction(['books','chunks'],tx => { for (const id of candidates) { const check = tx.objectStore('books').get(id); check.onsuccess = () => { if (!check.result && !importingBooks.has(id)) { tx.objectStore('chunks').delete(chunkRange(id)); removed++; } }; } }); return removed; }
// Books stored by earlier releases (one whole sealed file) are converted to chunks in the background,
// one at a time while the app is idle, so later progress and note saves stop rewriting the whole file.
// The record swap runs on metadataQueue, like updateBook, keeps the record's latest metadata and gives up
// (leaving the book exactly as it was) if the file changed, the book was removed, the library locked or
// another operation such as a backup is running.
const sameBytes = (a,b) => a.length === b.length && a.every((value,index) => value === b[index]);
async function migrateOneBook(id,vaultKey) {
  const before = await getRecord(id);
  if (!before?.file || !vaultKey || key !== vaultKey) return false;
  const plain = await unseal(before.file,vaultKey);
  importingBooks.add(id);
  try {
    await removeChunks(id);
    const chunks = await ThingsChunks.write(plain,vaultKey,id,part => transaction(['chunks'],tx => tx.objectStore('chunks').put(part)));
    new Uint8Array(plain).fill(0);
    const swap = metadataQueue.catch(() => {}).then(async () => {
      if (busy || key !== vaultKey) throw new Error('Book conversion paused.');
      const latest = await getRecord(id);
      if (!latest?.file || !sameBytes(new Uint8Array(latest.file.iv),new Uint8Array(before.file.iv))) throw new Error('Book changed during conversion.');
      await transaction(['books'],tx => tx.objectStore('books').put({id,meta:latest.meta,chunks}));
    });
    metadataQueue = swap.catch(() => {});
    await swap; return true;
  } catch (error) { await removeChunks(id).catch(() => {}); throw error; }
  finally { importingBooks.delete(id); }
}
let migrationRun = 0;
async function migrateBooks() {
  const run = ++migrationRun, vaultKey = key, pause = ms => new Promise(resolve => setTimeout(resolve,ms));
  const active = () => run === migrationRun && key === vaultKey;
  await pause(5000); if (!active()) return 0;
  const pending = (await recordSizes()).filter(size => !size.chunked).map(size => size.id);
  let converted = 0;
  for (const id of pending) {
    while (busy && active()) await pause(2000);
    if (!active()) break;
    try { if (await migrateOneBook(id,vaultKey)) converted++; } catch { /* left as a whole-file book; retried next unlock */ }
    await pause(1000);
  }
  return converted;
}
// Books saved before fingerprints existed get one in the background, so later imports can spot them.
// Converted books (Kindle, Word, ...) store an EPUB, not the original file, so they cannot be matched.
// Once per book: clean titles/authors imported before 1.14.1. Books whose details the reader edited
// (or that were already tidied) are left alone.
async function tidyBookDetails() {
  if (!window.ThingsMetadata) return 0; let changed = 0;
  for (const book of books.filter(b => !b.detailsTidied)) {
    const tidy = ThingsMetadata.tidy({title:book.title,author:book.author});
    if (tidy.title !== book.title || tidy.author !== book.author) { try { await updateBook(book.id,{title:tidy.title,author:tidy.author,detailsTidied:1}); changed++; } catch {} }
  }
  return changed;
}
async function fingerprintBooks() {
  if (typeof ThingsFingerprint === 'undefined') return 0;
  const run = migrationRun, vaultKey = key, pause = ms => new Promise(resolve => setTimeout(resolve,ms));
  const active = () => run === migrationRun && key === vaultKey;
  let added = 0;
  for (const book of books.filter(b => !b.fingerprint && !b.sourceFormat)) {
    while (busy && active()) await pause(2000);
    if (!active()) break;
    try {
      const source = await bookSource(book.id); if (!source) continue;
      const fingerprint = await ThingsFingerprint.of(source);
      if (active() && books.some(b => b.id === book.id)) { await updateBook(book.id,{fingerprint}); added++; }
    } catch { /* tried again at the next unlock */ }
    await pause(300);
  }
  return added;
}
async function allMetadata() { return new Promise((resolve,reject) => {
  const summaries = [], cursor = db.transaction('books').objectStore('books').openCursor();
  cursor.onerror = () => reject(cursor.error);
  cursor.onsuccess = () => { const current = cursor.result; if (!current) { resolve(summaries); return; }
    summaries.push({id:current.value.id,meta:current.value.meta}); current.continue();
  };
}); }
function storageError(e) { return e?.name === 'QuotaExceededError' ? 'Your browser storage is full. Export a backup, then free some space.' : 'Could not save this change. Your existing library is intact. Try again.'; }
async function saveShelves(next) { const updated = {...config, library:await sealJSON(next)}; await transaction(['settings'], tx => tx.objectStore('settings').put(updated,'vault')); config = updated; shelves = next; }
// Persist voice/library preferences (read-aloud style, reading theme,
// reading session) in the vault's settings record — the same store
// saveShelves writes, one plain field per preference, no new store.
// Fire-and-forget from voice answers; a failed write leaves the
// in-memory value in place, and nothing is written while locked.
async function saveLibrarySettings(patch) {
  if (typeof config === 'undefined' || !config) return;
  if (typeof key !== 'undefined' && !key) return;
  const updated = {...config, ...patch};
  await transaction(['settings'], tx => tx.objectStore('settings').put(updated, 'vault'));
  config = updated;
}
// The pronunciation dictionary: profile-wide, stored in the vault settings
// record via saveLibrarySettings, one plain field. The reader reads it
// through this bridge and edits it from the reader; the page text itself
// never changes, only what the voices say.
window.ThingsPronunciation={
  async load(){return config?.pronunciationDictionary||[];},
  async save(entries){await saveLibrarySettings({pronunciationDictionary:entries});},
};
// Shelf lifecycle: renaming changes only the name, deleting moves the shelf's books to another shelf
// and never deletes a book. Removing the last shelf creates the default shelf a new library starts with.
const DEFAULT_SHELF_NAME = 'My collection';
function shelfNameError(value, id) {
  const name = String(value ?? '').trim();
  if (!name) return { error: 'Enter a shelf name.' };
  if (name.length > 80) return { error: 'Shelf names are at most 80 characters.' };
  if (!shelves.some(s => s.id === id)) return { error: 'That shelf no longer exists.' };
  if (shelves.some(s => s.id !== id && s.name.trim().toLowerCase() === name.toLowerCase())) return { error: 'Another shelf already has that name.' };
  return { name };
}
async function renameShelf(id, value) {
  if (!key) return { error: 'Open your library first.' };
  const check = shelfNameError(value, id);
  if (check.error) return check;
  await saveShelves(shelves.map(s => s.id === id ? {...s, name: check.name} : s));
  render();
  return { name: check.name };
}
async function deleteShelf(id) {
  if (!key) return { error: 'Open your library first.' };
  const shelf = shelves.find(s => s.id === id);
  if (!shelf) return { error: 'That shelf no longer exists.' };
  let next = shelves.filter(s => s.id !== id);
  let target = next.find(s => s.name.toLowerCase() === DEFAULT_SHELF_NAME.toLowerCase()) || next[0];
  if (!target) { target = { id: crypto.randomUUID(), name: DEFAULT_SHELF_NAME }; next = [target]; }
  const moving = books.filter(b => b.shelfId === id);
  for (const book of moving) await updateBook(book.id, { shelfId: target.id });
  await saveShelves(next);
  if (filter === id) filter = target.id;
  libraryPage = 0;
  render();
  return { shelf, target, moved: moving.length };
}
function gateState() {
  const needsSecret = !!pendingBackup || (!!config && !hasDeviceAccess);
  $('gate-description').textContent = pendingBackup ? 'Enter the recovery code or original password for this encrypted backup.' : needsSecret ? 'Enter your current password once to enable password-free access on this device. Your books stay encrypted.' : config ? 'Your place is saved. Open your library whenever you are ready.' : 'Make a home for your books. No password to create or remember on this device.';
  $('password-wrap').hidden = !needsSecret; $('password').required = needsSecret;
  $('confirm-wrap').hidden = true; $('confirm-password').required = false;
  $('password').autocomplete = 'current-password';
  $('password-note').textContent = 'Anyone using this device profile can open the library. Encrypted backups need a recovery code; save it separately before moving devices or clearing app data.';
  $('unlock-button').textContent = pendingBackup ? 'Verify and restore →' : config ? 'Open my library →' : 'Create my library →';
  $('cancel-restore').hidden = !pendingBackup;
  $('gate-error').textContent = ''; $('password').value = ''; $('confirm-password').value = '';
}
function resetIdle() { if (!key) return; clearTimeout(idleTimer); idleTimer = setTimeout(() => { if (busy || (typeof ThingsReader !== 'undefined' && ThingsReader.isSpeaking())) resetIdle(); else { lock(); toast('Library closed after 15 minutes of inactivity. Open it to continue.'); } },15 * 60 * 1000); }
async function closeReader() { if (typeof ThingsReader !== 'undefined') await ThingsReader.close(); window.ThingsKosync?.closed(); $('reader-content').replaceChildren(); if (readerUrl) URL.revokeObjectURL(readerUrl); readerUrl = null; }
async function lock() {
  pauseImport();window.ThingsBackground?.clear();window.ThingsProviders?.clear();window.ThingsDiscovery?.clear();window.ThingsReadingSources?.clear();window.ThingsReaderGestures?.reset();window.ThingsPrivacy?.show();window.ThingsNativeSearch?.clear();if(typeof ThingsReader!=='undefined')ThingsReader.stop();window.ThingsBookDesktop?.stopSpeech?.();window.ThingsBookAndroid?.stopSpeech?.();
  if(busy){if(!pendingLock)pendingLock=new Promise(resolve=>{const retry=()=>{if(busy){setTimeout(retry,100);return;}pendingLock=null;lock().then(resolve);};setTimeout(retry,100);});return pendingLock;}
  busy = true; try { await closeReader(); window.ThingsKosync?.clear(); await metadataQueue; document.querySelectorAll('dialog[open]').forEach(d => d.close()); key = null; clearTimeout(searchTimer);searchTimer=null;libraryNeedsRender=false;storagePreview++; $('upload-storage').textContent=''; $('backup-storage').textContent=''; $('import-status').textContent=''; $('upload-error').textContent=''; $('import-progress').hidden=true; books = []; shelves = []; activeBook = null;window.ThingsSanctuary?.locked(); $('backup-recovery').value = ''; $('book-detail').replaceChildren(); $('shelves').replaceChildren(); $('shelf-nav').replaceChildren(); $('continue-reading').replaceChildren(); $('upload-form').reset(); $('search').value = ''; clearTimeout(idleTimer); $('app').hidden = true; $('gate').hidden = false; gateState();window.ThingsPrivacy?.hide(); (hasDeviceAccess && !pendingBackup ? $('unlock-button') : $('password')).focus(); } catch {window.ThingsPrivacy?.failed(); toast('Could not save your reading position. Retry locking after checking free space.'); } finally { busy = false; } }
async function unlock(event) {
  event.preventDefault(); if (busy) return; busy = true; $('unlock-button').disabled = true; $('gate-error').textContent = '';
  try {
    let password = $('password').value;
    if (!config && !pendingBackup && password && password !== $('confirm-password').value) throw new Error('The passwords do not match.');
    const source = pendingBackup?.config || config;
    const salt = source?.salt || crypto.getRandomValues(new Uint8Array(16));
    let candidateKey, remembered;
    if (source && !pendingBackup && !password && hasDeviceAccess) {
      try { remembered = await request(db.transaction('settings').objectStore('settings').get('device-access')); candidateKey = await ThingsDeviceAccess.open(remembered,source); }
      catch { hasDeviceAccess = false; gateState(); throw new Error('This device could not reopen the library. Enter your recovery code or previous password; your books have not changed.'); }
    } else {
      if (source && !password) throw new Error('Enter the recovery code or previous password.');
      if (!source && !password) password = ThingsDeviceAccess.recoveryCode();
      candidateKey = await derive(password,salt);
    }
    let updated;
    if (source) {
      let decodedShelves, decodedBooks;
      try {
        if (decoder.decode(await unseal(source.check,candidateKey)) !== 'ThingsBook vault v1') throw new Error();
        decodedShelves = await readJSON(source.library,candidateKey);
        const records = pendingBackup?.books || await allMetadata();
        decodedBooks = await Promise.all(records.map(async r => { const meta = await readJSON(r.meta,candidateKey); if (meta.id !== r.id) throw new Error(); return meta; }));
        if (!Array.isArray(decodedShelves) || !decodedShelves.length || decodedShelves.some(s => typeof s.id !== 'string' || typeof s.name !== 'string')) throw new Error();
      } catch { if (remembered) { hasDeviceAccess = false; gateState(); } throw new Error('The password or recovery code is incorrect, or the library/backup is damaged.'); }
      updated = {...source};
      if (password) updated.recovery = await seal(encoder.encode(password),candidateKey);
      if(pendingBackup&&!await confirmStorage(ThingsStorage.payload(pendingBackup.books,pendingBackup.config),'restore'))throw new Error('Restore cancelled before saving. Your existing library is unchanged. You can retry or cancel the restore.');
      // Every book of a backup is verified and staged piece by piece before anything is replaced.
      if (pendingBackup) await stageRestore(pendingBackup,candidateKey);
      const saveAccess = !remembered;
      if (saveAccess) remembered = await ThingsDeviceAccess.remember(password,candidateKey,Array.from(source.check.iv).join(','));
      // Reopening an already remembered library is read-only: low disk space
      // must not prevent access merely because another key write would fail.
      if (saveAccess || pendingBackup) await transaction(pendingBackup ? ['settings','books','chunks','staging','ocr'] : ['settings'], tx => {
        if (pendingBackup) swapStaged(tx,pendingBackup);
        tx.objectStore('settings').put(updated,'vault'); tx.objectStore('settings').put(remembered,'device-access');
      });
      pendingBackup = null; config = updated; key = candidateKey; shelves = decodedShelves; books = decodedBooks;
      removeOrphanChunks().catch(() => {}); removeOrphanRecognizedText().catch(() => {}); migrateBooks().catch(() => 0).then(() => tidyBookDetails()).then(() => fingerprintBooks()).catch(() => {});
    } else {
      key = candidateKey; const initial = [{id:crypto.randomUUID(),name:'My collection'}];
      const created = {version:1,salt,check:await seal(encoder.encode('ThingsBook vault v1')),library:await sealJSON(initial),recovery:await seal(encoder.encode(password))};
      remembered = await ThingsDeviceAccess.remember(password,candidateKey,Array.from(created.check.iv).join(','));
      await transaction(['settings'], tx => { tx.objectStore('settings').put(created,'vault'); tx.objectStore('settings').put(remembered,'device-access'); }); config = created; shelves = initial; books = [];
    }
    hasDeviceAccess = true;
    restoreVoiceSettings();
    $('password').value = ''; $('confirm-password').value = ''; filter = 'all'; tagFilter = ''; $('gate').hidden = true; $('app').hidden = false; render(); resetIdle();
    if (navigator.storage?.persist) navigator.storage.persist().catch(() => {});
  } catch (e) { key = null; $('gate-error').textContent = e?.name==='QuotaExceededError'?'Not enough app storage to finish saving. Your existing library is unchanged. Free space, then retry or cancel this restore.':e?.message || storageError(e); }
  finally { busy = false; $('unlock-button').disabled = false; }
}
function bookButton(book, index, grid) {
  const cover = grid || index === 0;
  const button = el('button',`book ${cover ? 'cover' : 'spine'}`);
  button.style.setProperty('--book-color', /^#[0-9a-f]{6}$/i.test(book.color) ? book.color : '#31534a');
  button.style.animationDelay = `${Math.min(index * .04, .4)}s`;
  const read = Math.round(book.progress?.percent || 0); const sizeNote = book.size ? ` · ${size(book.size)}` : ''; const pagesNote = book.pages ? ` · ${book.pages} pages` : ''; const yearNote = book.year ? ` · ${book.year}` : ''; const langNote = book.language ? ` · ${book.language}` : ''; const publisherNote = book.publisher ? ` · ${book.publisher}` : ''; const seriesNote = book.series ? ` · ${book.series}${book.seriesNumber ? ' #' + book.seriesNumber : ''}` : ''; const isbnNote = book.isbn ? ` · ISBN ${book.isbn}` : ''; const formatNote = book.format ? ` · ${book.format}` : ''; const ratingNote = book.rating ? ` · ${book.rating}★` : ''; const tagsNote = (book.tags && book.tags.length) ? ` · Tags: ${book.tags.slice(0,3).join(', ')}` : ''; const statusNote = book.status && book.status !== 'unread' ? ` · ${book.status}` : ''; const shelf = shelves.find(s => s.id === book.shelfId); const shelfNote = shelf && shelf.name !== DEFAULT_SHELF_NAME ? ` · Shelf: ${shelf.name}` : ''; const addedNote = book.added ? ` · Added ${new Date(book.added).toLocaleDateString()}` : ''; const lastReadNote = book.lastRead ? ` · Last read ${new Date(book.lastRead).toLocaleDateString()}` : ''; button.title = `${book.title} — ${book.author}${read ? ` · ${read}% read` : ''}${sizeNote}${pagesNote}${yearNote}${langNote}${publisherNote}${seriesNote}${isbnNote}${formatNote}${ratingNote}${tagsNote}${statusNote}${shelfNote}${addedNote}${lastReadNote}`; button.setAttribute('aria-label',`Open ${book.title} by ${book.author}`);
  if(cover&&/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(book.cover||'')){button.classList.add('has-cover');const image=el('img','custom-cover');image.src=book.cover;image.alt='';image.loading='lazy';image.decoding='async';button.append(image);}
  if (cover) button.append(el('span','book-format',book.format),el('span','book-ornament','✦'));
  button.append(el('span','book-title',book.title),el('span','book-author',book.author==='Unknown author'&&!cover?'':book.author));
  if (cover) button.append(el('span','book-rating',book.rating ? '★'.repeat(book.rating) : 'ANF BOOKS'));
  if (book.progress?.percent) { const bar = el('span','reading-progress'); const fill = el('i'); fill.style.width = Math.max(0,Math.min(100,book.progress.percent))+'%'; bar.append(fill); button.append(bar); }
  if (!cover) button.style.height = `${170 + (index % 4) * 10}px`;
  button.addEventListener('click',() => showDetail(book.id));window.ThingsSanctuary?.decorateBook(button,book); return button;
}
function refreshLibrary(){if($('reader-dialog').open){libraryNeedsRender=true;return;}render();}

// The book the Continue reading card offers: last opened, not finished.
function lastBookInProgress(){return [...books].filter(b => b.lastRead && b.status !== 'finished' && b.progress?.percent!==100).sort((a,b) => b.lastRead-a.lastRead)[0];}
// "What was I reading?" in one sentence, for a voice assistant or a script: the same book as that card.
function whatWasIReading() {
  const recent = lastBookInProgress();
  if (!recent) return 'You have no books in progress.';
  const by = recent.author && recent.author !== 'Unknown author' ? ` by ${recent.author}` : '';
  return `You were reading ${recent.title}${by}, ${Math.round(recent.progress?.percent || 0)} percent read.`;
}
window.whatWasIReading = whatWasIReading;

// "What page am I on?" for the open or last book. Local only.
function whatPageAmIOn() {
  const book = lastBookInProgress();
  if (!book || !book.pages) return 'No open book or page information available.';
  const percent = book.progress?.percent || 0;
  const page = Math.max(1, Math.round((percent / 100) * book.pages));
  return `You are on page ${page}.`;
}
window.whatPageAmIOn = whatPageAmIOn;

// "What book is this?" names the current book.
function whatBookIsThis() {
  const book = lastBookInProgress();
  if (!book) return 'No book is open.';
  const by = book.author && book.author !== 'Unknown author' ? ` by ${book.author}` : '';
  return `This is ${book.title}${by}.`;
}
window.whatBookIsThis = whatBookIsThis;

// "How far am I in this book?" percent through.
function howFarAmIInThisBook() {
  const book = lastBookInProgress();
  if (!book) return 'No open book.';
  const percent = Math.round(book.progress?.percent || 0);
  return `You are ${percent} percent through this book.`;
}
window.howFarAmIInThisBook = howFarAmIInThisBook;

// Spoken current chapter number: "what chapter am I on".
function spokenCurrentChapterNumber() {
  const session = (typeof ThingsReader !== "undefined" && typeof ThingsReader.context === "function") ? ThingsReader.context() : null;
  if (!session || !session.id) return "No book is open.";
  const book = books.find(b => b.id === session.id);
  if (!book) return "Open book not found in library.";
  const chapter = Number.isFinite(session.location) ? Math.floor(session.location) + 1 : (book.progress?.chapter || 1);
  return `You are in chapter ${chapter}.`;
}
window.spokenCurrentChapterNumber = spokenCurrentChapterNumber;

// Spoken number of chapters: "how many chapters".
function spokenNumberOfChapters() {
  const session = (typeof ThingsReader !== "undefined" && typeof ThingsReader.context === "function") ? ThingsReader.context() : null;
  if (!session || !session.id) return "No book is open.";
  const book = books.find(b => b.id === session.id);
  if (!book) return "Open book not found in library.";
  const count = (session.chapters && session.chapters.length) || book.chapters || 0;
  if (!count) return "I cannot tell how many chapters this book has.";
  return `This book has ${count} chapters.`;
}
window.spokenNumberOfChapters = spokenNumberOfChapters;
// Spoken current reading progress percent: "how far am I in this book".
function spokenCurrentProgressPercent() {
  const session = (typeof ThingsReader !== "undefined" && typeof ThingsReader.context === "function") ? ThingsReader.context() : null;
  if (!session || !session.id) return "No book is open.";
  const book = books.find(b => b.id === session.id);
  if (!book) return "Open book not found in library.";
  const percent = Math.round(book.progress?.percent || 0);
  return `You have read ${percent} percent of this book.`;
}
window.spokenCurrentProgressPercent = spokenCurrentProgressPercent;

// Spoken language of the current book: "what language is this book".
function spokenCurrentLanguage() {
  const session = (typeof ThingsReader !== "undefined" && typeof ThingsReader.context === "function") ? ThingsReader.context() : null;
  if (!session || !session.id) return "No book is open.";
  const book = books.find(b => b.id === session.id);
  if (!book) return "Open book not found in library.";
  const lang = book.language || "unknown";
  return `This book is in ${lang}.`;
}
window.spokenCurrentLanguage = spokenCurrentLanguage;

// Spoken unread book count: "how many unread books".
function spokenUnreadCount() {
  const unread = books.filter(b => b.status === "unread" || (!b.progress || b.progress.percent === 0)).length;
  return unread === 1 ? "You have 1 unread book." : `You have ${unread} unread books.`;
}
window.spokenUnreadCount = spokenUnreadCount;

// Spoken remaining pages in the current book: "how many pages are left".
function spokenRemainingPages() {
  const session = (typeof ThingsReader !== "undefined" && typeof ThingsReader.context === "function") ? ThingsReader.context() : null;
  if (!session || !session.id) return "No book is open.";
  const book = books.find(b => b.id === session.id);
  if (!book) return "Open book not found in library.";
  const left = timeLeft(book);
  if (!Number.isFinite(left) || left <= 0) return "You have finished this book or the page count is unknown.";
  const pages = Math.ceil(left);
  return pages === 1 ? "There is 1 page left." : `There are ${pages} pages left.`;
}
window.spokenRemainingPages = spokenRemainingPages;

// Spoken last book opened: "what was the last book I opened".
function spokenLastBookOpened() {
  const recent = books.filter(b => b.lastRead).sort((a, b) => (b.lastRead || 0) - (a.lastRead || 0));
  if (!recent.length) return "No books have been opened yet.";
  return `The last book you opened was ${recent[0].title}.`;
}
window.spokenLastBookOpened = spokenLastBookOpened;

// Spoken current reading progress percent is already present as spokenCurrentProgressPercent.




// Spoken last highlighted text: "what was my last highlight".
function spokenLastHighlight() {
  const session = (typeof ThingsReader !== "undefined" && typeof ThingsReader.context === "function") ? ThingsReader.context() : null;
  let book = null;
  if (session && session.id) book = books.find(b => b.id === session.id);
  if (!book) book = lastBookInProgress();
  if (!book) return "No book is open.";
  const highlights = book.highlights || [];
  if (!highlights.length) return "You have no highlights in this book.";
  const last = highlights[highlights.length - 1];
  const text = last.text || last.passage || "a highlight";
  return `Your last highlight: ${text}`;
}
window.spokenLastHighlight = spokenLastHighlight;

// "What was this book about?" for the last in-progress book. The library
// holds no description of a book, so this says so and reports only what it
// actually knows: title, author, year, tags, progress, and the reader's
// latest saved note. It never invents what the book is about. Local only.
function whatWasThisBookAbout() {
  const book = lastBookInProgress();
  if (!book) return "You have no books in progress to recall.";
  const by = book.author && book.author !== "Unknown author" ? " by " + book.author : "";
  const tags = (book.tags && book.tags.length) ? ", tagged " + book.tags.join(", ") : "";
  const year = book.year ? " from " + book.year : "";
  const notes = (book.notes || "").split("\n").map(l => l.trim()).filter(Boolean);
  const latest = notes.length ? notes[notes.length - 1] : "";
  const note = latest ? " Your latest saved note: " + latest + (/[.!?…]$/.test(latest) ? "" : ".") : " You have no saved note on it.";
  return "Your library holds no description of " + book.title + by + year + tags + ". You had reached " + Math.round(book.progress?.percent || 0) + " percent." + note;
}
window.whatWasThisBookAbout = whatWasThisBookAbout;

// List the lines of the last in-progress book's reading note (most recent first, up to three).
function recallReadingNotes() {
  const book = lastBookInProgress();
  const lines = book ? (book.notes || "").split("\n").map(l => l.trim()).filter(Boolean) : [];
  if (!lines.length) return "No notes saved on your current book.";
  const list = lines.slice().reverse().slice(0, 3).join("; ");
  const more = lines.length > 3 ? " and " + (lines.length - 3) + " more" : "";
  return "Notes on " + book.title + ": " + list + more + ".";
}
window.recallReadingNotes = recallReadingNotes;




// "Resume reading" — unlike whatWasIReading, which only names the book, this actually
// opens it, via the real readBook path. From Grok (canonical pick:
// grok/library-voice-more, resumeReading — the only copy that calls readBook).
function resumeReading() {
  const book = lastBookInProgress();
  if (!book) return 'You have no book currently in progress.';
  if (typeof readBook === 'function') {
    readBook(book.id).catch(() => {});
    const by = book.author && book.author !== 'Unknown author' ? ` by ${book.author}` : '';
    return `Resuming ${book.title}${by}.`;
  }
  return whatWasIReading();
}
window.resumeReading = resumeReading;

// "What have I read recently?" in one sentence: the last few books with a read
// date, most recently read first, each with its progress and when it was read.
// From Grok (canonical pick: grok/recent-reading-assistant,
// recentReadingSummary — a standalone module, never wired into the shipped
// app; reworked onto the real books array and the file's voice-answer style,
// with relative day labels instead of a locale date string so the reply reads
// the same in any locale).
// nowMs is the reference "now" (default Date.now()); tests pass a pinned value
// so the day labels are exact.
function recentReadingRecap(limit = 3, nowMs = Date.now()) {
  const n = Math.max(1, Math.floor(Number(limit) || 3));
  const recent = books.filter(b => b && b.lastRead)
    .sort((a, b) => b.lastRead - a.lastRead)
    .slice(0, n);
  if (!recent.length) return books.length ? 'No recent reading recorded yet. Open a book to start.' : 'Your library is empty.';
  const dayMs = 86400000;
  const when = ts => {
    const days = Math.floor((nowMs - ts) / dayMs);
    if (days <= 0) return 'today';
    if (days === 1) return 'yesterday';
    return `${days} days ago`;
  };
  const list = recent.map(b => {
    const finished = b.status === 'finished' || (b.progress?.percent || 0) >= 100;
    const pct = unfinishedPercent(b);
    const state = finished ? 'finished' : (pct ? `${pct} percent read` : 'not started');
    return `${b.title}${spokenBy(b)}, ${state}, ${when(b.lastRead)}`;
  }).join('; ');
  return `Recently you read: ${list}.`;
}
window.recentReadingRecap = recentReadingRecap;

// "Recommend a book" in one sentence, for a voice assistant or a script: an unfinished book rated 4 stars or more,
// or else one with tags, the best rated first and then the most recently added. From Grok.
function recommendBookFromLibrary() {
  const unfinished = books.filter(b => b.status !== 'finished' && b.progress?.percent !== 100);
  const rated = unfinished.filter(b => b.rating >= 4), pool = rated.length ? rated : unfinished.filter(b => b.tags?.length);
  const pick = pool.sort((a,b) => (b.rating || 0) - (a.rating || 0) || (b.added || 0) - (a.added || 0))[0];
  if (!pick) return 'I could not find a book to recommend among your unfinished books. Rate or tag a few first.';
  const by = pick.author && pick.author !== 'Unknown author' ? ` by ${pick.author}` : '';
  const read = Math.round(pick.progress?.percent || 0);
  return `You might enjoy ${pick.title}${by}. ${read ? `You are ${read} percent through it.` : 'You have not started it yet.'}`;
}
window.recommendBookFromLibrary = recommendBookFromLibrary;

// "Something quick to read" in one sentence: the shortest unfinished book
// with a real page count, under maxPages (default 150), shortest first, best
// rated breaking ties, with its page count and the time it takes at the
// library's 1.5 minutes a page. From Grok (canonical pick:
// grok/library-stats-short-recs-bookmarks, recommendShortBook — reworked:
// the pick also matched books with no page count at all and read an invented
// book.pageCount field; books here store only book.pages, and a book with no
// page count is not "short", it is unknown, so it is not a candidate).
// Distinct from recommendBookFromLibrary, which picks the best rated or
// tagged book, not the shortest.
function recommendShortBook(maxPages = 150) {
  const max = Number(maxPages);
  const limit = Number.isFinite(max) && max > 0 ? max : 150;
  const candidates = books.filter(b => b.status !== 'finished' && (b.progress?.percent || 0) < 100 && Number.isFinite(b.pages) && b.pages > 0 && b.pages <= limit)
    .sort((a, b) => a.pages - b.pages || (b.rating || 0) - (a.rating || 0));
  const pick = candidates[0];
  if (!pick) return books.length ? `I could not find an unfinished book under ${limit} pages with a known page count.` : 'Your library is empty.';
  const minutes = readingMinutesLeft(pick);
  const spoken = minutes ? [Math.floor(minutes / 60) && plural(Math.floor(minutes / 60), 'hour'), minutes % 60 && plural(minutes % 60, 'minute')].filter(Boolean).join(' ') : '';
  return `How about ${pick.title}${spokenBy(pick)}? It is ${pick.pages} pages${spoken ? `, about ${spoken} to finish` : ''}.`;
}
window.recommendShortBook = recommendShortBook;

// "Recommend something uplifting / something light" in one sentence: an
// unfinished book whose tags match the mood or style asked for. From Grok
// (canonical pick: grok/library-style-voice-features, recommendByStyle —
// reworked: the pick read the mood from the DOM (.book-card data-tags)
// instead of the books array, so this is written fresh on the real
// book.tags[] field).
// Honest limit: books store tags, not moods — there is no mood field. The
// answer matches the mood word (plus a few plain synonyms) against the
// tags the books actually carry, and says which tag matched, so a reply
// never pretends the library knows a mood it does not store.
const MOOD_TAG_KEYWORDS = {
  calm: ['calm', 'relaxing', 'peaceful', 'gentle', 'slow', 'cozy'],
  relaxing: ['relaxing', 'calm', 'peaceful', 'gentle', 'slow', 'cozy'],
  adventure: ['adventure', 'action', 'epic', 'quest', 'journey', 'thriller'],
  uplifting: ['uplifting', 'inspiring', 'hopeful', 'feel-good', 'joyful'],
  inspiring: ['inspiring', 'uplifting', 'hopeful', 'motivational'],
  light: ['light', 'fun', 'funny', 'humor', 'humorous', 'easy', 'breezy'],
  funny: ['funny', 'humor', 'humorous', 'comedy', 'witty'],
  dark: ['dark', 'grim', 'horror', 'thriller', 'suspense'],
  learn: ['learn', 'learning', 'educational', 'history', 'science', 'biography'],
  romantic: ['romance', 'romantic', 'love'],
};
function recommendByMood(mood) {
  const m = String(mood || '').toLowerCase().trim();
  if (!m) return 'Tell me a mood or style, for example calm or adventure.';
  if (!books.length) return 'Your library is empty.';
  const keywords = [...new Set([m, ...(MOOD_TAG_KEYWORDS[m] || [])])];
  const matches = (tags) => {
    const lower = (tags || []).map(t => String(t).toLowerCase());
    return lower.find(tag => keywords.some(kw => tag.includes(kw) || kw.includes(tag)));
  };
  const candidates = books
    .filter(b => b.status !== 'finished' && (b.progress?.percent || 0) < 100)
    .map(b => ({ book: b, tag: matches(b.tags) }))
    .filter(x => x.tag)
    .sort((a, b) => (b.book.rating || 0) - (a.book.rating || 0) || (b.book.added || 0) - (a.book.added || 0));
  const pick = candidates[0];
  if (!pick) return `I could not find an unfinished book tagged for "${m}" in your library.`;
  const rating = pick.book.rating ? `, rated ${pick.book.rating} stars` : '';
  return `For something ${m}, try ${pick.book.title}${spokenBy(pick.book)} — tagged ${pick.tag}${rating}.`;
}
window.recommendByMood = recommendByMood;

// The book a spoken query names: an exact title first, else a title, author or series containing it,
// the most recently read first. Used by the voice and script answers below.
function booksMatching(query) {
  const q = String(query || '').toLowerCase().trim();
  if (!q) return [];
  const found = books.filter(b => [b.title, b.author, b.series].some(v => v && v.toLowerCase().includes(q)));
  return found.sort((a,b) => (b.title?.toLowerCase() === q) - (a.title?.toLowerCase() === q) || (b.lastRead || 0) - (a.lastRead || 0));
}
const spokenBy = book => book.author && book.author !== 'Unknown author' ? ` by ${book.author}` : '';
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

// "How far am I in Dune?" in one sentence, for a voice assistant or a script. From Grok.
function progressOnBook(query) {
  if (!String(query || '').trim()) return 'Say the title or author of a book.';
  const book = booksMatching(query)[0];
  if (!book) return `I found no book matching "${String(query).trim()}" in your library.`;
  const pct = Math.round(book.progress?.percent || 0);
  if (book.status === 'finished' || pct >= 100) return `You finished ${book.title}${spokenBy(book)}.`;
  return pct ? `You are ${pct} percent through ${book.title}${spokenBy(book)}.` : `You have not started ${book.title}${spokenBy(book)} yet.`;
}
window.progressOnBook = progressOnBook;

// "How many pages have I read in Dune?" in one sentence. Uses the real book.pages and progress.percent. From Grok.
function pagesReadOnBook(query) {
  if (!String(query || '').trim()) return 'Say the title or author of a book.';
  const book = booksMatching(query)[0];
  if (!book) return `I found no book matching "${String(query).trim()}" in your library.`;
  const pages = Number(book.pages) || 0;
  const pct = Math.min(100, Math.max(0, book.progress?.percent || 0));
  if (!pages) return `I do not know the page count for ${book.title}${spokenBy(book)}, so I cannot say how many pages you have read.`;
  const read = pct > 0 ? Math.max(1, Math.round(pages * pct / 100)) : 0;
  if (book.status === 'finished' || pct >= 100) return `You have read all ${plural(pages, 'page')} of ${book.title}${spokenBy(book)}.`;
  return read ? `You have read about ${plural(read, 'page')} of ${book.title}${spokenBy(book)} (${unfinishedPercent(book) || 'under 1'} percent).` : `You have not started ${book.title}${spokenBy(book)} yet (0 of ${plural(pages, 'page')}).`;
}
window.pagesReadOnBook = pagesReadOnBook;

// "What page am I on?" in one sentence. From Grok.
function currentPage() {
  const book = books.find(b => b.id === (recentBooks[0] || null)) || books.find(b => b.status === 'reading');
  if (!book) return 'No book is open right now.';
  const pages = Number(book.pages) || 0;
  const pct = Math.min(100, Math.max(0, book.progress?.percent || 0));
  if (!pages) return `I do not know the page count for ${book.title}${spokenBy(book)}.`;
  const page = pct > 0 ? Math.max(1, Math.round(pages * pct / 100)) : 1;
  return `You are on page ${page} of ${book.title}${spokenBy(book)}.`;
}
window.currentPage = currentPage;

// "What book is this?" in one sentence. From Grok.
function currentBookTitle() {
  const book = books.find(b => b.id === (recentBooks[0] || null)) || books.find(b => b.status === 'reading');
  if (!book) return 'No book is open right now.';
  return `This is ${book.title}${spokenBy(book)}.`;
}
window.currentBookTitle = currentBookTitle;

// "Who wrote this book?" in one sentence. From Grok.
function spokenAuthor() {
  const book = books.find(b => b.id === (recentBooks[0] || null)) || books.find(b => b.status === 'reading');
  if (!book) return 'No book is open right now.';
  return `This book is by ${book.author || 'an unknown author'}.`;
}
window.spokenAuthor = spokenAuthor;

// "How many pages is this book?" in one sentence. Uses book.pages. From Grok.
function spokenTotalPages() {
  const book = books.find(b => b.id === (recentBooks[0] || null)) || books.find(b => b.status === 'reading');
  if (!book) return 'No book is open right now.';
  const pages = Number(book.pages) || 0;
  if (!pages) return `I do not know the page count for ${book.title}.`;
  return `This book has ${pages} pages.`;
}
window.spokenTotalPages = spokenTotalPages;

// "How many books do I have?" in one sentence. From Grok.
function spokenLibraryCount() {
  const n = books.length;
  return n === 0 ? 'Your library is empty.' : `You have ${n} book${n === 1 ? '' : 's'} in your library.`;
}
window.spokenLibraryCount = spokenLibraryCount;

// "How many books have I finished?" in one sentence. From Grok.
function spokenFinishedCount() {
  const n = books.filter(b => b.status === 'finished' || (b.progress?.percent || 0) >= 100).length;
  return n === 0 ? 'You have not finished any books yet.' : `You have finished ${n} book${n === 1 ? '' : 's'}.`;
}
window.spokenFinishedCount = spokenFinishedCount;

// "How many books am I reading?" in one sentence. From Grok.
function spokenReadingCount() {
  const n = books.filter(b => b.status === 'reading' || ((b.progress?.percent || 0) > 0 && (b.progress?.percent || 0) < 100)).length;
  return n === 0 ? 'You are not currently reading any books.' : `You are reading ${n} book${n === 1 ? '' : 's'}.`;
}
window.spokenReadingCount = spokenReadingCount;

// "Bookmark this page" adds a short note. From Grok.
function voiceBookmarkPage() {
  const book = books.find(b => b.id === (recentBooks[0] || null)) || books.find(b => b.status === 'reading');
  if (!book) return 'No book is open right now.';
  const pages = Number(book.pages) || 0;
  const pct = Math.min(100, Math.max(0, book.progress?.percent || 0));
  const page = pages ? Math.max(1, Math.round(pages * pct / 100)) : 1;
  const note = `Bookmarked page ${page}`;
  book.notes = (book.notes ? book.notes + '\n' : '') + note;
  return `Bookmarked this page.`;
}
window.voiceBookmarkPage = voiceBookmarkPage;

// "Recent books" in one sentence. From Grok.
function recentBooksList() {
  const ids = recentBooks.slice(0, 3);
  if (ids.length === 0) return 'No recent books.';
  const titles = ids.map(id => {
    const b = books.find(bb => bb.id === id);
    return b ? b.title : 'Unknown';
  });
  return `Recent books: ${titles.join(', ')}.`;
}
window.recentBooksList = recentBooksList;

// "Search my notes for spice" in one sentence: matching note lines across the library, up to three snippets. From Grok.
function searchNoteLines(query) {
  const q = String(query || '').toLowerCase().trim();
  if (!q) return 'Say a word or phrase to search your reading notes.';
  const hits = [];
  for (const book of books) {
    const lines = (book.notes || '').split('\n').map(l => l.trim()).filter(Boolean);
    for (const line of lines) {
      const at = line.toLowerCase().indexOf(q);
      if (at >= 0) {
        // A long line is cut around the match, so the matched words are still spoken.
        const from = at + q.length <= 77 ? 0 : Math.max(0, Math.min(at - 20, line.length - 76));
        const snippet = line.length <= 80 ? line : from ? `…${line.slice(from, from + 76)}${from + 76 < line.length ? '…' : ''}` : line.slice(0, 77) + '…';
        hits.push({title: book.title, author: book.author, snippet});
        if (hits.length >= 3) break;
      }
    }
    if (hits.length >= 3) break;
  }
  if (!hits.length) return `I found no notes matching "${q}" in your library.`;
  const list = hits.map(h => `"${h.snippet}" in ${h.title}${spokenBy(h)}`).join('; ');
  return `I found notes matching "${q}": ${list}.`;
}
window.searchNoteLines = searchNoteLines;

// "Remind me what I was reading" with more detail: title, progress, pages if known, last note. From Grok.
function readingMemory() {
  const book = lastBookInProgress();
  if (!book) return 'You have no books in progress.';
  const pct = unfinishedPercent(book);
  const pages = Number(book.pages) || 0;
  const pagesNote = pages ? ` (${Math.round(pages * pct / 100)} of ${pages} pages)` : '';
  const notes = (book.notes || '').split('\n').map(l => l.trim()).filter(Boolean);
  const last = Array.from(notes[notes.length - 1] || ''); // by character, so an emoji is never cut in half
  const note = notes.length ? ` Latest note: "${last.slice(0, 60).join('')}${last.length > 60 ? '…' : ''}".` : '';
  return `You were reading ${book.title}${spokenBy(book)}, ${pct} percent read${pagesNote}.${note}`;
}
window.readingMemory = readingMemory;

// "Search my library for Herbert" in one sentence, up to three books by title, author or series. From Grok.
function searchLibrary(query) {
  if (!String(query || '').trim()) return 'Say a title or author to search your library.';
  const found = booksMatching(query);
  if (!found.length) return `I found no books matching "${String(query).trim()}" in your library.`;
  const list = found.slice(0, 3).map(b => `${b.title}${spokenBy(b)}, ${Math.round(b.progress?.percent || 0)} percent read`).join('; ');
  return `I found ${plural(found.length, 'book')}: ${list}${found.length > 3 ? `; and ${found.length - 3} more` : ''}.`;
}
window.searchLibrary = searchLibrary;

// "How much longer?" for the book on the Continue reading card, at the library tooltips' 1.5 minutes a page. From Grok.
function estimatedTimeLeft() {
  const recent = lastBookInProgress();
  if (!recent) return 'You have no books in progress.';
  const minutes = readingMinutesLeft(recent);
  if (!minutes) return `I do not know how long ${recent.title} has left, because its page count is missing.`;
  const hours = Math.floor(minutes / 60), rest = minutes % 60;
  const spoken = [hours && plural(hours, 'hour'), rest && plural(rest, 'minute')].filter(Boolean).join(' ');
  return `About ${spoken} left in ${recent.title}${spokenBy(recent)}.`;
}
window.estimatedTimeLeft = estimatedTimeLeft;

// "At this pace, how long to finish Dune?" in one sentence: the time left
// in a named book — or the book on the Continue reading card when no book
// is named — from its real page count and progress, at the library's
// established 1.5 minutes a page, saying so. From Grok (canonical pick:
// grok/library-pace-and-activity, readingPaceEstimate — reworked: the
// pick took a words-per-minute argument and assumed 250 words a page,
// neither of which the library stores; there is no reading-speed figure
// in the app, so this uses the tooltips' 1.5 minutes a page and names it).
// Distinct from estimatedTimeLeft, which answers only for the Continue
// reading book and does not name the pace.
function readingPaceEstimate(query) {
  const q = String(query || '').trim();
  const book = q ? booksMatching(q)[0] : lastBookInProgress();
  if (!book) return q ? `I found no book matching "${q}" in your library.` : 'You have no books in progress.';
  const pct = Math.min(100, book.progress?.percent || 0);
  if (book.status === 'finished' || pct >= 100) return `You have already finished ${book.title}${spokenBy(book)}.`;
  const minutes = readingMinutesLeft(book);
  if (!minutes) return `I cannot estimate the pace for ${book.title}, because its page count is missing.`;
  const pagesLeft = Math.ceil(timeLeft(book));
  const hours = Math.floor(minutes / 60), rest = minutes % 60;
  const spoken = [hours && plural(hours, 'hour'), rest && plural(rest, 'minute')].filter(Boolean).join(' ');
  return `At about 1.5 minutes a page, you have about ${spoken} left in ${book.title}${spokenBy(book)} — ${plural(pagesLeft, 'page')} to go.`;
}
window.readingPaceEstimate = readingPaceEstimate;

// "How far am I in the Dune series?" in one sentence: how many of the
// series' books are finished, and the book currently being read in it.
// From Grok (canonical pick: grok/library-voice-style-2026, seriesProgress —
// reworked: the pick only gave finished/total and an average percent, and
// the audit's named pick grok/library-voice-controls-series-bookmark-20261201
// has no series function in its app.js at all, so there was nothing to
// cherry-pick from it; this answers finished/total plus the current book
// and its progress, on the real book.series field).
// Distinct from progressOnBook, which answers for one named book, and from
// searchLibrary, which only lists matches.
// A query matching more than one series name answers for the exact match
// when there is one, else the series with the most books in the library.
function seriesProgress(query) {
  const q = String(query || '').toLowerCase().trim();
  if (!q) return 'Which series? Say a series name, for example Dune.';
  const inSeries = books.filter(b => b.series && b.series.toLowerCase().includes(q));
  if (!inSeries.length) return `I found no books in a series matching "${String(query).trim()}" in your library.`;
  const groups = new Map();
  for (const b of inSeries) { const key = b.series.toLowerCase(); if (!groups.has(key)) groups.set(key, []); groups.get(key).push(b); }
  const picked = groups.get(q) || [...groups.values()].sort((a, b) => b.length - a.length)[0];
  const name = picked[0].series;
  const isFinished = b => b.status === 'finished' || (b.progress?.percent || 0) >= 100;
  const finished = picked.filter(isFinished).length;
  const current = picked.filter(b => !isFinished(b))
    .sort((a, b) => (b.lastRead || 0) - (a.lastRead || 0) || (b.added || 0) - (a.added || 0))[0];
  if (!current) return `In the ${name} series: ${finished} of ${picked.length} books finished. You have finished the whole series.`;
  const pct = Math.round(current.progress?.percent || 0);
  const now = pct ? ` You are currently reading ${current.title}${spokenBy(current)}, ${pct} percent read.` : ` You have not started ${current.title}${spokenBy(current)} yet.`;
  return `In the ${name} series: ${finished} of ${picked.length} books finished.${now}`;
}
window.seriesProgress = seriesProgress;

// "Which series have I finished?" in one sentence: up to three completed
// series, most recently finished first, with "and N more" when there are
// more. A series is finished when every book in it is finished (status
// finished or 100 percent, the same convention seriesProgress uses), and a
// series needs at least two books — a lone book carrying a series name is
// not a series completed. Distinct from seriesProgress and booksBySeries,
// which both need a series name and answer about that one series, and from
// shelvesSummary, which lists shelves, not series. "Series" is its own
// plural, so no plural() call — it would say "seriess".
function finishedSeries() {
  if (!books.length) return 'Your library is empty.';
  const isFinished = b => b.status === 'finished' || (b.progress?.percent || 0) >= 100;
  const finishDate = b => b.finishedAt || b.lastRead || 0;
  const groups = new Map();
  for (const b of books) {
    if (!b.series) continue;
    const key = b.series.toLowerCase();
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(b);
  }
  if (!groups.size) return 'You have no books in a series yet.';
  const done = [...groups.values()]
    .filter(list => list.length >= 2 && list.every(isFinished))
    .sort((a, b) => Math.max(...b.map(finishDate)) - Math.max(...a.map(finishDate)));
  if (!done.length) return 'You have not finished any series yet.';
  const named = done.slice(0, 3).map(list => `${list[0].series} (${plural(list.length, 'book')})`);
  if (done.length > 3) named.push(`${done.length - 3} more`);
  const list = named.length > 1 ? `${named.slice(0, -1).join(', ')} and ${named[named.length - 1]}` : named[0];
  return `You have finished ${done.length} series: ${list}.`;
}
window.finishedSeries = finishedSeries;

// "Which series do I have the most books of?" in one sentence: the series
// with the most books in the library, plus how many of them are finished
// and the runner-up series when a second series qualifies. Written fresh
// for this PR — nothing landed answers it: booksBySeries and seriesProgress
// both need a series name and answer about that one series, and
// finishedSeries answers which series are complete, not which is biggest
// — the largest series is usually unfinished. Groups on the real
// book.series field, case-insensitive with first-seen casing (the
// finishedSeries grouping); a series needs at least two books, so a lone
// book carrying a series name does not count as a series. Ties break by
// more finished books, then alphabetically, so the answer is
// deterministic. Honest when the library is empty, when no book is in a
// series, or when no series has two books yet.
function largestSeries() {
  if (!books.length) return 'Your library is empty.';
  const isFinished = b => b.status === 'finished' || (b.progress?.percent || 0) >= 100;
  const groups = new Map();
  for (const b of books) {
    const raw = String(b.series || '').trim();
    if (!raw) continue;
    const key = raw.toLowerCase();
    const entry = groups.get(key) || { name: raw, count: 0, finished: 0 };
    entry.count += 1;
    if (isFinished(b)) entry.finished += 1;
    groups.set(key, entry);
  }
  if (!groups.size) return 'You have no books in a series yet.';
  const ranked = [...groups.values()].filter(g => g.count >= 2)
    .sort((a, b) => b.count - a.count || b.finished - a.finished || a.name.toLowerCase().localeCompare(b.name.toLowerCase()));
  if (!ranked.length) return 'No series in your library has two books yet, so there is no largest series.';
  const top = ranked[0];
  const done = top.finished === top.count ? ' — all of them finished' : top.finished ? ` — ${top.finished} of them finished` : '';
  const next = ranked[1] ? ` ${ranked[1].name} is next with ${plural(ranked[1].count, 'book')}.` : '';
  return `Your largest series is ${top.name} with ${plural(top.count, 'book')}${done}.${next}`;
}
window.largestSeries = largestSeries;

// The most-read author, as a record: the author with the most finished
// books (ties: most books total, then most recently finished), on the real
// book.author field. Shared by mostReadAuthor (the sentence) and
// recommendFromTopAuthor (which needs the author, not the sentence), so
// the ranking is defined once, not copied. Returns null when there is no
// most-read author (empty library, or no finished books). Books by
// 'Unknown author' never count.
function topAuthor() {
  if (!books.length) return null;
  const isFinished = b => b.status === 'finished' || (b.progress?.percent || 0) >= 100;
  const finishDate = b => b.finishedAt || b.lastRead || 0;
  const byAuthor = new Map();
  for (const b of books) {
    const a = (b.author || '').trim();
    if (!a || a === 'Unknown author') continue;
    if (!byAuthor.has(a)) byAuthor.set(a, { finished: 0, total: 0, lastFinished: 0 });
    const row = byAuthor.get(a);
    row.total++;
    if (isFinished(b)) { row.finished++; row.lastFinished = Math.max(row.lastFinished, finishDate(b)); }
  }
  const ranked = [...byAuthor.entries()].filter(([, row]) => row.finished > 0)
    .sort((a, b) => b[1].finished - a[1].finished || b[1].total - a[1].total || b[1].lastFinished - a[1].lastFinished);
  const top = ranked[0];
  return top ? { author: top[0], finished: top[1].finished, total: top[1].total, lastFinished: top[1].lastFinished } : null;
}

// "Who do I read most?" in one sentence: the author with the most finished
// books. From Grok (canonical pick: grok/library-voice-style-2026,
// mostReadAuthor — reworked: the pick scored authors by summed progress
// fractions plus 1 per finished book, so a half-read shelf could outrank
// the author with the most finished books; this counts finished books).
// Rule: most finished books wins; ties break by most books total, then by
// most recently finished. Books by 'Unknown author' never count, and an
// author is only named from the real book.author field.
// Distinct from booksByAuthor, which lists books for a named author.
function mostReadAuthor() {
  if (!books.length) return 'Your library is empty.';
  const top = topAuthor();
  if (!top) return 'You have not finished any books yet, so there is no most-read author.';
  return `You have read the most by ${top.author} — ${plural(top.finished, 'finished book')} of the ${plural(top.total, 'book')} by ${top.author} in your library.`;
}
window.mostReadAuthor = mostReadAuthor;

// "What should I read next by my favourite author?" in one sentence: the
// next unread book by the user's most-read author — best rated, then most
// recently added. Written fresh for this cycle: it calls the shared
// topAuthor() ranking that mostReadAuthor answers from, so the top author
// is defined once, not copied. A never-started book is one with no
// progress and no read date (not finished, 0 percent, never opened); a
// book already started does not count as the next one to start. Distinct
// from recommendBookFromLibrary, which recommends across the whole
// library, not from the most-read author.
// Honest when there is no unread book by that author, or no finished
// books at all (then there is no top author yet).
function recommendFromTopAuthor() {
  if (!books.length) return 'Your library is empty.';
  const top = topAuthor();
  if (!top) return 'You have not finished any books yet, so there is no top author to recommend from.';
  const neverStarted = b => b.status !== 'finished' && !(b.progress?.percent || 0) && !b.lastRead;
  const candidates = books.filter(b => (b.author || '').trim() === top.author && neverStarted(b))
    .sort((a, b) => (b.rating || 0) - (a.rating || 0) || (b.added || 0) - (a.added || 0));
  const pick = candidates[0];
  if (!pick) return `There is no book by ${top.author} you have not started yet.`;
  return `From ${top.author}, your most-read author, try ${pick.title}${spokenBy(pick)}${pick.rating ? `, rated ${pick.rating} stars` : ''} — you have not started it yet.`;
}
window.recommendFromTopAuthor = recommendFromTopAuthor;

// "What was my last bookmark?" in one sentence: the most recent bookmark's
// book, position and excerpt. Written fresh for this PR: both audit picks
// fail on the real data — grok/library-pace-and-activity's
// lastBookmarkSnippet reads an invented book.excerpt field, then falls back
// to the reading note, and never touches book.bookmarks[]; and
// grok/library-stats-short-recs-bookmarks names makeProgressBookmark in
// its test but never defines it in app.js.
// Reads the real bookmarks store (book.bookmarks[], the reader's exact
// shape: {id, location, paragraph, text, created}, capped at 100): the
// most recent bookmark by created date, across the whole library, or in
// the named book when one is given. Position is page for a PDF, chapter
// otherwise (book.format), 1-based like the reader shows it. The excerpt
// is the stored passage text; the reader's 'Saved bookmark' placeholder
// (no passage text) is not read back as if it were one.
// Distinct from whatWasIReading (the book in progress, no bookmark) and
// from searchNotes/searchHighlights (they search notes/highlights, not
// bookmarks).
function lastBookmarkSnippet(query) {
  const q = String(query || '').trim();
  const scoped = q ? booksMatching(q)[0] : null;
  if (q && !scoped) return `I found no book matching "${q}" in your library.`;
  const booksToSearch = scoped ? [scoped] : books;
  let latest = null;
  for (const b of booksToSearch) {
    for (const mark of (b.bookmarks || [])) {
      if (!mark || typeof mark.location !== 'number') continue;
      if (!latest || (mark.created || 0) >= (latest.mark.created || 0)) latest = { book: b, mark };
    }
  }
  if (!latest) return scoped ? `No bookmarks in ${scoped.title}${spokenBy(scoped)} yet.` : (books.length ? 'You have no bookmarks yet. Open a book and tap the bookmark button to save one.' : 'Your library is empty.');
  const { book, mark } = latest;
  const where = book.format === 'PDF' ? `page ${mark.location + 1}` : `chapter ${mark.location + 1}`;
  const text = (mark.text || '').trim();
  const excerpt = text && text !== 'Saved bookmark' ? `: "${text.slice(0, 120)}"` : '';
  const pct = Math.round(book.progress?.percent || 0);
  const state = excerpt ? '' : ` — ${pct} percent read`;
  return `Your last bookmark is in ${book.title}${spokenBy(book)}, ${where}${state}${excerpt}.`;
}
window.lastBookmarkSnippet = lastBookmarkSnippet;

// "What books are similar to Dune?" in one sentence: up to three books
// from the real library — same series first, then same author, then most
// shared tags; the named book itself is never listed. Written fresh for
// this PR: the audit's picks (grok/library-style-features-2026,
// similarBooks; grok/library-voice-stats-similar-progress,
// findSimilarBooks) were never verified against the real data shapes, so
// this scores on the real book.series, book.author and book.tags[] fields.
// Distinct from recommendBookFromLibrary (best rated / tagged pick, no
// named book) and from booksByAuthor (lists books for a named author).
function similarBooks(query) {
  const q = String(query || '').trim();
  if (!q) return 'Say the title of a book.';
  const book = booksMatching(q)[0];
  if (!book) return `I found no book matching "${q}" in your library.`;
  const bookTags = new Set((book.tags || []).map(t => String(t).toLowerCase()));
  const scored = books.filter(b => b !== book).map(b => {
    let score = 0;
    const reasons = [];
    if (b.series && book.series && b.series.toLowerCase() === book.series.toLowerCase()) { score += 3; reasons.push('same series'); }
    if (b.author && book.author && b.author !== 'Unknown author' && b.author.toLowerCase() === book.author.toLowerCase()) { score += 2; reasons.push('same author'); }
    const shared = (b.tags || []).map(t => String(t).toLowerCase()).filter(t => bookTags.has(t));
    if (shared.length) { score += shared.length; reasons.push(`shares the tag${shared.length === 1 ? '' : 's'} ${[...new Set(shared)].join(', ')}`); }
    return { book: b, score, reasons };
  }).filter(x => x.score > 0)
    .sort((a, b) => b.score - a.score || (b.book.rating || 0) - (a.book.rating || 0) || (b.book.lastRead || 0) - (a.book.lastRead || 0));
  if (!scored.length) return `Nothing similar to ${book.title} in your library — no other book shares its series, author, or tags.`;
  const list = scored.slice(0, 3).map(x => `${x.book.title}${spokenBy(x.book)} — ${x.reasons.join(', ')}`).join('; ');
  return `Similar to ${book.title}: ${list}${scored.length > 3 ? `; and ${scored.length - 3} more` : ''}.`;
}
window.similarBooks = similarBooks;

// "List my sci-fi books" in one sentence: up to three books carrying the
// named tag, best rated first. Written fresh for this PR: the audit's
// picks (grok/library-books-by-genre, grok/library-voice-style-extras,
// grok/library-voice-style-features, booksWithTag) were never verified
// against the real data — and on grok/library-books-by-genre the code
// exists only as a snippet inside GROK-NOTE.md, never applied. This reads
// the real book.tags[] field, case-insensitively, and matches tags
// exactly (the same match readingStatsByTag uses). Books have tags, not
// genres: tags ARE the genre mechanism, so there is no book.genre field
// to read. Distinct from readingStatsByTag, which gives counts and pages
// for a tag, not the titles.
function listBooksByTag(tag) {
  const n = String(tag || '').toLowerCase().trim();
  if (!n) return 'Tell me a tag to look up, for example sci-fi.';
  const tagged = books.filter(b => (b.tags || []).some(t => String(t).toLowerCase() === n))
    .sort((a, b) => (b.rating || 0) - (a.rating || 0) || (b.lastRead || 0) - (a.lastRead || 0));
  if (!tagged.length) return books.length ? `You have no books tagged "${n}".` : 'Your library is empty.';
  const list = tagged.slice(0, 3).map(b => `${b.title}${spokenBy(b)}${b.rating ? `, ${b.rating} stars` : ''}`).join('; ');
  return `Books tagged ${n}: ${list}${tagged.length > 3 ? `; and ${tagged.length - 3} more` : ''}.`;
}
window.listBooksByTag = listBooksByTag;

// "What tags do I use?" in one sentence: every distinct tag across the
// library with its book count, most-used first. Written fresh for this PR;
// listBooksByTag and readingStatsByTag both need a tag name, and
// recommendByMood only matches a mood word against tags — nothing landed
// lists the tags themselves, so a reader cannot discover what tags they
// have by voice. Reads the real book.tags[] field, case-insensitively
// (tags differing only by case count as one tag, shown with the casing
// first seen), and a book carrying the same tag twice counts once. The
// 'favorite' tag counts like any other: markFavorite persists favorites
// as that tag, so it is a real tag in the library.
// Every distinct tag with its book count, most-used first: tags differing only by case are one tag
// (shown with the casing first seen) and a book carrying a tag twice counts once. Shared by listTags
// and the tag shortcut row above the library.
function tagCounts() {
  const byTag = new Map();
  for (const b of books) {
    const seen = new Set();
    for (const t of b.tags || []) {
      const raw = String(t).trim();
      if (!raw) continue;
      const key = raw.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      const entry = byTag.get(key) || { key, name: raw, count: 0 };
      entry.count += 1;
      byTag.set(key, entry);
    }
  }
  return [...byTag.values()].sort((a, b) => b.count - a.count || a.name.toLowerCase().localeCompare(b.name.toLowerCase()));
}
function listTags() {
  if (!books.length) return 'Your library is empty.';
  const ranked = tagCounts();
  if (!ranked.length) return 'You have no tags yet.';
  const list = ranked.slice(0, 5).map(t => `${t.name} (${plural(t.count, 'book')})`).join(', ');
  return `Your tags: ${list}${ranked.length > 5 ? `; and ${ranked.length - 5} more` : ''}.`;
}
window.listTags = listTags;

// "What haven't I opened in a while?" in one sentence: up to three
// unfinished books untouched for at least N days (default 30), longest
// untouched first, naming when each was last opened — or that it was
// never opened and when it was added. Written fresh for this PR; it is
// NOT in the audit and NOT a duplicate of anything landed: listUnfinished
// names the most recently read unfinished books, whatWasIReading names
// only the single most recent one, and nothing answers for books going
// stale. Reads only the real book.lastRead and book.added timestamps.
// Honest limit: a book with neither a lastRead nor an added date carries
// no date to measure from, so it cannot be shown stale. nowMs is the
// reference "now" (default Date.now()); tests pass a pinned value.
function staleBooks(days = 30, nowMs = Date.now()) {
  const n = Number(days);
  if (!Number.isFinite(n) || n < 1) return 'Tell me how many days back to look, for example 30.';
  const cutoff = nowMs - n * 86400000;
  const isFinished = b => b.status === 'finished' || (b.progress?.percent || 0) >= 100;
  const lastTouched = b => b.lastRead || b.added || 0;
  const stale = books.filter(b => !isFinished(b) && lastTouched(b) && lastTouched(b) <= cutoff)
    .sort((a, b) => lastTouched(a) - lastTouched(b));
  if (!stale.length) return books.length ? `No unfinished book has gone untouched for ${n} days.` : 'Your library is empty.';
  const list = stale.slice(0, 3).map(b => {
    const ago = Math.floor((nowMs - lastTouched(b)) / 86400000);
    const when = b.lastRead ? `last opened ${plural(ago, 'day')} ago` : `never opened, added ${plural(ago, 'day')} ago`;
    return `${b.title}${spokenBy(b)} — ${when}`;
  }).join('; ');
  return `Books you have not opened in ${n} days: ${list}${stale.length > 3 ? `; and ${stale.length - 3} more` : ''}.`;
}
window.staleBooks = staleBooks;

// "How is my library doing?" — one-sentence reading stats: totals, finished this week
// and this month, average progress, total pages. From Grok (canonical pick:
// grok/library-style-voice-features, commit 78ec55a, readingStats hunk only,
// completed with week/month counts and average progress).
// nowMs is the reference "now" (default Date.now()); tests pass a pinned value
// so week/month boundaries are exact.
function readingStats(nowMs = Date.now()) {
  if (!books.length) return 'Your library is empty.';
  const isFinished = b => b.status === 'finished' || (b.progress?.percent || 0) >= 100;
  // Finish date: finishedAt when stamped (exact), else lastRead (legacy proxy —
  // exact once finishedAt is stamped; see updateBook).
  const finishDate = b => b.finishedAt || b.lastRead;
  const finishedSince = since => books.filter(b => { const d = finishDate(b); return isFinished(b) && d && d >= since; }).length;
  const monthStart = () => { const d = new Date(nowMs); d.setDate(1); d.setHours(0, 0, 0, 0); return d.getTime(); };
  const finished = books.filter(isFinished).length;
  const inProgress = books.filter(b => b.lastRead && !isFinished(b)).length;
  const pages = books.reduce((s, b) => s + (b.pages || 0), 0);
  const avg = Math.round(books.reduce((s, b) => s + Math.min(100, b.progress?.percent || 0), 0) / books.length);
  const week = finishedSince(nowMs - 7 * 86400000);
  const month = finishedSince(monthStart());
  return `Library has ${plural(books.length, 'book')}, ${finished} finished, ${inProgress} in progress, about ${pages} pages total. You finished ${plural(week, 'book')} this week and ${plural(month, 'book')} this month. Average progress is ${avg} percent.`;
}
window.readingStats = readingStats;

// "How am I doing on books tagged X?" — finished / in-progress counts and total pages
// for one tag. Books have tags, not genres, so this answers by tag. From Grok.
function readingStatsByTag(tag) {
  const n = (tag || '').toLowerCase().trim();
  if (!n) return 'Tell me a tag to look up.';
  const tagged = books.filter(b => (b.tags || []).some(t => String(t).toLowerCase() === n));
  if (!tagged.length) return `No books tagged ${n}.`;
  const isFinished = b => b.status === 'finished' || (b.progress?.percent || 0) >= 100;
  const finished = tagged.filter(isFinished).length;
  const inProgress = tagged.filter(b => b.lastRead && !isFinished(b)).length;
  const pages = tagged.reduce((s, b) => s + (b.pages || 0), 0);
  return `${plural(tagged.length, 'book')} tagged ${n}: ${finished} finished, ${inProgress} in progress, about ${pages} pages total.`;
}
window.readingStatsByTag = readingStatsByTag;

// "How is my library doing?" in one sentence: books by status and the average progress. From Grok.
function librarySummary() {
  if (!books.length) return 'Your library is empty.';
  const count = status => books.filter(b => b.status === status).length;
  const avg = Math.round(books.reduce((s, b) => s + Math.min(100, b.progress?.percent || 0), 0) / books.length);
  return `You have ${plural(books.length, 'book')}: ${count('reading')} reading, ${count('unread')} unread and ${count('finished')} finished. Average progress is ${avg} percent.`;
}
window.librarySummary = librarySummary;

// An unfinished book's progress as spoken: rounded, but never "100 percent" for a book not yet finished.
const unfinishedPercent = b => Math.min(99, Math.round(b.progress?.percent || 0));
// "Which books haven't I finished?" in one sentence: up to three unfinished books, the most recently read
// (then the most recently added) first. From Grok.
function listUnfinished() {
  const unfinished = books.filter(b => b.status !== 'finished' && (b.progress?.percent || 0) < 100)
    .sort((a,b) => (b.lastRead || 0) - (a.lastRead || 0) || (b.added || 0) - (a.added || 0));
  if (!unfinished.length) return books.length ? 'You have finished every book in your library.' : 'Your library is empty.';
  const list = unfinished.slice(0, 3).map(b => { const pct = unfinishedPercent(b); return `${b.title}${spokenBy(b)}, ${pct ? `${pct} percent read` : 'not started'}`; }).join('; ');
  return `You have ${plural(unfinished.length, 'unfinished book')}: ${list}${unfinished.length > 3 ? `; and ${unfinished.length - 3} more` : ''}.`;
}
window.listUnfinished = listUnfinished;

// "Surprise me" in one sentence: a genuinely random unfinished book, a
// different pick on different calls. From Grok (canonical pick:
// grok/random-unfinished-book — the app.js hunk, landed as written; it
// uses the real unfinished filter, so finished books are never picked, and
// it is distinct from recommendBookFromLibrary, which picks the best rated
// or tagged book instead of a random one).
function randomUnfinishedBook() {
  const unfinished = books.filter(b => b.status !== 'finished' && (b.progress?.percent || 0) < 100);
  if (!unfinished.length) return books.length ? 'You have finished every book in your library.' : 'Your library is empty.';
  const pick = unfinished[Math.floor(Math.random() * unfinished.length)];
  const pct = unfinishedPercent(pick);
  return `How about ${pick.title}${spokenBy(pick)}${pct ? `, ${pct} percent read` : ', not started'}?`;
}
window.randomUnfinishedBook = randomUnfinishedBook;

// "Which books have I finished?" in one sentence: up to three finished books, the most recently
// finished first. From Grok (grok/library-voice-resume-stats, listFinished).
// Finished means status finished or 100 percent, as in readingStats; sorted by finish date
// (finishedAt when stamped, else lastRead).
function listFinished() {
  const finished = books.filter(b => b.status === 'finished' || (b.progress?.percent || 0) >= 100)
    .sort((a,b) => ((b.finishedAt || b.lastRead) || 0) - ((a.finishedAt || a.lastRead) || 0));
  if (!finished.length) return books.length ? 'You have not finished any books yet.' : 'Your library is empty.';
  const list = finished.slice(0, 3).map(b => `${b.title}${spokenBy(b)}`).join('; ');
  return `You have finished ${plural(finished.length, 'book')}: ${list}${finished.length > 3 ? `; and ${finished.length - 3} more` : ''}.`;
}
window.listFinished = listFinished;

// "Which books did I rate 4 stars or more?" in one sentence: up to three, best rated first.
// Books carry a real rating field (1–5 stars); unrated books never match. Written for this
// PR: the audit's pick (grok/library-voice-resume-stats) names booksRatedAtLeast in its test
// but never defines it in app.js, so there was nothing to cherry-pick.
function booksRatedAtLeast(minRating) {
  const min = Number(minRating);
  if (!Number.isFinite(min) || min < 1 || min > 5) return 'Ratings run from 1 to 5 stars. Tell me a minimum rating in that range.';
  const rated = books.filter(b => (b.rating || 0) >= min)
    .sort((a,b) => (b.rating || 0) - (a.rating || 0) || (b.lastRead || 0) - (a.lastRead || 0));
  if (!rated.length) return books.length ? `You have no books rated ${min} stars or more.` : 'Your library is empty.';
  const list = rated.slice(0, 3).map(b => `${b.title}${spokenBy(b)}, ${b.rating} stars`).join('; ');
  return `You have ${plural(rated.length, 'book')} rated ${min} stars or more: ${list}${rated.length > 3 ? `; and ${rated.length - 3} more` : ''}.`;
}
window.booksRatedAtLeast = booksRatedAtLeast;

// "Which books did I rate exactly 4 stars?" in one sentence: up to three
// books rated exactly N stars, most recently read first (best rated first
// is meaningless within one rating). Ratings are the real book.rating
// field, 1–5 stars; the rating editor offers 0 ("Not rated") to 5, so 0 or
// absent means unrated and never matches. Distinct from booksRatedAtLeast,
// which lists books at or above a minimum, and from topRatedBooks, which
// lists the top of the library. A rating outside 1–5 gets an honest
// "ratings run 1 to 5" answer, not a crash or an empty list; a fractional
// rating is not a star rating either.
function booksByRating(rating) {
  const n = Number(rating);
  if (!Number.isInteger(n) || n < 1 || n > 5) return 'Ratings run from 1 to 5 stars. Tell me a rating in that range.';
  const rated = books.filter(b => (b.rating || 0) === n)
    .sort((a, b) => (b.lastRead || 0) - (a.lastRead || 0) || (b.added || 0) - (a.added || 0));
  if (!rated.length) return books.length ? `You have no books rated ${n} stars.` : 'Your library is empty.';
  const list = rated.slice(0, 3).map(b => `${b.title}${spokenBy(b)}`).join('; ');
  return `You have ${plural(rated.length, 'book')} rated ${n} stars: ${list}${rated.length > 3 ? `; and ${rated.length - 3} more` : ''}.`;
}
window.booksByRating = booksByRating;

// "Which books have I finished this month?" in one sentence: the count and
// titles of books finished in the current calendar month (the user's local
// calendar month), most recently finished first. Distinct from readingStats,
// which only counts finished this month, and from listFinished, which lists
// finished books regardless of when. Finish date is finishedAt when stamped,
// else lastRead (the same proxy readingStats uses); a finished book with
// neither date cannot be placed in a month, so it is not counted. nowMs is
// the reference "now" (default Date.now()); tests pass a pinned value so
// month boundaries are exact.
function booksFinishedThisMonth(nowMs = Date.now()) {
  if (!books.length) return 'Your library is empty.';
  const isFinished = b => b.status === 'finished' || (b.progress?.percent || 0) >= 100;
  const finishDate = b => b.finishedAt || b.lastRead;
  const monthStart = () => { const d = new Date(nowMs); d.setDate(1); d.setHours(0, 0, 0, 0); return d.getTime(); };
  const finished = books.filter(b => { const d = finishDate(b); return isFinished(b) && d && d >= monthStart(); })
    .sort((a, b) => (finishDate(b) || 0) - (finishDate(a) || 0));
  if (!finished.length) return 'You have not finished any books this month yet.';
  const list = finished.slice(0, 3).map(b => `${b.title}${spokenBy(b)}`).join('; ');
  return `You finished ${plural(finished.length, 'book')} this month: ${list}${finished.length > 3 ? `; and ${finished.length - 3} more` : ''}.`;
}
window.booksFinishedThisMonth = booksFinishedThisMonth;

// "Which books did I finish this year?" in one sentence: the count and
// titles of books finished in the current calendar year (the user's local
// calendar year), most recently finished first. The year companion to
// booksFinishedThisMonth, on the same finish-date proxy (finishedAt when
// stamped, else lastRead) and the same local-calendar rule; a finished
// book with neither date cannot be placed in a year, so it is not counted.
// nowMs is the reference "now" (default Date.now()); tests pass a pinned
// value so year boundaries are exact.
function booksFinishedThisYear(nowMs = Date.now()) {
  if (!books.length) return 'Your library is empty.';
  const isFinished = b => b.status === 'finished' || (b.progress?.percent || 0) >= 100;
  const finishDate = b => b.finishedAt || b.lastRead;
  const yearStart = () => { const d = new Date(nowMs); d.setMonth(0, 1); d.setHours(0, 0, 0, 0); return d.getTime(); };
  const finished = books.filter(b => { const d = finishDate(b); return isFinished(b) && d && d >= yearStart(); })
    .sort((a, b) => (finishDate(b) || 0) - (finishDate(a) || 0));
  if (!finished.length) return 'You have not finished any books this year yet.';
  const list = finished.slice(0, 3).map(b => `${b.title}${spokenBy(b)}`).join('; ');
  return `You finished ${plural(finished.length, 'book')} this year: ${list}${finished.length > 3 ? `; and ${finished.length - 3} more` : ''}.`;
}
window.booksFinishedThisYear = booksFinishedThisYear;

// "Which books did I finish last year?" in one sentence: the count and
// titles of books finished in the previous local calendar year, most
// recently finished first. The year companion to booksFinishedThisYear:
// last year runs from January 1 of last year up to, not including,
// January 1 of this year, computed with local setFullYear / setHours
// arithmetic like yearStart() so daylight-saving shifts cannot move the
// boundary — and so the January case needs no special handling, last year
// is simply the year before this one. Same finish-date proxy as
// booksFinishedThisMonth (finishedAt when stamped, else lastRead); a
// finished book with neither date cannot be placed in a year, so it is
// not counted. nowMs is the reference "now" (default Date.now()); tests
// pass a pinned value so year boundaries are exact.
function booksFinishedLastYear(nowMs = Date.now()) {
  if (!books.length) return 'Your library is empty.';
  const isFinished = b => b.status === 'finished' || (b.progress?.percent || 0) >= 100;
  const finishDate = b => b.finishedAt || b.lastRead;
  const yearStart = offset => { const d = new Date(nowMs); d.setFullYear(d.getFullYear() + offset, 0, 1); d.setHours(0, 0, 0, 0); return d.getTime(); };
  const finished = books.filter(b => { const d = finishDate(b); return isFinished(b) && d && d >= yearStart(-1) && d < yearStart(0); })
    .sort((a, b) => (finishDate(b) || 0) - (finishDate(a) || 0));
  if (!finished.length) return 'You did not finish any books last year.';
  const list = finished.slice(0, 3).map(b => `${b.title}${spokenBy(b)}`).join('; ');
  return `You finished ${plural(finished.length, 'book')} last year: ${list}${finished.length > 3 ? `; and ${finished.length - 3} more` : ''}.`;
}
window.booksFinishedLastYear = booksFinishedLastYear;

// "How many books did I finish each month this year?" — the monthly
// spread of finishes for one local calendar year (default this year):
// each month that had a finish, in calendar order, with its count, plus
// the year's total and, when finishes span more than one month, the best
// month. Same finish-date proxy as booksFinishedThisYear (finishedAt when
// stamped, else lastRead) and the same finished convention (status
// finished or 100 percent); a finished book with neither date cannot be
// placed in a month, so it is not counted. Distinct from
// booksFinishedThisYear / booksFinishedLastYear, which list titles for one
// year, and from countBooksFinishedInYear, which counts without naming
// months or titles: nothing landed shows how finishes were spread across
// the months of a year. year is the calendar year (default the current
// local year); nowMs is the reference "now" (default Date.now()); tests
// pass a pinned value so year boundaries are exact.
function booksFinishedByMonth(year, nowMs = Date.now()) {
  if (!books.length) return 'Your library is empty.';
  const y = year === undefined ? new Date(nowMs).getFullYear() : Number(year);
  if (!Number.isInteger(y) || y < 1900 || y > 2100) return 'Tell me a year between 1900 and 2100.';
  const isFinished = b => b.status === 'finished' || (b.progress?.percent || 0) >= 100;
  const finishDate = b => b.finishedAt || b.lastRead;
  const start = new Date(y, 0, 1).getTime();
  const end = new Date(y + 1, 0, 1).getTime();
  const counts = new Array(12).fill(0);
  for (const b of books) { const d = finishDate(b); if (isFinished(b) && d && d >= start && d < end) counts[new Date(d).getMonth()]++; }
  const total = counts.reduce((s, n) => s + n, 0);
  if (!total) return `You did not finish any books in ${y}.`;
  const names = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const parts = counts.map((n, i) => n ? `${names[i]} ${n}` : null).filter(Boolean);
  const best = counts.indexOf(Math.max(...counts));
  const bestLine = parts.length > 1 ? ` Your best month was ${names[best]} with ${plural(counts[best], 'book')}.` : '';
  return `In ${y} you finished ${plural(total, 'book')}: ${parts.join(', ')}.${bestLine}`;
}
window.booksFinishedByMonth = booksFinishedByMonth;

// "How many books did I finish each year?" — the yearly spread of
// finishes across the whole library: each year that had a finish, in
// calendar order, with its count, plus the total and, when finishes span
// more than one year, the best year. The year companion to
// booksFinishedByMonth, which shows the monthly spread inside one year:
// nothing landed shows how finishes were spread across years. Same
// finish-date proxy (finishedAt when stamped, else lastRead) and the same
// finished convention (status finished or 100 percent); a finished book
// with neither date cannot be placed in a year, so it is not counted in
// the breakdown — but it is named honestly in a trailing note, so the
// total and the breakdown never silently disagree. Years are local
// calendar years, as in booksFinishedByMonth.
function booksFinishedByYear() {
  if (!books.length) return 'Your library is empty.';
  const isFinished = b => b.status === 'finished' || (b.progress?.percent || 0) >= 100;
  const finishDate = b => b.finishedAt || b.lastRead;
  const counts = {};
  let undated = 0;
  for (const b of books) {
    if (!isFinished(b)) continue;
    const d = finishDate(b);
    if (!d) { undated++; continue; }
    const y = new Date(d).getFullYear();
    counts[y] = (counts[y] || 0) + 1;
  }
  const years = Object.keys(counts).map(Number).sort((a, b) => a - b);
  if (!years.length) {
    if (undated) return `You have finished ${plural(undated, 'book')}, but ${undated === 1 ? 'it has' : 'they have'} no finish date, so I can't break ${undated === 1 ? 'it' : 'them'} down by year.`;
    return 'You have not finished any books yet.';
  }
  const total = years.reduce((s, y) => s + counts[y], 0);
  const parts = years.map(y => `${y} ${counts[y]}`);
  const best = years.reduce((a, y) => counts[y] > counts[a] ? y : a, years[0]);
  const bestLine = years.length > 1 ? ` Your best year was ${best} with ${plural(counts[best], 'book')}.` : '';
  const undatedLine = undated ? ` ${undated === 1 ? '1 finished book has' : `${undated} finished books have`} no finish date, so ${undated === 1 ? 'it is' : 'they are'} not counted here.` : '';
  return `You finished ${plural(total, 'book')}: ${parts.join(', ')}.${bestLine}${undatedLine}`;
}
window.booksFinishedByYear = booksFinishedByYear;

// Annual reading goal — "set my reading goal to 24 books" / "how close
// am I to my reading goal?" The companion to booksFinishedThisYear: the
// goal persists as one field on the vault settings record (restored on
// unlock by restoreVoiceSettings, like readingSession), and progress
// counts books finished in the goal's local calendar year on the exact
// finish-date proxy booksFinishedThisYear uses (finishedAt when stamped,
// else lastRead); a finished book with neither date cannot be placed in
// a year, so it is not counted. One goal, current year, like Goodreads.
function countBooksFinishedInYear(year) {
  const isFinished = b => b.status === 'finished' || (b.progress?.percent || 0) >= 100;
  const finishDate = b => b.finishedAt || b.lastRead;
  const start = new Date(year, 0, 1).getTime();
  const end = new Date(year + 1, 0, 1).getTime();
  return books.filter(b => { const d = finishDate(b); return isFinished(b) && d && d >= start && d < end; }).length;
}
function setReadingGoal(target, yearMs = Date.now()) {
  const n = Number(target);
  if (!Number.isInteger(n) || n < 1 || n > 365) return 'Reading goals run from 1 to 365 books a year.';
  const year = new Date(yearMs).getFullYear();
  readingGoal = {target: n, year};
  if (typeof saveLibrarySettings === 'function') saveLibrarySettings({readingGoal}).catch(() => {});
  const finished = countBooksFinishedInYear(year);
  if (finished >= n) return `Your reading goal for ${year} is ${plural(n, 'book')}. You've already finished ${finished}, so you've already reached it.`;
  if (finished > 0) return `Your reading goal for ${year} is ${plural(n, 'book')}. You've already finished ${finished}, so ${n - finished} to go.`;
  return `Your reading goal for ${year} is ${plural(n, 'book')}.`;
}
function readingGoalProgress(nowMs = Date.now()) {
  if (!readingGoal) return 'You have not set a reading goal yet. Say "set my reading goal to 24 books" to set one.';
  if (!books.length) return 'Your library is empty.';
  const {target, year} = readingGoal;
  const finished = countBooksFinishedInYear(year);
  const currentYear = new Date(nowMs).getFullYear();
  if (year !== currentYear) return `Your ${year} goal was ${plural(target, 'book')} and you finished ${finished}.`;
  if (finished >= target) return `You've reached your ${year} reading goal — ${finished} of ${plural(target, 'book')}!`;
  const pct = Math.round(finished / target * 100);
  const remaining = target - finished;
  const monthsLeft = 12 - new Date(nowMs).getMonth();
  const perMonth = Math.ceil(remaining / monthsLeft);
  return `You've finished ${finished} of your ${plural(target, 'book')} this year — ${pct}% of your ${year} goal, ${remaining} to go. That's about ${plural(perMonth, 'book')} a month from here.`;
}
window.setReadingGoal = setReadingGoal;
window.readingGoalProgress = readingGoalProgress;

// "Which books did I finish last month?" in one sentence: the count and
// titles of books finished in the previous local calendar month, most
// recently finished first. The month companion to booksFinishedThisMonth,
// on the same finish-date proxy (finishedAt when stamped, else lastRead),
// the same monthStart() approach (the previous month runs from the first
// of last month up to, not including, the first of this month — so the
// January case correctly reaches back into the previous December) and the
// same "and N more" listing pattern; a finished book with neither date
// cannot be placed in a month, so it is not counted. nowMs is the
// reference "now" (default Date.now()); tests pass a pinned value so
// month boundaries are exact.
function booksFinishedLastMonth(nowMs = Date.now()) {
  if (!books.length) return 'Your library is empty.';
  const isFinished = b => b.status === 'finished' || (b.progress?.percent || 0) >= 100;
  const finishDate = b => b.finishedAt || b.lastRead;
  const monthStart = () => { const d = new Date(nowMs); d.setDate(1); d.setHours(0, 0, 0, 0); return d.getTime(); };
  const prevMonthStart = () => { const d = new Date(nowMs); d.setDate(1); d.setHours(0, 0, 0, 0); d.setMonth(d.getMonth() - 1); return d.getTime(); };
  const finished = books.filter(b => { const d = finishDate(b); return isFinished(b) && d && d >= prevMonthStart() && d < monthStart(); })
    .sort((a, b) => (finishDate(b) || 0) - (finishDate(a) || 0));
  if (!finished.length) return 'You did not finish any books last month.';
  const list = finished.slice(0, 3).map(b => `${b.title}${spokenBy(b)}`).join('; ');
  return `You finished ${plural(finished.length, 'book')} last month: ${list}${finished.length > 3 ? `; and ${finished.length - 3} more` : ''}.`;
}
window.booksFinishedLastMonth = booksFinishedLastMonth;

// "Which books did I finish last week?" in one sentence: the count and
// titles of books finished in the previous local calendar week, most
// recently finished first. The week is Monday–Sunday in the user's local
// calendar: the app has no calendar-week helper (readingStats counts a
// rolling 7 days instead), so the week is defined here — from Monday of
// last week up to, not including, Monday of the current week, computed
// with local setDate arithmetic like monthStart() so daylight-saving
// shifts cannot move the boundary. Same finish-date proxy as
// booksFinishedThisMonth (finishedAt when stamped, else lastRead); a
// finished book with neither date cannot be placed in a week, so it is
// not counted. nowMs is the reference "now" (default Date.now()); tests
// pass a pinned value so week boundaries are exact.
function booksFinishedLastWeek(nowMs = Date.now()) {
  if (!books.length) return 'Your library is empty.';
  const isFinished = b => b.status === 'finished' || (b.progress?.percent || 0) >= 100;
  const finishDate = b => b.finishedAt || b.lastRead;
  const mondayOf = offsetWeeks => { const d = new Date(nowMs); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - ((d.getDay() + 6) % 7) - 7 * offsetWeeks); return d.getTime(); };
  const finished = books.filter(b => { const d = finishDate(b); return isFinished(b) && d && d >= mondayOf(1) && d < mondayOf(0); })
    .sort((a, b) => (finishDate(b) || 0) - (finishDate(a) || 0));
  if (!finished.length) return 'You did not finish any books last week.';
  const list = finished.slice(0, 3).map(b => `${b.title}${spokenBy(b)}`).join('; ');
  return `You finished ${plural(finished.length, 'book')} last week: ${list}${finished.length > 3 ? `; and ${finished.length - 3} more` : ''}.`;
}
window.booksFinishedLastWeek = booksFinishedLastWeek;

// "Which books did I finish this week?" in one sentence: the count and
// titles of books finished in the current local calendar week
// (Monday–Sunday), most recently finished first. The week companion to
// booksFinishedLastWeek, reusing its mondayOf() week math exactly — this
// week runs from Monday of the current week up to, not including, Monday
// of next week — and the same finish-date proxy as booksFinishedThisMonth
// (finishedAt when stamped, else lastRead); a finished book with neither
// date cannot be placed in a week, so it is not counted. nowMs is the
// reference "now" (default Date.now()); tests pass a pinned value so
// week boundaries are exact.
function booksFinishedThisWeek(nowMs = Date.now()) {
  if (!books.length) return 'Your library is empty.';
  const isFinished = b => b.status === 'finished' || (b.progress?.percent || 0) >= 100;
  const finishDate = b => b.finishedAt || b.lastRead;
  const mondayOf = offsetWeeks => { const d = new Date(nowMs); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - ((d.getDay() + 6) % 7) - 7 * offsetWeeks); return d.getTime(); };
  const finished = books.filter(b => { const d = finishDate(b); return isFinished(b) && d && d >= mondayOf(0) && d < mondayOf(-1); })
    .sort((a, b) => (finishDate(b) || 0) - (finishDate(a) || 0));
  if (!finished.length) return 'You have not finished any books this week yet.';
  const list = finished.slice(0, 3).map(b => `${b.title}${spokenBy(b)}`).join('; ');
  return `You finished ${plural(finished.length, 'book')} this week: ${list}${finished.length > 3 ? `; and ${finished.length - 3} more` : ''}.`;
}
window.booksFinishedThisWeek = booksFinishedThisWeek;

// "What books are in the Dune series?" in one sentence: up to three books
// in the named series, in series order, with "and N more" when there are
// more. Series matching mirrors seriesProgress (case-insensitive substring
// on the real book.series field; an exact-name match wins, else the series
// with the most books), so "Dune" answers for the Dune series even when
// another series name contains the word. Order is the real
// book.seriesNumber when the series has one (books without a number sort
// last, most recently added first); a series with no numbers at all lists
// most recently added first. Distinct from seriesProgress, which answers
// how far along the series you are, not which books it holds.
function booksBySeries(series) {
  if (!books.length) return 'Your library is empty.';
  const q = String(series || '').toLowerCase().trim();
  if (!q) return 'Which series? Say a series name, for example Dune.';
  const inSeries = books.filter(b => b.series && b.series.toLowerCase().includes(q));
  if (!inSeries.length) return `I found no books in a series matching "${String(series).trim()}" in your library.`;
  const groups = new Map();
  for (const b of inSeries) { const key = b.series.toLowerCase(); if (!groups.has(key)) groups.set(key, []); groups.get(key).push(b); }
  const picked = groups.get(q) || [...groups.values()].sort((a, b) => b.length - a.length)[0];
  const name = picked[0].series;
  const num = b => { const n = Number(b.seriesNumber); return Number.isFinite(n) ? n : null; };
  const ordered = picked.slice().sort((a, b) => {
    const na = num(a), nb = num(b);
    if (na !== null && nb !== null) return na - nb;
    if (na !== null) return -1;
    if (nb !== null) return 1;
    return (b.added || 0) - (a.added || 0);
  });
  const list = ordered.slice(0, 3).map(b => `${b.title}${num(b) !== null ? ' #' + b.seriesNumber : ''}${spokenBy(b)}`).join('; ');
  return `The ${name} series has ${plural(ordered.length, 'book')}: ${list}${ordered.length > 3 ? `; and ${ordered.length - 3} more` : ''}.`;
}
window.booksBySeries = booksBySeries;

// "What was the last book I finished?" in one sentence: the single most
// recently finished book and the date it was finished. Same finish-date
// proxy as booksFinishedThisMonth (finishedAt when stamped, else lastRead)
// and the same finished convention (status finished or 100 percent). A
// finished book with neither date cannot be placed in time, so it is never
// the answer; when finished books exist but none has a date, the answer
// says so instead of guessing. Distinct from listFinished, which lists
// finished books regardless of when, and from booksFinishedThisMonth,
// which only counts this month's finishes.
function mostRecentlyFinishedBook() {
  if (!books.length) return 'Your library is empty.';
  const isFinished = b => b.status === 'finished' || (b.progress?.percent || 0) >= 100;
  const finishDate = b => b.finishedAt || b.lastRead;
  const finished = books.filter(isFinished);
  if (!finished.length) return 'You have not finished any books yet.';
  const dated = finished.filter(b => finishDate(b)).sort((a, b) => (finishDate(b) || 0) - (finishDate(a) || 0));
  if (!dated.length) return 'You have finished books, but none of them has a finish date recorded, so I cannot tell which was most recent.';
  const book = dated[0];
  const when = new Date(finishDate(book)).toLocaleDateString('en-US', {month: 'long', day: 'numeric', year: 'numeric'});
  return `Your most recently finished book is ${book.title}${spokenBy(book)}, finished on ${when}.`;
}
window.mostRecentlyFinishedBook = mostRecentlyFinishedBook;

// "What is my average rating?" in one sentence: the average rating across
// rated books only, to one decimal, plus how many books are rated and how
// many are unrated. Ratings are the real book.rating field, 1–5 stars; the
// rating editor offers 0 ("Not rated") to 5, so 0 or absent means unrated
// and is excluded from the average, never counted as a zero. Distinct from
// topRatedBooks, which lists the highest-rated books, and from
// booksRatedAtLeast / booksByRating, which list books at a rating.
function averageRating() {
  if (!books.length) return 'Your library is empty.';
  const rated = books.filter(b => Number.isFinite(b.rating) && b.rating >= 1 && b.rating <= 5);
  const unrated = books.length - rated.length;
  if (!rated.length) return `You have not rated any books yet. ${unrated === 1 ? 'Your 1 book is unrated.' : `All ${unrated} of your books are unrated.`}`;
  const avg = (rated.reduce((sum, b) => sum + b.rating, 0) / rated.length).toFixed(1);
  return `Your average rating is ${avg} stars across ${plural(rated.length, 'rated book')}. ${unrated ? `${plural(unrated, 'book')} ${unrated === 1 ? 'is' : 'are'} unrated.` : 'Every book in your library is rated.'}`;
}
window.averageRating = averageRating;

// "Which kind of book do I rate highest?" in one sentence: the tag with
// the highest average rating, plus the runner-up tag when a second tag
// qualifies. Written fresh for this PR — nothing landed answers it:
// averageRating is library-wide with no tag split, readingStatsByTag
// needs a tag name and gives counts and pages, never a rating, and
// listTags counts books per tag without ratings. Reads the real
// book.tags[] (case-insensitive, first-seen casing, a book carrying the
// same tag twice counts once — the listTags convention) and the real
// book.rating (1–5 stars; unrated or out-of-range ratings never count).
// A tag needs at least two rated books to qualify, so one lone 5-star
// book cannot win; ties break by more rated books, then alphabetically,
// so the answer is deterministic. Honest when the library is empty, when
// nothing is rated, or when no tag has two rated books yet.
function highestRatedTag() {
  if (!books.length) return 'Your library is empty.';
  const byTag = new Map();
  for (const b of books) {
    if (!Number.isFinite(b.rating) || b.rating < 1 || b.rating > 5) continue;
    const seen = new Set();
    for (const t of b.tags || []) {
      const raw = String(t).trim();
      if (!raw) continue;
      const key = raw.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      const entry = byTag.get(key) || { name: raw, sum: 0, count: 0 };
      entry.sum += b.rating;
      entry.count += 1;
      byTag.set(key, entry);
    }
  }
  const ranked = [...byTag.values()].filter(t => t.count >= 2)
    .map(t => ({ ...t, avg: t.sum / t.count }))
    .sort((a, b) => b.avg - a.avg || b.count - a.count || a.name.toLowerCase().localeCompare(b.name.toLowerCase()));
  if (!ranked.length) {
    const rated = books.filter(b => Number.isFinite(b.rating) && b.rating >= 1 && b.rating <= 5).length;
    if (!rated) return 'You have not rated any books yet.';
    return 'No tag has two rated books yet, so there is no highest-rated tag.';
  }
  const top = ranked[0];
  const next = ranked[1] ? ` ${ranked[1].name} is next at ${ranked[1].avg.toFixed(1)} stars.` : '';
  return `Your highest-rated tag is ${top.name}, averaging ${top.avg.toFixed(1)} stars across ${plural(top.count, 'rated book')}.${next}`;
}
window.highestRatedTag = highestRatedTag;

// "How many pages did I read today?" in one sentence: total pages
// read in the current local calendar day, from the real book.pages.
// The day companion to pagesReadThisMonth, on the same rule with the
// day boundary in place of the month boundary (dayStart() is local
// midnight, the same day math readingTimeToday's dayKey uses, so
// daylight-saving shifts cannot move the boundary): a book finished
// today (same finish-date proxy and finished convention as
// pagesReadThisMonth — finishedAt when stamped, else lastRead; status
// finished or 100 percent) contributes its full page count; a book still
// in progress and touched today (lastRead today) contributes the pages
// its progress represents, rounded — progress percent of its page
// count, capped at 99 percent for an unfinished book as in
// unfinishedPercent. A book finished today, or in progress with
// progress above 0 and touched today, whose page count is unknown
// contributes nothing and is counted in the answer's "left out" note; a
// 0-percent in-progress book contributes 0 known pages either way, so it
// is not counted unknown. A finished book with neither date cannot be
// placed in a day, so it is not counted, and a book not touched today
// contributes nothing. nowMs is the reference "now" (default
// Date.now()); tests pass a pinned value so day boundaries are exact.
function pagesReadToday(nowMs = Date.now()) {
  if (!books.length) return 'Your library is empty.';
  const isFinished = b => b.status === 'finished' || (b.progress?.percent || 0) >= 100;
  const finishDate = b => b.finishedAt || b.lastRead;
  const dayStart = () => { const d = new Date(nowMs); d.setHours(0, 0, 0, 0); return d.getTime(); };
  const start = dayStart();
  const known = b => Number.isFinite(b.pages) && b.pages > 0;
  let total = 0, finishedCount = 0, finishedPages = 0, inProgressCount = 0, inProgressPages = 0, unknown = 0;
  for (const b of books) {
    if (isFinished(b)) {
      const d = finishDate(b);
      if (!d || d < start) continue;
      if (!known(b)) { unknown++; continue; }
      finishedCount++; finishedPages += b.pages; total += b.pages;
    } else if ((b.lastRead || 0) >= start) {
      const pct = Math.min(99, Math.round(b.progress?.percent || 0));
      if (pct <= 0) continue;
      if (!known(b)) { unknown++; continue; }
      const read = Math.round(b.pages * pct / 100);
      inProgressCount++; inProgressPages += read; total += read;
    }
  }
  if (!total && !unknown) return 'You have not read any pages today yet.';
  const parts = [];
  if (finishedCount) parts.push(`${plural(finishedCount, 'book')} finished (${plural(finishedPages, 'page')})`);
  if (inProgressCount) parts.push(`${plural(inProgressCount, 'book')} in progress (${plural(inProgressPages, 'page')})`);
  const note = unknown ? ` ${plural(unknown, 'book')} ${unknown === 1 ? 'has' : 'have'} no known page count and ${unknown === 1 ? 'was' : 'were'} left out.` : '';
  return total ? `You read ${plural(total, 'page')} today: ${parts.join(' and ')}.${note}` : `You read no pages with a known page count today.${note}`;
}
window.pagesReadToday = pagesReadToday;

// "How many pages did I read this month?" in one sentence: total pages
// read in the current local calendar month, from the real book.pages.
// The rule, stated plainly: a book finished this month (same finish-date
// proxy and monthStart() idiom as booksFinishedThisMonth — finishedAt
// when stamped, else lastRead) contributes its full page count; a book
// still in progress and touched this month (lastRead in this month)
// contributes the pages its progress represents, rounded — progress
// percent of its page count, capped at 99 percent for an unfinished book
// as in unfinishedPercent. A book finished this month, or in progress
// with progress above 0 and touched this month, whose page count is
// unknown contributes nothing and is counted in the answer's "left out"
// note; a 0-percent in-progress book contributes 0 known pages either
// way, so it is not counted unknown. A finished book with neither date
// cannot be placed in a month, so it is not counted, and a book not
// touched this month contributes nothing. nowMs is the reference "now"
// (default Date.now()); tests pass a pinned value so month boundaries
// are exact.
function pagesReadThisMonth(nowMs = Date.now()) {
  if (!books.length) return 'Your library is empty.';
  const isFinished = b => b.status === 'finished' || (b.progress?.percent || 0) >= 100;
  const finishDate = b => b.finishedAt || b.lastRead;
  const monthStart = () => { const d = new Date(nowMs); d.setDate(1); d.setHours(0, 0, 0, 0); return d.getTime(); };
  const start = monthStart();
  const known = b => Number.isFinite(b.pages) && b.pages > 0;
  let total = 0, finishedCount = 0, finishedPages = 0, inProgressCount = 0, inProgressPages = 0, unknown = 0;
  for (const b of books) {
    if (isFinished(b)) {
      const d = finishDate(b);
      if (!d || d < start) continue;
      if (!known(b)) { unknown++; continue; }
      finishedCount++; finishedPages += b.pages; total += b.pages;
    } else if ((b.lastRead || 0) >= start) {
      const pct = Math.min(99, Math.round(b.progress?.percent || 0));
      if (pct <= 0) continue;
      if (!known(b)) { unknown++; continue; }
      const read = Math.round(b.pages * pct / 100);
      inProgressCount++; inProgressPages += read; total += read;
    }
  }
  if (!total && !unknown) return 'You have not read any pages this month yet.';
  const parts = [];
  if (finishedCount) parts.push(`${plural(finishedCount, 'book')} finished (${plural(finishedPages, 'page')})`);
  if (inProgressCount) parts.push(`${plural(inProgressCount, 'book')} in progress (${plural(inProgressPages, 'page')})`);
  const note = unknown ? ` ${plural(unknown, 'book')} ${unknown === 1 ? 'has' : 'have'} no known page count and ${unknown === 1 ? 'was' : 'were'} left out.` : '';
  return total ? `You read ${plural(total, 'page')} this month: ${parts.join(' and ')}.${note}` : `You read no pages with a known page count this month.${note}`;
}
window.pagesReadThisMonth = pagesReadThisMonth;

// "How many pages did I read this year?" in one sentence: total pages
// read in the current local calendar year, from the real book.pages.
// The year companion to pagesReadThisMonth, on the same rule with the
// year boundary in place of the month boundary (yearStart() uses the
// booksFinishedThisYear idiom — January 1, local time — so
// daylight-saving shifts cannot move the boundary): a book finished this
// year (same finish-date proxy and finished convention as
// pagesReadThisMonth — finishedAt when stamped, else lastRead; status
// finished or 100 percent) contributes its full page count; a book still
// in progress and touched this year (lastRead in this year) contributes
// the pages its progress represents, rounded — progress percent of its
// page count, capped at 99 percent for an unfinished book as in
// unfinishedPercent. A book finished this year, or in progress with
// progress above 0 and touched this year, whose page count is unknown
// contributes nothing and is counted in the answer's "left out" note; a
// 0-percent in-progress book contributes 0 known pages either way, so it
// is not counted unknown. A finished book with neither date cannot be
// placed in a year, so it is not counted, and a book not touched this
// year contributes nothing. nowMs is the reference "now" (default
// Date.now()); tests pass a pinned value so year boundaries are exact.
function pagesReadThisYear(nowMs = Date.now()) {
  if (!books.length) return 'Your library is empty.';
  const isFinished = b => b.status === 'finished' || (b.progress?.percent || 0) >= 100;
  const finishDate = b => b.finishedAt || b.lastRead;
  const yearStart = () => { const d = new Date(nowMs); d.setMonth(0, 1); d.setHours(0, 0, 0, 0); return d.getTime(); };
  const start = yearStart();
  const known = b => Number.isFinite(b.pages) && b.pages > 0;
  let total = 0, finishedCount = 0, finishedPages = 0, inProgressCount = 0, inProgressPages = 0, unknown = 0;
  for (const b of books) {
    if (isFinished(b)) {
      const d = finishDate(b);
      if (!d || d < start) continue;
      if (!known(b)) { unknown++; continue; }
      finishedCount++; finishedPages += b.pages; total += b.pages;
    } else if ((b.lastRead || 0) >= start) {
      const pct = Math.min(99, Math.round(b.progress?.percent || 0));
      if (pct <= 0) continue;
      if (!known(b)) { unknown++; continue; }
      const read = Math.round(b.pages * pct / 100);
      inProgressCount++; inProgressPages += read; total += read;
    }
  }
  if (!total && !unknown) return 'You have not read any pages this year yet.';
  const parts = [];
  if (finishedCount) parts.push(`${plural(finishedCount, 'book')} finished (${plural(finishedPages, 'page')})`);
  if (inProgressCount) parts.push(`${plural(inProgressCount, 'book')} in progress (${plural(inProgressPages, 'page')})`);
  const note = unknown ? ` ${plural(unknown, 'book')} ${unknown === 1 ? 'has' : 'have'} no known page count and ${unknown === 1 ? 'was' : 'were'} left out.` : '';
  return total ? `You read ${plural(total, 'page')} this year: ${parts.join(' and ')}.${note}` : `You read no pages with a known page count this year.${note}`;
}
window.pagesReadThisYear = pagesReadThisYear;

// "How many pages did I read this week?" in one sentence: total pages
// read in the current local calendar week (Monday–Sunday), from the real
// book.pages. The week companion to pagesReadThisMonth, on the same rule
// with the week boundary in place of the month boundary (mondayOf() is
// the week math booksFinishedThisWeek and readingTimeThisWeek use —
// Monday of the current week, local setDate arithmetic, so
// daylight-saving shifts cannot move the boundary; the week runs up to,
// not including, Monday of next week): a book finished this week (same
// finish-date proxy and finished convention as pagesReadThisMonth —
// finishedAt when stamped, else lastRead; status finished or 100
// percent) contributes its full page count; a book still in progress and
// touched this week (lastRead in this week) contributes the pages its
// progress represents, rounded — progress percent of its page count,
// capped at 99 percent for an unfinished book as in unfinishedPercent.
// A book finished this week, or in progress with progress above 0 and
// touched this week, whose page count is unknown contributes nothing and
// is counted in the answer's "left out" note; a 0-percent in-progress
// book contributes 0 known pages either way, so it is not counted
// unknown. A finished book with neither date cannot be placed in a week,
// so it is not counted, and a book not touched this week contributes
// nothing. nowMs is the reference "now" (default Date.now()); tests pass
// a pinned value so week boundaries are exact.
function pagesReadThisWeek(nowMs = Date.now()) {
  if (!books.length) return 'Your library is empty.';
  const isFinished = b => b.status === 'finished' || (b.progress?.percent || 0) >= 100;
  const finishDate = b => b.finishedAt || b.lastRead;
  const mondayOf = offsetWeeks => { const d = new Date(nowMs); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - ((d.getDay() + 6) % 7) - 7 * offsetWeeks); return d.getTime(); };
  const start = mondayOf(0), end = mondayOf(-1);
  const known = b => Number.isFinite(b.pages) && b.pages > 0;
  let total = 0, finishedCount = 0, finishedPages = 0, inProgressCount = 0, inProgressPages = 0, unknown = 0;
  for (const b of books) {
    if (isFinished(b)) {
      const d = finishDate(b);
      if (!d || d < start || d >= end) continue;
      if (!known(b)) { unknown++; continue; }
      finishedCount++; finishedPages += b.pages; total += b.pages;
    } else if ((b.lastRead || 0) >= start && (b.lastRead || 0) < end) {
      const pct = Math.min(99, Math.round(b.progress?.percent || 0));
      if (pct <= 0) continue;
      if (!known(b)) { unknown++; continue; }
      const read = Math.round(b.pages * pct / 100);
      inProgressCount++; inProgressPages += read; total += read;
    }
  }
  if (!total && !unknown) return 'You have not read any pages this week yet.';
  const parts = [];
  if (finishedCount) parts.push(`${plural(finishedCount, 'book')} finished (${plural(finishedPages, 'page')})`);
  if (inProgressCount) parts.push(`${plural(inProgressCount, 'book')} in progress (${plural(inProgressPages, 'page')})`);
  const note = unknown ? ` ${plural(unknown, 'book')} ${unknown === 1 ? 'has' : 'have'} no known page count and ${unknown === 1 ? 'was' : 'were'} left out.` : '';
  return total ? `You read ${plural(total, 'page')} this week: ${parts.join(' and ')}.${note}` : `You read no pages with a known page count this week.${note}`;
}
window.pagesReadThisWeek = pagesReadThisWeek;

// "How much do I still have to read?" in one sentence: the total pages
// left across all unfinished books, from the real book.pages and
// progress, plus the time at the library's established 1.5 minutes a
// page. A book's remaining pages reuse the file's timeLeft() helper
// (pages times the unread fraction; Infinity when the page count is
// unknown, so such a book is counted in the answer's "left out" note
// instead of being guessed at). Finished means status finished or 100
// percent, as in readingStats. Distinct from readingPaceEstimate and
// estimatedTimeLeft, which answer for one book, and from
// pagesReadThisMonth, which counts pages already read.
function pagesLeftToRead() {
  if (!books.length) return 'Your library is empty.';
  const unfinished = books.filter(b => b.status !== 'finished' && (b.progress?.percent || 0) < 100);
  if (!unfinished.length) return 'You have finished every book in your library.';
  let total = 0, unknown = 0;
  for (const b of unfinished) {
    const left = timeLeft(b);
    if (!Number.isFinite(left)) { unknown++; continue; }
    total += left;
  }
  const pages = Math.round(total);
  if (unknown === unfinished.length) return `I cannot tell how many pages you have left — none of your ${plural(unfinished.length, 'unfinished book')} has a known page count.`;
  const note = unknown ? ` ${plural(unknown, 'book')} ${unknown === 1 ? 'has' : 'have'} no known page count and ${unknown === 1 ? 'was' : 'were'} left out.` : '';
  if (!pages) return `You have less than a page left to read across ${plural(unfinished.length, 'unfinished book')}.${note}`;
  const minutes = Math.round(pages * 1.5);
  const hours = Math.floor(minutes / 60), rest = minutes % 60;
  const spoken = [hours && plural(hours, 'hour'), rest && plural(rest, 'minute')].filter(Boolean).join(' ');
  return `You have ${plural(pages, 'page')} left to read across ${plural(unfinished.length, 'unfinished book')} — about ${spoken} at about 1.5 minutes a page.${note}`;
}
window.pagesLeftToRead = pagesLeftToRead;

// "What is the shortest book I have not started?" in one sentence: the
// shortest never-started book by the real book.pages. Never started
// means not finished (status finished or 100 percent, as in readingStats)
// and 0 percent progress — so a book merely opened counts as started.
// Distinct from recommendShortBook, which picks the shortest unfinished
// book under a 150-page limit and includes books already in progress,
// and from longestAndShortestBook, which gives the library's extremes
// regardless of whether they were started: this one has no page cap and
// only ranks books never started. Only books with a known page count are
// ranked; a book with no page count is unknown, not short, so it is left
// out and the answer says how many were left out. Ties break by most
// recently added, so the pick is deterministic.
function recommendShortestUnread() {
  if (!books.length) return 'Your library is empty.';
  const isFinished = b => b.status === 'finished' || (b.progress?.percent || 0) >= 100;
  const unread = books.filter(b => !isFinished(b) && (b.progress?.percent || 0) === 0);
  if (!unread.length) return 'You have started every book in your library.';
  const known = unread.filter(b => Number.isFinite(b.pages) && b.pages > 0);
  const unknown = unread.length - known.length;
  if (!known.length) return 'No unread book in your library has a known page count, so I cannot say which is shortest.';
  const pick = [...known].sort((a, b) => a.pages - b.pages || (b.added || 0) - (a.added || 0))[0];
  const note = unknown ? ` ${plural(unknown, 'book')} ${unknown === 1 ? 'has' : 'have'} no known page count and ${unknown === 1 ? 'was' : 'were'} left out.` : '';
  return `The shortest book you have not started is ${pick.title}${spokenBy(pick)} at ${plural(pick.pages, 'page')}.${note}`;
}
window.recommendShortestUnread = recommendShortestUnread;

// "What are my best books?" in one sentence: up to three highest-rated books,
// best rated first, ties by most recently read. Ratings are the real
// book.rating field, 1–5 stars; the rating editor offers 0 ("Not rated") to 5,
// so 0 or absent means unrated and never ranks. Distinct from
// booksRatedAtLeast, which lists books at or above a caller-chosen minimum
// instead of the top of the library, and from unratedBooks, which lists the
// opposite end.
function topRatedBooks() {
  if (!books.length) return 'Your library is empty.';
  const rated = books.filter(b => (b.rating || 0) >= 1)
    .sort((a, b) => (b.rating || 0) - (a.rating || 0) || (b.lastRead || 0) - (a.lastRead || 0) || (b.added || 0) - (a.added || 0));
  if (!rated.length) return 'You have no rated books yet.';
  const list = rated.slice(0, 3).map(b => `${b.title}${spokenBy(b)}, ${b.rating} stars`).join('; ');
  return `Your top rated ${plural(rated.length, 'book')}: ${list}${rated.length > 3 ? `; and ${rated.length - 3} more` : ''}.`;
}
window.topRatedBooks = topRatedBooks;

// "What am I in the middle of?" in one sentence: up to three books started
// but not finished, most recently read first, with their real progress.
// Started means real progress above 0 percent; finished means status
// finished or 100 percent, as in readingStats and libraryCompletion — so a
// book with status "reading" but 100 percent progress counts as finished,
// never as in progress. Substitute for the planned unfinishedBooks:
// listUnfinished already answers "which books haven't I finished?" with the
// same shape (up to 3 unfinished, most recently read first, title +
// progress), so a second function under that name would be a duplicate; this
// isolates the started-but-unfinished middle, which nothing landed answers
// (listUnfinished includes never-started books; readingStats only counts
// in-progress books without naming them). Progress is capped at 99, as in
// unfinishedPercent, so an unfinished book is never spoken as 100 percent.
function inProgressBooks() {
  if (!books.length) return 'Your library is empty.';
  const isFinished = b => b.status === 'finished' || (b.progress?.percent || 0) >= 100;
  const started = books.filter(b => !isFinished(b) && (b.progress?.percent || 0) > 0)
    .sort((a, b) => (b.lastRead || 0) - (a.lastRead || 0) || (b.added || 0) - (a.added || 0));
  if (!started.length) return 'You have no books in progress right now.';
  const list = started.slice(0, 3).map(b => { const pct = Math.min(99, Math.round(b.progress?.percent || 0)); return `${b.title}${spokenBy(b)}, ${pct} percent read`; }).join('; ');
  return `You have ${plural(started.length, 'book')} in progress: ${list}${started.length > 3 ? `; and ${started.length - 3} more` : ''}.`;
}
window.inProgressBooks = inProgressBooks;

// "What books did I add this month?" in one sentence: the count and titles
// of books added in the current calendar month (the user's local calendar
// month), most recently added first. The month companion to
// booksFinishedThisMonth, on the same local-calendar rule (the same
// monthStart() approach) and the same "and N more" listing pattern — but on
// the real book.added date, not a finish date, so the finished-with-no-date
// limits do not apply here; instead a book with no added date cannot be
// placed in a month, so it is not counted. nowMs is the reference "now"
// (default Date.now()); tests pass a pinned value so month boundaries are
// exact.
function booksAddedThisMonth(nowMs = Date.now()) {
  if (!books.length) return 'Your library is empty.';
  const monthStart = () => { const d = new Date(nowMs); d.setDate(1); d.setHours(0, 0, 0, 0); return d.getTime(); };
  const added = books.filter(b => b.added && b.added >= monthStart())
    .sort((a, b) => (b.added || 0) - (a.added || 0));
  if (!added.length) return 'You have not added any books this month yet.';
  const list = added.slice(0, 3).map(b => `${b.title}${spokenBy(b)}`).join('; ');
  return `You added ${plural(added.length, 'book')} this month: ${list}${added.length > 3 ? `; and ${added.length - 3} more` : ''}.`;
}
window.booksAddedThisMonth = booksAddedThisMonth;

// "How many books did I add this year?" in one sentence: the count and
// titles of books added in the current local calendar year, most recently
// added first. The year companion to booksAddedThisMonth, on the same real
// book.added date and the same "and N more" listing pattern — but on the
// local-year boundary (January 1, local midnight, via getFullYear()), the
// same year idiom booksFinishedThisYear uses. A book with no added date
// cannot be placed in a year, so it is not counted — but it is named
// honestly in a trailing note, in the pages-read functions' idiom, so the
// count never silently disagrees with the library. nowMs is the reference
// "now" (default Date.now()); tests pass a pinned value so year
// boundaries are exact.
function booksAddedThisYear(nowMs = Date.now()) {
  if (!books.length) return 'Your library is empty.';
  const yearStart = new Date(new Date(nowMs).getFullYear(), 0, 1).getTime();
  const undated = books.filter(b => !b.added).length;
  const added = books.filter(b => b.added && b.added >= yearStart)
    .sort((a, b) => (b.added || 0) - (a.added || 0));
  const note = undated ? ` ${plural(undated, 'book')} ${undated === 1 ? 'has' : 'have'} no added date and ${undated === 1 ? 'was' : 'were'} left out.` : '';
  if (!added.length) return `You have not added any books this year yet.${note}`;
  const list = added.slice(0, 3).map(b => `${b.title}${spokenBy(b)}`).join('; ');
  return `You added ${plural(added.length, 'book')} this year: ${list}${added.length > 3 ? `; and ${added.length - 3} more` : ''}.${note}`;
}
window.booksAddedThisYear = booksAddedThisYear;

// "How many books did I add last year?" in one sentence: the count and
// titles of books added in the previous local calendar year, most recently
// added first. The year companion to booksAddedThisYear, on the same real
// book.added date and the same "and N more" listing pattern — but on the
// previous year's window (January 1 of last year up to, not including,
// January 1 of this year, computed with the same local setFullYear /
// setHours arithmetic booksFinishedLastYear uses, so daylight-saving
// shifts cannot move the boundary and the January case needs no special
// handling). A book with no added date cannot be placed in a year, so it
// is not counted — but it is named honestly in a trailing note, in the
// pages-read functions' idiom, so the count never silently disagrees
// with the library. nowMs is the reference "now" (default Date.now());
// tests pass a pinned value so year boundaries are exact.
function booksAddedLastYear(nowMs = Date.now()) {
  if (!books.length) return 'Your library is empty.';
  const yearStart = offset => { const d = new Date(nowMs); d.setFullYear(d.getFullYear() + offset, 0, 1); d.setHours(0, 0, 0, 0); return d.getTime(); };
  const undated = books.filter(b => !b.added).length;
  const added = books.filter(b => b.added && b.added >= yearStart(-1) && b.added < yearStart(0))
    .sort((a, b) => (b.added || 0) - (a.added || 0));
  const note = undated ? ` ${plural(undated, 'book')} ${undated === 1 ? 'has' : 'have'} no added date and ${undated === 1 ? 'was' : 'were'} left out.` : '';
  if (!added.length) return `You did not add any books last year.${note}`;
  const list = added.slice(0, 3).map(b => `${b.title}${spokenBy(b)}`).join('; ');
  return `You added ${plural(added.length, 'book')} last year: ${list}${added.length > 3 ? `; and ${added.length - 3} more` : ''}.${note}`;
}
window.booksAddedLastYear = booksAddedLastYear;

// "What books did I add last month?" in one sentence: the count and
// titles of books added in the previous local calendar month, most
// recently added first. The month companion to booksAddedThisMonth, on
// the same month math as booksFinishedLastMonth (the previous month runs
// from the first of last month up to, not including, the first of this
// month — so the January case correctly reaches back into the previous
// December) and the same "and N more" listing pattern — but on the real
// book.added date, not a finish date. A book with no added date cannot
// be placed in a month, so it is not counted. nowMs is the reference
// "now" (default Date.now()); tests pass a pinned value so month
// boundaries are exact.
function booksAddedLastMonth(nowMs = Date.now()) {
  if (!books.length) return 'Your library is empty.';
  const monthStart = () => { const d = new Date(nowMs); d.setDate(1); d.setHours(0, 0, 0, 0); return d.getTime(); };
  const prevMonthStart = () => { const d = new Date(nowMs); d.setDate(1); d.setHours(0, 0, 0, 0); d.setMonth(d.getMonth() - 1); return d.getTime(); };
  const added = books.filter(b => b.added && b.added >= prevMonthStart() && b.added < monthStart())
    .sort((a, b) => (b.added || 0) - (a.added || 0));
  if (!added.length) return 'You did not add any books last month.';
  const list = added.slice(0, 3).map(b => `${b.title}${spokenBy(b)}`).join('; ');
  return `You added ${plural(added.length, 'book')} last month: ${list}${added.length > 3 ? `; and ${added.length - 3} more` : ''}.`;
}
window.booksAddedLastMonth = booksAddedLastMonth;

// "What books did I add recently?" in one sentence: up to three most
// recently added books, from the real book.added date, most recently added
// first. The unscoped companion to booksAddedThisMonth — no month window,
// just the newest additions — with the same "and N more" listing pattern.
// A book with no added date cannot be ranked, so it is not listed (the
// same exclusion booksAddedThisMonth applies: a missing date cannot be
// placed, so it is left out rather than guessed at the end).
function recentlyAddedBooks() {
  if (!books.length) return 'Your library is empty.';
  const added = books.filter(b => b.added)
    .sort((a, b) => (b.added || 0) - (a.added || 0));
  if (!added.length) return 'Your books have no added dates recorded.';
  const list = added.slice(0, 3).map(b => `${b.title}${spokenBy(b)}`).join('; ');
  return `Your most recently added ${plural(added.length, 'book')}: ${list}${added.length > 3 ? `; and ${added.length - 3} more` : ''}.`;
}
window.recentlyAddedBooks = recentlyAddedBooks;

// "How much of my library have I finished?" in one sentence: total books,
// finished and unfinished counts, and the finished percentage. Distinct
// from librarySummary, which gives counts by status and the average
// progress but no finished percentage, and from readingStats, which counts
// finished this week/month but not the share of the whole library.
// Finished means status finished or 100 percent, as in readingStats.
function libraryCompletion() {
  if (!books.length) return 'Your library is empty.';
  const isFinished = b => b.status === 'finished' || (b.progress?.percent || 0) >= 100;
  const finished = books.filter(isFinished).length;
  const unfinished = books.length - finished;
  if (!unfinished) return `You have finished all ${plural(books.length, 'book')} in your library — 100 percent complete.`;
  const pct = Math.round(finished / books.length * 100);
  return `You have finished ${finished} of ${plural(books.length, 'book')} in your library — ${pct} percent complete, with ${plural(unfinished, 'unfinished book')} to go.`;
}
window.libraryCompletion = libraryCompletion;

// "What is my longest and shortest book?" in one sentence: the longest and
// shortest books in the library by the real book.pages. Written fresh for
// this cycle — nothing landed answers for page-count extremes
// (recommendShortBook picks the shortest unfinished book under a limit,
// not the library's longest and shortest). Only books with a known page
// count are ranked; a book with no page count is unknown, not short, so it
// is left out and the answer says how many were left out. Ties break by
// most recently added, so the pick is deterministic.
function longestAndShortestBook() {
  if (!books.length) return 'Your library is empty.';
  const known = books.filter(b => Number.isFinite(b.pages) && b.pages > 0);
  const unknown = books.length - known.length;
  if (!known.length) return 'No book in your library has a known page count, so I cannot say which is longest or shortest.';
  const byPages = (a, b) => b.pages - a.pages || (b.added || 0) - (a.added || 0);
  const longest = [...known].sort(byPages)[0];
  if (known.length === 1) return `${longest.title}${spokenBy(longest)} is the only book with a known page count, at ${plural(longest.pages, 'page')}.${unknown ? ` ${plural(unknown, 'other book')} ${unknown === 1 ? 'has' : 'have'} no known page count.` : ''}`;
  const shortest = [...known].sort((a, b) => a.pages - b.pages || (b.added || 0) - (a.added || 0))[0];
  const note = unknown ? ` ${plural(unknown, 'book')} ${unknown === 1 ? 'has' : 'have'} no known page count and ${unknown === 1 ? 'was' : 'were'} left out.` : '';
  return `The longest book in your library is ${longest.title}${spokenBy(longest)} at ${plural(longest.pages, 'page')}, and the shortest is ${shortest.title}${spokenBy(shortest)} at ${plural(shortest.pages, 'page')}.${note}`;
}
window.longestAndShortestBook = longestAndShortestBook;

// "What is my longest unread book?" in one sentence: the unread book
// with the most real book.pages. Unread means not finished — status
// finished or 100 percent, the same convention booksFinishedThisYear
// uses — so a book halfway through still counts. Only books with a known
// page count are ranked; a book with no page count is unknown, not
// short, so it is left out and the answer says how many were left out,
// in the pages-read functions' idiom. Ties break by most recently
// added, so the pick is deterministic — the same tie-break
// longestAndShortestBook uses.
function longestUnreadBook() {
  if (!books.length) return 'Your library is empty.';
  const isFinished = b => b.status === 'finished' || (b.progress?.percent || 0) >= 100;
  const unread = books.filter(b => !isFinished(b));
  const known = unread.filter(b => Number.isFinite(b.pages) && b.pages > 0);
  const unknown = unread.length - known.length;
  if (!known.length) {
    if (!unread.length) return 'You have finished every book in your library — there is no unread book.';
    return 'No unread book in your library has a known page count, so I cannot say which is longest.';
  }
  const longest = [...known].sort((a, b) => b.pages - a.pages || (b.added || 0) - (a.added || 0))[0];
  const note = unknown ? ` ${plural(unknown, 'unread book')} ${unknown === 1 ? 'has' : 'have'} no known page count and ${unknown === 1 ? 'was' : 'were'} left out.` : '';
  return `Your longest unread book is ${longest.title}${spokenBy(longest)}, ${plural(longest.pages, 'page')}.${note}`;
}
window.longestUnreadBook = longestUnreadBook;

// "What is my shortest unread book?" in one sentence: the unread book
// with the fewest real book.pages. Unread means not finished — status
// finished or 100 percent, the same convention booksFinishedThisYear
// uses — so a book halfway through still counts. Only books with a known
// page count are ranked; a book with no page count is unknown, not
// short, so it is left out and the answer says how many were left out,
// in the pages-read functions' idiom. Ties break by most recently
// added, so the pick is deterministic — the same tie-break
// longestUnreadBook uses. The direct sibling of longestUnreadBook: it
// includes in-progress books, unlike recommendShortestUnread, which
// picks the shortest never-started book.
function shortestUnreadBook() {
  if (!books.length) return 'Your library is empty.';
  const isFinished = b => b.status === 'finished' || (b.progress?.percent || 0) >= 100;
  const unread = books.filter(b => !isFinished(b));
  const known = unread.filter(b => Number.isFinite(b.pages) && b.pages > 0);
  const unknown = unread.length - known.length;
  if (!known.length) {
    if (!unread.length) return 'You have finished every book in your library — there is no unread book.';
    return 'No unread book in your library has a known page count, so I cannot say which is shortest.';
  }
  const shortest = [...known].sort((a, b) => a.pages - b.pages || (b.added || 0) - (a.added || 0))[0];
  const note = unknown ? ` ${plural(unknown, 'unread book')} ${unknown === 1 ? 'has' : 'have'} no known page count and ${unknown === 1 ? 'was' : 'were'} left out.` : '';
  return `Your shortest unread book is ${shortest.title}${spokenBy(shortest)}, ${plural(shortest.pages, 'page')}.${note}`;
}
window.shortestUnreadBook = shortestUnreadBook;

// "How long are my books on average?" in one sentence: the average page
// count across books with a known page count, rounded to the nearest
// whole page, plus how many books have a known page count. Only books
// with a known page count are averaged — Number.isFinite and > 0, the
// same idiom longestUnreadBook uses — and a book with no page count is
// unknown, not zero, so it is left out and the answer says how many
// were left out, in the pages-read functions' idiom.
function averagePagesPerBook() {
  if (!books.length) return 'Your library is empty.';
  const known = books.filter(b => Number.isFinite(b.pages) && b.pages > 0);
  const unknown = books.length - known.length;
  if (!known.length) return 'No book in your library has a known page count, so I cannot say how long your books are on average.';
  const avg = Math.round(known.reduce((sum, b) => sum + b.pages, 0) / known.length);
  const note = unknown ? ` ${plural(unknown, 'book')} ${unknown === 1 ? 'has' : 'have'} no known page count and ${unknown === 1 ? 'was' : 'were'} left out.` : '';
  return `Your books average ${plural(avg, 'page')} across ${plural(known.length, 'book')} with known page counts.${note}`;
}
window.averagePagesPerBook = averagePagesPerBook;

// "Which books haven't I rated yet?" in one sentence: up to three unrated
// books, most recently read first. Written fresh for this cycle: the
// planned listBooksByAuthor is NOT landed — booksByAuthor already answers
// "what books do I have by X" on the real book.author field, so a second
// function with the same purpose would be a duplicate. This lists by the
// real book.rating field instead: books carry a 1–5 star rating, and an
// unrated book is one with no rating at all.
function unratedBooks() {
  const unrated = books.filter(b => !(b.rating || 0))
    .sort((a, b) => (b.lastRead || 0) - (a.lastRead || 0) || (b.added || 0) - (a.added || 0));
  if (!unrated.length) return books.length ? 'Every book in your library is rated.' : 'Your library is empty.';
  const list = unrated.slice(0, 3).map(b => `${b.title}${spokenBy(b)}`).join('; ');
  return `You have ${plural(unrated.length, 'unrated book')}: ${list}${unrated.length > 3 ? `; and ${unrated.length - 3} more` : ''}.`;
}
window.unratedBooks = unratedBooks;

// "Do I have any duplicate books?" in one sentence: groups of books sharing
// the same title and author, most copies first, up to three groups with
// "and N more". Written fresh for this PR — nothing landed answers it:
// the import path skips a re-imported file by content fingerprint (and the
// import-duplicates checkbox deliberately allows copies), but no voice
// function lists the duplicates already in the library; searchLibrary
// finds books by a query, booksByAuthor lists one author's books, and
// similarBooks finds similar books but never flags exact copies. Title
// and author match case-insensitively with surrounding space ignored, so
// "Dune" and "dune" by the same author are one group; the same title by a
// different author is not a duplicate (different book, same title). A book
// with no title cannot be grouped; "Unknown author" is never spoken aloud.
// Honest when the library is empty or has no duplicates.
function duplicateBooks() {
  if (!books.length) return 'Your library is empty.';
  const groups = new Map();
  for (const b of books) {
    const title = String(b.title || '').trim();
    if (!title) continue;
    const author = String(b.author || '').trim();
    const key = `${title.toLowerCase()}\0${author.toLowerCase()}`;
    const entry = groups.get(key) || { title, author, count: 0 };
    entry.count += 1;
    groups.set(key, entry);
  }
  const dupes = [...groups.values()].filter(g => g.count >= 2)
    .sort((a, b) => b.count - a.count || a.title.toLowerCase().localeCompare(b.title.toLowerCase()));
  if (!dupes.length) return 'You have no duplicate books in your library.';
  const list = dupes.slice(0, 3).map(g => `${g.title}${spokenBy({ author: g.author })} (${g.count} copies)`).join('; ');
  return `You have ${plural(dupes.length, 'duplicate book')}: ${list}${dupes.length > 3 ? `; and ${dupes.length - 3} more` : ''}.`;
}
window.duplicateBooks = duplicateBooks;

// "What should I read next?" in one sentence: the book on the Continue reading card, else the furthest-read
// unfinished book with no read date (restored or synced), else the best rated, then most recently added, book you
// have not opened yet. From Grok.
function whatToReadNext() {
  const carryOn = b => { const pct = unfinishedPercent(b); return `Carry on with ${b.title}${spokenBy(b)}${pct ? `, ${pct} percent read` : ''}.`; };
  const recent = lastBookInProgress();
  if (recent) return carryOn(recent);
  const started = books.filter(b => b.status !== 'finished' && (b.progress?.percent || 0) > 0 && (b.progress?.percent || 0) < 100)
    .sort((a,b) => (b.progress.percent - a.progress.percent) || (b.added || 0) - (a.added || 0))[0];
  if (started) return carryOn(started);
  const pick = books.filter(b => b.status !== 'finished' && !b.lastRead && !(b.progress?.percent > 0))
    .sort((a,b) => (b.rating || 0) - (a.rating || 0) || (b.added || 0) - (a.added || 0))[0];
  if (pick) return `Start ${pick.title}${spokenBy(pick)} next.`;
  return books.length ? 'You have finished every book in your library.' : 'Your library is empty.';
}
window.whatToReadNext = whatToReadNext;

// "What book am I closest to finishing?" in one sentence: the unfinished
// book with the highest real progress percent, with about how many pages
// are left when the page count is known. Written fresh — nothing landed
// ranks by progress: whatToReadNext names the most recently read book and
// only falls back to the furthest-read one when no book has a read date,
// listUnfinished and inProgressBooks both sort by recency, and
// recommendShortestUnread ranks never-started books by page count.
// Finished means status finished or 100 percent, as in readingStats;
// progress is capped at 99 by unfinishedPercent, so a 99.6-percent book
// reads as 99 percent, never 100. Ties break by most recently read,
// then most recently added, so the pick is deterministic.
function closestToFinishing() {
  if (!books.length) return 'Your library is empty.';
  const started = books.filter(b => b.status !== 'finished' && (b.progress?.percent || 0) > 0 && (b.progress?.percent || 0) < 100)
    .sort((a, b) => (b.progress.percent - a.progress.percent) || (b.lastRead || 0) - (a.lastRead || 0) || (b.added || 0) - (a.added || 0));
  if (!started.length) {
    const unfinished = books.some(b => b.status !== 'finished' && (b.progress?.percent || 0) < 100);
    return unfinished ? 'You have no books in progress right now.' : 'You have finished every book in your library.';
  }
  const pick = started[0];
  const pct = unfinishedPercent(pick);
  const pagesLeft = Number.isFinite(pick.pages) && pick.pages > 0 ? Math.max(1, Math.round(pick.pages * (100 - pct) / 100)) : null;
  return `You are closest to finishing ${pick.title}${spokenBy(pick)}, ${pct} percent read${pagesLeft !== null ? ` — about ${plural(pagesLeft, 'page')} left` : ''}.`;
}
window.closestToFinishing = closestToFinishing;

// "What shelves do I have?" in one sentence: up to five shelves in their library order, with their book counts. From Grok.
function shelvesSummary() {
  if (!shelves.length) return 'You have no shelves yet.';
  const named = shelves.slice(0, 5).map(s => { const n = books.filter(b => b.shelfId === s.id).length; return `${s.name} with ${n ? plural(n, 'book') : 'no books'}`; });
  if (shelves.length > 5) named.push(`${shelves.length - 5} more`);
  const list = named.length > 1 ? `${named.slice(0, -1).join(', ')} and ${named[named.length - 1]}` : named[0];
  return `You have ${shelves.length} ${shelves.length === 1 ? 'shelf' : 'shelves'}: ${list}.`;
}
window.shelvesSummary = shelvesSummary;

// "How far along am I on my Sci-fi shelf?" in one sentence: finished count,
// percent complete, and average progress for one named shelf. Written fresh
// — shelvesSummary only lists shelves with their book counts, libraryCompletion
// answers for the whole library, and nextUnreadOnShelf names one book; nothing
// landed answers per-shelf completion. Same shelf matching as booksOnShelf.
// Finished means status finished or 100 percent, the same convention
// libraryCompletion uses; average progress clamps each book at 100, the way
// readingStats does.
function shelfProgress(shelfName) {
  const q = String(shelfName || '').trim();
  if (!q) return 'Say the name of a shelf.';
  const shelf = shelves.find(s => s.name && s.name.toLowerCase().includes(q.toLowerCase()));
  if (!shelf) return `No shelf matching "${q}" found.`;
  const onIt = books.filter(b => b.shelfId === shelf.id);
  if (!onIt.length) return `${shelf.name} is empty.`;
  const isFinished = b => b.status === 'finished' || (b.progress?.percent || 0) >= 100;
  const finished = onIt.filter(isFinished).length;
  const pct = Math.round(finished / onIt.length * 100);
  const avg = Math.round(onIt.reduce((s, b) => s + Math.min(100, b.progress?.percent || 0), 0) / onIt.length);
  if (finished === onIt.length) return `On ${shelf.name}: all ${plural(onIt.length, 'book')} finished — 100 percent complete.`;
  return `On ${shelf.name}: ${finished} of ${plural(onIt.length, 'book')} finished — ${pct} percent complete, averaging ${avg} percent read.`;
}
window.shelfProgress = shelfProgress;

// "What is my reading streak?" in one sentence: consecutive days with reading activity.
// A reading day is a calendar day on which at least one book has a lastRead date; the streak
// counts back from today, or from yesterday if nothing has been read today yet. From Grok
// (canonical pick: grok/library-pace-and-activity, reworked from its week/month summary into
// a true consecutive-day streak on the real lastRead field).
// Honest limit: lastRead keeps only the latest read per book, so consecutive days spent on
// the same single book are invisible — this streak is a lower bound on days read.
function readingStreak(nowMs = Date.now()) {
  if (!books.length) return 'Your library is empty.';
  const dayKey = ts => { const d = new Date(ts); return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`; };
  const readDays = new Set(books.filter(b => b && b.lastRead).map(b => dayKey(b.lastRead)));
  if (!readDays.size) return 'No reading streak yet. Open a book today to start one.';
  const cursor = new Date(nowMs); cursor.setHours(0, 0, 0, 0);
  const readToday = readDays.has(dayKey(cursor.getTime()));
  if (!readToday) cursor.setDate(cursor.getDate() - 1);
  if (!readDays.has(dayKey(cursor.getTime()))) return 'No reading streak yet. Open a book today to start one.';
  let streak = 0;
  while (readDays.has(dayKey(cursor.getTime()))) { streak++; cursor.setDate(cursor.getDate() - 1); }
  if (streak === 1) return readToday ? 'You read today. Your reading streak is 1 day. Keep it going!' : 'You read yesterday. Your reading streak is 1 day. Read today to keep it going!';
  return `You have a ${streak}-day reading streak. Keep it going!`;
}
window.readingStreak = readingStreak;

// "What is my longest reading streak?" in one sentence: the longest run
// of consecutive days with reading activity anywhere in the library's
// history, not just the current streak. A reading day is a calendar day
// on which at least one book has a lastRead date — the same day-counting
// convention readingStreak uses (local calendar day via dayKey, counted
// with setDate arithmetic so daylight-saving shifts cannot move a
// boundary) — plus a day on which a book was finished, where finishedAt
// is stamped: finishing a book is reading activity on that day even when
// its lastRead was stamped on another day. Runs are compared on local
// calendar days, so a run is the same length in every timezone. Honest
// limit, as with readingStreak: lastRead keeps only the latest read per
// book, so consecutive days spent on the same single book are invisible
// — the longest streak is a lower bound on days read. No nowMs: the
// longest streak is over all history, not relative to today.
function longestReadingStreak() {
  if (!books.length) return 'Your library is empty.';
  const dayKey = ts => { const d = new Date(ts); return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`; };
  const readDays = new Set();
  for (const b of books) {
    if (!b) continue;
    if (b.lastRead) readDays.add(dayKey(b.lastRead));
    if (b.finishedAt) readDays.add(dayKey(b.finishedAt));
  }
  if (!readDays.size) return 'No reading activity yet, so there is no longest streak. Open a book today to start one.';
  const days = [...readDays].map(k => { const parts = k.split('-').map(Number); return new Date(parts[0], parts[1], parts[2]).getTime(); }).sort((a, b) => a - b);
  let longest = 1, run = 1, prev = days[0];
  for (let i = 1; i < days.length; i++) {
    const next = new Date(prev); next.setDate(next.getDate() + 1);
    if (days[i] === next.getTime()) { run++; } else { run = 1; }
    if (run > longest) longest = run;
    prev = days[i];
  }
  if (longest === 1) return 'Your longest reading streak is 1 day.';
  return `Your longest reading streak is ${longest} days.`;
}
window.longestReadingStreak = longestReadingStreak;

// Voice read-aloud of the current or selected book excerpt (Web Speech API, local). From Grok.
function startReadAloud(query) {
  const q = String(query || '').trim();
  const book = q ? (booksMatching(q)[0] || books.find(b => (b.title + ' ' + (b.author || '')).toLowerCase().includes(q.toLowerCase()))) : lastBookInProgress();
  if (!book) return 'No book found to read aloud.';
  const text = book.excerpt || `${book.title}${spokenBy(book)}.${book.progress?.percent ? ` ${Math.round(book.progress.percent)} percent read.` : ''}`;
  if (speakReadAloudText(text.slice(0, 500), book.title)) return `Reading ${book.title} aloud.`;
  return 'Speech synthesis not available.';
}
window.startReadAloud = startReadAloud;

// Read-aloud controls: speed, pause/resume, status and a sleep timer, all wired
// into the same speechSynthesis path startReadAloud speaks through — not stubs.
// Reworked from Grok: grok/books-voice-controls-2026 (voice-controls.js:
// setReadAloudRate stored a global nothing read, and jumpToChapter returned a
// string without calling gotoChapter — chapter jump now lands below as
// jumpToChapter, wired to the reader's real ThingsReader.jump), grok/thingsbook-voice-library-controls
// (pauseReading/resumeReading returned strings without pausing; resumeReading
// is already taken on main by the open-the-book feature, so the read-aloud pair
// is named pauseReadAloud/resumeReadAloud), and
// grok/library-voice-stats-timer-recommend (sleep-timer-voice.js: a timer with
// an onEnd callback — here the timer's end really cancels the utterance).
// Note: speechSynthesis is one shared queue, so these controls also pause or
// stop the reader's own narration if that is what is speaking; the reader has
// its own narrator play/pause/speed/sleep controls for an open book.
// State: the rate new utterances speak at, the utterance now speaking (if any),
// its text and book title (for restarts at a new rate and for status), and the
// sleep timer. One shared source of truth for startReadAloud and the controls.
let readAloudRate = 0.9;
let readAloudPitch = 1;
let readAloudUtterance = null;
let readAloudText = '';
let readAloudTitle = '';
let readAloudSleepTimer = null;
let readAloudSleepEndsAt = 0;

// Speak text through speechSynthesis at the current read-aloud rate, replacing
// any read-aloud utterance already speaking. Returns false when speech is
// unavailable (headless environments, no voices installed). The utterance's
// end/error clears the tracked state, so status stays honest; the identity
// check keeps a superseded utterance's late event from clearing its replacement.
function speakReadAloudText(text, title) {
  const Utterance = (typeof window !== 'undefined' && window.SpeechSynthesisUtterance) || (typeof SpeechSynthesisUtterance !== 'undefined' ? SpeechSynthesisUtterance : null);
  if (typeof window === 'undefined' || !window.speechSynthesis || !Utterance) return false;
  if (readAloudUtterance) window.speechSynthesis.cancel();
  const utt = new Utterance(text);
  utt.rate = readAloudRate;
  utt.pitch = readAloudPitch;
  const clearIfCurrent = () => { if (readAloudUtterance === utt) { readAloudUtterance = null; readAloudText = ''; readAloudTitle = ''; } };
  utt.onend = clearIfCurrent;
  utt.onerror = clearIfCurrent;
  readAloudUtterance = utt; readAloudText = text; readAloudTitle = title || '';
  window.speechSynthesis.speak(utt);
  return true;
}

// Stop any read-aloud speech now. Used by the sleep timer; also the voice
// answer for "stop reading". Only cancels when a read-aloud utterance is
// tracked: an unconditional cancel would also silence the reader's own
// narration, which is not a read-aloud utterance.
function stopReadAloud() {
  const wasReading = !!readAloudUtterance;
  if (readAloudUtterance && typeof window !== 'undefined' && window.speechSynthesis) window.speechSynthesis.cancel();
  readAloudUtterance = null; readAloudText = ''; readAloudTitle = '';
  return wasReading ? 'Reading stopped.' : 'Nothing is being read aloud.';
}
window.stopReadAloud = stopReadAloud;

// "Set reading speed to 1.5x" — the rate new utterances speak at (0.5–2, as the
// Web Speech API allows). If something is being read aloud now, it restarts at
// the new rate so the spoken speed really changes; if reading is paused, the
// new rate applies when it resumes (see resumeReadAloud: a paused utterance's
// rate is fixed when speak starts, so resume re-speaks it at the new rate).
function setReadAloudRate(rate) {
  const r = Number(rate);
  if (!Number.isFinite(r) || r < 0.5 || r > 2) return 'Reading speed runs from 0.5 to 2 times. Say a speed in that range, for example 1.5.';
  readAloudRate = r;
  if (readAloudUtterance && typeof window !== 'undefined' && window.speechSynthesis && !window.speechSynthesis.paused) {
    speakReadAloudText(readAloudText, readAloudTitle);
    return `Reading speed set to ${r}x.`;
  }
  if (readAloudUtterance) return `Reading speed set to ${r}x. It will apply when reading resumes.`;
  return `Reading speed set to ${r}x.`;
}
window.setReadAloudRate = setReadAloudRate;

// "Pause reading" / "resume reading" for read-aloud, wired to the real
// speechSynthesis pause/resume — not the string-only pauseReading/
// resumeReading from grok/thingsbook-voice-library-controls (those names
// are not reused: resumeReading already opens the Continue reading book).
function pauseReadAloud() {
  if (typeof window === 'undefined' || !window.speechSynthesis) return 'Speech synthesis is not available.';
  if (!readAloudUtterance) return 'Nothing is being read aloud.';
  if (window.speechSynthesis.paused) return 'Reading is already paused.';
  window.speechSynthesis.pause();
  return 'Reading paused.';
}
window.pauseReadAloud = pauseReadAloud;

function resumeReadAloud() {
  if (typeof window === 'undefined' || !window.speechSynthesis) return 'Speech synthesis is not available.';
  if (!readAloudUtterance) return 'Nothing is being read aloud.';
  if (!window.speechSynthesis.paused) return 'Reading is not paused.';
  // A rate or pitch set while paused cannot change the paused utterance (the Web Speech
  // API fixes them when speak starts), so resume at the new rate/pitch by re-speaking
  // the excerpt from the start; otherwise resume the paused utterance in place.
  if (readAloudUtterance.rate !== readAloudRate || readAloudUtterance.pitch !== readAloudPitch) {
    speakReadAloudText(readAloudText, readAloudTitle);
    return `Resuming reading aloud at ${readAloudRate}x speed.`;
  }
  window.speechSynthesis.resume();
  return 'Resuming reading aloud.';
}
window.resumeReadAloud = resumeReadAloud;

// Resume read-aloud from last sentence checkpoint. Uses existing ListeningCore path.
// From Grok (Builder).
function resumeFromLastSentence() {
  const session = (typeof ThingsReader !== "undefined" && typeof ThingsReader.context === "function") ? ThingsReader.context() : null;
  if (!session || !session.id) return "No book is open.";
  if (typeof ThingsReader.togglePlayback !== "function") return "Read-aloud is not available.";
  // Already speaking: toggling would pause, so say so instead of claiming to continue.
  const state = typeof ThingsReader.narrationState === "function" ? ThingsReader.narrationState() : null;
  if (state && state.playing && !state.paused) return "Already reading aloud.";
  // The reader already resumes from the checkpointed sentence via resumeListening.
  try { ThingsReader.togglePlayback(); } catch {}
  return "Continuing from the last sentence.";
}
window.resumeFromLastSentence = resumeFromLastSentence;


// "Is it still reading?" — the real state: speaking, paused, or idle, with the
// current rate, book title, and the sleep timer's remaining time when one is set.
function readAloudStatus() {
  if (typeof window === 'undefined' || !window.speechSynthesis) return 'Speech synthesis is not available.';
  if (!readAloudUtterance) return 'Nothing is being read aloud.';
  const what = readAloudTitle ? `Reading ${readAloudTitle} aloud` : 'Reading aloud';
  const timer = readAloudSleepTimer ? ` Sleep timer stops it in about ${Math.max(1, Math.ceil((readAloudSleepEndsAt - Date.now()) / 60000))} minutes.` : '';
  if (window.speechSynthesis.paused) return `${what} is paused.${timer}`;
  return `${what} at ${readAloudRate}x speed.${timer}`;
}
window.readAloudStatus = readAloudStatus;

// "Stop after 20 minutes" — from grok/library-voice-stats-timer-recommend
// (sleep-timer-voice.js: setReadAloudSleepTimer/cancelSleepTimer with an
// onEnd callback that did nothing on its own). Here the timer's end really
// stops speech: it cancels the read-aloud utterance, so reading stops even
// mid-excerpt — including while paused. Replacing a running timer replaces
// it; the timer survives starting a new book, so "stop after 20 minutes"
// still stops that book. The timer fires only while this read-aloud is
// running, so it never silences the reader's own narration unprompted.
function setReadAloudSleepTimer(minutes) {
  const mins = Number(minutes);
  if (!Number.isFinite(mins) || mins <= 0) return 'Say how many minutes until reading should stop, for example 20.';
  if (readAloudSleepTimer) clearTimeout(readAloudSleepTimer);
  readAloudSleepEndsAt = Date.now() + mins * 60000;
  readAloudSleepTimer = setTimeout(() => {
    readAloudSleepTimer = null; readAloudSleepEndsAt = 0;
    if (readAloudUtterance) stopReadAloud();
  }, mins * 60000);
  return `Reading will stop in ${mins} ${mins === 1 ? 'minute' : 'minutes'}.`;
}
window.setReadAloudSleepTimer = setReadAloudSleepTimer;

function cancelReadAloudSleepTimer() {
  if (!readAloudSleepTimer) return 'No sleep timer is set.';
  clearTimeout(readAloudSleepTimer);
  readAloudSleepTimer = null; readAloudSleepEndsAt = 0;
  return 'Sleep timer cancelled.';
}
window.cancelReadAloudSleepTimer = cancelReadAloudSleepTimer;

// Resolve a spoken chapter against an open reader session: a 1-based number,
// or (for EPUBs, which carry chapter titles) a title to match. Returns
// {index, label} or {error}. The unit is "page" for PDFs, "chapter" otherwise;
// the session's count is the number of chapters or pages.
function resolveChapterTarget(session, chapter) {
  const count = session && Number(session.count) || 0;
  if (!count) return {error: 'I cannot tell how many chapters this book has.'};
  if (chapter === undefined || chapter === null || String(chapter).trim() === '') return {error: 'Say which chapter to jump to — a number, or a chapter title.'};
  const text = String(chapter).trim();
  const unit = session.pdf ? 'page' : 'chapter';
  const num = Number(text);
  if (/^-?\d+$/.test(text) && Number.isInteger(num)) {
    if (num < 1 || num > count) return {error: `This book has ${count} ${unit}${count === 1 ? '' : 's'}. Say a number from 1 to ${count}.`};
    return {index: num - 1, label: `${unit} ${num}`};
  }
  const titles = session.epub && Array.isArray(session.epub.chapters) ? session.epub.chapters : [];
  if (!titles.length) return {error: `Say a chapter number — this book has no chapter titles to match.`};
  const at = titles.findIndex(c => String(c && c.title || '').toLowerCase().includes(text.toLowerCase()));
  if (at < 0) return {error: `No chapter matching "${text}" in this book.`};
  return {index: at, label: `chapter ${at + 1}, "${titles[at].title}"`};
}

// "Jump to chapter 5" / "jump to the chapter called The Prophet" — move the
// reader to a chapter by voice, through the reader's real jump path
// (reader.js: ThingsReader.jump stops narration, opens the location and
// reveals the first passage). From Grok (grok/books-voice-controls-2026,
// voice-controls.js: jumpToChapter — a stub that returned "Jumped to chapter
// N" without calling anything; the #41 landing noted the reader had no
// gotoChapter to jump to, but ThingsReader.jump is the real one: the location
// is the 0-based chapter index for EPUBs and text books, the page index for
// PDFs). With no book named it jumps in the book already open in the reader,
// or the book in progress when nothing is open; naming another book opens it
// first (the resumeReading pattern: the open is fire-and-forget and the reply
// says what is happening, because the chapter can only resolve once the book
// is open — the reader clamps an out-of-range number to the last chapter).
// A single argument is the chapter: jumpToChapter(5) jumps in the open book.
function jumpToChapter(query, chapter) {
  if (chapter === undefined) { chapter = query; query = ''; }
  const q = String(query || '').trim();
  const session = (typeof ThingsReader !== 'undefined' && typeof ThingsReader.context === 'function') ? ThingsReader.context() : null;
  const named = q ? (booksMatching(q)[0] || books.find(b => (b.title + ' ' + (b.author || '')).toLowerCase().includes(q.toLowerCase()))) : null;
  if (q && !named) return `I found no book matching "${q}" in your library.`;
  const jumpIn = (open, book) => {
    const target = resolveChapterTarget(open, chapter);
    if (target.error) return target.error;
    if (open.location === target.index) return `Already on ${target.label} of ${book ? book.title + spokenBy(book) : 'this book'}.`;
    if (typeof ThingsReader.jump === 'function') { try { const done = ThingsReader.jump(target.index); if (done && typeof done.catch === 'function') done.catch(() => {}); } catch {} }
    return `Jumping to ${target.label} of ${book ? book.title + spokenBy(book) : 'this book'}.`;
  };
  if (session && session.id) {
    if (named && named.id !== session.id) return openThenJump(named, chapter);
    const book = named || books.find(b => b.id === session.id) || null;
    return jumpIn(session, book);
  }
  const book = named || lastBookInProgress();
  if (!book) return 'Open a book first, then say which chapter to jump to.';
  return openThenJump(book, chapter);
  function openThenJump(book, chapter) {
    if (typeof readBook !== 'function') return 'I cannot open that book right now.';
    const text = chapter === undefined || chapter === null ? '' : String(chapter).trim();
    const unit = book.format === 'PDF' ? 'page' : 'chapter';
    const what = /^-?\d+$/.test(text) ? `${unit} ${text}` : text ? `the chapter called "${text}"` : 'that chapter';
    const opened = readBook(book.id);
    if (opened && typeof opened.then === 'function') opened.then(() => {
      const open = (typeof ThingsReader !== 'undefined' && typeof ThingsReader.context === 'function') ? ThingsReader.context() : null;
      if (!open || open.id !== book.id) return;
      const target = resolveChapterTarget(open, chapter);
      if (!target.error && typeof ThingsReader.jump === 'function') { try { const done = ThingsReader.jump(target.index); if (done && typeof done.catch === 'function') done.catch(() => {}); } catch {} }
    }).catch(() => {});
    return `Opening ${book.title}${spokenBy(book)} — jumping to ${what} once it opens.`;
  }
}
window.jumpToChapter = jumpToChapter;

// Spoken current chapter title: "what chapter is this" reports the name from TOC or "Chapter N".
// Read-only on the open reader session. From Grok (Builder).
function currentChapterTitle() {
  const session = (typeof ThingsReader !== 'undefined' && typeof ThingsReader.context === 'function') ? ThingsReader.context() : null;
  if (!session || !session.id) return 'No book is open.';
  const index = Number(session.location) || 0;
  const titles = session.epub && Array.isArray(session.epub.chapters) ? session.epub.chapters : [];
  const title = titles[index] && titles[index].title ? titles[index].title : `${session.pdf ? 'Page' : 'Chapter'} ${index + 1}`;
  const book = books.find(b => b.id === session.id);
  const name = book ? book.title : 'this book';
  return `This is ${title} of ${name}.`;
}
window.currentChapterTitle = currentChapterTitle;

// Spoken estimated minutes to finish the open book: "how long to finish this book" or "time left in this book".
// Uses current position percent and a simple 30 pages per hour default if no recent speed. Read-only.
function estimatedMinutesToFinish() {
  const session = (typeof ThingsReader !== "undefined" && typeof ThingsReader.context === "function") ? ThingsReader.context() : null;
  if (!session || !session.id) return "No book is open.";
  const book = books.find(b => b.id === session.id);
  if (!book || !book.pages || !book.pages.length) return "This book has no page data.";
  const total = book.pages.length;
  const current = Math.max(0, Number(session.location) || 0);
  const remaining = Math.max(0, total - current);
  if (remaining === 0) return "You have finished this book.";
  // Default 30 pages per hour; could use recent stats later.
  const pagesPerHour = 30;
  const hours = remaining / pagesPerHour;
  const minutes = Math.round(hours * 60);
  if (minutes < 60) return `About ${minutes} minutes left in this book.`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return `About ${h} hour${h === 1 ? "" : "s"} and ${m} minutes left in this book.`;
}
window.estimatedMinutesToFinish = estimatedMinutesToFinish;



// Shelf theme colors and read-aloud style presets, wired into the real
// reader UI and the real speechSynthesis path — not string-only replies.
// From Grok (canonical pick: grok/library-voice-stats-themes,
// library-shelf-themes.js — reworked: the pick was a standalone module
// that only returned a {theme, cssVars} object and never touched the app,
// and its SHELF_THEMES names do not exist in the reader; here the voice
// names map onto the reader's real themes, and the read-aloud styles set
// the rate and pitch speakReadAloudText really speaks at).
// The reader already has a theme control (reader.js: the #reader-theme
// select, persisted per book in book.progress.theme, applied by
// applyTheme onto #reader-dialog[data-theme]); the voice names map onto
// it — calm is Paper, night is Dark, classic is Sepia — plus forest, a
// real new theme added to the select and reader.css in this commit. The
// other audit copies (grok/library-style-voice-features setReadingTheme,
// grok/library-voice-style-features toggleLibraryTheme) only returned
// strings or toggled a class nothing read, so they are not used.
const READ_ALOUD_STYLES = {
  normal: {rate: 1.0, pitch: 1.0, label: 'Normal pace'},
  slow: {rate: 0.85, pitch: 0.95, label: 'Slow and clear'},
  expressive: {rate: 1.05, pitch: 1.1, label: 'More expressive'},
  bedtime: {rate: 0.8, pitch: 0.9, label: 'Soft bedtime'},
};
const READING_THEMES = {calm: 'paper', night: 'dark', classic: 'sepia', forest: 'forest', paper: 'paper', sepia: 'sepia', dark: 'dark', 'dark slate': 'dark', light: 'light', oled: 'oled'};

// Restore the saved read-aloud style, reading theme and reading session
// after unlock, from the vault settings record saveLibrarySettings
// writes. Runs after config/books are loaded, so a saved session can
// check its book still exists; a session for a deleted book is dropped.
function restoreVoiceSettings() {
  if (typeof config === 'undefined' || !config) return;
  const style = READ_ALOUD_STYLES[config.readAloudStyle];
  if (style) { readAloudRate = style.rate; readAloudPitch = style.pitch; }
  const theme = typeof config.readingTheme === 'string' ? READING_THEMES[config.readingTheme.toLowerCase()] : undefined;
  if (theme && typeof window !== 'undefined') window.ThingsDefaultReadingTheme = theme;
  const session = config.readingSession;
  if (session && typeof session.bookId === 'string' && (typeof session.startedAt === 'number' || session.startedAt === null)) {
    readingSession = {bookId: session.bookId, startedAt: session.startedAt === null ? null : session.startedAt, accumulatedMs: typeof session.accumulatedMs === 'number' ? session.accumulatedMs : 0, bankedMs: typeof session.bankedMs === 'number' ? session.bankedMs : 0};
    if (typeof books !== 'undefined' && Array.isArray(books) && !books.some(b => b.id === readingSession.bookId)) {
      readingSession = null;
      if (typeof saveLibrarySettings === 'function') saveLibrarySettings({readingSession: null}).catch(() => {});
    }
  }
  // A saved reading goal restores as-is, even for a past year (progress
  // then reports it in the past tense); an invalid saved value is
  // dropped and the stale record cleared.
  const goal = config.readingGoal;
  if (goal && typeof goal.target === 'number' && Number.isInteger(goal.target) && goal.target >= 1 && goal.target <= 365 && typeof goal.year === 'number' && Number.isInteger(goal.year)) {
    readingGoal = {target: goal.target, year: goal.year};
  } else if (goal !== undefined && goal !== null) {
    readingGoal = null;
    if (typeof saveLibrarySettings === 'function') saveLibrarySettings({readingGoal: null}).catch(() => {});
  }
  // A saved per-day reading-time log restores as-is; only well-formed
  // entries survive (a local day key and a finite positive millisecond
  // count), and a malformed saved value is dropped and the stale record
  // cleared, like the goal above.
  const timeByDay = config.readingTimeByDay;
  if (timeByDay && typeof timeByDay === 'object' && !Array.isArray(timeByDay)) {
    readingTimeByDay = {};
    for (const [key, value] of Object.entries(timeByDay)) {
      if (/^\d{4}-\d{1,2}-\d{1,2}$/.test(key) && typeof value === 'number' && Number.isFinite(value) && value > 0) readingTimeByDay[key] = value;
    }
  } else if (timeByDay !== undefined && timeByDay !== null) {
    readingTimeByDay = {};
    if (typeof saveLibrarySettings === 'function') saveLibrarySettings({readingTimeByDay: null}).catch(() => {});
  }
}

// "Switch to the bedtime style" — set the read-aloud rate and pitch new
// utterances speak at, from the pick's READ_ALOUD_STYLES. If something is
// being read aloud now, it restarts at the new style so the spoken voice
// really changes; if reading is paused, the new style applies when it
// resumes (see resumeReadAloud). The choice persists in the vault
// settings record, so the next unlock speaks in the same style.
function setReadAloudStyle(name) {
  const key = String(name || '').toLowerCase().trim();
  const style = READ_ALOUD_STYLES[key];
  if (!style) return 'Read-aloud styles are normal, slow, expressive, and bedtime. Say one of those, for example "bedtime".';
  readAloudRate = style.rate; readAloudPitch = style.pitch;
  if (typeof saveLibrarySettings === 'function') saveLibrarySettings({readAloudStyle: key}).catch(() => {});
  if (readAloudUtterance && typeof window !== 'undefined' && window.speechSynthesis && !window.speechSynthesis.paused) {
    speakReadAloudText(readAloudText, readAloudTitle);
    return `Read-aloud style set to ${style.label}.`;
  }
  if (readAloudUtterance) return `Read-aloud style set to ${style.label}. It will apply when reading resumes.`;
  return `Read-aloud style set to ${style.label}.`;
}
window.setReadAloudStyle = setReadAloudStyle;

// "Switch to night theme" — set the reader theme, on the book open in the
// reader, else a named book, else the Continue reading book. The theme
// applies live when the reader is open (the theme control is switched, so
// the reader's own applyTheme changes the appearance now), persists on
// the book's real progress.theme through updateBook, and is saved as the
// default for the next book opened (reader.js opens with
// book.progress.theme, else window.ThingsDefaultReadingTheme). With no
// book in progress and none named, the default still changes and the
// reply says so honestly.
function setReadingTheme(name, bookQuery) {
  const key = String(name || '').toLowerCase().trim();
  const theme = READING_THEMES[key];
  if (!theme) return 'Reading themes are calm, night, classic, forest, paper, sepia, dark, light, and OLED. Say one of those, for example "night".';
  let book = null;
  const readerContext = (typeof ThingsReader !== 'undefined' && ThingsReader.context) ? ThingsReader.context() : null;
  if (readerContext && readerContext.id) book = books.find(b => b.id === readerContext.id);
  if (!book && bookQuery) book = booksMatching(String(bookQuery))[0];
  if (!book) book = lastBookInProgress();
  if (typeof document !== 'undefined') {
    const dialog = document.getElementById('reader-dialog');
    if (dialog && dialog.open) {
      const select = document.getElementById('reader-theme');
      if (select && select.value !== theme) { select.value = theme; if (typeof Event !== 'undefined') select.dispatchEvent(new Event('change')); }
    }
  }
  if (book && typeof updateBook === 'function') updateBook(book.id, {progress: {...(book.progress || {}), theme}}).catch(() => {});
  if (typeof window !== 'undefined') window.ThingsDefaultReadingTheme = theme;
  if (typeof saveLibrarySettings === 'function') saveLibrarySettings({readingTheme: theme}).catch(() => {});
  return book ? `Switched to the ${key} theme for ${book.title}${spokenBy(book)}.` : `Switched to the ${key} theme. It will apply to the next book you open.`;
}
window.setReadingTheme = setReadingTheme;

// Reading session timer — "how long have I been reading?" From Grok
// (canonical pick: grok/library-voice-enhancements,
// work/library-reading-stats.ts: startReadingSession / getReadingTime /
// endReadingSession — reworked: the pick kept its state in module-local
// variables, so a reload lost the session; here the session persists in
// the vault settings record saveLibrarySettings writes, and is restored
// on unlock by restoreVoiceSettings, so a reload keeps counting from the
// original start. The session starts when a book is opened (readBook),
// pauses when the reader closes, and ends on close or an explicit stop.
// startedAt null means paused: the accumulated time is kept, the clock
// is not running. nowMs is a parameter so tests can pin the clock,
// exactly like readingStats(nowMs).
let readingGoal = null; // {target, year} — annual reading goal, see setReadingGoal
let readingSession = null; // {bookId, startedAt, accumulatedMs, bankedMs}
let readingTimeByDay = {}; // {'2026-12-9': ms} — minutes actually read per local calendar day, see bankReadingTime
function formatReadingTime(ms) {
  const total = Math.max(0, Math.floor(ms / 60000));
  const hours = Math.floor(total / 60), minutes = total % 60;
  return hours ? `${plural(hours, 'hour')}${minutes ? ` ${plural(minutes, 'minute')}` : ''}` : plural(total, 'minute');
}
window.formatReadingTime = formatReadingTime;
function persistReadingSession() {
  if (typeof saveLibrarySettings === 'function') saveLibrarySettings({readingSession}).catch(() => {});
}
function startSessionForBook(book, nowMs = Date.now()) {
  if (readingSession && readingSession.bookId === book.id && readingSession.startedAt !== null) {
    return `Already reading ${book.title}${spokenBy(book)} — ${formatReadingTime(readingSessionElapsed(nowMs))} so far.`;
  }
  if (readingSession && readingSession.bookId === book.id && readingSession.startedAt === null) {
    readingSession.startedAt = nowMs;
    persistReadingSession();
    return `Resumed reading ${book.title}${spokenBy(book)} — ${formatReadingTime(readingSession.accumulatedMs)} so far.`;
  }
  // Switching to another book ends the old session: bank its uncounted
  // time first, or it would be lost when the session is replaced.
  bankReadingTime(nowMs);
  readingSession = {bookId: book.id, startedAt: nowMs, accumulatedMs: 0, bankedMs: 0};
  persistReadingSession();
  return `Reading session started for ${book.title}${spokenBy(book)}.`;
}
function startReadingSession(query, nowMs = Date.now()) {
  const q = String(query || '').trim();
  const book = q ? booksMatching(q)[0] : lastBookInProgress();
  if (!book) return q ? `I found no book matching "${q}" in your library.` : 'No book is open to start a reading session for.';
  return startSessionForBook(book, nowMs);
}
window.startReadingSession = startReadingSession;
function readingSessionElapsed(nowMs) {
  if (!readingSession) return 0;
  return readingSession.accumulatedMs + (readingSession.startedAt === null ? 0 : nowMs - readingSession.startedAt);
}
// How much of the current session has not been banked into
// readingTimeByDay yet: the live session's running time, which the
// answers below add on top of the banked log so mid-session answers are
// right. Never negative — the clock can jump backwards.
function unbankedReadingMs(nowMs) {
  if (!readingSession) return 0;
  return Math.max(0, readingSessionElapsed(nowMs) - (readingSession.bankedMs || 0));
}
// Bank the current session's not-yet-counted time into today's total in
// readingTimeByDay, persisted in the vault settings record. Called when a
// session segment ends — pause, end, or switching to another book — so
// time is never lost when the session is replaced or cleared, and never
// counted twice: bankedMs remembers how much of this session is already
// in the log. Time is credited to the local calendar day the segment ends
// on (the same dayKey readingStreak uses), so a session that runs past
// midnight counts its whole segment on the later day.
function bankReadingTime(nowMs = Date.now()) {
  if (!readingSession) return;
  const unbanked = unbankedReadingMs(nowMs);
  if (!unbanked) return;
  const d = new Date(nowMs);
  const key = `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
  readingTimeByDay[key] = (readingTimeByDay[key] || 0) + unbanked;
  readingSession.bankedMs = readingSessionElapsed(nowMs);
  if (typeof saveLibrarySettings === 'function') saveLibrarySettings({readingTimeByDay}).catch(() => {});
}
function getReadingTime(nowMs = Date.now()) {
  if (!readingSession) return 'No reading session is active.';
  const book = books.find(b => b.id === readingSession.bookId);
  const name = book ? book.title : 'your book';
  const paused = readingSession.startedAt === null ? ' The session is paused.' : '';
  return `You have been reading ${name} for ${formatReadingTime(readingSessionElapsed(nowMs))}.${paused}`;
}
window.getReadingTime = getReadingTime;
function endReadingSession(nowMs = Date.now()) {
  if (!readingSession) return 'No reading session is active.';
  const msg = getReadingTime(nowMs);
  bankReadingTime(nowMs);
  readingSession = null;
  persistReadingSession();
  return `${msg} Session ended.`;
}
window.endReadingSession = endReadingSession;
// Pause the clock when the reader closes (or the library locks): the
// accumulated time is kept and persisted, so reopening the same book
// resumes the session instead of losing it.
function pauseReadingSession(nowMs = Date.now()) {
  if (!readingSession || readingSession.startedAt === null) return;
  readingSession.accumulatedMs += nowMs - readingSession.startedAt;
  readingSession.startedAt = null;
  bankReadingTime(nowMs);
  persistReadingSession();
}
window.pauseReadingSession = pauseReadingSession;

// \"How long have I read today?\" in one sentence: the banked time for
// the current local calendar day, plus the live session's unbanked time,
// so the answer is right mid-session. Written fresh — the session timer
// only answers how long the current session has run, and ending a session
// threw its time away; nothing anywhere kept a per-day total. Time is
// real measured session time (sessions start when a book is opened and
// pause when the reader closes), never a pages-per-minute estimate.
function readingTimeToday(nowMs = Date.now()) {
  const dayKey = ts => { const d = new Date(ts); return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`; };
  const total = (readingTimeByDay[dayKey(nowMs)] || 0) + unbankedReadingMs(nowMs);
  if (!total) return 'You have not read yet today.';
  return `You have read for ${formatReadingTime(total)} today.`;
}
window.readingTimeToday = readingTimeToday;

// \"How long have I read this week?\" in one sentence: the banked time
// for every day of the current local calendar week (Monday–Sunday, the
// same mondayOf week math booksFinishedThisWeek uses), plus the live
// session's unbanked time. A week with no banked time and no live session
// says so honestly instead of reporting zero minutes.
function readingTimeThisWeek(nowMs = Date.now()) {
  const dayKey = ts => { const d = new Date(ts); return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`; };
  const mondayOf = offsetWeeks => { const d = new Date(nowMs); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - ((d.getDay() + 6) % 7) - 7 * offsetWeeks); return d.getTime(); };
  const today = new Date(nowMs); today.setHours(0, 0, 0, 0);
  let total = unbankedReadingMs(nowMs);
  const cursor = new Date(mondayOf(0));
  while (cursor.getTime() <= today.getTime()) {
    total += readingTimeByDay[dayKey(cursor.getTime())] || 0;
    cursor.setDate(cursor.getDate() + 1);
  }
  if (!total) return 'You have not read yet this week.';
  return `You have read for ${formatReadingTime(total)} this week.`;
}
window.readingTimeThisWeek = readingTimeThisWeek;

// "How long have I read this month?" in one sentence: the banked time
// for every day of the current local calendar month, plus the live
// session's unbanked time. The month companion to readingTimeThisWeek,
// on the same rule with the month boundary in place of the week boundary
// (monthStart() is the month idiom pagesReadThisMonth uses — the 1st of
// the current month, local midnight, so daylight-saving shifts cannot
// move the boundary). A month with no banked time and no live session
// says so honestly instead of reporting zero minutes.
function readingTimeThisMonth(nowMs = Date.now()) {
  const dayKey = ts => { const d = new Date(ts); return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`; };
  const monthStart = () => { const d = new Date(nowMs); d.setDate(1); d.setHours(0, 0, 0, 0); return d.getTime(); };
  const today = new Date(nowMs); today.setHours(0, 0, 0, 0);
  let total = unbankedReadingMs(nowMs);
  const cursor = new Date(monthStart());
  while (cursor.getTime() <= today.getTime()) {
    total += readingTimeByDay[dayKey(cursor.getTime())] || 0;
    cursor.setDate(cursor.getDate() + 1);
  }
  if (!total) return 'You have not read yet this month.';
  return `You have read for ${formatReadingTime(total)} this month.`;
}
window.readingTimeThisMonth = readingTimeThisMonth;

// "How long have I read this year?" in one sentence: the banked time
// for every day of the current local calendar year, plus the live
// session's unbanked time. The year companion to readingTimeThisMonth,
// on the same rule with the year boundary in place of the month boundary
// (yearStart() is the year idiom pagesReadThisYear uses — Jan 1, local
// midnight, so daylight-saving shifts cannot move the boundary). A year
// with no banked time and no live session says so honestly instead of
// reporting zero minutes.
function readingTimeThisYear(nowMs = Date.now()) {
  const dayKey = ts => { const d = new Date(ts); return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`; };
  const yearStart = () => { const d = new Date(nowMs); d.setMonth(0, 1); d.setHours(0, 0, 0, 0); return d.getTime(); };
  const today = new Date(nowMs); today.setHours(0, 0, 0, 0);
  let total = unbankedReadingMs(nowMs);
  const cursor = new Date(yearStart());
  while (cursor.getTime() <= today.getTime()) {
    total += readingTimeByDay[dayKey(cursor.getTime())] || 0;
    cursor.setDate(cursor.getDate() + 1);
  }
  if (!total) return 'You have not read yet this year.';
  return `You have read for ${formatReadingTime(total)} this year.`;
}
window.readingTimeThisYear = readingTimeThisYear;

// Mark a book as finished by voice. From Grok.
function markAsFinished(query) {
  const q = String(query || '').trim();
  if (!q) return 'Say the title or author of a book to mark as finished.';
  const book = booksMatching(q)[0] || books.find(b => (b.title + ' ' + (b.author || '')).toLowerCase().includes(q.toLowerCase()));
  if (!book) return `I found no book matching "${q}" in your library.`;
  // Pass the finish in the patch only — do not mutate status/progress in place,
  // or updateBook can no longer tell a genuine finish from a later edit of a
  // book that is already finished (see the finishedAt guard there).
  if (typeof updateBook === 'function') updateBook(book.id, {status: 'finished', progress: {...(book.progress || {}), percent: 100}}).catch(() => {});
  return `${book.title}${spokenBy(book)} marked as finished.`;
}
window.markAsFinished = markAsFinished;

// "I'm on page 42" — set a book's progress by voice, persisted through the real
// updateBook path (same fire-and-forget patch pattern as markAsFinished).
// Reworked from grok/library-voice-stats-similar-progress, whose setProgress
// treated book.progress as a plain number, wrote a lastOpened field books do
// not have, and returned a changed copy without persisting anything. Real books
// store progress as {percent, ...} and the page count as book.pages.
// `page` is a page number when the book has a page count; without one, a value
// of 0–100 is read as a percent.
function formatProgressUpdate(book, percent, page) {
  const pageNote = book.pages && page ? ` (page ${page} of ${book.pages})` : '';
  return `Updated ${book.title}${spokenBy(book)} to ${percent} percent read${pageNote}.`;
}
function setProgress(query, page) {
  const q = String(query || '').trim();
  if (!q) return 'Say the title or author of a book, and which page you are on.';
  const value = Number(page);
  if (!Number.isFinite(value) || value < 0) return 'Say which page you are on, for example "Dune, page 42".';
  const book = booksMatching(q)[0] || books.find(b => (b.title + ' ' + (b.author || '')).toLowerCase().includes(q.toLowerCase()));
  if (!book) return `I found no book matching "${q}" in your library.`;
  if (book.pages && value > book.pages) return `${book.title}${spokenBy(book)} has only ${book.pages} pages.`;
  const percent = book.pages ? Math.round((value / book.pages) * 100) : Math.round(Math.min(100, value));
  // Pass the change in the patch only — do not mutate status/progress in place,
  // or updateBook can no longer tell a genuine finish from a later edit (see
  // the finishedAt guard there; a 100 percent patch also flips status to finished).
  const status = percent >= 100 ? 'finished' : percent > 0 ? 'reading' : 'unread';
  if (typeof updateBook === 'function') updateBook(book.id, {status, progress: {...(book.progress || {}), percent}}).catch(() => {});
  return formatProgressUpdate(book, percent, book.pages ? value : 0);
}
window.setProgress = setProgress;
window.formatProgressUpdate = formatProgressUpdate;

// "Tag Dune sci-fi" — add a tag to a book by voice, persisted through the real
// updateBook path onto the real book.tags[] field (same fire-and-forget patch
// pattern as markAsFinished). From Grok (grok/library-voice-stats-notes-tags-2026-12,
// tagBookByVoice), reworked: the pick mutated book.tags in place before calling
// updateBook; here the new tag list is built as a fresh array and passed in the
// patch only, so the in-memory book is untouched until updateBook applies it.
function tagBookByVoice(titleQuery, tag) {
  const q = String(titleQuery || '').trim();
  if (!q) return 'Say which book to tag.';
  const t = String(tag || '').trim();
  if (!t) return 'Say the tag to add.';
  const book = booksMatching(q)[0] || books.find(b => (b.title + ' ' + (b.author || '')).toLowerCase().includes(q.toLowerCase()));
  if (!book) return `I found no book matching "${q}" in your library.`;
  const tags = [...(book.tags || [])];
  if (tags.some(x => String(x).toLowerCase() === t.toLowerCase())) return `${book.title}${spokenBy(book)} is already tagged ${t}.`;
  tags.push(t);
  if (typeof updateBook === 'function') updateBook(book.id, {tags}).catch(() => {});
  return `Tagged ${book.title}${spokenBy(book)} with ${t}.`;
}
window.tagBookByVoice = tagBookByVoice;

// "Bookmark this page" — save a bookmark on a book by voice, persisted through
// the real updateBook path onto the real book.bookmarks[] field, in the exact
// shape the reader saves (reader.js: {id, location, paragraph, text, created};
// the reader caps at 100 bookmarks, so this does too). The bookmark lands at
// the book's current reading position (book.progress.location / paragraph), so
// it opens where you left off. Reworked, not cherry-picked: the audit's copies
// were in-memory-only (voiceBookmark) or a spoken string with no write at all
// (bookmarkPage).
function bookmarkBook(query) {
  const q = String(query || '').trim();
  if (!q) return 'Say the title or author of a book to bookmark.';
  const book = booksMatching(q)[0] || books.find(b => (b.title + ' ' + (b.author || '')).toLowerCase().includes(q.toLowerCase()));
  if (!book) return `I found no book matching "${q}" in your library.`;
  const bookmarks = [...(book.bookmarks || [])];
  if (bookmarks.length >= 100) return `${book.title}${spokenBy(book)} already has 100 bookmarks. Remove one before adding another.`;
  const location = book.progress?.location || 0;
  const id = (typeof crypto !== 'undefined' && crypto.randomUUID) ? crypto.randomUUID() : `bm-${Date.now()}-${Math.floor(Math.random() * 1e9)}`;
  const text = book.format === 'PDF' ? `Page ${location + 1}` : `Chapter ${location + 1}`;
  bookmarks.push({id, location, paragraph: book.progress?.paragraph || 0, text, created: Date.now()});
  if (typeof updateBook === 'function') updateBook(book.id, {bookmarks}).catch(() => {});
  return `Bookmarked ${book.title}${spokenBy(book)} at ${text.toLowerCase()}.`;
}
window.bookmarkBook = bookmarkBook;

// "Mark Dune as favorite" — there is no favorite field on a book, so a favorite
// persists honestly as the `favorite` tag on the real book.tags[] field, through
// the real updateBook path (visible in the book tooltip, searchable by tag).
// Reworked, not cherry-picked: the audit's markFavorite was in-memory-only.
function markFavorite(query) {
  const q = String(query || '').trim();
  if (!q) return 'Say the title or author of a book to mark as a favorite.';
  const book = booksMatching(q)[0] || books.find(b => (b.title + ' ' + (b.author || '')).toLowerCase().includes(q.toLowerCase()));
  if (!book) return `I found no book matching "${q}" in your library.`;
  const tags = [...(book.tags || [])];
  if (tags.some(x => String(x).toLowerCase() === 'favorite')) return `${book.title}${spokenBy(book)} is already a favorite.`;
  tags.push('favorite');
  if (typeof updateBook === 'function') updateBook(book.id, {tags}).catch(() => {});
  return `Marked ${book.title}${spokenBy(book)} as a favorite.`;
}
window.markFavorite = markFavorite;

// "Unmark Dune as a favorite" — removes the `favorite` tag the same way.
function unmarkFavorite(query) {
  const q = String(query || '').trim();
  if (!q) return 'Say the title or author of a book to unmark as a favorite.';
  const book = booksMatching(q)[0] || books.find(b => (b.title + ' ' + (b.author || '')).toLowerCase().includes(q.toLowerCase()));
  if (!book) return `I found no book matching "${q}" in your library.`;
  const tags = (book.tags || []).filter(x => String(x).toLowerCase() !== 'favorite');
  if (tags.length === (book.tags || []).length) return `${book.title}${spokenBy(book)} is not marked as a favorite.`;
  if (typeof updateBook === 'function') updateBook(book.id, {tags}).catch(() => {});
  return `Removed ${book.title}${spokenBy(book)} from your favorites.`;
}
window.unmarkFavorite = unmarkFavorite;

// "Rate Dune 4 stars" — set a book's rating by voice, persisted through the
// real updateBook path onto the real book.rating field (1–5 stars; 0 clears
// the rating, the same "Not rated" the rating editor offers). From Grok
// (grok/library-style-rating-genre-streak, rateBook — reworked: the pick
// mutated book.rating in place and never persisted, and defaulted a missing
// number to 3 stars instead of asking).
function rateBook(query, stars) {
  const q = String(query || '').trim();
  if (!q) return 'Say the title or author of a book to rate.';
  const book = booksMatching(q)[0] || books.find(b => (b.title + ' ' + (b.author || '')).toLowerCase().includes(q.toLowerCase()));
  if (!book) return `I found no book matching "${q}" in your library.`;
  const n = Number(stars);
  if (!Number.isFinite(n)) return 'Say how many stars, from 1 to 5 — or 0 to clear the rating.';
  const rating = Math.round(n);
  if (rating < 0 || rating > 5) return 'Ratings run from 0 to 5 stars. Say a number in that range.';
  if ((book.rating || 0) === rating) return rating === 0 ? `${book.title}${spokenBy(book)} is already unrated.` : `${book.title}${spokenBy(book)} is already rated ${rating} ${rating === 1 ? 'star' : 'stars'}.`;
  if (typeof updateBook === 'function') updateBook(book.id, {rating}).catch(() => {});
  return rating === 0 ? `Cleared the rating on ${book.title}${spokenBy(book)}.` : `Rated ${book.title}${spokenBy(book)} ${rating} ${rating === 1 ? 'star' : 'stars'}.`;
}
window.rateBook = rateBook;

// "Note on Dune: the spice must flow" — add a reading note to a book by voice,
// persisted through the real updateBook path onto the real book.notes field
// (the same field searchNotes reads). Reworked, not cherry-picked: the audit's
// voiceBookmark (grok/library-voice-style-2026) appended to book.notes in
// memory only and never persisted — and its name collides with the landed
// bookmarkBook, which saves a position bookmark; this one writes a note, so
// it is named addBookNote. Notes append, so an earlier note is never lost.
function addBookNote(query, note) {
  const q = String(query || '').trim();
  if (!q) return 'Say the title or author of a book to add a note to.';
  const text = String(note || '').trim();
  if (!text) return 'Say what the note should say.';
  const book = booksMatching(q)[0] || books.find(b => (b.title + ' ' + (b.author || '')).toLowerCase().includes(q.toLowerCase()));
  if (!book) return `I found no book matching "${q}" in your library.`;
  const notes = (book.notes || '').trim() ? `${book.notes.trim()}\n${text}` : text;
  if (typeof updateBook === 'function') updateBook(book.id, {notes}).catch(() => {});
  return `Noted on ${book.title}${spokenBy(book)}: ${text}${/[.!?…]$/.test(text) ? '' : '.'}`;
}
window.addBookNote = addBookNote;

// "Find my note about spice" — search your reading notes and tags by voice.
// From Grok (grok/library-voice-stats-notes-tags-2026-12, searchNotes): a
// book matches when its reading note (book.notes) or any of its tags contains
// the query, case-insensitive. Read-only; nothing is written.
function searchNotes(query) {
  const q = String(query || '').toLowerCase().trim();
  if (!q) return 'Say what to search for in your notes.';
  const hits = books.filter(b => (b.notes || '').toLowerCase().includes(q) || (b.tags || []).join(' ').toLowerCase().includes(q));
  if (!hits.length) return `No notes or tags match "${String(query).trim()}".`;
  const sample = hits.slice(0, 3).map(b => {
    const note = (b.notes || '').trim();
    return note ? `${b.title} (${note.slice(0, 60)}${note.length > 60 ? '…' : ''})` : b.title;
  }).join('; ');
  return `Found in ${plural(hits.length, 'book')}: ${sample}${hits.length > 3 ? `; and ${hits.length - 3} more` : ''}.`;
}
window.searchNotes = searchNotes;

// "Read my highlights" / "find my highlight about spice" — search your saved
// highlights and reading notes by voice. From Grok
// (grok/library-voice-stats-highlights, searchHighlights), reworked: the pick
// only searched book.notes, case-sensitively, and called the matches
// highlights. The real highlights store does exist — book.highlights[] holds
// the reader-saved passages ({id, location, paragraph, text, note, created}),
// persisted through updateBook — so this searches highlight text and notes
// first, and the book's reading note (book.notes) too, case-insensitive, and
// says which kind each match is. Read-only; nothing is written.
function searchHighlights(query) {
  const q = String(query || '').toLowerCase().trim();
  if (!q) return 'Say what to search for in your highlights and notes.';
  const items = [];
  for (const book of books) {
    for (const h of (book.highlights || [])) {
      const text = `${h.text || ''} ${h.note || ''}`.toLowerCase();
      if (text.includes(q)) items.push({book, kind: 'highlight', snippet: (h.text || h.note || '').trim()});
    }
    if ((book.notes || '').toLowerCase().includes(q)) items.push({book, kind: 'note', snippet: book.notes.trim()});
  }
  if (!items.length) return `No highlights or notes match "${String(query).trim()}".`;
  const sample = items.slice(0, 3).map(i => {
    const snippet = i.snippet.slice(0, 60);
    return `${i.book.title} (${i.kind}: "${snippet}${i.snippet.length > 60 ? '…' : ''}")`;
  }).join('; ');
  return `Found ${items.length} ${items.length === 1 ? 'match' : 'matches'} for "${String(query).trim()}": ${sample}${items.length > 3 ? `; and ${items.length - 3} more` : ''}.`;
}
window.searchHighlights = searchHighlights;

// "What did I highlight in Dune?" — list the named book's own highlights,
// most recent first, up to three, with each highlight's passage and any
// note the reader attached to it. Written fresh on the real highlights
// store (book.highlights[] holds the reader-saved passages {id, location,
// paragraph, text, note, created}, persisted through updateBook — the
// same store searchHighlights reads). Distinct from searchHighlights,
// which only finds highlights by a keyword across the whole library and
// cannot list one book's highlights, and from searchNotes, which reads
// the book's reading note (book.notes), not its highlights. A highlight
// with neither passage text nor a note cannot be spoken, so it is left
// out; a highlight with a note but no passage is read back as the note.
function bookHighlights(query) {
  const q = String(query || '').trim();
  if (!q) return 'Say the title or author of a book.';
  const book = booksMatching(q)[0];
  if (!book) return `I found no book matching "${q}" in your library.`;
  const highlights = [...(book.highlights || [])]
    .filter(h => h && ((h.text || '').trim() || (h.note || '').trim()))
    .sort((a, b) => (b.created || 0) - (a.created || 0));
  if (!highlights.length) return `No highlights in ${book.title}${spokenBy(book)} yet. Open the book and highlight a passage to save one.`;
  const quote = text => { const t = String(text || '').trim(); return t ? `"${t.slice(0, 60)}${t.length > 60 ? '…' : ''}"` : ''; };
  const list = highlights.slice(0, 3).map(h => {
    const passage = quote(h.text);
    const note = quote(h.note);
    if (passage && note) return `${passage} — note: ${note}`;
    return passage || `note: ${note}`;
  }).join('; ');
  return `In ${book.title}${spokenBy(book)} you highlighted ${plural(highlights.length, 'passage')}: ${list}${highlights.length > 3 ? `; and ${highlights.length - 3} more` : ''}.`;
}
window.bookHighlights = bookHighlights;

// "How many highlights have I made?" / "how many highlights in my fantasy
// books?" — highlight counts for reading stats, library-wide or for one tag:
// the total and the books with the most highlights (up to three, then
// "and N more"). Reads the real highlights store (book.highlights[]) and
// counts a highlight the way bookHighlights lists one: it needs passage
// text or a note. The tag matches as in readingStatsByTag (case-insensitive,
// exact). Distinct from bookHighlights, which reads one book's passages,
// and from readingStatsByTag, which has no highlight count. Read-only.
function highlightCounts(tag) {
  if (!books.length) return 'Your library is empty.';
  const n = String(tag || '').toLowerCase().trim();
  const pool = n ? books.filter(b => (b.tags || []).some(t => String(t).toLowerCase() === n)) : books;
  if (n && !pool.length) return `No books tagged ${n}.`;
  const where = n ? ` in books tagged ${n}` : '';
  const counted = pool
    .map(book => ({book, count: (book.highlights || []).filter(h => h && (String(h.text || '').trim() || String(h.note || '').trim())).length}))
    .filter(x => x.count)
    .sort((a, b) => b.count - a.count || String(a.book.title || '').localeCompare(String(b.book.title || '')));
  if (!counted.length) return `No highlights${where} yet. Open a book and highlight a passage to save one.`;
  const total = counted.reduce((sum, x) => sum + x.count, 0);
  const list = counted.slice(0, 3).map(x => `${x.book.title || 'Untitled'} (${x.count})`).join(', ');
  return `You have ${plural(total, 'highlight')}${where} across ${plural(counted.length, 'book')}: ${list}${counted.length > 3 ? `; and ${counted.length - 3} more` : ''}.`;
}
window.highlightCounts = highlightCounts;

// Highlight count for the open book: "how many highlights in this book".
// Read-only on book.highlights. From Grok (Builder).
function currentBookHighlightCount() {
  const session = (typeof ThingsReader !== 'undefined' && typeof ThingsReader.context === 'function') ? ThingsReader.context() : null;
  if (!session || !session.id) return 'No book is open.';
  const book = books.find(b => b.id === session.id);
  if (!book) return 'Open book not found in library.';
  const count = (book.highlights || []).filter(h => h && (String(h.text || '').trim() || String(h.note || '').trim())).length;
  return count === 0 ? 'This book has no highlights.' : `This book has ${count} highlight${count === 1 ? '' : 's'}.`;
}
window.currentBookHighlightCount = currentBookHighlightCount;


// Highlight of the day: the library home shows one of your own saved
// passages, a different one each day and the same one all day, so old
// highlights come back to mind (Proposed, Competitor Watch Dec 11 PM).
// Picks from passages with text in the real highlights store
// (book.highlights[]), in a stable order (book id, then highlight id,
// location, paragraph), stepping one per local calendar day. Returns
// {book, highlight} or null when there is nothing to show. Read-only, no AI.
function highlightOfTheDay(list, date = new Date()) {
  const pool = [];
  for (const book of list || []) for (const h of (book && book.highlights) || []) if (h && String(h.text || '').trim()) pool.push({book, highlight: h});
  if (!pool.length) return null;
  const key = x => [x.book.id, x.highlight.id, x.highlight.location, x.highlight.paragraph].map(v => String(v ?? '')).join('\u0000');
  pool.sort((a, b) => { const ka = key(a), kb = key(b); return ka < kb ? -1 : ka > kb ? 1 : 0; });
  const day = Math.floor(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86400000);
  return pool[((day % pool.length) + pool.length) % pool.length];
}
window.highlightOfTheDay = highlightOfTheDay;

// List books on a named shelf. From Grok.
function booksOnShelf(shelfName) {
  const q = String(shelfName || '').trim();
  if (!q) return 'Say the name of a shelf.';
  const sName = q.toLowerCase();
  const shelf = shelves.find(s => s.name && s.name.toLowerCase().includes(sName));
  if (!shelf) return `No shelf named "${q}" found.`;
  const onIt = books.filter(b => b.shelfId === shelf.id);
  if (!onIt.length) return `${shelf.name} is empty.`;
  const titles = onIt.slice(0, 5).map(b => b.title).join(', ');
  const more = onIt.length > 5 ? ` and ${onIt.length - 5} more` : '';
  return `On ${shelf.name}: ${titles}${more}.`;
}
window.booksOnShelf = booksOnShelf;

// "Put Dune on the Sci-fi shelf" — move a book to a named shelf by voice,
// persisted through the real updateBook path as a {shelfId} patch (same
// fire-and-forget patch pattern as markAsFinished). From Grok (canonical
// pick: grok/library-voice-progress-shelf-recommend, assignBookToShelf —
// reworked: the pick mutated book.shelfId in place and noted "persist
// would happen in real app via save"; here the shelf id is passed in the
// patch only, so the in-memory book is untouched until updateBook applies
// it, and the finishedAt guard there keeps a shelf move from re-stamping
// a finished book). The shelf must already exist: the app creates shelves
// only from its shelf form, never on its own, so an unknown shelf is an
// honest no-match instead of an invented shelf. Same shelf matching as
// booksOnShelf. The audit's other copy (grok/library-voice-style-20261201,
// suggestShelfMove) only returns a string and writes nothing, so it is
// not used.
function assignBookToShelf(bookQuery, shelfName) {
  const q = String(bookQuery || '').trim();
  if (!q) return 'Say which book to move.';
  const s = String(shelfName || '').trim();
  if (!s) return 'Say which shelf to move it to.';
  const book = booksMatching(q)[0] || books.find(b => (b.title + ' ' + (b.author || '')).toLowerCase().includes(q.toLowerCase()));
  if (!book) return `I found no book matching "${q}" in your library.`;
  const shelf = shelves.find(x => x.name && x.name.toLowerCase().includes(s.toLowerCase()));
  if (!shelf) return `No shelf matching "${s}" found.`;
  if (book.shelfId === shelf.id) return `${book.title}${spokenBy(book)} is already on the ${shelf.name} shelf.`;
  if (typeof updateBook === 'function') updateBook(book.id, {shelfId: shelf.id}).catch(() => {});
  return `Moved ${book.title}${spokenBy(book)} to the ${shelf.name} shelf.`;
}
window.assignBookToShelf = assignBookToShelf;

// "What should I read next on my sci-fi shelf?" in one sentence: the next
// unread book on a named shelf — the best rated, then most recently added,
// unread book on that shelf. From Grok (canonical pick:
// grok/library-style-features, nextUnreadOnShelf — reworked: the pick's
// implementation never made it into that branch's app.js, only its test
// did, so this is written fresh on the real books/shelves shapes, using
// the same shelf matching as booksOnShelf).
// Unread means never started: not finished and 0 percent read. A book
// part-way read is not "next unread" — whatToReadNext covers carrying on.
function nextUnreadOnShelf(shelfName) {
  const q = String(shelfName || '').trim();
  if (!q) return 'Say the name of a shelf.';
  const shelf = shelves.find(s => s.name && s.name.toLowerCase().includes(q.toLowerCase()));
  if (!shelf) return `No shelf matching "${q}" found.`;
  const onIt = books.filter(b => b.shelfId === shelf.id);
  if (!onIt.length) return `${shelf.name} is empty.`;
  const unread = onIt.filter(b => b.status !== 'finished' && (b.progress?.percent || 0) === 0)
    .sort((a, b) => (b.rating || 0) - (a.rating || 0) || (b.added || 0) - (a.added || 0));
  if (!unread.length) return `Every book on ${shelf.name} is started or finished.`;
  const pick = unread[0];
  return `Next unread on ${shelf.name}: ${pick.title}${spokenBy(pick)}.`;
}
window.nextUnreadOnShelf = nextUnreadOnShelf;

// "What books do I have by Frank Herbert?" in one sentence. From Grok.
function booksByAuthor(authorQuery) {
  const q = String(authorQuery || '').trim();
  if (!q) return 'Say an author to search your library.';
  const byAuthor = books.filter(b => b.author && b.author.toLowerCase().includes(q.toLowerCase()));
  if (!byAuthor.length) return `You have no books by ${q} in your library.`;
  const titles = byAuthor.slice(0, 3).map(b => b.title).join(', ');
  const more = byAuthor.length > 3 ? ` and ${byAuthor.length - 3} more` : '';
  return `By ${byAuthor[0].author || q} you have ${titles}${more}.`;
}
window.booksByAuthor = booksByAuthor;

// "How many books by Frank Herbert have I finished?" in one sentence: the
// finished count for a named author, the finished titles, and what is still
// open. Written fresh — booksByAuthor lists up to three titles for a named
// author with no finished count and no progress split, and mostReadAuthor
// only names the top author; nothing landed answers how many of one named
// author's books are finished. Matches the same way booksByAuthor does
// (case-insensitive substring on the real book.author field); finished means
// status finished or 100 percent, the same convention libraryCompletion
// uses; finished titles are most recently finished first on the same
// finish-date proxy booksFinishedThisYear uses (finishedAt when stamped,
// else lastRead). Books by 'Unknown author' never count, and the author is
// only named from the real book.author field.
function booksFinishedByAuthor(authorQuery) {
  const q = String(authorQuery || '').trim();
  if (!q) return 'Say an author to look up.';
  const byAuthor = books.filter(b => b.author && b.author !== 'Unknown author' && b.author.toLowerCase().includes(q.toLowerCase()));
  if (!byAuthor.length) return `You have no books by ${q} in your library.`;
  const isFinished = b => b.status === 'finished' || (b.progress?.percent || 0) >= 100;
  const finishDate = b => b.finishedAt || b.lastRead || 0;
  const finished = byAuthor.filter(isFinished).sort((a, b) => finishDate(b) - finishDate(a));
  const inProgress = byAuthor.filter(b => b.lastRead && !isFinished(b)).length;
  const notStarted = byAuthor.length - finished.length - inProgress;
  const name = byAuthor[0].author;
  const rest = [];
  if (inProgress) rest.push(plural(inProgress, 'book') + ' in progress');
  if (notStarted) rest.push(`${notStarted} not started`);
  if (!finished.length) return `By ${name} you have ${plural(byAuthor.length, 'book')}, none finished yet.${rest.length ? ` ${rest.join(', ')}.` : ''}`;
  const titles = finished.slice(0, 3).map(b => b.title).join('; ');
  const more = finished.length > 3 ? `; and ${finished.length - 3} more` : '';
  return `You have finished ${finished.length} of ${byAuthor.length} by ${name}: ${titles}${more}.${rest.length ? ` ${rest.join(', ')}.` : ''}`;
}
window.booksFinishedByAuthor = booksFinishedByAuthor;

// "How many fantasy books have I finished?" in one sentence: the
// finished count for one named tag, plus the most recently finished
// title. Written fresh — listBooksByTag lists up to three titles for a
// named tag with no finished count, readingStatsByTag gives counts and
// pages for a tag but never a finished count, and highestRatedTag only
// names the top-rated tag; nothing landed answers how many of one named
// tag's books are finished. Matches the same way listBooksByTag does
// (case-insensitive exact match on the real book.tags[] field); finished
// means status finished or 100 percent, the same convention
// booksFinishedThisYear uses, on the same finish-date proxy (finishedAt
// when stamped, else lastRead).
function booksFinishedByTag(tagQuery) {
  const q = String(tagQuery || '').trim().toLowerCase();
  if (!q) return 'Say a tag to look up.';
  const isFinished = b => b.status === 'finished' || (b.progress?.percent || 0) >= 100;
  const finishDate = b => b.finishedAt || b.lastRead || 0;
  const finished = books.filter(b => isFinished(b) && (b.tags || []).some(t => String(t).trim().toLowerCase() === q))
    .sort((a, b) => finishDate(b) - finishDate(a));
  if (!finished.length) return `You have not finished any books tagged ${q} yet.`;
  return `You have finished ${plural(finished.length, q + ' book')}. Most recently finished: ${finished[0].title}.`;
}
window.booksFinishedByTag = booksFinishedByTag;

function scheduleLibrarySearch(){clearTimeout(searchTimer);searchTimer=setTimeout(()=>{searchTimer=null;if(key)refreshLibrary();},120);}
// Library sort orders. Text compares ignore case and accents and sort numbers naturally; books
// missing the value (no year, no series…) go last in either direction.
const bookCollator = new Intl.Collator(undefined, {sensitivity:'base', numeric:true});
const timeLeft = book => { const pct = Math.min(100, book.progress?.percent || 0); return book.pages && pct < 100 ? book.pages * (100 - pct) / 100 : Infinity; };
const statusRank = book => ({reading:0, unread:1, finished:2}[book.status] ?? 3);
// " · about 3 h 20 min left" from pages and progress (about 1.5 minutes a page); empty when unknown.
// Minutes left at about 1.5 minutes a page; 0 when the page count is unknown.
function readingMinutesLeft(book) { const pages = timeLeft(book); return Number.isFinite(pages) ? Math.max(1, Math.round(pages * 1.5)) : 0; }
function readingLeft(book) { const minutes = readingMinutesLeft(book); if (!minutes) return ''; return ` · about ${minutes >= 60 ? `${Math.floor(minutes / 60)} h ${minutes % 60} min` : `${minutes} min`} left`; }
function libraryShuffle(sortBy, list) { if (sortBy !== 'random') return null; const keys = new Map(); for (const book of list) keys.set(book.id, Math.random()); return keys; }
function compareBooks(sortBy, a, b, keys) {
  const [field, direction] = sortBy.split('-'), down = direction === 'desc' ? -1 : 1, up = direction === 'asc' ? -1 : 1;
  const text = (x, y) => { if (!x && !y) return 0; if (!x) return 1; if (!y) return -1; return down * bookCollator.compare(x, y); };
  const number = (x, y, highFirst) => { const missing = v => v == null || v === '' || !Number.isFinite(Number(v)); if (missing(x) && missing(y)) return 0; if (missing(x)) return 1; if (missing(y)) return -1; return (highFirst ? Number(y) - Number(x) : Number(x) - Number(y)) * down; };
  switch (field) {
    case 'added': return (b.added || 0) - (a.added || 0);
    case 'oldest': return (a.added || 0) - (b.added || 0);
    case 'lastRead': return direction === 'asc' ? (a.lastRead || 0) - (b.lastRead || 0) : (b.lastRead || 0) - (a.lastRead || 0);
    case 'title': return text(a.title, b.title);
    case 'author': return text(a.author === 'Unknown author' ? '' : a.author, b.author === 'Unknown author' ? '' : b.author) || bookCollator.compare(a.title, b.title);
    case 'rating': return direction === 'asc' ? (a.rating || 0) - (b.rating || 0) : (b.rating || 0) - (a.rating || 0);
    case 'progress': return direction === 'asc' ? (a.progress?.percent || 0) - (b.progress?.percent || 0) : (b.progress?.percent || 0) - (a.progress?.percent || 0);
    case 'remaining': { const x = timeLeft(a), y = timeLeft(b); return x === y ? (b.lastRead || 0) - (a.lastRead || 0) : x === Infinity ? 1 : y === Infinity ? -1 : x - y; }
    case 'pages': return number(a.pages, b.pages, direction !== 'asc');
    case 'size': return direction === 'asc' ? (a.size || 0) - (b.size || 0) : (b.size || 0) - (a.size || 0);
    case 'year': return number(a.year, b.year, direction !== 'asc');
    case 'series': return text(a.series, b.series) || bookCollator.compare(String(a.seriesNumber || ''), String(b.seriesNumber || '')) || bookCollator.compare(a.title, b.title);
    case 'hasseries': return (direction === 'asc' ? (a.series ? 1 : 0) - (b.series ? 1 : 0) : (b.series ? 1 : 0) - (a.series ? 1 : 0)) || bookCollator.compare(a.title, b.title);
    case 'haspublisher': return (direction === 'asc' ? (a.publisher ? 1 : 0) - (b.publisher ? 1 : 0) : (b.publisher ? 1 : 0) - (a.publisher ? 1 : 0)) || bookCollator.compare(a.title, b.title);
    case 'haslanguage': return (direction === 'asc' ? (a.language ? 1 : 0) - (b.language ? 1 : 0) : (b.language ? 1 : 0) - (a.language ? 1 : 0)) || bookCollator.compare(a.title, b.title);
    case 'hasyear': return (direction === 'asc' ? (a.year ? 1 : 0) - (b.year ? 1 : 0) : (b.year ? 1 : 0) - (a.year ? 1 : 0)) || bookCollator.compare(a.title, b.title);
    case 'haspages': return (direction === 'asc' ? (a.pages ? 1 : 0) - (b.pages ? 1 : 0) : (b.pages ? 1 : 0) - (a.pages ? 1 : 0)) || bookCollator.compare(a.title, b.title);
    case 'hastags': return (direction === 'asc' ? ((a.tags && a.tags.length) ? 1 : 0) - ((b.tags && b.tags.length) ? 1 : 0) : ((b.tags && b.tags.length) ? 1 : 0) - ((a.tags && a.tags.length) ? 1 : 0)) || bookCollator.compare(a.title, b.title);
    case 'hasnotes': return (direction === 'asc' ? (a.notes ? 1 : 0) - (b.notes ? 1 : 0) : (b.notes ? 1 : 0) - (a.notes ? 1 : 0)) || bookCollator.compare(a.title, b.title);
    case 'hasrating': return (direction === 'asc' ? (a.rating ? 1 : 0) - (b.rating ? 1 : 0) : (b.rating ? 1 : 0) - (a.rating ? 1 : 0)) || bookCollator.compare(a.title, b.title);
    case 'hasprogress': return (direction === 'asc' ? (a.progress?.percent ? 1 : 0) - (b.progress?.percent ? 1 : 0) : (b.progress?.percent ? 1 : 0) - (a.progress?.percent ? 1 : 0)) || bookCollator.compare(a.title, b.title);
    case 'hasauthor': return (direction === 'asc' ? (a.author ? 1 : 0) - (b.author ? 1 : 0) : (b.author ? 1 : 0) - (a.author ? 1 : 0)) || bookCollator.compare(a.title, b.title);
    case 'hasformat': return (direction === 'asc' ? (a.format ? 1 : 0) - (b.format ? 1 : 0) : (b.format ? 1 : 0) - (a.format ? 1 : 0)) || bookCollator.compare(a.title, b.title);
    case 'hasseriesnumber': return (direction === 'asc' ? (a.seriesNumber ? 1 : 0) - (b.seriesNumber ? 1 : 0) : (b.seriesNumber ? 1 : 0) - (a.seriesNumber ? 1 : 0)) || bookCollator.compare(a.title, b.title);
    case 'hasisbn': return (direction === 'asc' ? (a.isbn ? 1 : 0) - (b.isbn ? 1 : 0) : (b.isbn ? 1 : 0) - (a.isbn ? 1 : 0)) || bookCollator.compare(a.title, b.title);
    case 'hassize': return (direction === 'asc' ? (a.size ? 1 : 0) - (b.size ? 1 : 0) : (b.size ? 1 : 0) - (a.size ? 1 : 0)) || bookCollator.compare(a.title, b.title);
    case 'haslastread': return (direction === 'asc' ? (a.lastRead ? 1 : 0) - (b.lastRead ? 1 : 0) : (b.lastRead ? 1 : 0) - (a.lastRead ? 1 : 0)) || bookCollator.compare(a.title, b.title);
    case 'hascover': return (direction === 'asc' ? (a.cover ? 1 : 0) - (b.cover ? 1 : 0) : (b.cover ? 1 : 0) - (a.cover ? 1 : 0)) || bookCollator.compare(a.title, b.title);
    case 'hassourceformat': return (direction === 'asc' ? (a.sourceFormat ? 1 : 0) - (b.sourceFormat ? 1 : 0) : (b.sourceFormat ? 1 : 0) - (a.sourceFormat ? 1 : 0)) || bookCollator.compare(a.title, b.title);
    case 'hasfilename': return (direction === 'asc' ? (a.filename ? 1 : 0) - (b.filename ? 1 : 0) : (b.filename ? 1 : 0) - (a.filename ? 1 : 0)) || bookCollator.compare(a.title, b.title);
    case 'publisher': case 'language': case 'format': case 'filename': return text(a[field], b[field]) || bookCollator.compare(a.title, b.title);
    case 'status': return (statusRank(a) - statusRank(b)) * down || bookCollator.compare(a.title, b.title);
    case 'tags': return ((b.tags?.length || 0) - (a.tags?.length || 0)) * up || bookCollator.compare(a.title, b.title);
    case 'notes': return ((b.notes || '').length - (a.notes || '').length) * up || bookCollator.compare(a.title, b.title);
    case 'cover': return ((b.cover ? 1 : 0) - (a.cover ? 1 : 0)) * up || bookCollator.compare(a.title, b.title);
    case 'random': return (keys?.get(a.id) || 0) - (keys?.get(b.id) || 0);
    default: return 0;
  }
}
// Tag shortcuts across the top of the library: one tap shows only the books with that tag (within the
// current shelf view and search); tapping it again, or "All tags", clears it. Hidden when no book has a tag.
function renderTagRow(tags) {
  const row = $('tag-row'); row.replaceChildren(); row.hidden = !tags.length;
  if (!tags.length) return;
  const chip = (label, key, count) => {
    const btn = el('button', `tag-chip${tagFilter === key ? ' active' : ''}`);
    btn.type = 'button'; btn.setAttribute('aria-pressed', String(tagFilter === key)); btn.dataset.tag = key;
    btn.append(document.createTextNode(label)); if (count !== undefined) btn.append(el('b', '', String(count)));
    btn.onclick = () => { tagFilter = tagFilter === key ? '' : key; render(); };
    row.append(btn);
  };
  chip('All tags', '');
  for (const t of tags) chip(t.name, t.key, t.count);
}
function render() {
  clearTimeout(searchTimer);searchTimer=null;libraryNeedsRender=false;
  const query = $('search').value.trim().toLowerCase();const tags = tagCounts(); if (tagFilter && !tags.some(t => t.key === tagFilter)) tagFilter = ''; const tagName = tags.find(t => t.key === tagFilter)?.name || ''; const signature=filter+'|'+tagFilter+'|'+query;if(signature!==libraryQuery){libraryPage=0;libraryQuery=signature;}
  const found = books.filter(b => (filter === 'all' || (STATUS_VIEWS[filter] ? b.status === filter : b.shelfId === filter)) && (!tagFilter || (b.tags || []).some(t => String(t).trim().toLowerCase() === tagFilter)) && `${b.title} ${b.author} ${b.filename} ${b.notes || ''} ${b.format} ${b.series||''} ${(b.tags||[]).join(' ')}`.toLowerCase().includes(query));
  const sortBy = $('sort').value, sortKeys = libraryShuffle(sortBy, found); found.sort((a,b) => compareBooks(sortBy, a, b, sortKeys) || (b.added || 0) - (a.added || 0));
  libraryPage=Math.max(0,Math.min(libraryPage,Math.ceil(found.length/60)-1));const visibleBooks=found.slice(libraryPage*60,(libraryPage+1)*60);window.ThingsSanctuary?.pages(found.length,libraryPage,next=>{libraryPage=next;render();});
  $('nav-count').textContent = books.length; $('total-books').textContent = books.length; $('total-shelves').textContent = shelves.length; $('total-reading').textContent = books.filter(b => b.status === 'reading').length; $('total-storage').textContent = size(books.reduce((n,b) => n + b.size + 16,0));
  const resume = lastBookInProgress(); const resumeHost = $('continue-reading'); resumeHost.replaceChildren(); resumeHost.hidden = !resume;
  if (resume) { const text = el('div'); text.append(el('strong','',resume.title),el('p','',`${Math.round(resume.progress?.percent || 0)}% read${readingLeft(resume)} · your next chapter is waiting`)); const button = el('button','primary','Continue reading →'); button.onclick = () => readBook(resume.id); resumeHost.append(text,button); }
  const daily = highlightOfTheDay(books), dailyHost = $('highlight-of-day'); dailyHost.replaceChildren(); const notesOnly = !daily && books.some(b => (b.highlights || []).some(h => h && String(h.note || '').trim())); dailyHost.hidden = !daily && !notesOnly;
  if (daily) { const passage = String(daily.highlight.text).trim(), open = el('button','secondary','Open this page →'); open.onclick = async () => { await readBook(daily.book.id); if (Number.isFinite(daily.highlight.location)) await ThingsReader.jump(daily.highlight.location, daily.highlight.paragraph || 0); }; dailyHost.append(el('p','eyebrow','HIGHLIGHT OF THE DAY'), el('blockquote','', passage.length > 280 ? passage.slice(0, 280).trimEnd() + '…' : passage), el('p','', `${daily.book.title || 'Untitled'}${daily.book.author ? ' · ' + daily.book.author : ''}`), open, el('p','highlight-count', highlightCounts(tagFilter))); } else if (notesOnly) dailyHost.append(el('p','highlight-count', highlightCounts(tagFilter)));
  const current = shelves.find(s => s.id === filter), statusView = STATUS_VIEWS[filter]; $('location').textContent = current?.name || statusView?.name || 'All books'; $('library-heading').textContent = current?.name || statusView?.name || 'Your bookshelf'; $('result-count').textContent = books.length ? `${found.length} ${found.length === 1 ? 'book' : 'books'}${tagName ? ` tagged ${tagName}` : ''} · a little world of your own` : 'A collection that grows with you';
  renderTagRow(tags);
  $('all-books').classList.toggle('active',filter === 'all'); for (const status of Object.keys(STATUS_VIEWS)) $(`${status}-filter`).classList.toggle('active',filter === status);
  $('shelf-nav').replaceChildren(); for (const shelf of shelves) { const btn = el('button',`nav-item ${filter === shelf.id ? 'active' : ''}`); btn.append(el('span','','▱'),document.createTextNode(shelf.name),el('b','',String(books.filter(b => b.shelfId === shelf.id).length))); btn.onclick = () => { filter = shelf.id; render(); }; $('shelf-nav').append(btn); }
  $('shelves').replaceChildren(); const groups = statusView ? [{id:filter,name:statusView.group}] : shelves.filter(s => !current || s.id === current.id);
  const ordered=[];for(let offset=0;offset<found.length;offset+=60){const page=found.slice(offset,offset+60);ordered.push(...(statusView?page:groups.flatMap(shelf=>page.filter(book=>book.shelfId===shelf.id))));}window.ThingsSanctuary?.selectionChanged(ordered.map(book=>book.id),signature+'|'+$('sort').value+'|'+view);
  let shown = 0;
  for (const shelf of groups) {
    const items = statusView ? visibleBooks : visibleBooks.filter(b => b.shelfId === shelf.id);
    if ((query||found.length) && !items.length) continue;
    const wrap = el('section','shelf-group'), heading = el('div','shelf-heading'); heading.append(el('strong','',shelf.name),el('span','',`${items.length} ${items.length === 1 ? 'book' : 'books'}`)); wrap.append(heading);
    const row = el('div',view === 'shelf' ? 'shelf-row' : 'grid-row'); items.forEach((book,i) => row.append(bookButton(book,i,view === 'grid')));
    if (!items.length) row.append(el('p','shelf-empty',statusView ? statusView.empty : 'Your next favorite belongs here. Add your first book.'));
    wrap.append(row); if (view === 'shelf') wrap.append(el('div','shelf-floor')); $('shelves').append(wrap); shown++;
  }
  if (!shown) $('shelves').append(el('p','no-results','No books match your search.'));window.ThingsSanctuary?.render();
}
function fillShelves(select, selected) { select.replaceChildren(); for (const s of shelves) { const option = el('option','',s.name); option.value = s.id; select.append(option); } select.value = selected || (shelves.some(s => s.id === filter) ? filter : shelves[0].id); }
function shelfDeleteTarget(id) { const rest = shelves.filter(s => s.id !== id); return rest.find(s => s.name.toLowerCase() === DEFAULT_SHELF_NAME.toLowerCase()) || rest[0] || null; }
function renderShelvesDialog() {
  const host = $('shelves-list'); host.replaceChildren();
  for (const shelf of shelves) {
    const row = el('div','shelf-edit-row');
    const input = el('input'); input.type='text'; input.value = shelf.name; input.maxLength = 80; input.setAttribute('aria-label',`Shelf name for ${shelf.name}`);
    const save = el('button','secondary','Save'); save.type='button'; save.setAttribute('aria-label',`Save name for ${shelf.name}`);
    const remove = el('button','text-button danger','Delete'); remove.type='button'; remove.setAttribute('aria-label',`Delete shelf ${shelf.name}`);
    save.onclick = () => saveShelfName(shelf.id, input.value, save);
    remove.onclick = () => removeShelf(shelf.id, remove);
    input.onkeydown = event => { if (event.key === 'Enter') { event.preventDefault(); save.click(); } };
    row.append(input, save, remove); host.append(row);
  }
}
function openShelvesDialog() { if (!key || busy) return; $('shelves-error').textContent = ''; renderShelvesDialog(); if (!$('shelves-dialog').open) $('shelves-dialog').showModal(); }
async function saveShelfName(id, value, button) {
  if (busy) { $('shelves-error').textContent = 'Please wait for the current save to finish.'; return; }
  busy = true; if (button) button.disabled = true; $('shelves-error').textContent = '';
  try {
    const result = await renameShelf(id, value);
    if (result.error) { $('shelves-error').textContent = result.error; return; }
    renderShelvesDialog(); toast('Shelf renamed.');
  } catch (error) { $('shelves-error').textContent = storageError(error); }
  finally { busy = false; if (button) button.disabled = false; }
}
async function removeShelf(id, button) {
  if (busy) return;
  const shelf = shelves.find(s => s.id === id); if (!shelf) return;
  const target = shelfDeleteTarget(id), moved = books.filter(b => b.shelfId === id).length;
  const destination = `“${target ? target.name : DEFAULT_SHELF_NAME}”`;
  const question = `Delete the shelf “${shelf.name}”?` + (moved ? ` ${moved} ${moved === 1 ? 'book' : 'books'} will move to ${destination}.` : '') + (target ? '' : ` A new shelf, ${destination}, will be created.`) + ' Books are never deleted.';
  if (!confirm(question)) return;
  busy = true; if (button) button.disabled = true; $('shelves-error').textContent = '';
  try {
    const result = await deleteShelf(id);
    if (result.error) { $('shelves-error').textContent = result.error; return; }
    if ($('shelves-dialog').open) renderShelvesDialog();
    toast(result.moved ? `${result.moved} ${result.moved === 1 ? 'book' : 'books'} moved to “${result.target.name}”.` : 'Shelf deleted.');
  } catch (error) { $('shelves-error').textContent = storageError(error); }
  finally { busy = false; if (button) button.disabled = false; }
}
function storageDescription(report){return report.available===null?'App storage estimate is unavailable. Your device will check space when saving.':`${size(report.available)} estimated app storage available (${size(report.usage)} used). This is an app quota estimate, not free disk space.`;}
async function confirmStorage(bytes,action){const report=await ThingsStorage.inspect(bytes);if(!report.low)return true;return confirm(`Storage looks low for this ${action}: ${size(report.available)} estimated app storage available; about ${size(report.needed)} recommended including a safety margin. Estimates can differ from actual space. Free space or use a smaller import/backup. Continue anyway? Existing saved books are preserved if writing fails.`);}
async function refreshUploadStorage(files){const stamp=++storagePreview,owner=key;$('upload-storage').textContent=files.length?'Checking app storage…':'';if(!files.length)return;const report=await ThingsStorage.inspect(files.reduce((n,file)=>n+file.size,0));if(stamp!==storagePreview||owner!==key||!key)return;$('upload-storage').textContent=storageDescription(report)+` About ${size(report.needed)} recommended for this import including a safety margin.`+(report.low?' Space looks low; you will be asked before importing.':'');}
function fileSummary() { const files = [...$('book-files').files]; $('file-summary').textContent = files.length ? `${files.length} selected · ${size(files.reduce((n,f) => n + f.size,0))} · Embedded PDF/EPUB details are detected automatically.` : 'Choose one book to customize its details, or several to import together.'; $('book-title').disabled = files.length > 1; void refreshUploadStorage(files); }
function openUpload(files) { if (!key || busy) return; $('upload-form').reset(); $('import-status').textContent=''; $('import-progress').hidden=true; $('save-book').textContent='Add to my library →'; storagePreview++; $('upload-storage').textContent=''; $('book-title').disabled = false; $('upload-error').textContent = ''; fillShelves($('shelf-select')); $('file-summary').textContent = 'Choose one book to customize its details, or several to import together.'; if (files) { const transfer = new DataTransfer(); for (const file of files) transfer.items.add(file); $('book-files').files = transfer.files; fileSummary(); } $('upload-dialog').showModal(); }
function pauseImport(){if(!importRun)return;importRun.paused=true;$('pause-import').disabled=true;$('pause-import').textContent='Finishing current book…';}
function retainImportFiles(files){try{const transfer=new DataTransfer();for(const file of files)transfer.items.add(file);$('book-files').files=transfer.files;return true;}catch{$('book-files').value='';return false;}}
async function upload(event) {
  event.preventDefault();if(busy)return;const files=[...$('book-files').files];if(!files.length)return;$('upload-error').textContent='';
  for(const file of files){const limit=file.size>MAX_FILE&&file.size<=MAX_PDF&&await isPdfFile(file)?MAX_PDF:MAX_FILE;if(!file.size||file.size>limit){$('upload-error').textContent=file.size>MAX_FILE&&await isPdfFile(file)?`${file.name}: choose a PDF under 500 MB.`:`${file.name}: choose a nonempty file under 100 MB (PDFs up to 500 MB).`;return;}}
  const details={title:$('book-title').value.trim(),author:$('book-author').value.trim(),rating:Number($('book-rating').value),color:$('book-color').value,shelfId:$('shelf-select').value};
  const run={paused:false};importRun=run;busy=true;$('save-book').disabled=true;$('book-files').disabled=true;let saved=0,count=0,fallbackCount=0,remaining=[],failed=[],skipped=[],started=false;const allowCopies=!!$('import-duplicates')?.checked;
  try{
    if(!await confirmStorage(files.reduce((n,file)=>n+file.size,0),'import'))return;
    started=true;$('import-progress').hidden=false;$('import-progress').max=files.length;$('import-progress').value=0;$('pause-import').hidden=false;$('pause-import').disabled=false;$('pause-import').textContent='Pause after current book';
    for(let index=0;index<files.length;index++){
      if(run.paused){remaining.push(...files.slice(index));break;}
      const file=files[index];let data,stage='read';count=index+1;$('save-book').textContent=`Encrypting book ${count} of ${files.length}…`;$('import-status').textContent=`${saved} saved · Reading ${file.name} (${count} of ${files.length})`;
      try{
        // PDFs are recognized from their first kilobyte and streamed: details are read by byte range and
        // pieces are encrypted straight from the file, so a large PDF is never held in memory whole.
        // A book already in the library (same content, whatever its name) is skipped unless copies were asked for.
        const fingerprint=typeof ThingsFingerprint!=='undefined'?await ThingsFingerprint.ofFile(file):null;
        const twin=fingerprint&&!allowCopies&&books.find(b=>b.fingerprint===fingerprint);
        if(twin){skipped.push({file,title:twin.title});continue;}
        const streamed=decoder.decode(new Uint8Array(await file.slice(0,1024).arrayBuffer())).includes('%PDF-');
        data=streamed?null:await file.arrayBuffer();let format=streamed?'PDF':window.ThingsImport?.format?window.ThingsImport.format(file.name,data):file.name.split('.').pop().toUpperCase();
        // Kindle books and Word documents are converted to EPUB once, here; the stored book is that EPUB.
        let storedName=file.name,sourceFormat=null;
        if(['MOBI','DOCX','ODT','RTF','FB2','CBZ','MD','HTML'].includes(format)){$('save-book').textContent=`Converting ${{MOBI:'Kindle book',DOCX:'Word document',ODT:'OpenDocument file',RTF:'RTF document',FB2:'FictionBook',CBZ:'comic',MD:'Markdown file',HTML:'web page'}[format]} ${count} of ${files.length}…`;const converted=format==='MOBI'?await ThingsKindle.toEPUB(data):format==='DOCX'?await ThingsDocx.toEPUB(data,{name:file.name}):format==='ODT'?await ThingsOdt.toEPUB(data,{name:file.name}):format==='RTF'?await ThingsRtf.toEPUB(data,{name:file.name}):format==='CBZ'?ThingsComic.toEPUB(data,{name:file.name}):format==='MD'||format==='HTML'?await ThingsWebDoc.toEPUB(data,{name:file.name,kind:format}):await ThingsFB2.toEPUB(data);new Uint8Array(data).fill(0);data=converted.epub.buffer.slice(converted.epub.byteOffset,converted.epub.byteOffset+converted.epub.byteLength);format='EPUB';sourceFormat=converted.kind;storedName=file.name.replace(/\.fb2\.zip$/i,'').replace(/\.[^.]*$/,'')+'.epub';}
        if(format==='PDF'&&!streamed)throw new Error('This file does not appear to be a valid PDF.');
        if(format==='EPUB'&&new Uint8Array(data)[0]!==80)throw new Error('This file does not appear to be an EPUB archive.');
        stage='save';
        let embedded = {};
        if (format === 'EPUB' && window.ThingsImport) {
          try {embedded = await window.ThingsImport.epub(data, makeCover); if (embedded.warnings.length) fallbackCount++;}
          catch {fallbackCount++;}
        }
        if(format==='PDF'&&window.ThingsImport){$('save-book').textContent=`Reading PDF details ${count} of ${files.length}…`;embedded=await window.ThingsImport.pdf(null,{source:{size:file.size,read:async(begin,end)=>new Uint8Array(await file.slice(begin,end).arrayBuffer())}});if(embedded.warnings.length)fallbackCount++;}
        const meta = {id:crypto.randomUUID(),title:files.length === 1 && details.title ? details.title : embedded.title || window.SanctuaryCore?.title(file.name)||file.name.replace(/\.[^.]+$/,'').replace(/[_-]/g,' '),author:details.author || embedded.author || 'Unknown author',rating:details.rating,color:files.length > 1 ? palette[(books.length + count) % palette.length] : details.color,shelfId:details.shelfId,format,size:data ? data.byteLength : file.size,filename:storedName,...(sourceFormat?{sourceFormat,sourceFilename:file.name}:{}),...(fingerprint?{fingerprint}:{}),added:Date.now(),status:'unread',notes:'',series:embedded.series||'',seriesNumber:embedded.seriesNumber||'',year:embedded.year||null,language:embedded.language||'',publisher:embedded.publisher||'',isbn:embedded.isbn||'',tags:[...new Set((embedded.subjects||[]).map(v=>String(v).normalize('NFD').replace(/[\u0300-\u036f]/g,'').normalize('NFC').toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu,'-').replace(/^-+|-+$/g,'')).filter(Boolean))].slice(0,12),cover:embedded.cover||null,pages:embedded.pages||null};
        // Download-site names such as "Title (Author)Publisher Year" become a clean title and author.
        if(window.ThingsMetadata&&!(files.length===1&&details.title)){const tidy=ThingsMetadata.tidy({title:meta.title,author:meta.author});meta.title=tidy.title;meta.author=details.author||tidy.author;meta.detailsTidied=1;}
        if(!shelves.some(s=>s.id===meta.shelfId)){if(!shelves.length)await saveShelves([{id:crypto.randomUUID(),name:'Imported Books'}]);meta.shelfId=shelves[0].id;}
        // Pieces first, one transaction each; the book record is written last, so a book only
        // appears once every piece is stored. A failure removes the pieces already written.
        importingBooks.add(meta.id);
        try {
          const chunks = await ThingsChunks.write(data ?? file,key,meta.id,part => transaction(['chunks'],tx => tx.objectStore('chunks').put(part)));
          const record = {id:meta.id,meta:await sealJSON(meta),chunks};
          await transaction(['books'],tx => tx.objectStore('books').add(record));
        } catch (error) { await removeChunks(meta.id).catch(() => {}); throw error; }
        finally { importingBooks.delete(meta.id); }
        books.push(meta);
        saved++;
      }catch(error){failed.push({file,message:stage==='read'?(error?.name==='Error'?error.message:'Could not read this source file. Check access and try again.'):storageError(error)});if(stage==='save'){remaining.push(...files.slice(index+1));break;}}
      finally{if(data)new Uint8Array(data).fill(0);$('import-progress').value=count;}
    }
    remaining=[...failed.map(item=>item.file),...remaining];
    $('import-status').textContent=`${saved} saved · ${skipped.length?`${skipped.length} already in your library · `:''}${failed.length} failed · ${remaining.length-failed.length} waiting`;
    const skippedNote=skipped.length?`Already in your library, not added again: ${skipped.slice(0,5).map(item=>`${item.file.name} (${item.title})`).join(', ')}${skipped.length>5?` and ${skipped.length-5} more`:''}. To keep a second copy, tick “Also import books already in my library”.`:'';
    if(remaining.length){const retained=retainImportFiles(remaining);if(files.length>1)$('book-title').value='';fileSummary();$('upload-error').textContent=failed.length?failed.slice(0,10).map(item=>`${item.file.name}: ${item.message}`).join('\n')+(failed.length>10?`\nAnd ${failed.length-10} more failed files.`:'')+(skippedNote?`\n${skippedNote}`:'')+(retained?'\nOnly failed or waiting books remain selected. Saved books will not be imported again by Retry/Continue.':'\nChoose the failed or waiting files again; the file picker could not retain them.'):(retained?'':'Choose the waiting files again; the file picker could not retain them.');}
    else{$('book-files').value='';$('upload-dialog').close();toast(`${saved||!skipped.length?`${saved} ${saved===1?'book has':'books have'} found a home. `:''}${skippedNote}${fallbackCount?` Embedded details or covers were unavailable for ${fallbackCount}; you can edit their details.`:''}`.trim());}
  }catch(error){$('upload-error').textContent=storageError(error)+' Earlier books in this batch remain saved.';}
  finally{importRun=null;busy=false;$('save-book').disabled=false;$('book-files').disabled=false;$('pause-import').hidden=true;$('save-book').textContent=remaining.length?(run.paused?'Continue remaining books →':'Retry remaining books →'):'Add to my library →';if(!started)$('import-status').textContent='';render();resetIdle();}
}
async function makeCover(file){if(!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>10*1024*1024)throw new Error('Choose a JPEG, PNG or WebP image under 10 MB.');const image=await createImageBitmap(file);try{if(!image.width||!image.height||image.width*image.height>50000000)throw new Error('Choose a smaller cover image.');const canvas=document.createElement('canvas');const scale=Math.min(1,720/Math.max(image.width,image.height));canvas.width=Math.max(1,Math.round(image.width*scale));canvas.height=Math.max(1,Math.round(image.height*scale));canvas.getContext('2d').drawImage(image,0,0,canvas.width,canvas.height);return canvas.toDataURL('image/jpeg',.82);}finally{image.close();}}
// Stamp finishedAt the first time a book becomes finished, so week/month stats are exact.
// Guard on the old status: a book that is already finished and only gets edited or
// moved later must not be re-stamped with today's date (that would falsely count it
// as finished this week / this month).
async function updateBook(id, changes) { const vaultKey = key; const task = metadataQueue.catch(() => {}).then(async () => { if (!vaultKey || key !== vaultKey) throw new Error('The library is locked'); const book = books.find(b => b.id === id), record = await getRecord(id); if (!book || !record) throw new Error('Book not found'); const patch=typeof changes==='function'?changes(book):changes;const next = {...book,...patch};if(patch.progress?.percent===100)next.status="finished";if(next.status==="finished"&&book.status!=="finished"&&!next.finishedAt)next.finishedAt=Date.now(); record.meta = await seal(encoder.encode(JSON.stringify(next)),vaultKey); await transaction(['books'], tx => tx.objectStore('books').put(record)); if (key === vaultKey) { books = books.map(b => b.id === id ? next : b); refreshLibrary(); } return next; }); metadataQueue = task.catch(() => {}); return task; }
// Re-scan metadata: reads a stored book's embedded details again with the current import code
// (ThingsImport.epub / ThingsImport.pdf, as upload() does) and saves what ThingsMetadata.rescan says
// changed. The stored file itself is not rewritten. Returns 'updated', 'same', 'skipped' (TXT and
// other books without embedded details) or 'failed'.
async function rescanBookMetadata(id) {
  const book = books.find(b => b.id === id);
  if (!book || !window.ThingsImport || !window.ThingsMetadata?.rescan || !['EPUB','PDF'].includes(book.format)) return 'skipped';
  let data, source, embedded;
  try {
    if (book.format === 'PDF') {
      source = await bookSource(id);
      embedded = source ? await window.ThingsImport.pdf(null, {source}) : await window.ThingsImport.pdf(data = await (await bookBlob(id)).arrayBuffer());
    } else embedded = await window.ThingsImport.epub(data = await (await bookBlob(id)).arrayBuffer(), makeCover);
  } catch { return 'failed'; }
  finally { if (data) new Uint8Array(data).fill(0); source?.close(); }
  // A protected or unreadable PDF gives no details; leave the book as it is.
  if (!embedded || (book.format === 'PDF' && embedded.warnings?.length && !embedded.title && !embedded.author && !embedded.pages)) return 'failed';
  const derived = window.SanctuaryCore?.title(book.sourceFilename || book.filename || '');
  const changes = ThingsMetadata.rescan(book, embedded, derived || undefined);
  if (!changes) return 'same';
  await updateBook(id, changes);
  return Object.keys(changes).some(name => !['importedTitle','importedAuthor'].includes(name)) ? 'updated' : 'same';
}
// ids: one book (Book details) or every book (the library button).
async function rescanMetadata(ids) {
  if (busy || !key) return;
  busy = true; const tally = {updated:0, same:0, skipped:0, failed:0};
  try {
    for (const id of ids) { try { tally[await rescanBookMetadata(id)]++; } catch { tally.failed++; } }
    const parts = [`${tally.updated} updated`, `${tally.same} already up to date`];
    if (tally.skipped) parts.push(`${tally.skipped} without embedded details (such as TXT)`);
    if (tally.failed) parts.push(`${tally.failed} could not be read`);
    toast(`Metadata re-scanned: ${parts.join(', ')}. Reading progress, notes, highlights and shelves are unchanged.`);
  } finally { busy = false; render(); }
}
function rescanLibraryMetadata() {
  if (busy || !key) return;
  if (!books.length) { toast('There are no books to re-scan yet.'); return; }
  if (!confirm(`Re-scan metadata for ${books.length} ${books.length === 1 ? 'book' : 'books'}? Titles, authors and other details are read again from each stored book, so fixes to how details are read reach books you imported earlier. Reading progress, notes, highlights, shelves, ratings, covers and tags you already have are kept, and so are titles and authors you changed after an earlier re-scan.`)) return;
  return rescanMetadata(books.map(b => b.id));
}
// fromReader: opened with "Book details" inside the reader; edit only (no open, download or remove).
function showDetail(id, fromReader = false) {
  activeBook = id; const book = books.find(b => b.id === id); if (!book) return;
  const content = $('book-detail'); content.replaceChildren();
  const cover = el('div','detail-cover'); cover.style.setProperty('--book-color',book.color); cover.append(el('span','',book.title),el('span','book-ornament','✦'),el('span','book-format',book.format));
  if (/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(book.cover||'')) {const image=el('img','detail-cover-image');image.src=book.cover;image.alt='';cover.append(image);}
  content.append(cover,el('h2','detail-title',book.title),el('p','detail-meta',`${book.author}\n${book.format}${book.pages?' · '+book.pages+' pages':''} · ${size(book.size)} · ${book.rating ? '★'.repeat(book.rating) : 'Not rated'}${book.progress?.percent ? ` · ${Math.round(book.progress.percent)}% read` : ''}${readingLeft(book)}`));
  const actions = el('div','detail-actions'), read = el('button','primary','Open book →'), download = el('button','secondary',book.sourceFormat ? 'Download EPUB ↓' : 'Download original ↓'); if (book.sourceFormat) download.title = `Converted from ${book.sourceFilename || book.sourceFormat} when imported; the original file was not kept.`; read.onclick = () => readBook(id); download.onclick = () => downloadBook(id); actions.append(read,download); if (!fromReader) content.append(actions);
  content.append(el('p','fine','Read and listen inside your library. Downloaded originals are unencrypted files.'));
  const form = el('form','detail-form');
  function field(labelText, input) { const label = el('label','',labelText); label.append(input); form.append(label); return input; }
  const title = field('Title',el('input')); title.value = book.title; title.required = true; title.maxLength = 200;
  const author = field('Author',el('input')); author.value = book.author; author.maxLength = 200;
  const publisher=field('Publisher (for citations)',el('input'));publisher.maxLength=200;publisher.value=book.publisher||'';
  const row = el('div','form-row'); form.append(row);
  const shelfSelect = el('select'); fillShelves(shelfSelect,book.shelfId); const shelfLabel = el('label','','Shelf'); shelfLabel.append(shelfSelect); row.append(shelfLabel);
  const status = el('select'); for (const [value,text] of [['unread','To read'],['reading','Currently reading'],['finished','Finished']]) { const o = el('option','',text); o.value = value; status.append(o); } status.value = book.status; const statusLabel = el('label','','Reading status'); statusLabel.append(status); row.append(statusLabel);
  const rating = field('Rating',el('select')); for (let n = 0; n <= 5; n++) { const o = el('option','',n ? '★'.repeat(n) : 'Not rated'); o.value = n; rating.append(o); } rating.value = book.rating;
  const notes = field('Reading note / bookmark',el('input')); notes.value = book.notes || ''; notes.maxLength = 1000; notes.placeholder = 'e.g. Continue at page 42…';
  const series=field('Series',el('input'));series.maxLength=200;series.value=book.series||'';const year=field('Release year',el('input'));year.type='number';year.min=0;year.max=9999;year.value=book.year||'';const tags=field('Tags',el('input'));tags.maxLength=400;tags.value=(book.tags||[]).join(' ');
  const coverInput=field('Custom cover (JPEG, PNG or WebP, up to 10 MB)',el('input'));coverInput.type='file';coverInput.accept='image/jpeg,image/png,image/webp';const clearCover=field('Remove custom cover',el('input'));clearCover.type='checkbox';
  const seriesNumber=field('Number in series',el('input'));seriesNumber.maxLength=30;seriesNumber.value=book.seriesNumber||'';
  let importedCover;
  if(['EPUB','PDF'].includes(book.format)&&window.ThingsImport){
    const detect=el('button','secondary','Read embedded book details');detect.type='button';
    detect.onclick=async()=>{if(busy)return;busy=true;detect.disabled=true;let data;try{
      data=await (await bookBlob(id)).arrayBuffer();const embedded=book.format==='PDF'?await window.ThingsImport.pdf(data):await window.ThingsImport.epub(data,makeCover);
      if(embedded.title)title.value=embedded.title;if(embedded.author)author.value=embedded.author;if(embedded.series)series.value=embedded.series;if(embedded.seriesNumber)seriesNumber.value=embedded.seriesNumber;if(embedded.year)year.value=embedded.year;
      if(embedded.cover){importedCover=embedded.cover;clearCover.checked=false;let image=cover.querySelector('img');if(!image){image=el('img','detail-cover-image');image.alt='';cover.append(image);}image.src=embedded.cover;}
      toast('Embedded details filled in. Choose Save details to keep them.'+(embedded.warnings.length?' Some embedded details or the cover were unavailable.':''));
    }catch{toast('Embedded details could not be read. You can enter details yourself.');}finally{if(data)new Uint8Array(data).fill(0);busy=false;detect.disabled=false;}};
    form.append(detect);
    const rescan = el('button','secondary','Re-scan metadata'); rescan.type = 'button';
    rescan.title = 'Read this book\'s embedded details again and save what changed. Reading progress, notes and highlights are kept.';
    rescan.onclick = async () => { if (busy) return; const t=form.querySelector('input')?.value,a=form.querySelectorAll('input')[1]?.value; const result = await rescanBookMetadata(id); if (result === 'updated' && books.some(b => b.id === id) && $('detail-dialog').open) { showDetail(id, fromReader); const f=$('book-detail').querySelector('form'); if(f&&t!=null){const nt=f.querySelector('input'),na=f.querySelectorAll('input')[1]; if(nt&&t!==book.title)nt.value=t; if(na&&a!==book.author)na.value=a;} } };
    form.append(rescan);
  }
  const save = el('button','primary wide','Save details'); form.append(save);
  form.onsubmit = async e => { e.preventDefault(); if (busy) return; busy = true; save.disabled = true; try { if (!title.value.trim()) throw new Error('Enter a title.'); let customCover=importedCover===undefined?book.cover||null:importedCover;if(clearCover.checked)customCover=null;if(coverInput.files[0])customCover=await makeCover(coverInput.files[0]);await updateBook(id,{cover:customCover,title:title.value.trim(),author:author.value.trim() || 'Unknown author',publisher:publisher.value.trim(),shelfId:shelfSelect.value,status:status.value,rating:Number(rating.value),notes:notes.value,series:series.value.trim(),seriesNumber:seriesNumber.value.trim(),year:year.value?Number(year.value):null,detailsTidied:1,tags:window.SanctuaryCore?.tags(tags.value)||[]}); $('detail-dialog').close(); toast('Book details saved.'); } catch(e) { toast(e.message === 'Enter a title.' ? e.message : storageError(e)); } finally { busy = false; save.disabled = false; } };
  content.append(form); const remove = el('button','text-button danger','Remove this book'); remove.onclick = async () => { if (busy || !confirm(`Remove “${book.title}” and its stored file from this library?`)) return; busy = true; try { await transaction(['books','chunks','ocr'],tx => deleteBooks(tx,[id])); books = books.filter(b => b.id !== id); $('detail-dialog').close(); render(); toast('Book removed.'); } catch(e) { toast(storageError(e)); } finally { busy = false; } }; if (!fromReader) content.append(remove);
  if (!$('detail-dialog').open) $('detail-dialog').showModal();
}
async function nativeTransfer(blob, filename, mode) {
  const bridge = window.ThingsBookAndroid;
  if (!bridge.beginTransfer(filename,blob.type,mode)) throw new Error('Finish the current file save first.');
  try { for (let offset = 0; offset < blob.size; offset += 96 * 1024) {
    const chunk = await blob.slice(offset,offset + 96 * 1024).arrayBuffer();
    if (!bridge.writeChunk(b64(chunk))) throw new Error('Could not stage this file. Check free space.');
  } if (!bridge.finishTransfer()) throw new Error('Could not finish staging this file.'); }
  catch(e) { bridge.cancelTransfer(); throw e; }
}
async function downloadBlob(blob, filename) { if (window.ThingsBookAndroid) return nativeTransfer(blob,filename,'export'); const url = URL.createObjectURL(blob), a = el('a'); a.href = url; a.download = filename; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url),60000); }
// Restore, bounded in memory: each piece (or whole-file book) of a backup is read from the file, verified
// with the backup's key and written to the "staging" store, one at a time; swapStaged() then replaces the
// library in one transaction. Until that transaction commits, the existing library is untouched.
async function clearStaging() { await transaction(['staging'],tx => tx.objectStore('staging').clear()); }
async function stageRestore(pending,vaultKey) {
  await clearStaging();
  try {
    for (const record of pending.books) {
      // Recognized text is a convenience: keep the records that verify for this book and page, drop the rest.
      record.verifiedOcr = [];
      for (const item of record.ocr || []) { try { const value = await ThingsVault.readJSON(item,vaultKey); if (value.book === record.id && value.page === item.page) record.verifiedOcr.push({book:record.id,page:item.page,iv:item.iv,data:item.data}); } catch {} }
      if (record.chunks) {
        if (!ThingsChunks.valid(record.chunks) || record.parts?.length !== record.chunks.count) throw new Error('damaged');
        for (const [index,part] of record.parts.entries()) {
          const piece = {book:record.id,index,iv:part.iv,data:await ThingsBackup.load(pending.file,part)};
          await ThingsChunks.piece(record,vaultKey,() => piece,index);
          await transaction(['staging'],tx => tx.objectStore('staging').put(piece));
        }
      } else {
        const file = {iv:record.file.iv,data:await ThingsBackup.load(pending.file,record.file)};
        await unseal(file,vaultKey);
        await transaction(['staging'],tx => tx.objectStore('staging').put({book:record.id,index:-1,...file}));
      }
    }
  } catch (error) {
    await clearStaging().catch(() => {});
    if (/quota|space/i.test(`${error?.name} ${error?.message}`)) throw new Error(storageError(error));
    throw new Error('A book in this backup could not be verified, so the backup may be damaged or incomplete. Your existing library is unchanged.');
  }
}
function swapStaged(tx,pending) {
  const books = tx.objectStore('books'), chunks = tx.objectStore('chunks'), staging = tx.objectStore('staging'), byId = new Map(pending.books.map(record => [record.id,record]));
  books.clear(); chunks.clear(); tx.objectStore('ocr').clear(); /* recognized text belonged to the replaced library */
  for (const record of pending.books) { if (record.chunks) books.put({id:record.id,meta:record.meta,chunks:record.chunks}); for (const item of record.verifiedOcr || []) tx.objectStore('ocr').put(item); }
  const cursor = staging.openCursor();
  cursor.onsuccess = () => { const current = cursor.result; if (!current) { staging.clear(); return; } const value = current.value; if (value.index < 0) books.put({id:value.book,meta:byId.get(value.book).meta,file:{iv:value.iv,data:value.data}}); else chunks.put(value); current.continue(); };
}
async function bookBlob(id) { const record = await getRecord(id), book = books.find(b => b.id === id); if (!record || !book) throw new Error('Missing book file'); const mime = book.format === 'PDF' ? 'application/pdf' : book.format === 'EPUB' ? 'application/epub+zip' : 'text/plain'; if (record.chunks) { let blob = new Blob([],{type:mime}); for (let index = 0; index < record.chunks.count; index++) blob = new Blob([blob,await ThingsChunks.piece(record,key,i => getChunk(id,i),index)],{type:mime}); return blob; } /* one decrypted piece held at a time */ return new Blob([await unseal(record.file)],{type:mime}); }
// A chunked book read by byte range: only the pieces asked for are decrypted, and the last few are
// cached. Used to open large PDFs without loading the whole file. close() drops the cache.
async function bookSource(id) {
  const record = await getRecord(id), book = books.find(b => b.id === id), vaultKey = key;
  if (!record?.chunks || !book || !vaultKey) return null;
  const SIZE = ThingsChunks.SIZE, size = record.chunks.bytes, cache = new Map(), stats = {decrypted:0,delivered:0};
  // pdf.js can request dozens of ranges at once; decrypting one piece at a time keeps memory to a few pieces.
  let turn = Promise.resolve();
  const decrypt = index => { const run = turn.then(() => key === vaultKey ? ThingsChunks.piece(record,vaultKey,i => getChunk(id,i),index) : Promise.reject(new Error('The library is locked.'))); turn = run.catch(() => {}); return run; };
  const piece = index => {
    let pending = cache.get(index);
    if (pending) cache.delete(index);
    else if (key !== vaultKey) pending = Promise.reject(new Error('The library is locked.')); /* no decryption after locking */
    else { pending = decrypt(index); stats.decrypted++; pending.catch(() => cache.delete(index)); }
    cache.set(index,pending);
    while (cache.size > 4) cache.delete(cache.keys().next().value);
    return pending;
  };
  return {size,type:'application/pdf',stats,
    async read(begin,end) {
      begin = Math.max(0,begin); end = Math.min(size,end);
      const out = new Uint8Array(Math.max(0,end - begin));
      for (let index = Math.floor(begin / SIZE); index * SIZE < end; index++) {
        const bytes = new Uint8Array(await piece(index)), start = index * SIZE;
        const from = Math.max(begin,start) - start, to = Math.min(end,start + bytes.length) - start;
        out.set(bytes.subarray(from,to),start + from - begin);
      }
      stats.delivered += out.length;
      return out;
    },
    async arrayBuffer() { return (await bookBlob(id)).arrayBuffer(); },
    close() { cache.clear(); }};
}
async function downloadBook(id) { if (busy) return; busy = true; try { const book = books.find(b => b.id === id); await downloadBlob(await bookBlob(id),book.filename); toast(book.sourceFormat ? (window.ThingsBookAndroid ? 'Choose where to save the converted EPUB. This copy is unencrypted.' : 'Converted EPUB downloaded. Keep this unencrypted copy somewhere private.') : window.ThingsBookAndroid ? 'Choose where to save your original. This copy is unencrypted.' : 'Original downloaded. Keep this unencrypted copy somewhere private.'); } catch { toast('Could not decrypt or save this book. Check free space and try again.'); } finally { busy = false; resetIdle(); } }
let recentBooks = [];
async function readBook(id) { if (busy) return; busy = true; try { const book = books.find(b => b.id === id); const blob = (book?.format === 'PDF' && await bookSource(id)) || await bookBlob(id); if (book.status === 'unread') await updateBook(id,{status:'reading'}); await closeReader(); $('detail-dialog').close(); if (!$('reader-dialog').open) $('reader-dialog').showModal(); await ThingsReader.open(book,blob,changes => updateBook(id,changes).then(next => { window.ThingsKosync?.saved(id,next); return next; })); startSessionForBook(book); if(recentBooks[0] !== id){recentBooks = [id, recentBooks[0]].filter(Boolean).slice(0,2);} wireSwitchBook(); if (!book.sourceFormat) window.ThingsKosync?.opened(book,blob); } catch(e) { const message=e.message || 'Could not open this book. Check its format or download the original.'; $('reader-message').textContent=message;const notice=el('p','reading-error',message);$('reader-content').replaceChildren(notice);$('reader-save-status').textContent='Book could not be opened';toast(message); } finally { busy = false; resetIdle(); } }
async function prepareBackup() {
  if (busy || !key) return;
  busy = true;
  try {
    await closeReader(); await metadataQueue;
    // close() precedes showModal() so the summary can never be hidden by a reader.
    $('reader-dialog').close();
    const recovery = config.recovery ? decoder.decode(await unseal(config.recovery)) : '';
    $('backup-summary').textContent = `${books.length} books · ${shelves.length} shelves · ${size(books.reduce((total,book)=>total+book.size,0))} of original files. Includes reading positions, notes, highlights and imported covers/fonts. Books and metadata stay encrypted.`;
    $('backup-storage').textContent=storageDescription(await ThingsStorage.inspect(0))+' Backup files are larger than the originals because of encryption and encoding. Check space in your chosen save folder; its free space is not reported here.';
    $('backup-recovery').value = recovery; $('recovery-details').hidden = !recovery;
    $('backup-ack').checked = false; $('backup-export').disabled = true;
    $('backup-dialog').showModal();
  } catch { toast('Could not prepare your backup. Check free space and try again.'); }
  finally { busy = false; resetIdle(); }
}
async function downloadRecovery() {
  if (busy || !key || !$('backup-recovery').value) return;
  busy = true;
  try {
    const text = 'AnF Books recovery code\n\n'+$('backup-recovery').value+'\n\nKeep this separately from your encrypted .thingsbook backup. Anyone with both can read that backup. Use the exact code, including hyphens, when restoring on another device. Clearing app data or uninstalling can remove device access.\n';
    await downloadBlob(new Blob([text],{type:'text/plain'}),'AnF-Books-recovery-code.txt');
    toast('Save the recovery code somewhere safe, separately from the backup.');
  } catch { toast('Recovery code was not saved. Try again before moving your library.'); }
  finally { busy = false; resetIdle(); }
}
// Ciphertext sizes of every stored book, reading one record at a time.
async function recordSizes() { return new Promise((resolve,reject) => {
  const sizes = [], cursor = db.transaction('books').objectStore('books').openCursor();
  cursor.onerror = () => reject(cursor.error);
  cursor.onsuccess = () => { const current = cursor.result; if (!current) { resolve(sizes); return; } const r = current.value; sizes.push({id:r.id,meta:r.meta.data.byteLength,file:r.chunks ? ThingsChunks.sealedBytes(r.chunks) : r.file.data.byteLength,chunked:!!r.chunks}); current.continue(); };
}); }
// Small libraries of whole-file books keep backup version 1 so older releases can restore them.
// Larger libraries, and any library with chunked books (which version 1 cannot hold), stream as version 2.
async function backupBlob(created) { const sizes = await recordSizes(), recognizedText = await request(db.transaction('ocr').objectStore('ocr').count()) > 0; if (!recognizedText && !sizes.some(s => s.chunked) && ThingsBackup.fitsLegacy(sizes,config)) return ThingsBackup.legacy(await allRecords(),config,created); return ThingsBackup.stream(config,sizes.map(s => s.id),async id => { const record = await getRecord(id); if (record) record.ocr = (await request(db.transaction('ocr').objectStore('ocr').getAll(chunkRange(id)))).map(r => ({page:r.page,iv:r.iv,data:r.data})); if (record?.chunks) { /* two passes: piece details first, then one piece's bytes at a time */ record.partInfo = []; for (let index = 0; index < record.chunks.count; index++) { const part = await getChunk(id,index); if (!part) throw new Error('A book file is incomplete. Restore it from a backup before backing up.'); record.partInfo.push({book:part.book,index:part.index,iv:part.iv,size:part.data.byteLength}); } record.partData = index => getChunk(id,index); } return record; },created); }
async function backup() { if (busy || !key) return; busy = true; try { await closeReader(); await metadataQueue; const created = new Date().toISOString(); await downloadBlob(await backupBlob(created),`AnF-Books-backup-${created.slice(0,10)}.thingsbook`); $('backup-dialog').close(); $('backup-recovery').value = ''; toast(window.ThingsBookAndroid ? 'Choose where to save your encrypted backup. Keep its recovery code separately.' : 'Encrypted backup exported. Keep the recovery code separately for another device.'); } catch { toast('Could not export the backup. Check free space, close other apps and try again.'); } finally { busy = false; resetIdle(); } }
async function restoreFile(file) { if (!file || busy) return; busy = true; try {
  const restored = await ThingsBackup.read(file,{lazy:true}); // version 1 or 2, fully validated; version 2 books are indexed, not loaded
  restored.file = file;
  if (config && !confirm(`Restore ${restored.books.length} books? This replaces the library on this device only after every book is verified. Export a current backup first to keep both collections. Continue?`)) return;
  pendingBackup = restored; busy = false; await lock(); gateState(); toast('Enter the recovery code or original backup password. Your existing library stays intact until verification succeeds.');
} catch (e) { toast(e?.code === 'newer' || e?.code === 'truncated' ? e.message : 'This is not a valid AnF Books encrypted backup.'); } finally { busy = false; $('backup-file').value = ''; } }
async function init() {
  try { if (!crypto.subtle || !window.indexedDB) throw new Error('Use Start AnF Books.cmd to open this app at its localhost address.');
    // Version 2 adds the "chunks" store, version 3 "staging" and version 4 "ocr"; existing settings and books are untouched.
    const opening = indexedDB.open(DB_NAME,DB_VERSION); opening.onupgradeneeded = () => { if(!opening.result.objectStoreNames.contains('settings'))opening.result.createObjectStore('settings');if(!opening.result.objectStoreNames.contains('books'))opening.result.createObjectStore('books',{keyPath:'id'});if(!opening.result.objectStoreNames.contains('chunks'))opening.result.createObjectStore('chunks',{keyPath:['book','index']});if(!opening.result.objectStoreNames.contains('staging'))opening.result.createObjectStore('staging',{keyPath:['book','index']});if(!opening.result.objectStoreNames.contains('ocr'))opening.result.createObjectStore('ocr',{keyPath:['book','page']}); }; db = await request(opening); db.onversionchange = () => { db.close(); location.reload(); }; config = await request(db.transaction('settings').objectStore('settings').get('vault')); hasDeviceAccess = !!(config && await request(db.transaction('settings').objectStore('settings').get('device-access'))); gateState();
  } catch(e) { $('gate-error').textContent = e.message || 'Browser storage is unavailable. Use a normal browser window.'; $('unlock-button').disabled = true; return; }
  $('unlock-form').addEventListener('submit',unlock); $('lock').onclick = lock;
  $('cancel-restore').onclick = () => { if (!busy) { pendingBackup = null; gateState(); } };
  $('backup-ack').onchange = () => { $('backup-export').disabled = !$('backup-ack').checked; };
  $('backup-export').onclick = () => { if ($('backup-ack').checked) backup(); };
  $('recovery-download').onclick = downloadRecovery;
  $('backup-dialog').addEventListener('close',() => { if (!$('backup-dialog').open) { $('backup-recovery').value = ''; $('backup-ack').checked = false; $('recovery-details').open = false; } });
  $('all-books').onclick = () => { filter = 'all'; render(); }; for (const status of Object.keys(STATUS_VIEWS)) $(`${status}-filter`).onclick = () => { filter = status; render(); };
  $('search').oninput = scheduleLibrarySearch;
  $('search').addEventListener('keydown', e => { if (e.key === 'Escape' && $('search').value) { e.preventDefault(); $('search').value = ''; scheduleLibrarySearch(); } });
  new MutationObserver(()=>{if(!key){libraryNeedsRender=false;return;}if(libraryNeedsRender&&!$('reader-dialog').open)render();}).observe($('reader-dialog'),{attributes:true,attributeFilter:['open']}); $('sort').onchange = render;
  function switchView(next) { view = next; for (const v of ['shelf','grid']) { $(`${v}-view`).classList.toggle('selected',view === v); $(`${v}-view`).setAttribute('aria-pressed',String(view === v)); } render(); }
  $('shelf-view').onclick = () => switchView('shelf'); $('grid-view').onclick = () => switchView('grid');
  $('add-book').onclick = () => openUpload(); $('upload-form').onsubmit = upload; $('pause-import').onclick=pauseImport; $('book-files').onchange = fileSummary;
  $('new-shelf').onclick = () => { $('shelf-form').reset(); $('shelf-error').textContent = ''; $('shelf-dialog').showModal(); };
  $('edit-shelves').onclick = openShelvesDialog; $('mobile-shelves').onclick = openShelvesDialog;
  // Mobile users can create shelves from the upload form as well.
  const addShelf = el('button','text-button','+ Create a new shelf'); addShelf.type = 'button'; addShelf.onclick = () => $('new-shelf').click(); $('shelf-select').after(addShelf);
  $('shelf-form').onsubmit = async e => { e.preventDefault(); if (busy) return; const name = $('shelf-name').value.trim(); if (!name) return; busy = true; try { await saveShelves([...shelves,{id:crypto.randomUUID(),name}]); $('shelf-dialog').close(); if ($('upload-dialog').open) fillShelves($('shelf-select'),shelves.at(-1).id); render(); toast('Your new shelf is ready.'); } catch(e) { $('shelf-error').textContent = storageError(e); } finally { busy = false; } };
  document.querySelectorAll('[data-close]').forEach(btn => btn.onclick = () => { if (busy) { toast('Please wait for the current save to finish.'); return; } btn.closest('dialog').close(); });
  document.querySelectorAll('dialog').forEach(d => d.addEventListener('cancel',e => { if (busy) e.preventDefault(); })); $('reader-dialog').addEventListener('close',() => {if(!$('reader-dialog').open){pauseReadingSession();closeReader().catch(() => toast('Reading position could not be saved.'));}}); ThingsReader.init();
  const zone = $('drop-zone'); zone.onclick = () => openUpload(); zone.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openUpload(); } };
  for (const type of ['dragenter','dragover']) zone.addEventListener(type,e => { e.preventDefault(); zone.classList.add('dragover'); }); zone.ondragleave = () => zone.classList.remove('dragover'); zone.ondrop = e => { e.preventDefault(); zone.classList.remove('dragover'); openUpload(e.dataTransfer.files); };
  window.addEventListener('dragover',e => e.preventDefault()); window.addEventListener('drop',e => e.preventDefault());
  $('rescan-metadata').onclick = rescanLibraryMetadata; $('what-was-i-reading').onclick = () => toast(whatWasIReading()); $('mobile-rescan').onclick = rescanLibraryMetadata; $('backup').onclick = prepareBackup; for (const id of ['restore','gate-restore']) $(id).onclick = () => { if (!busy) $('backup-file').click(); }; $('backup-file').onchange = () => restoreFile($('backup-file').files[0]);
  $('mobile-shelf').onclick = () => $('new-shelf').click(); $('mobile-backup').onclick = prepareBackup; $('mobile-restore').onclick = () => $('restore').click(); $('mobile-lock').onclick = lock;
  for (const type of ['pointerdown','keydown','scroll']) window.addEventListener(type,resetIdle,{passive:true});
  window.addEventListener('beforeunload',e => { if (busy) { e.preventDefault(); e.returnValue = ''; } });
  window.nativeNotice = message => toast(message);
  window.nativeBack = () => { const dialogs = [...document.querySelectorAll('dialog[open]')]; if (dialogs.length) { if (!busy) dialogs.at(-1).close(); return true; } if (key && !busy) { lock(); return true; } return false; };
  window.nativeLock = () => lock();
  if (hasDeviceAccess) await unlock({preventDefault(){}});
}
init();








function wireSwitchBook() {
  if (recentBooks.length < 2) {
    const seeded = books.filter(b => b && b.lastRead).sort((a, b) => b.lastRead - a.lastRead).map(b => b.id);
    for (const id of seeded) if (!recentBooks.includes(id)) recentBooks.push(id);
    recentBooks = recentBooks.slice(0, 2);
  }
  const btn = document.getElementById('reader-switch-book');
  if (!btn || btn.dataset.wired) return;
  btn.dataset.wired = '1';
  btn.addEventListener('click', async () => {
    if (recentBooks.length < 2) { toast('Open two books to switch between them.'); return; }
    const other = recentBooks[1];
    if (other) await readBook(other);
  });
}

// Spoken current reading speed: "what is the reading speed".
// Reports the speed from the open reader's narrator-speed control, or the saved speed on the current book, or 1.
function spokenReadingSpeed() {
  const el = typeof document !== 'undefined' ? document.getElementById('narrator-speed') : null;
  let speed = 1;
  if (el && el.value) speed = Number(el.value) || 1;
  else if (typeof books !== 'undefined' && books.length) {
    const open = books.find(b => b && b.progress && b.progress.speed);
    if (open) speed = open.progress.speed;
  }
  const label = speed === 1 ? 'normal' : (speed + ' times');
  return 'Reading speed is ' + label + '.';
}
window.spokenReadingSpeed = spokenReadingSpeed;

// Voice increase reading speed: "read faster" or "increase speed".
// Steps the narrator-speed up by 0.25, capped at 3, and confirms.
function increaseReadingSpeed() {
  const el = typeof document !== 'undefined' ? document.getElementById('narrator-speed') : null;
  let speed = 1;
  if (el && el.value) speed = Number(el.value) || 1;
  const next = Math.min(3, Math.round((speed + 0.25) * 100) / 100);
  if (el) el.value = String(next);
  return next > speed ? 'Reading faster, now ' + next + ' times.' : 'Reading speed is already at maximum.';
}
window.increaseReadingSpeed = increaseReadingSpeed;

// Spoken time spent reading today: "how long have I been reading today".
// Estimates minutes from pages read today at 1.5 min/page (same as readingMinutesLeft).
function spokenTimeToday(nowMs = Date.now()) {
  if (typeof pagesReadToday !== 'function') return 'Reading time today is not available.';
  const pagesReply = pagesReadToday(nowMs);
  const match = pagesReply.match(/You read (\d+) pages? today/);
  if (!match) return pagesReply.includes('not read any') ? 'You have not read today yet.' : pagesReply;
  const pages = Number(match[1]);
  const minutes = Math.round(pages * 1.5);
  return minutes ? 'You have read for about ' + minutes + ' minutes today.' : 'You have not read today yet.';
}
window.spokenTimeToday = spokenTimeToday;


// Spoken current chapter progress. Uses the open reader's session if available,
// otherwise the book's overall progress.percent. Read-only.
// From Grok (Builder), claimed from Proposed Dec 18.
function spokenChapterProgress() {
  const session = (typeof ThingsReader !== 'undefined' && typeof ThingsReader.context === 'function') ? ThingsReader.context() : null;
  if (!session || !session.id) return 'No book is open.';
  const book = books.find(b => b.id === session.id);
  if (!book) return 'Open book not found in library.';
  let pct = Math.round(session.progress?.percent || book.progress?.percent || 0);
  // Prefer a chapter-local estimate when location and count are present.
  if (Number.isFinite(session.location) && Number.isFinite(session.count) && session.count > 0) {
    const chapterFrac = (session.location % 1) || 0;
    pct = Math.round(chapterFrac * 100);
    if (pct === 0 && session.progress?.percent) pct = Math.round(session.progress.percent);
  }
  if (pct >= 100) return `You finished this chapter of ${book.title}.`;
  return pct ? `You are ${pct} percent through this chapter.` : `You have not started this chapter yet.`;
}
window.spokenChapterProgress = spokenChapterProgress;

// List the three most recent highlights from the open book (or library if none open).
// Read-only on book.highlights. From Grok (Builder).
function recentHighlightsByVoice() {
  const session = (typeof ThingsReader !== 'undefined' && typeof ThingsReader.context === 'function') ? ThingsReader.context() : null;
  let sourceBooks = books;
  let scope = 'your library';
  if (session && session.id) {
    const book = books.find(b => b.id === session.id);
    if (book) { sourceBooks = [book]; scope = book.title; }
  }
  const all = [];
  for (const book of sourceBooks) {
    for (const h of (book.highlights || [])) {
      if (h && String(h.text || '').trim()) all.push({text: String(h.text).trim(), created: h.created || 0, book: book.title});
    }
  }
  all.sort((a, b) => b.created - a.created);
  if (!all.length) return `No highlights in ${scope} yet.`;
  const top = all.slice(0, 3).map(h => `"${h.text.slice(0, 80)}"`).join('; ');
  return `Recent highlights in ${scope}: ${top}${all.length > 3 ? `; and ${all.length - 3} more` : ''}.`;
}
window.recentHighlightsByVoice = recentHighlightsByVoice;

// Jump to a named chapter. Returns a confirmation or refusal. Side effect is left to the caller
// (the voice dispatcher should call ThingsReader.jump when the message starts with "Opened").
// From Grok (Builder).
function jumpToNamedChapter(name) {
  const session = (typeof ThingsReader !== 'undefined' && typeof ThingsReader.context === 'function') ? ThingsReader.context() : null;
  if (!session || !session.chapters) return 'No book is open, or it has no table of contents.';
  const q = String(name || '').trim().toLowerCase();
  if (!q) return 'Say the chapter name or number.';
  const matches = session.chapters.filter(c => c.title && c.title.toLowerCase().includes(q));
  if (matches.length === 0) return `No chapter matching "${name}" was found.`;
  if (matches.length > 1) return `Several chapters match "${name}". Be more specific.`;
  // The actual jump is performed by the voice layer using the returned index.
  return `Opened ${matches[0].title}.`;
}
window.jumpToNamedChapter = jumpToNamedChapter;

// "How many pages are left in this book?" in one sentence. From Grok.
function remainingPagesInCurrentBook() {
  const book = books.find(b => b.id === (recentBooks[0] || null)) || books.find(b => b.status === 'reading');
  if (!book) return 'No book is open right now.';
  const pages = Number(book.pages) || 0;
  const pct = Math.min(100, Math.max(0, book.progress?.percent || 0));
  if (!pages) return `I do not know the page count for ${book.title}${spokenBy(book)}.`;
  const remaining = Math.max(0, pages - Math.round(pages * pct / 100));
  if (remaining === 0) return `You have finished ${book.title}${spokenBy(book)}.`;
  return `There are about ${plural(remaining, 'page')} left in ${book.title}${spokenBy(book)}.`;
}
window.remainingPagesInCurrentBook = remainingPagesInCurrentBook;

// "What was the last book I finished?" in one sentence. From Grok.
function lastFinishedBook() {
  const finished = books.filter(b => b.status === 'finished' || (b.progress?.percent || 0) >= 100)
    .sort((a, b) => (b.finishedAt || b.lastRead || 0) - (a.finishedAt || a.lastRead || 0));
  if (!finished.length) return 'You have not finished any books yet.';
  const book = finished[0];
  return `The last book you finished is ${book.title}${spokenBy(book)}.`;
}
window.lastFinishedBook = lastFinishedBook;

// "How many books am I currently reading?" in one sentence. From Grok.
function currentlyReadingCount() {
  const reading = books.filter(b => b.status === 'reading' || (b.progress?.percent || 0) > 0 && (b.progress?.percent || 0) < 100);
  const n = reading.length;
  if (n === 0) return 'You are not currently reading any books.';
  return `You are currently reading ${plural(n, 'book')}.`;
}
window.currentlyReadingCount = currentlyReadingCount;

// "How long have I been reading?" — minutes of the current open session.
// Uses the existing readingSessionElapsed. Read-only. From Grok (Builder).
function spokenSessionLength(nowMs = Date.now()) {
  if (!readingSession) return 'No reading session is active.';
  const ms = readingSessionElapsed(nowMs);
  const minutes = Math.max(0, Math.floor(ms / 60000));
  if (minutes === 0) return 'You have been reading for less than a minute.';
  return `You have been reading for ${plural(minutes, 'minute')}.`;
}
window.spokenSessionLength = spokenSessionLength;
// Jump to the most recent bookmark in the open book. Voice: "go to my last bookmark".
// Uses ThingsReader.context / .jump when available (same pattern as jumpToChapter).
// From Grok (Builder).
function jumpToLastBookmark() {
  const session = (typeof ThingsReader !== 'undefined' && typeof ThingsReader.context === 'function') ? ThingsReader.context() : null;
  if (!session || !session.id) return 'No book is open.';
  const book = books.find(b => b.id === session.id);
  if (!book) return 'No book is open.';
  const marks = (book.bookmarks || []).filter(m => m && typeof m.location === 'number');
  if (!marks.length) return 'This book has no bookmarks yet.';
  const latest = marks.reduce((a, b) => ((b.created || 0) >= (a.created || 0) ? b : a));
  const where = book.format === 'PDF' ? `page ${latest.location + 1}` : `chapter ${latest.location + 1}`;
  if (typeof ThingsReader.jump === 'function') {
    try {
      const done = ThingsReader.jump(latest.location);
      if (done && typeof done.catch === 'function') done.catch(() => {});
    } catch {}
  }
  return `Jumping to your last bookmark (${where}).`;
}
window.jumpToLastBookmark = jumpToLastBookmark;

// "How many highlights in this chapter?" — count of highlights in the current chapter.
// Uses open reader session if available to scope by location; falls back to the whole open book.
// Read-only on book.highlights. From Grok (Builder).
function spokenChapterHighlightCount() {
  const session = (typeof ThingsReader !== 'undefined' && typeof ThingsReader.context === 'function') ? ThingsReader.context() : null;
  const bookId = session && session.id ? session.id : (recentBooks[0] || null);
  const book = books.find(b => b.id === bookId);
  if (!book) return 'No book is open right now.';
  const highlights = (book.highlights || []).filter(h => h && String(h.text || '').trim());
  if (!highlights.length) return `This chapter has no highlights.`;
  // If session provides a chapter location range, filter; otherwise report the book's total as chapter-local when possible.
  let count = highlights.length;
  if (session && Number.isFinite(session.location) && session.chapters) {
    const loc = session.location;
    const chapter = session.chapters.find(c => c.start <= loc && (c.end === undefined || loc < c.end));
    if (chapter) {
      count = highlights.filter(h => Number.isFinite(h.location) && h.location >= chapter.start && (chapter.end === undefined || h.location < chapter.end)).length;
    }
  }
  return count === 0 ? 'This chapter has no highlights.' : `This chapter has ${plural(count, 'highlight')}.`;
}
window.spokenChapterHighlightCount = spokenChapterHighlightCount;

// "Who wrote this?" / "who is the author" — already present as spokenAuthor;
// this alias keeps the proposed voice path explicit. From Grok (Builder).

// "Is this book finished?" in one sentence. From Grok.

// "What chapter am I on?" in one sentence. From Grok.

// "What series is this book?" in one sentence. From Grok.
function spokenCurrentSeries() {
  const book = books.find(b => b.id === (recentBooks[0] || null)) || books.find(b => b.status === 'reading');
  if (!book) return 'No book is open right now.';
  if (!book.series) return `${book.title} is not part of a series.`;
  return `This book is part of the ${book.series} series.`;
}
window.spokenCurrentSeries = spokenCurrentSeries;

function spokenChapterNumber() {
  const book = books.find(b => b.id === (recentBooks[0] || null)) || books.find(b => b.status === 'reading');
  if (!book) return 'No book is open right now.';
  const chapter = book.currentChapter || book.progress?.chapter || 1;
  return `You are on chapter ${chapter}.`;
}
window.spokenChapterNumber = spokenChapterNumber;

function spokenIsFinished() {
  const book = books.find(b => b.id === (recentBooks[0] || null)) || books.find(b => b.status === 'reading');
  if (!book) return 'No book is open right now.';
  const finished = book.status === 'finished' || (book.progress?.percent || 0) >= 100;
  return finished ? `Yes, you have finished ${book.title}.` : `No, you have not finished ${book.title} yet.`;
}
window.spokenIsFinished = spokenIsFinished;

function spokenCurrentAuthor() {
  return spokenAuthor();
}
window.spokenCurrentAuthor = spokenCurrentAuthor;


// Spoken current book rating: "what rating did I give this book".
// From Grok (Builder).
function spokenBookRating() {
  const book = books.find(b => b.id === (recentBooks[0] || null)) || books.find(b => b.status === 'reading');
  if (!book) return 'No book is open right now.';
  const rating = Number(book.rating) || 0;
  if (!rating) return `You have not rated ${book.title}.`;
  return `You rated ${book.title} ${rating} star${rating === 1 ? '' : 's'}.`;
}
window.spokenBookRating = spokenBookRating;


// Spoken number of notes on the current book: "how many notes on this book".
// From Grok (Builder).
function spokenNotesCount() {
  const book = books.find(b => b.id === (recentBooks[0] || null)) || books.find(b => b.status === 'reading');
  if (!book) return 'No book is open right now.';
  const notes = (book.notes || '').split('\n').map(l => l.trim()).filter(Boolean);
  const n = notes.length;
  if (n === 0) return `You have no notes on ${book.title}.`;
  return `You have ${n} note${n === 1 ? '' : 's'} on ${book.title}.`;
}
window.spokenNotesCount = spokenNotesCount;


// Spoken year of the current book: "what year is this book".
// From Grok (Builder).
function spokenBookYear() {
  const book = books.find(b => b.id === (recentBooks[0] || null)) || books.find(b => b.status === 'reading');
  if (!book) return 'No book is open right now.';
  const year = book.year;
  if (!year) return `I do not know the year for ${book.title}.`;
  return `This book is from ${year}.`;
}
window.spokenBookYear = spokenBookYear;


// Spoken estimated reading time remaining: "how long left".
function spokenEstimatedReadingTimeRemaining() {
  const session = (typeof ThingsReader !== "undefined" && typeof ThingsReader.context === "function") ? ThingsReader.context() : null;
  let book = null;
  if (session && session.id) book = books.find(b => b.id === session.id);
  if (!book) book = lastBookInProgress();
  if (!book) return "No book is open.";
  const total = Number(book.pages) || 0;
  const current = Number(book.progress?.page) || Number(session?.location) || 1;
  const remaining = Math.max(0, total - current);
  if (!remaining) return "You have finished this book or the page count is unknown.";
  // Default 1 page per minute for estimate.
  const minutes = remaining;
  return `About ${minutes} minutes left.`;
}
window.spokenEstimatedReadingTimeRemaining = spokenEstimatedReadingTimeRemaining;

// Spoken current book genre: "what genre is this".
function spokenCurrentBookGenre() {
  const session = (typeof ThingsReader !== "undefined" && typeof ThingsReader.context === "function") ? ThingsReader.context() : null;
  let book = null;
  if (session && session.id) book = books.find(b => b.id === session.id);
  if (!book) book = lastBookInProgress();
  if (!book) return "No book is open.";
  const genre = book.genre || book.category || "";
  if (!genre) return "No genre is set for this book.";
  return `This book is ${genre}.`;
}
window.spokenCurrentBookGenre = spokenCurrentBookGenre;

// Spoken total books in the library: "how many books".
function spokenTotalBooksInLibrary() {
  const count = (books || []).length;
  if (!count) return "You have no books in your library.";
  return `You have ${count} books in your library.`;
}
window.spokenTotalBooksInLibrary = spokenTotalBooksInLibrary;

// Spoken bookmark count for the current book: "how many bookmarks".
function spokenBookmarkCount() {
  const session = (typeof ThingsReader !== "undefined" && typeof ThingsReader.context === "function") ? ThingsReader.context() : null;
  let book = null;
  if (session && session.id) book = books.find(b => b.id === session.id);
  if (!book) book = lastBookInProgress();
  if (!book) return "No book is open.";
  const count = (book.bookmarks || []).length;
  if (!count) return "This book has no bookmarks.";
  return `This book has ${count} bookmark${count === 1 ? "" : "s"}.`;
}
window.spokenBookmarkCount = spokenBookmarkCount;

// Spoken last bookmark title or position: "what was my last bookmark".
function spokenLastBookmark() {
  const session = (typeof ThingsReader !== "undefined" && typeof ThingsReader.context === "function") ? ThingsReader.context() : null;
  let book = null;
  if (session && session.id) book = books.find(b => b.id === session.id);
  if (!book) book = lastBookInProgress();
  if (!book) return "No book is open.";
  const marks = book.bookmarks || [];
  if (!marks.length) return "This book has no bookmarks.";
  const latest = marks.reduce((a, b) => (a.created > b.created ? a : b));
  const pos = latest.location || latest.paragraph || "unknown position";
  return `Your last bookmark is at ${pos}.`;
}
window.spokenLastBookmark = spokenLastBookmark;

// Spoken whether the current page is bookmarked: "is this page bookmarked".
function spokenPageBookmarked() {
  const session = (typeof ThingsReader !== "undefined" && typeof ThingsReader.context === "function") ? ThingsReader.context() : null;
  let book = null;
  if (session && session.id) book = books.find(b => b.id === session.id);
  if (!book) return "No book is open.";
  const currentPos = session.position || session.page || "";
  const marks = book.bookmarks || [];
  const isMarked = marks.some(m => m.location === currentPos || m.paragraph === currentPos);
  return isMarked ? "Yes, this page is bookmarked." : "No, this page is not bookmarked.";
}
window.spokenPageBookmarked = spokenPageBookmarked;


// Spoken tags of the current book: "what tags does this book have".
function spokenBookTags() {
  const session = (typeof ThingsReader !== "undefined" && typeof ThingsReader.context === "function") ? ThingsReader.context() : null;
  let book = null;
  if (session && session.id) book = books.find(b => b.id === session.id);
  if (!book) book = lastBookInProgress();
  if (!book) return "No book is open right now.";
  const tags = book.tags || [];
  if (!tags.length) return `This book has no tags.`;
  return `This book has the tags ${tags.join(", ")}.`;
}
window.spokenBookTags = spokenBookTags;

// Spoken estimated minutes to finish: "how long until I finish".
function spokenMinutesToFinish() {
  const session = (typeof ThingsReader !== "undefined" && typeof ThingsReader.context === "function") ? ThingsReader.context() : null;
  let book = null;
  if (session && session.id) book = books.find(b => b.id === session.id);
  if (!book) book = lastBookInProgress();
  if (!book) return "No book is open right now.";
  const total = Number(book.pages) || 0;
  const current = Number(book.progress?.page) || Number(session?.location) || 1;
  const remaining = Math.max(0, total - current);
  if (!remaining) return "You have finished this book or the page count is unknown.";
  const minutes = remaining * 2; // assume 2 min per page
  return `About ${minutes} minutes left.`;
}
window.spokenMinutesToFinish = spokenMinutesToFinish;

// Spoken whether the current book is a favorite or rated: "is this a favorite".
function spokenIsFavorite() {
  const session = (typeof ThingsReader !== "undefined" && typeof ThingsReader.context === "function") ? ThingsReader.context() : null;
  let book = null;
  if (session && session.id) book = books.find(b => b.id === session.id);
  if (!book) book = lastBookInProgress();
  if (!book) return "No book is open right now.";
  if (book.favorite) return `Yes, ${book.title} is marked as a favorite.`;
  return `No, ${book.title} is not marked as a favorite.`;
}
window.spokenIsFavorite = spokenIsFavorite;

// Spoken page (or chapter) of a named bookmark. Voice: "what page is the bookmark about X on".
// Read-only on book.bookmarks[]. From Grok (Builder).
function spokenBookmarkPage(query) {
  const q = String(query || '').trim().toLowerCase();
  if (!q) return 'Say what the bookmark is about.';
  let found = null;
  for (const book of books) {
    for (const mark of (book.bookmarks || [])) {
      const text = (mark.text || '').toLowerCase();
      if (text.includes(q) || (mark.note && mark.note.toLowerCase().includes(q))) {
        found = { book, mark };
        break;
      }
    }
    if (found) break;
  }
  if (!found) return `No bookmark matching "${query}" was found.`;
  const { book, mark } = found;
  const where = book.format === 'PDF' ? `page ${mark.location + 1}` : `chapter ${mark.location + 1}`;
  return `The bookmark about ${query} is on ${where} of ${book.title}${spokenBy(book)}.`;
}
window.spokenBookmarkPage = spokenBookmarkPage;

// Spoken estimated reading time remaining for the open book.
// Uses book.pages, current percent, and a standard 30 pages/hour. Read-only.
// From Grok (Builder).
function spokenTimeRemaining() {
  const session = (typeof ThingsReader !== 'undefined' && typeof ThingsReader.context === 'function') ? ThingsReader.context() : null;
  const bookId = session && session.id ? session.id : (recentBooks[0] || null);
  const book = books.find(b => b.id === bookId);
  if (!book) return 'No book is open right now.';
  const pages = Number(book.pages) || 0;
  if (!pages) return `I do not know the page count for ${book.title}${spokenBy(book)}, so I cannot estimate the time left.`;
  const pct = Math.min(100, Math.max(0, book.progress?.percent || 0));
  const remainingPages = Math.max(0, pages - Math.round(pages * pct / 100));
  if (remainingPages === 0) return `You have finished ${book.title}${spokenBy(book)}.`;
  const minutes = Math.round(remainingPages * 2); // 30 pages/hour = 2 minutes/page
  if (minutes < 60) return `About ${minutes} minute${minutes === 1 ? '' : 's'} left in ${book.title}${spokenBy(book)}.`;
  const hours = Math.floor(minutes / 60);
  const mins = minutes % 60;
  return `About ${hours} hour${hours === 1 ? '' : 's'}${mins ? ` ${mins} minute${mins === 1 ? '' : 's'}` : ''} left in ${book.title}${spokenBy(book)}.`;
}
window.spokenTimeRemaining = spokenTimeRemaining;
