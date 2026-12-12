'use strict';
// Free read-aloud pipeline, in real Chromium: the export button joins the
// book's cached narration into one WAV file and hands it to the download,
// and with nothing cached it says so instead of saving an empty file.
// Skips without Playwright.
let chromium; try { ({chromium} = require('playwright')); } catch { console.log('SKIP: Playwright is not installed.'); process.exit(0); }
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const assert = require('node:assert/strict');
const {serve, cleanup} = require('./browser-helpers.cjs');
const app = path.resolve(process.argv[2] || path.join(__dirname, '../../outputs/ThingsBook'));
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'tb-readaloud-export-'));

// Three short passages: one narration chunk each.
const TXT = 'Chapter One\r\n\r\nThe garden was quiet, and the rain had stopped falling on the leaves.\r\n\r\nHermione walked into the garden and looked at the old stone wall.\r\n\r\nThe blackbird sang in the tall green tree above the garden wall.\r\n';

async function until(page, check, arg, timeout = 20000) { const end = Date.now() + timeout; for (;;) { const value = await page.evaluate(check, arg); if (value) return value; if (Date.now() > end) throw new Error(`Timed out waiting for: ${check}`); await new Promise(r => setTimeout(r, 100)); } }

async function main() {
  await serve(app);
  const context = await chromium.launchPersistentContext(profile, {headless:true, viewport:{width:1280, height:720}});
  const page = context.pages()[0] || await context.newPage();
  page.on('dialog', d => d.accept());
  const errors = []; page.on('pageerror', e => errors.push(`${e.name}: ${e.message}`));
  await page.goto('http://127.0.0.1:8765/');
  await page.waitForFunction(() => typeof db !== 'undefined' && !!db, null, {timeout:20000});
  await page.evaluate(() => { $('password').value = $('confirm-password').value = 'Read-aloud export test 1'; return unlock({preventDefault(){}}); });
  await page.waitForFunction(() => !!key);
  const report = [];
  const open = async id => { await page.evaluate(id => readBook(id), id); await until(page, () => !ThingsReader.context()?.loading && document.querySelectorAll('#reader-content .reader-passage').length > 0); };

  // The fake desktop bridge: a Piper voice that keeps the audio in a Map,
  // so the test can see what was cached. Every chunk is the same WAV:
  // 44-byte header + 4410 bytes of samples.
  const installPiperDesktop = () => page.evaluate(() => {
    window.__piperCalls = [];
    window.__piperCache = new Map();
    const wav = (() => { const buf = new ArrayBuffer(44 + 2205 * 2), v = new DataView(buf);
      const ws = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
      ws(0, 'RIFF'); v.setUint32(4, 36 + 2205 * 2, true); ws(8, 'WAVE'); ws(12, 'fmt ');
      v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
      v.setUint32(24, 22050, true); v.setUint32(28, 44100, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true);
      ws(36, 'data'); v.setUint32(40, 2205 * 2, true);
      return new Uint8Array(buf); })();
    window.ThingsBookDesktop = {
      customVoices: () => Promise.resolve([]),
      voices: () => Promise.resolve([]),
      readaloudCacheGet: key => Promise.resolve(window.__piperCache.get(key) ?? null),
      readaloudCachePut: (key, audio) => { window.__piperCache.set(key, audio); return Promise.resolve(); },
      readaloudCacheDelete: key => { window.__piperCache.delete(key); return Promise.resolve(); },
      readaloudCacheKeys: () => Promise.resolve([...window.__piperCache.entries()].map(([key, audio]) => ({key, bytes: audio.length, mtimeMs: Date.now()}))),
      piperSynthesize: (text, voiceId) => { window.__piperCalls.push({text, voiceId}); return Promise.resolve(wav); },
      stopSpeech() {},
    };
  });

  await installPiperDesktop();
  await page.setInputFiles('#book-files', [{name:'Garden.txt', mimeType:'text/plain', buffer:Buffer.from(TXT)}]);
  await page.evaluate(() => upload({preventDefault(){}}));
  await until(page, () => books.length === 1);
  const bookId = await page.evaluate(() => books[0].id);
  await open(bookId);

  // The export button sits beside the download button, on desktop only.
  assert.equal(await page.evaluate(() => $('narrator-download-row').hidden), false, 'the download row shows on desktop');
  assert(await page.evaluate(() => !!$('narrator-export')), 'the export button exists');

  // Download the narration first, so there is cached audio to export.
  await page.evaluate(() => $('narrator-download').click());
  const ready = await until(page, () => { const m = /Offline narration ready: (\d+) of (\d+) passages cached/.exec($('narrator-download-status').textContent); return m && {ready: Number(m[1]), total: Number(m[2])}; }, null, 30000);
  assert(ready.ready > 0 && ready.ready === ready.total, `the whole book is cached (${ready.ready} of ${ready.total})`);

  // Capture the file the reader hands to the download instead of saving it.
  await page.evaluate(() => { window.__exported = null; window.downloadBlob = async (blob, filename) => { window.__exported = {filename, type: blob.type, bytes: [...new Uint8Array(await blob.arrayBuffer())]}; }; });
  await page.evaluate(() => $('narrator-export').click());
  await until(page, () => /Exported \d+ of \d+ passages as one WAV file/.test($('narrator-export-status').textContent), null, 30000);
  const exported = await page.evaluate(() => window.__exported);
  assert(exported, 'the export handed a file to the download');
  assert.match(exported.filename, /-narration\.wav$/, `the file is named for the book (${exported.filename})`);
  assert.equal(exported.type, 'audio/wav');
  const bytes = Buffer.from(exported.bytes);
  assert.equal(bytes.subarray(0, 4).toString(), 'RIFF', 'the file is a WAV');
  assert.equal(bytes.subarray(8, 12).toString(), 'WAVE');
  assert.equal(bytes.readUInt32LE(40), ready.total * 4410, `the file holds every cached chunk (${ready.total} chunks)`);
  assert.equal(bytes.length, 44 + ready.total * 4410, 'the header size matches the file');
  assert.match(await page.evaluate(() => $('narrator-export-status').textContent), new RegExp(`Exported ${ready.total} of ${ready.total} passages as one WAV file`), 'the export reports its counts');
  report.push('the export joins the cached narration into one WAV file and offers it as a download');

  // With nothing cached, the export says so and saves no file.
  await page.evaluate(() => { window.__piperCache.clear(); window.__exported = null; });
  await page.evaluate(() => $('narrator-export').click());
  await until(page, () => /Nothing to export yet/.test($('narrator-export-status').textContent), null, 30000);
  assert.equal(await page.evaluate(() => window.__exported), null, 'no file is offered when nothing is cached');
  report.push('with nothing cached, the export says so instead of saving an empty file');

  await page.evaluate(() => { ThingsReader.stop(); delete window.ThingsBookDesktop; });
  await page.evaluate(() => closeReader());

  assert.deepEqual(errors, []);
  await context.close();
  console.log('PASS: narration audio export in Chromium:\n  - ' + report.join('\n  - '));
}
main().then(() => { cleanup(profile); process.exit(0); }, error => { console.error(error); cleanup(profile); process.exit(1); });
