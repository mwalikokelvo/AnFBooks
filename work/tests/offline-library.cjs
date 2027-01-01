'use strict';
/* Offline Library: catalogue schema, download state machine, synthetic ZIM
 * import->search->read, kit math, hostile cases. No network, no large files:
 * downloads use a synthetic in-memory server; the ZIM is generated here. */
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const L = require('../../outputs/ThingsBook/vendor/offline-library.js');
let count = 0;
const ok = (cond, msg) => { count++; assert.ok(cond, msg); };
const eq = (a, b, msg) => { count++; assert.equal(a, b, msg); };

/* ---- synthetic ZIM writer (uncompressed cluster, open spec) ---- */
function buildZim(input, { compression = 1 } = {}) {
  const articles = [...input].sort((a, b) => (a.namespace + '/' + a.url).localeCompare(b.namespace + '/' + b.url)); // ZIM order
  // articles: [{namespace, url, title, mime, body}] ; metadata via namespace M
  const enc = new TextEncoder();
  const mimeTypes = [...new Set(articles.map(a => a.mime))];
  const blobs = articles.map(a => enc.encode(a.body));
  // cluster: info byte + offset table (u32) + blobs
  const tableSize = (blobs.length + 1) * 4;
  let clusterLen = 1 + tableSize + blobs.reduce((s, b) => s + b.length, 0);
  const cluster = new Uint8Array(clusterLen);
  cluster[0] = compression;
  const cdv = new DataView(cluster.buffer);
  let off = tableSize;
  blobs.forEach((b, i) => { cdv.setUint32(1 + i * 4, off, true); cluster.set(b, 1 + off); off += b.length; });
  cdv.setUint32(1 + blobs.length * 4, off, true);
  // dirents
  const dirents = articles.map((a, i) => {
    const url = enc.encode(a.url), title = enc.encode(a.title);
    const d = new Uint8Array(16 + url.length + 1 + title.length + 1);
    const dv = new DataView(d.buffer);
    dv.setUint16(0, mimeTypes.indexOf(a.mime), true); d[2] = 0; d[3] = a.namespace.charCodeAt(0);
    dv.setUint32(4, 0, true); dv.setUint32(8, 0, true); dv.setUint32(12, i, true);
    d.set(url, 16); d.set(title, 16 + url.length + 1);
    return d;
  });
  const mimeList = enc.encode(mimeTypes.join('\0') + '\0\0');
  const headerLen = 80;
  const mimePos = headerLen;
  const direntPos = mimePos + mimeList.length;
  let pos = direntPos; const direntOffsets = dirents.map(d => { const o = pos; pos += d.length; return o; });
  const urlPtrPos = pos; pos += articles.length * 8;
  const titlePtrPos = pos; pos += articles.length * 4;
  const clusterPtrPos = pos; pos += 8;
  const clusterPos = pos; pos += cluster.length;
  const checksumPos = pos; pos += 16;
  const out = new Uint8Array(pos), dv = new DataView(out.buffer);
  dv.setUint32(0, 0x044D495A, true); dv.setUint16(4, 6, true); dv.setUint16(6, 0, true);
  dv.setUint32(24, articles.length, true); dv.setUint32(28, 1, true);
  dv.setBigUint64(32, BigInt(urlPtrPos), true); dv.setBigUint64(40, BigInt(titlePtrPos), true);
  dv.setBigUint64(48, BigInt(clusterPtrPos), true); dv.setBigUint64(56, BigInt(mimePos), true);
  dv.setUint32(64, 0, true); dv.setUint32(68, 0xFFFFFFFF, true);
  dv.setBigUint64(72, BigInt(checksumPos), true);
  out.set(mimeList, mimePos);
  dirents.forEach((d, i) => out.set(d, direntOffsets[i]));
  direntOffsets.forEach((o, i) => dv.setBigUint64(urlPtrPos + i * 8, BigInt(o), true));
  articles.forEach((_, i) => dv.setUint32(titlePtrPos + i * 4, i, true));
  dv.setBigUint64(clusterPtrPos, BigInt(clusterPos), true);
  out.set(cluster, clusterPos);
  return out;
}
const ARTICLES = [
  { namespace: 'M', url: 'Title', title: 'Title', mime: 'text/plain', body: 'Synthetic Test Library' },
  { namespace: 'M', url: 'Language', title: 'Language', mime: 'text/plain', body: 'eng,spa' },
  { namespace: 'C', url: 'Pride_and_Prejudice', title: 'Pride and Prejudice', mime: 'text/html',
    body: '<h1>Pride and Prejudice</h1><p>It is a truth universally acknowledged.</p>' },
  { namespace: 'C', url: 'Don_Quijote', title: 'Don Quijote de la Mancha — José', mime: 'text/html',
    body: '<h1>Don Quijote</h1><p>En un lugar de la Mancha…</p><script>alert(1)</script>' +
          '<p onclick="evil()">Texto</p><a href="https://tracker.example/x">ext</a>' +
          '<a href="Pride_and_Prejudice">relative</a><img src="https://tracker.example/p.gif">' },
  { namespace: 'C', url: '../../etc/passwd', title: '../../Traversal Title', mime: 'text/html',
    body: '<p>Traversal titles must never become file paths.</p>' },
];

