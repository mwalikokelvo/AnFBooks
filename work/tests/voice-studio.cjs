'use strict';
const assert = require('node:assert');
const vs = require('../../outputs/ThingsBook/vendor/voice-studio.js');

// truth labels: stock/clone/device never claim pack
assert.match(vs.truthLabel('stock'), /Stock synthetic.*not your pack/);
assert.match(vs.truthLabel('clone'), /labelled clone/);
assert.match(vs.truthLabel('device'), /not your pack/);
assert.doesNotMatch(vs.truthLabel('own'), /pack/);

// samples by language, fallback English
assert.match(vs.sampleFor('es-MX'), /zorro/);
assert.match(vs.sampleFor('sw-KE'), /Sura/);
assert.match(vs.sampleFor('xx'), /quick brown fox/);

// catalog filter: search + language + offline-only
const voices = [
  { name: 'Clara', lang: 'en-CA', localService: true },
  { name: 'Yan', lang: 'en-HK', localService: false },
  { name: 'Lucía', lang: 'es-ES', localService: true },
  { name: 'Abeo', lang: 'en-NG', localService: true },
];
assert.equal(vs.filterVoices(voices, '', '', false).length, 4);
assert.equal(vs.filterVoices(voices, '', '', true).length, 3);
assert.deepEqual(vs.filterVoices(voices, 'luc', '', false).map(v => v.name), ['Lucía']);
assert.deepEqual(vs.filterVoices(voices, '', 'en-', true).map(v => v.name), ['Clara', 'Abeo']);
assert.equal(vs.filterVoices(null, 'x', '', false).length, 0);

// chunk planner: cap respected, sentence order kept, long sentence split
const script = Array.from({ length: 60 }, (_, i) => `Sentence number ${i} reads aloud clearly.`).join(' ');
const chunks = vs.splitChunks(script, 500);
assert.ok(chunks.length > 3);
assert.ok(chunks.every(c => c.length <= 500), 'cap respected');
assert.match(chunks[0], /Sentence number 0/);
assert.match(chunks[chunks.length - 1], /Sentence number 59/);
const long = vs.splitChunks('word '.repeat(1000).trim(), 300);
assert.ok(long.every(c => c.length <= 300));
assert.deepEqual(vs.splitChunks('   ', 1900), []);
assert.equal(vs.splitChunks('One short line.', 1900).length, 1);

// import gate
assert.equal(vs.validateImport({ kind: 'stock', title: 'Ch 1', service: 'ExampleTTS' }).ok, true);
assert.equal(vs.validateImport({ kind: 'stock', title: 'Ch 1' }).ok, false, 'stock needs service for receipt');
assert.equal(vs.validateImport({ kind: 'clone', title: 'My clone', consent: false }).ok, false, 'clone needs consent');
assert.equal(vs.validateImport({ kind: 'clone', title: 'My clone', consent: true }).ok, true);
assert.equal(vs.validateImport({ kind: 'own', title: 'Voice pack chapter' }).ok, false, 'pack name refused');
assert.equal(vs.validateImport({ kind: 'pack', title: 'Ch 1' }).ok, false, 'pack kind refused');
assert.equal(vs.validateImport({}).ok, false);

// receipt is honest about manual rendering
const r = vs.receipt({ kind: 'stock', title: 'Ch 1', service: 'ExampleTTS', termsUrl: 'https://example.test/terms' }, chunks);
assert.match(r.label, /not your pack/);
assert.match(r.note, /No text was uploaded/);
assert.equal(r.chunkCount, chunks.length);
assert.ok(r.totalChars > 0);

console.log('voice-studio: all checks passed');

// Wiring: reader-only panel loads on first reader open, never eagerly.
{
  const fs = require('fs'); const path = require('path');
  const root = path.join(__dirname, '..', '..');
  const index = fs.readFileSync(path.join(root, 'outputs/ThingsBook/index.html'), 'utf8');
  const lu = fs.readFileSync(path.join(root, 'outputs/ThingsBook/vendor/listening-ui.js'), 'utf8');
  assert.ok(!index.includes('src="vendor/voice-studio.js"'), 'voice studio is not eager');
  assert.ok(lu.includes("'vendor/voice-studio.js'") && lu.includes('readerLazy'), 'loaded on first reader open');
  const vendor = fs.readFileSync(path.join(root, 'outputs/ThingsBook/vendor/voice-studio.js'), 'utf8');
  assert.ok(!/addEventListener\('voiceschanged'/.test(vendor), 'reader keeps the voiceschanged signal');
}
console.log('voice-studio wiring: lazy on first reader open');

// Import storage P1: sealed + owner-scoped, legacy never auto-migrated.
{
  const fs = require('fs'); const path = require('path');
  const root = path.join(__dirname, '..', '..');
  const app = fs.readFileSync(path.join(root, 'outputs/ThingsBook/app.js'), 'utf8');
  const vendor = fs.readFileSync(path.join(root, 'outputs/ThingsBook/vendor/voice-studio.js'), 'utf8');
  // No plaintext row is ever written: imports seal meta + chunked audio.
  assert.ok(!vendor.includes('blob: file'), 'audio blob never stored plaintext');
  assert.ok(vendor.includes('writeAudio') && vendor.includes('sealMeta'), 'imports seal audio and metadata');
  assert.ok(vendor.includes("indexedDB.open(DB, 2)"), 'sealed chunk store added in DB v2');
  // Owner-fenced bridge lives in the lazy module (eager budget); lock resets.
  assert.ok(vendor.includes('ThingsVoiceImportStore'), 'sealed bridge present');
  assert.ok(!app.includes('ThingsVoiceImportStore'), 'bridge not eager in app.js');
  assert.ok(vendor.includes('clearDraftFn') && vendor.includes("querySelectorAll('input, textarea, select')"), 'lock clears drafts');
  assert.ok((vendor.match(/owner\(\) !== own/g) || []).length >= 5, 'stale callbacks fenced');
  assert.ok(app.includes('window.ThingsVoiceStudio?.reset?.()'), 'lock drops voice-studio state');
  assert.ok(vendor.includes('revokeUrls'), 'playback URLs revoked on lock/re-render');
  // Legacy plaintext: counted, not shown; verified move before deletion.
  assert.ok(vendor.includes('stored unencrypted'), 'legacy imports are named honestly');
  assert.ok(vendor.includes('verifySealed'), 'migration verifies by full decryption');
  assert.ok(vendor.includes('left untouched'), 'foreign sealed imports left untouched');
}
console.log('voice-studio imports: sealed owner-scoped storage, legacy verified migration');
