// Backup containers: version 1 stays byte-identical to earlier releases, version 2 streams
// libraries past the browser string cap. Set THINGSBOOK_LARGE_BACKUP=1 to also round-trip
// a ~450 MB library, larger than version 1 can ever hold.
'use strict';
const assert = require('node:assert/strict');
const path = require('node:path');
const {spawnSync} = require('node:child_process');
const crypto = require('node:crypto');
const root = path.resolve(__dirname, '../..');
globalThis.crypto ??= crypto.webcrypto;
const ThingsVault = require(path.join(root, 'outputs/ThingsBook/vendor/vault.js'));
const ThingsBackup = require(path.join(root, 'outputs/ThingsBook/vendor/backup.js'));

const enc = new TextEncoder();
const same = (a, b) => Buffer.from(new Uint8Array(a)).equals(Buffer.from(new Uint8Array(b)));
const codeOf = async promise => { try { await promise; } catch (e) { return e.code || e.message; } return 'resolved'; };

// Records exactly as app.js stores them.
async function library(key, sizes) {
  const config = {version:1, salt:crypto.getRandomValues(new Uint8Array(16)), check:await ThingsVault.seal(enc.encode('ThingsBook vault v1'), key), library:await ThingsVault.sealJSON([{id:'s', name:'Shelf'}], key), recovery:await ThingsVault.seal(enc.encode('code'), key)};
  const records = [], plain = new Map();
  for (const [i, size] of sizes.entries()) {
    const id = crypto.randomUUID(), bytes = crypto.randomBytes(size);
    plain.set(id, bytes);
    records.push({id, meta:await ThingsVault.sealJSON({id, title:`Book ${i}`, cover:'data:image/png;base64,' + 'A'.repeat(200000)}, key), file:await ThingsVault.seal(bytes, key)});
  }
  return {config, records, plain};
}
const sizesOf = records => records.map(r => ({id:r.id, meta:r.meta.data.byteLength, file:r.file.data.byteLength}));
const streamOf = (lib, created) => ThingsBackup.stream(lib.config, lib.records.map(r => r.id), async id => lib.records.find(r => r.id === id), created);

// Reproduction of the pre-1.12.6 backup writer, to prove version 1 output is unchanged.
function previousWriter(records, config, created) {
  const b64 = buffer => Buffer.from(new Uint8Array(buffer)).toString('base64'), pack = r => ({iv:b64(r.iv), data:b64(r.data)});
  return JSON.stringify({format:'ThingsBook encrypted backup', version:1, created, config:{version:1, salt:b64(config.salt), check:pack(config.check), library:pack(config.library), ...(config.recovery ? {recovery:pack(config.recovery)} : {})}, books:records.map(r => ({id:r.id, meta:pack(r.meta), file:pack(r.file)}))});
}

// Edits bytes of a backup without touching the original.
async function mutate(blob, edit) { const bytes = new Uint8Array(await blob.arrayBuffer()); edit(bytes); return new Blob([bytes]); }
// A Blob stand-in that records the largest single read.
function tracked(blob) { const reads = []; return {size:blob.size, reads, slice:(a, b) => { reads.push(Math.min(b, blob.size) - a); return blob.slice(a, b); }, text:() => blob.text()}; }