(async () => {
  /* catalogue schema + verified facts */
  ok(L.CATALOGUE.length >= 15, 'catalogue has the full pack set');
  for (const p of L.CATALOGUE) {
    ok(p.id && p.title && p.licence && p.attribution, p.id + ' licence+attribution shown');
    eq(p.checkedAt, '2026-12-28', p.id + ' checkedAt');
    ok(Number.isInteger(p.sizeBytes) && p.sizeBytes > 0, p.id + ' real size, never guessed');
    ok(/^[0-9a-f]{64}$/.test(p.sha256) && p.shaSource === 'publisher', p.id + ' publisher sha256');
    eq(L.validatePackUrl(p.url), p.url, p.id + ' allowed host');
  }
  const gutAll = L.CATALOGUE.find(p => p.id === 'gutenberg-en-all');
  eq(gutAll.sizeBytes, 221251590584, 'Gutenberg en all verified size');
  eq(gutAll.articles, 80656, 'Gutenberg en all verified count');
  ok(L.CATALOGUE.some(p => p.id === 'wikipedia-en-maxi') &&
     L.CATALOGUE.some(p => p.id === 'wikipedia-en-nopic') &&
     L.CATALOGUE.some(p => p.id === 'wikipedia-en-mini'), 'Wikipedia maxi/nopic/mini present');
  ok(L.CATALOGUE.some(p => /khan/.test(p.id)) && L.CATALOGUE.some(p => /wikimed/.test(p.id)) &&
     L.CATALOGUE.some(p => /agriculture/.test(p.id)), 'Khan/medicine/agriculture present');
  assert.throws(() => L.validatePackUrl('https://evil.example/x.zim')); count++;
  assert.throws(() => L.validatePackUrl('http://lb.download.kiwix.org/x.zim')); count++;
  eq(L.formatBytes(null), 'size unknown', 'unknown size labelled');
  ok(L.needsConfirm(gutAll) && L.needsConfirm({ sizeBytes: null }) &&
     !L.needsConfirm({ sizeBytes: 500_000_000 }), 'confirm gate >1GB/unknown');
  eq(L.safeFileName('../../etc/passwd'), 'passwd', 'path traversal stripped');
  eq(L.safeFileName('..\\..\\evil.zim'), 'evil.zim', 'windows traversal stripped');

  /* SHA-256 vs node crypto, chunked */
  const data = crypto.randomBytes(200000);
  const h = new L.Sha256();
  for (let i = 0; i < data.length; i += 7777) h.update(data.subarray(i, i + 7777));
  eq(h.digestHex(), crypto.createHash('sha256').update(data).digest('hex'), 'incremental sha256 matches');
  eq(L.sha256Hex(new Uint8Array(0)),
     'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855', 'empty sha256');

  /* download manager: synthetic server with Range */
  const payload = crypto.randomBytes(100000);
  const payloadSha = crypto.createHash('sha256').update(payload).digest('hex');
  const testPack = { id: 'test', title: 'Test', sizeBytes: payload.length,
    url: 'https://lb.download.kiwix.org/zim/test/test.zim', sha256: payloadSha, shaSource: 'publisher' };
  const memorySink = () => { const parts = []; return { parts,
    write: async (chunk, offset) => { parts.push([offset, Buffer.from(chunk)]); },
    truncate: async () => { parts.length = 0; }, close: async () => {},
    bytes: () => Buffer.concat(parts.sort((a, b) => a[0] - b[0]).map(p => p[1])) }; };
  const server = ({ failAfter = Infinity, ignoreRange = false } = {}) => {
    const calls = [];
    const fetchFn = async (url, { headers }) => {
      calls.push({ ...headers });
      let start = 0;
      if (headers.Range && !ignoreRange) start = Number(/bytes=(\d+)-/.exec(headers.Range)[1]);
      const body = payload.subarray(start, Math.min(payload.length, start + failAfter));
      let sent = false;
      return { status: start ? 206 : 200,
        headers: { get: n => n === 'content-length' ? String(body.length)
          : n === 'content-range' ? `bytes ${start}-${payload.length - 1}/${payload.length}` : null },
        body: { getReader: () => ({ read: async () => sent ? { done: true }
          : (sent = true, { done: false, value: new Uint8Array(body) }), cancel: async () => {} }) } };
    };
    return { fetchFn, calls };
  };
  { // happy path + receipt
    const sink = memorySink(), { fetchFn } = server();
    const dl = new L.PackDownload(testPack, { fetchFn, sink });
    await dl.start();
    eq(dl.state, 'done', 'download done'); eq(dl.receipt.sha256, payloadSha, 'receipt sha');
    eq(dl.receipt.shaSource, 'publisher', 'receipt source'); ok(sink.bytes().equals(payload), 'bytes intact');
  }
  { // truncated -> error resumable -> resume sends Range -> done
    const sink = memorySink();
    const first = server({ failAfter: 40000 });
    const dl = new L.PackDownload(testPack, { fetchFn: first.fetchFn, sink });
    await dl.start();
    eq(dl.state, 'error', 'truncated is error, not done'); eq(dl.received, 40000, 'partial kept');
    const second = server(); dl.fetchFn = second.fetchFn;
    await dl.start();
    eq(second.calls[0].Range, 'bytes=40000-', 'resume uses Range');
    eq(dl.state, 'done', 'resumed download done'); ok(sink.bytes().equals(payload), 'resumed bytes intact');
  }
  { // server ignores Range (200) -> honest restart, still correct
    const sink = memorySink();
    const dl = new L.PackDownload(testPack, { fetchFn: server({ failAfter: 30000 }).fetchFn, sink });
    await dl.start(); dl.fetchFn = server({ ignoreRange: true }).fetchFn;
    await dl.start();
    ok(dl.restarted, 'range-ignored restart flagged'); eq(dl.state, 'done', 'restart completes');
    ok(sink.bytes().equals(payload), 'restart bytes intact');
  }
  { // sha mismatch -> error, never done
    const bad = { ...testPack, sha256: '0'.repeat(64) };
    const dl = new L.PackDownload(bad, { fetchFn: server().fetchFn, sink: memorySink() });
    await dl.start();
    eq(dl.state, 'error', 'sha mismatch blocked'); ok(/mismatch/i.test(dl.error), 'mismatch named');
    eq(dl.receipt.ok, false, 'receipt not ok');
  }
  { // >1GB without confirm refuses; pause/cancel states
    const big = { ...testPack, sizeBytes: 221251590584 };
    const dl = new L.PackDownload(big, { fetchFn: server().fetchFn, sink: memorySink() });
    await assert.rejects(() => dl.start(), /explicit confirmation/); count++;
    dl.state = 'downloading'; dl.pause(); eq(dl.state, 'paused', 'pause state');
    dl.cancel(); eq(dl.state, 'cancelled', 'cancel state');
  }
  eq(L.checkSpace(null, 10).status, 'unknown', 'space unknown honest');
  eq(L.checkSpace({ quota: 100, usage: 95 }, 50).status, 'insufficient', 'space insufficient');
  ok(L.connectionWarning({ effectiveType: '3g' }, 5e9), 'cellular warning');
  eq(L.connectionWarning({ effectiveType: '4g' }, 1000), null, 'small pack no warning');

  /* ZIM import -> search -> read, network mocked off (airplane proof) */
  const zimBytes = buildZim(ARTICLES);
  const realFetch = global.fetch;
  global.fetch = () => { throw Error('network off (airplane test)'); };
  const zim = await L.openZim(L.bytesReader(zimBytes));
  eq(zim.metadata.Title, 'Synthetic Test Library', 'metadata parsed');
  eq(zim.header.entryCount, ARTICLES.length, 'entry count');
  const found = await L.searchTitles(zim, 'jose'); // diacritic-insensitive
  eq(found.results.length, 1, 'Spanish title found without accent');
  ok(found.results[0].title.includes('José'), 'Spanish title intact');
  const pride = await L.searchTitles(zim, 'pride');
  const article = await L.readArticle(zim, pride.results[0]);
  ok(article.html.includes('truth universally'), 'article read offline');
  const quijote = await L.readArticle(zim, found.results[0]);
  ok(!/<script/i.test(quijote.html) && !/onclick/i.test(quijote.html), 'XSS stripped');
  ok(!/tracker\.example/.test(quijote.html), 'external loads stripped');
  ok(quijote.html.includes('data-zim-path="Pride_and_Prejudice"'), 'relative link kept in-app');
  const trav = await L.searchTitles(zim, 'traversal');
  eq(L.safeFileName(trav.results[0].title), 'Traversal-Title', 'traversal title safe as filename');
  global.fetch = realFetch;

  /* hostile ZIMs */
  await assert.rejects(() => L.openZim(L.bytesReader(new Uint8Array(10))), /too small/); count++;
  const corrupt = zimBytes.slice(); corrupt[0] = 0;
  await assert.rejects(() => L.openZim(L.bytesReader(corrupt)), /bad magic/); count++;
  const truncated = zimBytes.subarray(0, zimBytes.length - 100);
  const tz = await L.openZim(L.bytesReader(truncated)).catch(e => e);
  if (!(tz instanceof Error)) {
    const r = await L.searchTitles(tz, 'pride');
    await assert.rejects(() => L.readArticle(tz, r.results[0])); count++;
  } else count++;
  const compressed = await L.openZim(L.bytesReader(buildZim(ARTICLES, { compression: 5 })));
  const cf = await L.searchTitles(compressed, 'pride');
  await assert.rejects(() => L.readArticle(compressed, cf.results[0]),
    e => e.code === 'compressed' && /Kiwix reader/.test(e.message) && /never|not faked|Nothing was faked/i.test(e.message));
  count++;

  /* kit manifest math + checklist + verify receipt */
  const kit = L.buildKit([L.CATALOGUE.find(p => p.id === 'wikimed-en-mini'),
                          L.CATALOGUE.find(p => p.id === 'gutenberg-en-fiction')]);
  eq(kit.manifest.totalBytes, 174350854 + 14537394839, 'kit total math');
  ok(kit.manifest.fat32Warning, 'fat32 warning for >4GB pack');
  ok(kit.readme.includes('exFAT') && kit.readme.includes('airplane'), 'readme exFAT+airplane');
  ok(kit.manifest.items.every(i => i.sha256 && i.licence), 'kit sha+licence list');
  ok(L.AIRPLANE_CHECKLIST.length >= 6, 'checklist steps');
  const receipt = L.verifyReceipt({ id: 'x', sha256: payloadSha }, payloadSha, payload.length);
  ok(receipt.ok && /Verified/.test(receipt.verdict), 'verify receipt ok');
  ok(!L.verifyReceipt({ id: 'x', sha256: payloadSha }, 'f'.repeat(64)).ok, 'verify mismatch');
  ok(/3-2-1/.test(L.BACKUP_NOTE) && /#236/.test(L.BACKUP_NOTE), 'backup note + PR236 labelled');
  const ready = L.offlineReady({ a: { state: 'done', receipt: { ok: true, packId: 'a', fileName: 'a.zim', sizeBytes: 1, sha256: payloadSha } },
                                 b: { state: 'error', receipt: { ok: false } } });
  eq(ready.length, 1, 'airplane-ready only verified done packs');
  { // generated kit file through manager shape
    const sink = memorySink();
    const r = await L.saveGeneratedFile('kit.json', kit.manifestJson, sink);
    eq(r.sha256, crypto.createHash('sha256').update(kit.manifestJson).digest('hex'), 'kit file sha receipt');
  }
  console.log(`offline-library: ${count} assertions OK`);
})().catch(err => { console.error(err); process.exit(1); });

// Lazy wiring + CSP honesty (correction -> check): the panel/core load
// on first use, and the exact Kiwix hosts the in-app download fetches
// are allowed by connect-src (otherwise the download could never run).
const fs2 = require('node:fs'), path2 = require('node:path');
const read2 = n => fs2.readFileSync(path2.join(__dirname,'../..',n),'utf8');
const index2 = read2('outputs/ThingsBook/index.html');
assert.doesNotMatch(index2, /<script src="vendor\/offline-library(-ui)?\.js"/, 'offline library loads on first use');
assert.match(read2('outputs/ThingsBook/app.js'), /sc\.src='vendor\/offline-library-ui\.js'/, 'app.js lazy-loads the panel');
assert.match(index2, /connect-src[^"]*https:\/\/lb\.download\.kiwix\.org/, 'pack download host allowed by CSP');
assert.match(index2, /connect-src[^"]*https:\/\/library\.kiwix\.org/, 'catalogue host allowed by CSP');
assert.doesNotMatch(read2('outputs/ThingsBook/vendor/offline-library-ui.js'), /\.innerHTML\s*=/, 'panel is DOM-built');
