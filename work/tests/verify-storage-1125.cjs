const fs = require('node:fs');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const {webcrypto} = require('node:crypto');
const path = require('node:path');
const nodes = new Map();
function node(id) { if (!nodes.has(id)) nodes.set(id,{value:'',textContent:'',hidden:false,disabled:false,required:false,files:[],classList:{add(){},remove(){},toggle(){}},replaceChildren(){},focus(){},reset(){},close(){this.open=false;},showModal(){this.open=true;}}); return nodes.get(id); }
const memory = {settings:new Map(), books:new Map(), chunks:new Map(), staging:new Map(), ocr:new Map(), audiobooks:new Map(), audiochunks:new Map()};
// Minimal IndexedDB stand-in. "chunks" and "staging" use the compound key [book, index]; a key range covers
// one book. Like IndexedDB, a readwrite transaction completes only after its pending requests have finished.
const compound = name => name === 'chunks' || name === 'staging' || name === 'ocr' || name === 'audiochunks';
const storeKey = (name, key) => compound(name) ? JSON.stringify(key) : key;
const inRange = (name, key, range) => compound(name) && JSON.parse(key)[0] === range.lower[0];
const fakeDb = {transaction(stores,mode) { let pending = 0;
  const request = produce => { const req = {}; pending++; queueMicrotask(() => { req.result = produce(); req.onsuccess?.(); pending--; }); return req; };
  const tx = {objectStore(name) { const map = memory[name]; return {
  get(key){ return request(() => map.get(storeKey(name,key))); },
  openCursor(){ const req = {}, values = [...map.values()]; let index = 0; pending++; const next = () => queueMicrotask(() => { if (index < values.length) { req.result = {value:values[index++],continue:next}; req.onsuccess(); } else { req.result = null; req.onsuccess(); pending--; } }); next(); return req; },
  getAll(range){ return request(() => range && range.lower !== undefined ? [...map.entries()].filter(([k]) => inRange(name,k,range)).map(([,v]) => v) : [...map.values()]); },
  getAllKeys(){ return request(() => [...map.keys()].map(k => compound(name) ? JSON.parse(k) : k)); },
  count(){ return request(() => map.size); },
  put(value,id){ map.set(compound(name) ? storeKey(name,[value.book,name === 'ocr' ? value.page : value.index]) : id || value.id, structuredClone(value)); },
  add(value){ assert(!map.has(value.id)); map.set(value.id, structuredClone(value)); },
  clear(){ map.clear(); },
  delete(key){ if (key && key.lower !== undefined) { for (const k of [...map.keys()]) if (inRange(name,k,key)) map.delete(k); } else map.delete(storeKey(name,key)); }
};},abort(){}};
  if (mode === 'readwrite') { const finish = () => pending ? setImmediate(finish) : tx.oncomplete(); setImmediate(finish); }
  return tx; }};