async function main() {
  const key = await ThingsVault.derive('Test-only backup password', crypto.getRandomValues(new Uint8Array(16)));
  const lib = await library(key, [17, 300000, 2 * 1024 * 1024 + 5]);
  const created = '2026-10-26T05:00:00.000Z';

  // Version 1: identical to earlier releases, still read back.
  assert.equal(ThingsBackup.fitsLegacy(sizesOf(lib.records), lib.config), true);
  const v1 = ThingsBackup.legacy(lib.records, lib.config, created);
  assert.equal(await v1.text(), previousWriter(lib.records, lib.config, created));
  assert.equal(v1.type, 'application/json');
  const fromV1 = await ThingsBackup.read(v1);
  assert.equal(fromV1.books.length, 3);

  // The choice flips at the limit, and a library past the browser string cap never uses version 1.
  assert.equal(ThingsBackup.fitsLegacy(sizesOf(lib.records), lib.config, 1000), false);
  const huge = Array.from({length:4}, (_, i) => ({id:`b${i}`, meta:1000, file:100 * 1024 * 1024}));
  assert.equal(ThingsBackup.fitsLegacy(huge, lib.config), false, '400 MB must stream');
  assert.equal(ThingsBackup.fitsLegacy(huge.slice(0, 1), lib.config), true, '100 MB stays version 1');

  // Version 2 round trip, byte for byte, and the ciphertext still decrypts.
  const v2 = await streamOf(lib, created);
  assert((await v2.slice(0, 31).text()) === ThingsBackup.MAGIC);
  assert(!(await v2.text()).includes('Book 0'), 'metadata stays encrypted');
  const fromV2 = await ThingsBackup.read(v2);
  assert.equal(fromV2.books.length, 3);
  for (const restored of [fromV1, fromV2]) {
    assert(same(restored.config.salt, lib.config.salt));
    for (const name of ['check', 'library', 'recovery']) { assert(same(restored.config[name].iv, lib.config[name].iv)); assert(same(restored.config[name].data, lib.config[name].data)); }
    for (const [i, book] of restored.books.entries()) {
      const original = lib.records[i];
      assert.equal(book.id, original.id);
      assert(same(book.file.data, original.file.data)); assert(same(book.meta.data, original.meta.data)); assert.equal(book.file.iv.length, 12);
      assert(same(await ThingsVault.unseal(book.file, key), lib.plain.get(book.id)));
      assert.equal((await ThingsVault.readJSON(book.meta, key)).id, book.id);
    }
  }
  assert.equal((await ThingsBackup.read(await ThingsBackup.stream(lib.config, [], async () => null, created))).books.length, 0, 'empty library');

  // An approved syllabus plan (sealed) travels in both backup formats;
  // backups without one restore exactly as before.
  const withPlan = await library(key, [17]);
  withPlan.config.syllabusPlanSealed = await ThingsVault.sealJSON({items:[{title:'Church Fathers', due:'2027-01-12', done:true}]}, key);
  for (const restored of [await ThingsBackup.read(ThingsBackup.legacy(withPlan.records, withPlan.config, created)),
                          await ThingsBackup.read(await streamOf(withPlan, created))]) {
    assert(same(restored.config.syllabusPlanSealed.data, withPlan.config.syllabusPlanSealed.data), 'sealed plan preserved');
    assert.equal((await ThingsVault.readJSON(restored.config.syllabusPlanSealed, key)).items[0].done, true);
  }
  assert.equal(fromV1.config.syllabusPlanSealed, undefined, 'old backups have no plan field');

  // The sealed link-audiobook shelf travels in both backup formats too;
  // backups without one restore exactly as before.
  const withShelf = await library(key, [17]);
  withShelf.config.linkAudioSealed = await ThingsVault.sealJSON(
    [{title:'Shelf Book', url:'https://example.org/shelf-book.mp3', positionSec:42}], key);
  withShelf.config.linkJobsSealed = await ThingsVault.sealJSON(
    [{title:'Job Book', status:'ready', rights:'public-domain'}], key);
  for (const restored of [await ThingsBackup.read(ThingsBackup.legacy(withShelf.records, withShelf.config, created)),
                          await ThingsBackup.read(await streamOf(withShelf, created))]) {
    assert(same(restored.config.linkAudioSealed.data, withShelf.config.linkAudioSealed.data), 'sealed link shelf preserved');
    assert.equal((await ThingsVault.readJSON(restored.config.linkAudioSealed, key))[0].positionSec, 42);
    assert(same(restored.config.linkJobsSealed.data, withShelf.config.linkJobsSealed.data), 'sealed re-voice jobs preserved');
    assert.equal((await ThingsVault.readJSON(restored.config.linkJobsSealed, key))[0].status, 'ready');
  }
  assert.equal(fromV1.config.linkAudioSealed, undefined, 'old backups have no link shelf field');
  assert.equal(fromV1.config.linkJobsSealed, undefined, 'old backups have no link jobs field');

  // Study plan + account-sync state/deletion fingerprints travel too, and
  // completeness is pinned: every *Sealed config key app.js writes must be
  // listed in backup.js SEALED, so a future sealed record cannot be
  // silently dropped by backup/restore.
  const nodeFs = require('node:fs');
  const vendorDir = path.join(root, 'outputs/ThingsBook/vendor');
  const appText = [nodeFs.readFileSync(path.join(root, 'outputs/ThingsBook/app.js'), 'utf8'),
    ...nodeFs.readdirSync(vendorDir).filter(f => f.endsWith('.js')).map(f => nodeFs.readFileSync(path.join(vendorDir, f), 'utf8'))].join('\n');
  const backupText = nodeFs.readFileSync(path.join(root, 'outputs/ThingsBook/vendor/backup.js'), 'utf8');
  const sealedList = backupText.match(/const SEALED = \[([^\]]+)\]/)[1];
  const listed = new Set([...sealedList.matchAll(/'([A-Za-z]+)'/g)].map(m => m[1]));
  // readingSources is sealed too but its name does not end in Sealed.
  const configKeys = [...appText.matchAll(/config\??\.([A-Za-z]+Sealed)\b/g), ...appText.matchAll(/\b([A-Za-z]+Sealed)\s*:/g)].map(m => m[1]);
  for (const name of new Set([...configKeys, 'readingSources'])) {
    assert(listed.has(name), `${name} is written by the app but missing from backup SEALED`);
  }
  const withSync = await library(key, [17]);
  withSync.config.studyPlanSealed = await ThingsVault.sealJSON({goal:'read daily'}, key);
  withSync.config.accountSyncStateSealed = await ThingsVault.sealJSON({deleted:{}, deletedFingerprints:['fp1']}, key);
  withSync.config.accountSyncDeletedSealed = await ThingsVault.sealJSON(['book-1'], key);
  withSync.config.orbitScopesSealed = await ThingsVault.sealJSON([{id:'scope-1'}], key);
  withSync.config.readingSources = await ThingsVault.sealJSON({sources:[{id:'src-1'}]}, key);
  for (const restored of [await ThingsBackup.read(ThingsBackup.legacy(withSync.records, withSync.config, created)),
                          await ThingsBackup.read(await streamOf(withSync, created))]) {
    for (const name of ['studyPlanSealed', 'accountSyncStateSealed', 'accountSyncDeletedSealed', 'orbitScopesSealed', 'readingSources']) {
      assert(same(restored.config[name].data, withSync.config[name].data), `sealed ${name} preserved`);
    }
    assert.equal((await ThingsVault.readJSON(restored.config.studyPlanSealed, key)).goal, 'read daily');
    assert.deepEqual((await ThingsVault.readJSON(restored.config.accountSyncStateSealed, key)).deletedFingerprints, ['fp1']);
    assert.deepEqual(await ThingsVault.readJSON(restored.config.accountSyncDeletedSealed, key), ['book-1']);
    assert.deepEqual(await ThingsVault.readJSON(restored.config.orbitScopesSealed, key), [{id:'scope-1'}]);
    assert.deepEqual((await ThingsVault.readJSON(restored.config.readingSources, key)).sources[0].id, 'src-1');
  }
  assert.equal(fromV1.config.studyPlanSealed, undefined, 'old backups have no study plan field');

  // Plain vault-config preferences/data (pronunciation dictionary, reading
  // goal/session/time, read-aloud style, reading theme) travel sealed as
  // plainSettingsSealed in both formats, never as plaintext in the file.
  // Completeness: every key saveLibrarySettings writes must be carried
  // (PLAIN or SEALED) or explicitly excluded below with a reason, so a
  // future config key cannot be silently dropped by backup/restore.
  const plainList = backupText.match(/const PLAIN = \[([^\]]+)\]/)[1];
  const plain = new Set([...plainList.matchAll(/'([A-Za-z]+)'/g)].map(m => m[1]));
  const appPlain = new Set([...appText.match(/const PLAIN_SETTINGS=\[([^\]]+)\]/)[1].matchAll(/'([A-Za-z]+)'/g)].map(m => m[1]));
  assert.deepEqual([...appPlain].sort(), [...plain].sort(), 'app.js PLAIN_SETTINGS must equal backup.js PLAIN');
  const EXCLUDED = {
    // (none today) Add a key here only with its reason, e.g. a secret/token
    // that must never be exported. An exclusion without a reason fails below.
  };
  for (const [name, reason] of Object.entries(EXCLUDED)) assert(reason && reason.length > 10, `excluded config key ${name} needs a stated reason`);
  // Scan every app script (incl. reader.js and nested vendor; skip minified
  // and wasm bundles): every key of every saveLibrarySettings({...}) literal,
  // and every direct {...config, key:} / {...source, key:} spread writer,
  // must be carried or excluded. A non-literal patch the scan cannot read
  // fails loudly instead of passing silently.
  const CORE = new Set(['version', 'salt', 'check', 'library', 'recovery', 'plainSettingsSealed']);
  const carried = name => plain.has(name) || listed.has(name) || CORE.has(name) || name in EXCLUDED;
  const appDir = path.join(root, 'outputs/ThingsBook');
  const scriptFiles = [];
  (function walk(dir) { for (const e of nodeFs.readdirSync(dir, {withFileTypes:true})) {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) { if (e.name !== 'wasm') walk(full); }
    else if ((e.name.endsWith('.js') || e.name.endsWith('.mjs')) && !e.name.endsWith('.min.js') && !e.name.endsWith('.wasm.js') && e.name !== 'pdf.worker.mjs') scriptFiles.push(full);
  } })(appDir);
  assert(scriptFiles.length > 50, 'script scan covers the app');
  // Top-level keys of the object literal opening at text[i] (quoted and
  // shorthand included); spreads are returned as '...name' entries.
  function literalKeys(text, i, rel) {
    const keys = [];
    let depth = 0, quote = null, expectKey = true;
    for (let j = i; j < text.length; j++) {
      const c = text[j];
      if (depth === 1 && expectKey && (c === "'" || c === '"')) {
        const key = text.slice(j).match(/^(['"])([A-Za-z_$][\w$]*)\1\s*:/);
        assert(key, `${rel}: unreadable quoted key near ${JSON.stringify(text.slice(j, j + 30))}`);
        keys.push(key[2]); expectKey = false; quote = c; continue;
      }
      if (quote) { if (c === '\\') j++; else if (c === quote) quote = null; continue; }
      if (c === "'" || c === '"' || c === '`') { quote = c; continue; }
      if (c === '{' || c === '[' || c === '(') depth++;
      else if (c === '}' || c === ']' || c === ')') { depth--; if (!depth) break; }
      else if (depth === 1 && c === ',') expectKey = true;
      else if (depth === 1 && expectKey && !/\s/.test(c)) {
        const spread = text.slice(j).match(/^\.\.\.([A-Za-z_$][\w$]*)/);
        const key = text.slice(j).match(/^([A-Za-z_$][\w$]*)\s*[:,}]/);
        assert(spread || key, `${rel}: unreadable config key near ${JSON.stringify(text.slice(j, j + 30))}`);
        keys.push(spread ? '...' + spread[1] : key[1]); expectKey = false;
      }
    }
    return keys;
  }
  const patchKeys = new Set();
  for (const file of scriptFiles) {
    const text = nodeFs.readFileSync(file, 'utf8'), rel = path.relative(root, file);
    for (const m of text.matchAll(/saveLibrarySettings\s*(?:\?\.)?\s*\(/g)) {
      const before = text.slice(Math.max(0, m.index - 30), m.index);
      if (/function\s*$/.test(before) || /typeof\s*$/.test(before)) continue;
      let i = m.index + m[0].length;
      while (/\s/.test(text[i])) i++;
      assert.equal(text[i], '{', `${rel}: saveLibrarySettings argument must be an object literal the backup completeness scan can read`);
      for (const name of literalKeys(text, i, rel)) {
        assert(!name.startsWith('...'), `${rel}: saveLibrarySettings spread ${name} cannot be completeness-checked; write keys literally`);
        patchKeys.add(name);
      }
    }
    for (const m of text.matchAll(/\{\s*\.\.\.(?:config|source)\b/g)) {
      for (const name of literalKeys(text, m.index, rel)) {
        if (name === '...config' || name === '...source') continue;
        // The one known internal spread: saveLibrarySettings itself, whose
        // patch keys are checked above.
        if (name === '...patch' && rel.endsWith('app.js')) continue;
        assert(!name.startsWith('...'), `${rel}: config spread ${name} cannot be completeness-checked; write keys literally`);
        assert(carried(name), `${rel}: direct config writer key ${name} is neither carried in backup (PLAIN/SEALED/CORE) nor explicitly excluded with a reason`);
      }
    }
  }
  assert(patchKeys.size >= 6, 'saveLibrarySettings scan found the plain keys');
  for (const name of patchKeys) {
    assert(carried(name),
      `${name} is written via saveLibrarySettings but neither carried in backup (PLAIN/SEALED) nor explicitly excluded with a reason`);
  }
  // Glue pins: backup seals+deletes+fences; restore merges whitelist-only.
  const appJs = nodeFs.readFileSync(path.join(appDir, 'app.js'), 'utf8');
  assert.match(appJs, /for \(const name of PLAIN_SETTINGS\) if \(name in backupConfig\) \{ plain\[name\]=backupConfig\[name\]; delete backupConfig\[name\]; \}/, 'backupBlob moves plain keys out of the snapshot');
  assert.match(appJs, /backupConfig\.plainSettingsSealed=await ThingsVault\.sealJSON\(plain,vaultKey\); if \(key!==vaultKey\)/, 'backupBlob seals plain settings with owner fence');
  assert.match(appJs, /for \(const name of PLAIN_SETTINGS\) if \(name in plain\) updated\[name\] = plain\[name\];/, 'restore merges whitelist-only');
  assert.match(appJs, /delete updated\.plainSettingsSealed;/, 'sealed plain settings never persist in the vault record');
  { // Crafted payload: only whitelisted keys land, core/prototype keys cannot.
    const crafted = JSON.parse('{"salt":"x","library":"x","__proto__":{"polluted":true},"readingTheme":"sepia"}');
    const updated = {salt:'real', library:'real'};
    for (const name of appPlain) if (name in crafted) updated[name] = crafted[name];
    assert.equal(updated.salt, 'real'); assert.equal(updated.library, 'real');
    assert.equal(updated.readingTheme, 'sepia'); assert.equal({}.polluted, undefined);
  }
  const plainValues = {pronunciationDictionary:[{word:'SealedWordProbe', say:'seeld'}], readingGoal:{target:24, year:2027},
    readingSession:{bookId:'b1', startedAt:null, accumulatedMs:60000, bankedMs:0},
    readingTimeByDay:{'2026-12-29':3600000}, readAloudStyle:'calm', readingTheme:'sepia'};
  for (const name of Object.keys(plainValues)) assert(plain.has(name), `${name} must be in backup PLAIN`);
  const withPlain = await library(key, [17]);
  withPlain.config.plainSettingsSealed = await ThingsVault.sealJSON(plainValues, key);
  for (const blob of [ThingsBackup.legacy(withPlain.records, withPlain.config, created), await streamOf(withPlain, created)]) {
    assert(!(await blob.text()).includes('SealedWordProbe'), 'plain settings never plaintext in backup file');
    const restored = await ThingsBackup.read(blob);
    assert(same(restored.config.plainSettingsSealed.data, withPlain.config.plainSettingsSealed.data), 'sealed plain settings preserved');
    assert.deepEqual(await ThingsVault.readJSON(restored.config.plainSettingsSealed, key), plainValues);
  }
  assert.equal(fromV1.config.plainSettingsSealed, undefined, 'old backups have no plain settings field');

  // Reads go one book at a time: no single read is larger than the largest book.
  const watch = tracked(v2); await ThingsBackup.read(watch);
  assert(Math.max(...watch.reads) <= 2 * 1024 * 1024 + 5 + 16, `largest read ${Math.max(...watch.reads)}`);
  assert(watch.reads.reduce((a, b) => a + b, 0) <= v2.size, 'each byte read once');

  // Tampered ciphertext parses but fails authentication, as in version 1.
  const trailer = 4 + Buffer.byteLength(JSON.stringify({end:true, books:3}));
  const fileStart = v2.size - trailer - lib.records[2].file.data.byteLength + 10; // inside the last book's ciphertext
  const tampered = await ThingsBackup.read(await mutate(v2, b => { b[fileStart] ^= 1; }));
  await assert.rejects(ThingsVault.unseal(tampered.books[2].file, key));

  // Truncation anywhere is reported as incomplete, never as a smaller library.
  for (const cut of [1, 20, lib.records[2].file.data.byteLength, v2.size - 40]) assert.equal(await codeOf(ThingsBackup.read(v2.slice(0, v2.size - cut))), 'truncated', `cut ${cut}`);
  assert.equal(await codeOf(ThingsBackup.read(new Blob([v2, 'x']))), 'invalid', 'trailing bytes');

  // Malformed containers are rejected before any large allocation.
  const header = async () => { const b = new Uint8Array(await v2.arrayBuffer()); const n = new DataView(b.buffer).getUint32(31, true); return {b, n, json:JSON.parse(Buffer.from(b.subarray(35, 35 + n)).toString())}; };
  const withHeader = async change => { const {b, n, json} = await header(); change(json); const next = Buffer.from(JSON.stringify(json)), len = Buffer.alloc(4); len.writeUInt32LE(next.length); return new Blob([b.subarray(0, 31), len, next, b.subarray(35 + n)]); };
  assert.equal(await codeOf(ThingsBackup.read(await withHeader(h => { h.version = 3; }))), 'newer');
  assert.equal(await codeOf(ThingsBackup.read(await withHeader(h => { h.format = 'Other'; }))), 'invalid');
  assert.equal(await codeOf(ThingsBackup.read(await withHeader(h => { h.books = 2; }))), 'invalid', 'count mismatch');
  assert.equal(await codeOf(ThingsBackup.read(await withHeader(h => { h.config.salt = 'AAAA'; }))), 'invalid', 'short salt');
  assert.equal(await codeOf(ThingsBackup.read(await mutate(v2, b => { new DataView(b.buffer).setUint32(31, 0xffffffff, true); }))), 'invalid', 'huge frame length');
  assert.equal(await codeOf(ThingsBackup.read(await mutate(v2, b => { b[40] = 0xff; }))), 'invalid', 'corrupt frame');
  assert.equal(await codeOf(ThingsBackup.read(new Blob(['not a backup']))), 'invalid');
  assert.equal(await codeOf(ThingsBackup.read(new Blob([]))), 'invalid');
  assert.equal(await codeOf(ThingsBackup.read(new Blob(['{"format":"ThingsBook encrypted backup","version":3}']))), 'newer');

  // Duplicate books and chunked books (reserved) are refused; a bad iv is invalid.
  const dup = {...lib, records:[lib.records[0], lib.records[0]]};
  assert.equal(await codeOf(ThingsBackup.read(await ThingsBackup.stream(dup.config, [lib.records[0].id, lib.records[0].id], async () => lib.records[0], created))), 'invalid');
  assert.equal(await codeOf(ThingsBackup.read(ThingsBackup.legacy(dup.records, lib.config, created))), 'invalid');
  const one = {...lib, records:[lib.records[0]]}, single = await streamOf(one, created);
  const entry = async change => { const b = new Uint8Array(await single.arrayBuffer()); const h = new DataView(b.buffer).getUint32(31, true), at = 35 + h, n = new DataView(b.buffer).getUint32(at, true); const json = JSON.parse(Buffer.from(b.subarray(at + 4, at + 4 + n)).toString()); change(json); const next = Buffer.from(JSON.stringify(json)), len = Buffer.alloc(4); len.writeUInt32LE(next.length); return new Blob([b.subarray(0, at), len, next, b.subarray(at + 4 + n)]); };
  assert.equal(await codeOf(ThingsBackup.read(await entry(e => { e.file.segments.push({...e.file.segments[0]}); }))), 'newer');
  assert.equal(await codeOf(ThingsBackup.read(await entry(e => { e.file.segments[0].iv = 'AAAA'; }))), 'invalid');
  assert.equal(await codeOf(ThingsBackup.read(await entry(e => { e.id = 'x'.repeat(101); }))), 'invalid');
  assert.equal(await codeOf(ThingsBackup.read(await entry(e => { e.file.segments[0].size += 1; }))), 'invalid', 'size that disagrees with the file');

  // Android saves exports through MainActivity.beginTransfer, which accepts only listed types:
  // both backup versions must be on that list or Android backups fail.
  const fs = require('node:fs');
  const java = fs.readFileSync(path.join(root, 'outputs/ThingsBook/android/java/com/thingsbook/library/MainActivity.java'), 'utf8');
  const allowed = JSON.parse('[' + java.match(/beginTransfer[\s\S]*?Arrays\.asList\(([^)]*)\)\.contains\(mime\)/)[1] + ']');
  for (const blob of [v1, v2]) assert(allowed.includes(blob.type), `Android export allowlist is missing ${blob.type}`);

  // Recognized page text travels with its book in version 2, read normally or indexed; version 1 refuses it.
  const ocr = [{page:0, ...(await ThingsVault.sealJSON({book:lib.records[0].id, page:0, text:'first page words'}, key))}, {page:7, ...(await ThingsVault.sealJSON({book:lib.records[0].id, page:7, text:'eighth page words'}, key))}];
  const withText = {...lib, records:lib.records.map((r, i) => i === 0 ? {...r, ocr} : r)};
  const textBackup = await streamOf(withText, created);
  for (const lazy of [false, true]) {
    const back = await ThingsBackup.read(textBackup, {lazy});
    assert.deepEqual(back.books.map(b => b.ocr.length), [2, 0, 0]);
    assert.equal((await ThingsVault.readJSON(back.books[0].ocr[1], key)).text, 'eighth page words'); assert.equal(back.books[0].ocr[1].page, 7);
    if (lazy) assert(same(await ThingsBackup.load(textBackup, back.books[2].file), lib.records[2].file.data), 'book bytes still located correctly after the text frames');
  }
  assert.throws(() => ThingsBackup.legacy(withText.records, lib.config, created), /version 2/);

  // A book removed mid-backup stops the export instead of writing a partial library.
  assert.match(await codeOf(ThingsBackup.stream(lib.config, ['gone'], async () => undefined, created)), /changed while the backup/);

  // The whole app path in version 2: back up, lock, wrong password, restore, read the book.
  const app = spawnSync(process.execPath, [path.join(__dirname, 'verify-storage-1125.cjs')], {cwd:root, encoding:'utf8', env:{...process.env, THINGSBOOK_TEST_STREAM_BACKUP:'1'}});
  assert.equal(app.status, 0, (app.stdout + app.stderr).slice(-2000));

  if (process.env.THINGSBOOK_LARGE_BACKUP === '1') {
    const big = crypto.randomBytes(50 * 1024 * 1024), records = [];
    for (let i = 0; i < 9; i++) records.push({id:`large-${i}`, meta:lib.records[0].meta, file:{iv:crypto.getRandomValues(new Uint8Array(12)), data:big.buffer.slice(big.byteOffset, big.byteOffset + big.length)}});
    assert.equal(ThingsBackup.fitsLegacy(sizesOf(records), lib.config), false);
    const blob = await ThingsBackup.stream(lib.config, records.map(r => r.id), async id => records.find(r => r.id === id), created);
    assert(blob.size > 450 * 1024 * 1024, `size ${blob.size}`);
    const watchBig = tracked(blob), back = await ThingsBackup.read(watchBig);
    assert.equal(back.books.length, 9); assert(same(back.books[8].file.data, big));
    assert(Math.max(...watchBig.reads) <= big.length, 'one book per read');
    console.log(`PASS (large): ${(blob.size / 2 ** 20).toFixed(0)} MiB library streamed and restored; largest single read ${(Math.max(...watchBig.reads) / 2 ** 20).toFixed(0)} MiB.`);
  }
  console.log('PASS: version 1 unchanged and still restorable, version 2 streams past the string cap, byte-exact round trip, authenticated ciphertext, truncation/trailing/oversize/corrupt/newer/duplicate rejection, one-book-at-a-time reads, and the full app backup/restore path in version 2.');
}
main().catch(e => { console.error(e); process.exitCode = 1; });