const context = vm.createContext({IDBKeyRange:{bound:(lower,upper) => ({lower,upper})},console,TextEncoder,TextDecoder,crypto:webcrypto,Uint8Array,ArrayBuffer,Blob,URL,atob,btoa,structuredClone,queueMicrotask,setTimeout:()=>1,clearTimeout(){},confirm:()=>true,navigator:{},document:{getElementById:node,querySelectorAll:()=>[]},window:{},location:{}});
const source = fs.readFileSync(process.argv[2] || path.resolve('outputs/ThingsBook/app.js'),'utf8').replace(/init\(\);\s*$/,'');
const vaultPath = path.join(path.dirname(process.argv[2] || path.resolve('outputs/ThingsBook/app.js')), 'vendor/vault.js');
if (fs.existsSync(vaultPath)) vm.runInContext(fs.readFileSync(vaultPath,'utf8'),context);
vm.runInContext(fs.readFileSync(path.join(path.dirname(vaultPath),'storage.js'),'utf8'),context);
// THINGSBOOK_TEST_STREAM_BACKUP=1 forces backup version 2 so the same end-to-end path covers both formats.
const streamBackup = process.env.THINGSBOOK_TEST_STREAM_BACKUP === '1', legacyLibrary = process.env.THINGSBOOK_TEST_LEGACY_LIBRARY === '1', backupPath = path.join(path.dirname(vaultPath),'backup.js');
if (fs.existsSync(backupPath)) { let code = fs.readFileSync(backupPath,'utf8'); if (streamBackup) { const forced = code.replace('const LEGACY_LIMIT = 256 * 1024 * 1024;','const LEGACY_LIMIT = 0;'); assert.notEqual(forced,code); code = forced; } vm.runInContext(code,context); }
const saveTransferPath = path.join(path.dirname(vaultPath),'save-transfer.js');
if (fs.existsSync(saveTransferPath)) vm.runInContext(fs.readFileSync(saveTransferPath,'utf8'),context);
const chunksPath = path.join(path.dirname(vaultPath),'chunks.js');
if (fs.existsSync(chunksPath)) vm.runInContext(fs.readFileSync(chunksPath,'utf8'),context);
vm.runInContext(source,context);
context.fakeDb = fakeDb;
const run = code => vm.runInContext(code,context);
run('db = fakeDb; render = () => {}; toast = message => { window.lastToast = message; }; downloadBlob = (blob,filename) => { window.download = {blob,filename}; };');
async function lazyBackupLoader() {
  const scripts=[];
  const scope=vm.createContext({Promise,Error,el:()=>({remove(){this.removed=true;}}),document:{head:{append(script){scripts.push(script);}}}});
  vm.runInContext(source.slice(source.indexOf('let backupLoad'),source.indexOf('async function prepareBackup()')),scope);
  const first=vm.runInContext('backupEngine()',scope),second=vm.runInContext('backupEngine()',scope);
  assert.equal(first,second);assert.equal(scripts.length,1);assert.equal(scripts[0].src,'vendor/backup.js');
  scripts[0].onerror();await assert.rejects(first,/unavailable/);assert(scripts[0].removed);
  const retry=vm.runInContext('backupEngine()',scope);assert.equal(scripts.length,2);
  vm.runInContext('const ThingsBackup={};',scope);scripts[1].onload();await retry;
  await vm.runInContext('backupEngine()',scope);assert.equal(scripts.length,2);
}
async function main() {
  await lazyBackupLoader();
  node('password').value = 'Test-only library password'; node('confirm-password').value = 'Test-only library password';
  await run('unlock({preventDefault(){}})');
  assert.equal(run('!!key'),true); assert(memory.settings.has('vault')); assert(memory.settings.has('device-access')); assert.equal(memory.settings.get('device-access').key.extractable,false);
  const originalSalt = memory.settings.get('vault').salt;
  assert.equal(originalSalt.length,16);
  await run("saveShelves([...shelves,{id:'test-shelf',name:'Private favorites'}])");
  const file = new Blob(['A private chapter. <script>not executed</script>']);
  file.name = 'Quiet.txt'; node('book-files').files = [file];
  node('book-title').value = 'Quiet'; node('book-author').value = 'Private Author'; node('book-rating').value = '0'; node('book-color').value = '#31534a'; node('shelf-select').value = 'test-shelf';
  await run('upload({preventDefault(){}})');
  assert.equal(run('books.length'),1); assert.equal(run('books[0].rating'),0);
  const id = run('books[0].id'), record = memory.books.get(id);
  // New books are stored as sealed pieces; the book record itself holds no file bytes.
  assert.equal(record.file,undefined); assert.deepEqual(record.chunks,{count:1,bytes:48});
  const pieces = () => [...memory.chunks.values()].filter(part => part.book === id);
  assert.equal(pieces().length,1); assert(!Buffer.from(pieces()[0].data).includes(Buffer.from('A private chapter')));
  assert(!Buffer.from(record.meta.data).includes(Buffer.from('Private Author')));
  assert(!Buffer.from(memory.settings.get('vault').library.data).includes(Buffer.from('Private favorites')));
  assert.equal(await (await run(`bookBlob('${id}')`)).text(),'A private chapter. <script>not executed</script>');
  // A tampered piece, or a piece moved to another position, is rejected and then repaired for the rest of the test.
  const pieceKey = JSON.stringify([id,0]), original = memory.chunks.get(pieceKey);
  memory.chunks.set(pieceKey,{...structuredClone(original),data:(() => { const d = original.data.slice(0); new Uint8Array(d)[0] ^= 1; return d; })()});
  await assert.rejects(run(`bookBlob('${id}')`),/damaged or incomplete/);
  memory.chunks.set(pieceKey,{...structuredClone(original),index:1}); await assert.rejects(run(`bookBlob('${id}')`),/damaged or incomplete/);
  memory.chunks.delete(pieceKey); await assert.rejects(run(`bookBlob('${id}')`),/damaged or incomplete/);
  memory.chunks.set(pieceKey,original); assert.equal(await (await run(`bookBlob('${id}')`)).text(),'A private chapter. <script>not executed</script>');
  // Pieces left by an interrupted import are removed; pieces of a book still being imported are kept.
  memory.chunks.set(JSON.stringify(['ghost',0]),{book:'ghost',index:0,iv:new Uint8Array(12),data:new ArrayBuffer(32)});
  memory.chunks.set(JSON.stringify(['in-flight',0]),{book:'in-flight',index:0,iv:new Uint8Array(12),data:new ArrayBuffer(32)});
  run("importingBooks.add('in-flight')"); await run('removeOrphanChunks()'); await new Promise(r => setTimeout(r,0));
  assert(!memory.chunks.has(JSON.stringify(['ghost',0]))); assert(memory.chunks.has(JSON.stringify(['in-flight',0]))); assert(memory.chunks.has(pieceKey));
  run("importingBooks.delete('in-flight')"); memory.chunks.delete(JSON.stringify(['in-flight',0]));
  // THINGSBOOK_TEST_LEGACY_LIBRARY=1 rewrites the book in the 1.12.5 whole-file layout, so the rest of
  // the flow (edit, backup version 1, restore, read) runs against a library made by earlier releases.
  if (legacyLibrary) {
    await run(`(async () => { const r = await getRecord('${id}'), plain = new Uint8Array(await (await bookBlob('${id}')).arrayBuffer()); delete r.chunks; r.file = await seal(plain); await transaction(['books','chunks'],tx => { tx.objectStore('books').put(r); tx.objectStore('chunks').delete(chunkRange('${id}')); }); })()`);
    assert(memory.books.get(id).file && !memory.books.get(id).chunks && !pieces().length);
    assert.equal(await (await run(`bookBlob('${id}')`)).text(),'A private chapter. <script>not executed</script>');
  }
  await run(`updateBook('${id}',{notes:'Page 42',status:'reading',rating:5,series:'Private series',year:2024,tags:['history'],progress:{location:3,percent:47,scratchpad:{3:{text:'Secret chapter reflection',created:123}},readingSeconds:120,tracking:0.04,measure:68,sleep:15},bookmarks:[{id:'mark',location:3}],highlights:[{id:'highlight',text:'private highlight'}],flashcards:[{id:'card',front:'Private recall question',back:'Private recall answer',schedule:{due:'2026-10-06T12:00:00.000Z'},reviews:[]}]})`);
  assert.equal(memory.settings.has('backup-handoff'),false);
  await run('prepareBackup()'); node('backup-ack').checked=true; await run('backup()'); const backup = context.window.download.blob;
  const recorded=memory.settings.get('backup-handoff');
  assert(recorded && recorded.iv && recorded.data);
  assert.equal(recorded.handoff,undefined);
  const receipt=await run("request(db.transaction('settings').objectStore('settings').get('backup-handoff')).then(r=>ThingsVault.readJSON(r,key))");
  assert.equal(Object.keys(receipt).join(','),'handoff'); assert(Number.isSafeInteger(receipt.handoff));
  await run('prepareBackup()'); assert.match(node('backup-history').textContent,/today.*File unverified/);
  assert.match(run("ThingsBackup.handoffLabel({handoff:Date.now()},Date.now())"), /today.*File unverified/);
  assert.match(run("ThingsBackup.handoffLabel({handoff:Date.now()-7*86400000},Date.now())"), /7 days ago.*fresh copy/);
  assert.match(run("ThingsBackup.handoffLabel({handoff:Date.now()-30*86400000},Date.now())"), /30 days ago.*current copy/);
  assert.match(run("ThingsBackup.handoffLabel(null,Date.now())"), /No backup download recorded/);
  assert.match(run("ThingsBackup.handoffLabel({handoff:Date.now()+60000},Date.now())"), /unknown/);
  assert.match(run("ThingsBackup.handoffLabel(null,Date.now(),true)"), /unknown on Android/);
  node('backup-ack').checked=true;
  run('window.goodDownload=downloadBlob;downloadBlob=()=>{throw new Error(\"synthetic failure\");}');
  await run('backup()'); assert.deepEqual(memory.settings.get('backup-handoff'),recorded);
  run('downloadBlob=window.goodDownload;window.oldOwner=window.ThingsTriageOwner;window.goodBlob=backupBlob;backupBlob=async()=>{window.ThingsTriageOwner=null;return new Blob([]);}');
  await run('backup()'); assert.equal(context.window.download.blob,backup);assert.deepEqual(memory.settings.get('backup-handoff'),recorded);
  run('backupBlob=window.goodBlob;window.ThingsTriageOwner=window.oldOwner;window.ThingsBookAndroid={};');
  await run('backup()'); assert.deepEqual(memory.settings.get('backup-handoff'),recorded);
  run('delete window.ThingsBookAndroid');
  // Close after a confirmed export starts but before its blob resolves: no handoff or date.
  await run('prepareBackup()'); node('backup-ack').checked=true;
  context.lateBlob=new Promise(resolve=>{context.resolveLateBlob=resolve;});
  run('backupBlob=()=>{window.blobEntered=true;return lateBlob;}');
  const late=run('backup()'); while(!context.window.blobEntered)await new Promise(setImmediate);
  const lastDownload=context.window.download;
  node('backup-dialog').close();
  context.resolveLateBlob(new Blob(['synthetic ciphertext']));await late;
  assert.equal(context.window.download,lastDownload,'closed dialog cannot trigger download');
  assert.deepEqual(memory.settings.get('backup-handoff'),recorded);
  run('backupBlob=window.goodBlob; clearBackupDialog()');
  // Defer the actual storage estimator while owner leaves. No transient recovery or summary DOM writes.
  let releaseEstimate,enteredEstimate;const estimateEntered=new Promise(resolve=>{enteredEstimate=resolve;});
  context.navigator.storage={estimate:()=>{enteredEstimate();return new Promise(resolve=>{releaseEstimate=resolve;});}};
  const recoveryNode=node('backup-recovery');let recoveryValue='', transientWrites=0;
  Object.defineProperty(recoveryNode,'value',{configurable:true,get:()=>recoveryValue,set:v=>{if(v)transientWrites++;recoveryValue=v;}});
  const preparing=run('prepareBackup()');await estimateEntered;
  run('window.ThingsTriageOwner=null');releaseEstimate({quota:1e9,usage:1});await preparing;
  assert.equal(transientWrites,0,'stale owner recovery was never installed');assert.equal(recoveryNode.value,'');assert.equal(node('backup-summary').textContent,'');assert.equal(node('backup-dialog').open,false);
  run('window.ThingsTriageOwner=window.oldOwner');delete context.navigator.storage;
  // Direct invocation without a current acknowledged modal must not export.
  await run('backup()');assert.equal(context.window.download,lastDownload);
  await run('prepareBackup()');await run('backup()');assert.equal(context.window.download,lastDownload);
  node('backup-dialog').close();run('clearBackupDialog()');
  context.window.download={blob:backup};

  // Version 1 is only possible for whole-file books; chunked books always stream as version 2.
  if (legacyLibrary && !streamBackup) assert.equal(JSON.parse(await backup.text()).books.length,1); else assert((await backup.text()).startsWith('ThingsBook encrypted backup v2\n'));assert(!(await backup.text()).includes('Secret chapter reflection'));assert(!Buffer.from(memory.books.get(id).meta.data).includes(Buffer.from('Secret chapter reflection')));
  assert(! (await backup.text()).includes('Private Author'));assert(!(await backup.text()).includes('Private recall question'));assert(!Buffer.from(memory.books.get(id).meta.data).includes(Buffer.from('Private recall answer')));
  await run('lock()'); assert.equal(run('key'),null); assert.equal(run('books.length'),0);
  node('password').value = 'Incorrect-password'; await run('unlock({preventDefault(){}})'); assert.equal(run('key'),null); assert.match(node('gate-error').textContent,/incorrect/);
  node('password').value = 'Test-only library password'; await run('unlock({preventDefault(){}})');
  assert.equal(run('books.length'),1); assert.equal(run('books[0].notes'),'Page 42'); assert.equal(run('books[0].progress.location'),3); assert.equal(run('books[0].bookmarks.length'),1); assert.equal(run('books[0].highlights[0].text'),'private highlight'); assert.equal(run('books[0].status'),'reading'); assert.equal(run('shelves.length'),2);
  // Validate restoring the exported ciphertext, including an incorrect password.
  await run('restoreFile(window.download.blob)'); assert.equal(run('!!pendingBackup'),true);
  node('password').value = 'Wrong-backup-password'; await run('unlock({preventDefault(){}})'); assert.equal(memory.books.size,1); assert.equal(run('key'),null);
  node('password').value = 'Test-only library password'; await run('unlock({preventDefault(){}})'); assert.equal(run('pendingBackup'),null); assert.equal(memory.settings.has('backup-handoff'),false); assert.equal(node('backup-history').textContent,''); assert.equal(run('books[0].notes'),'Page 42');assert.equal(run('books[0].progress.scratchpad[3].text'),'Secret chapter reflection');assert.equal(run('books[0].series'),'Private series');assert.equal(run('books[0].progress.readingSeconds'),120);assert.equal(run('books[0].tags[0]'),'history');assert.equal(run('books[0].flashcards[0].front'),'Private recall question');
  assert.equal(await (await run(`bookBlob('${id}')`)).text(),'A private chapter. <script>not executed</script>');
  assert.equal(memory.staging.size,0,'staging is emptied after a restore');
  if (streamBackup || !legacyLibrary) {
    // A damaged version 2 backup passes the password check but is refused while staging; nothing changes.
    const damaged = new Uint8Array(await context.window.download.blob.arrayBuffer()); damaged[damaged.length - 60] ^= 1;
    context.damagedBackup = new Blob([damaged]);
    const keysBefore = JSON.stringify([...memory.books.keys()]), piecesBefore = JSON.stringify([...memory.chunks.keys()]);
    await run('restoreFile(damagedBackup)'); assert.equal(run('!!pendingBackup'),true);
    node('password').value = 'Test-only library password'; await run('unlock({preventDefault(){}})');
    assert.equal(run('key'),null); assert.match(node('gate-error').textContent,/could not be verified/);
    assert.equal(memory.staging.size,0); assert.equal(JSON.stringify([...memory.books.keys()]),keysBefore); assert.equal(JSON.stringify([...memory.chunks.keys()]),piecesBefore);
    run('pendingBackup = null'); node('password').value = 'Test-only library password'; await run('unlock({preventDefault(){}})'); assert.equal(run('!!key'),true);
    assert.equal(await (await run(`bookBlob('${id}')`)).text(),'A private chapter. <script>not executed</script>');
  }
  // Invalid uploads must not create a file; unsupported extensions and oversize.
  const invalid = new Blob(['not a pdf']); invalid.name = 'broken.pdf'; node('book-files').files = [invalid]; await run('upload({preventDefault(){}})'); assert.equal(memory.books.size,1); assert.match(node('upload-error').textContent,/valid PDF/);
  node('book-files').files = [{name:'huge.txt',size:101*1024*1024}]; await run('upload({preventDefault(){}})'); assert.equal(memory.books.size,1); assert.match(node('upload-error').textContent,/100 MB/);
  // PDFs may be up to 500 MB (they are streamed); larger ones are refused with a PDF-specific message.
  node('book-files').files = [{name:'huge.pdf',size:501*1024*1024,slice:() => new Blob(['%PDF-1.7 synthetic header'])}]; await run('upload({preventDefault(){}})'); assert.equal(memory.books.size,1); assert.match(node('upload-error').textContent,/PDF under 500 MB/);
  const chunks = []; let finished = false, cancelled = false;
  let transferId='';context.window.ThingsBookAndroid = {beginTransfer(name,mime,mode,id){assert.equal(mode,'export');assert.match(id,/^[A-Za-z0-9-]{1,64}$/);transferId=id;return 'ok';},writeChunk(chunk){assert(chunk.length<=140000);chunks.push(Buffer.from(chunk,'base64'));return true;},finishTransfer(){finished=true;setTimeout(()=>context.window.ThingsTransferResult('saved',transferId),1);return true;},cancelTransfer(){cancelled=true;}};
  context.androidPayload = new Blob(['sample data '.repeat(30000)],{type:'text/plain'});
  await run("nativeTransfer(androidPayload,'sample.txt','export')");
  assert.equal(Buffer.concat(chunks).toString(),'sample data '.repeat(30000)); assert(finished); assert(!cancelled);
  // Save truth: picker cancellation/failure reject, never resolve as saved.
  for (const state of ['cancelled','failed']) {
    context.window.ThingsBookAndroid.finishTransfer=()=>{context.window.ThingsTransferResult(state,transferId);return true;};
    await assert.rejects(run("nativeTransfer(androidPayload,'sample.txt','export')"),
      state==='cancelled'?/Save cancelled\. Nothing was saved\./:/Could not save this file/);
  }
  context.window.ThingsBookAndroid.finishTransfer=()=>{finished=true;context.window.ThingsTransferResult('saved',transferId);return true;};
  // Android cancellation while a chunk is being read must cancel staging, not finish a stale picker.
  let chunkEntered, releaseChunk;const startedChunk=new Promise(resolve=>{chunkEntered=resolve;});
  context.delayedPayload={size:3,type:'application/octet-stream',slice:()=>({arrayBuffer:()=>{chunkEntered();return new Promise(resolve=>{releaseChunk=resolve;});}})};
  context.currentTransfer=true;finished=false;cancelled=false;chunks.length=0;
  const nativeLate=run("nativeTransfer(delayedPayload,'backup.thingsbook','export',()=>currentTransfer)");await startedChunk;
  context.currentTransfer=false;releaseChunk(new Uint8Array([1,2,3]).buffer);await assert.rejects(nativeLate,/cancelled/);
  assert.equal(chunks.length,0);assert.equal(finished,false);assert.equal(cancelled,true);
  context.window.ThingsBookAndroid.writeChunk=()=>false;
  await assert.rejects(run("nativeTransfer(androidPayload,'sample.txt','export')")); assert(cancelled);
  if (legacyLibrary) {
    // Background conversion of an earlier-release book to chunks.
    assert(memory.books.get(id).file, 'still a whole-file book before conversion');
    run('busy = true'); await assert.rejects(run(`migrateOneBook('${id}',key)`),/paused/); run('busy = false');
    assert(memory.books.get(id).file && !pieces().length, 'a paused conversion leaves the book untouched');
    const migrating = run(`migrateOneBook('${id}',key)`), saving = run(`updateBook('${id}',{notes:'Saved during conversion'})`);
    assert.equal(await migrating,true); await saving;
    const converted = memory.books.get(id);
    assert.equal(converted.file,undefined); assert.deepEqual(converted.chunks,{count:1,bytes:48}); assert.equal(pieces().length,1);
    assert.equal(await run(`getRecord('${id}').then(r => readJSON(r.meta)).then(m => m.notes)`),'Saved during conversion');
    assert.equal(await (await run(`bookBlob('${id}')`)).text(),'A private chapter. <script>not executed</script>');
    assert.equal(await run(`migrateOneBook('${id}',key)`),false,'already chunked');
  }
  console.log('PASS: create vault, encrypted metadata/files/shelves, upload, zero rating, decrypt original, tamper rejection, edit, export encrypted backup, lock, reject wrong passwords, reload persisted records, restore backup, invalid PDF and size limits, chunked Android export and error cleanup.');
}
main().catch(e => {console.error(e);process.exitCode=1;});

