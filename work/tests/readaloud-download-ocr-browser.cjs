// Offline narration downloads cover scanned PDF pages, in real Chromium:
// a download recognises a page with no text layer on the device, caches its
// audio like any other page, saves the recognised text with the book, and
// reports how many scanned pages were recognised. A second download
// re-synthesises nothing. Recognition and the Piper bridge are stubbed;
// the real Tesseract engine and Piper binary are not run. Skips without Playwright.
'use strict';
let chromium; try { ({chromium} = require('playwright')); } catch { console.log('SKIP: Playwright is not installed.'); process.exit(0); }
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const assert = require('node:assert/strict');
const {serve, cleanup, syntheticPdf} = require('./browser-helpers.cjs');
const app = path.resolve(process.argv[2] || path.join(__dirname, '../../outputs/ThingsBook'));
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'tb-readaloud-ocr-'));

async function until(page, check, arg, timeout = 30000) { const end = Date.now() + timeout; for (;;) { const value = await page.evaluate(check, arg); if (value) return value; if (Date.now() > end) throw new Error(`Timed out waiting for: ${check}`); await new Promise(r => setTimeout(r, 100)); } }

async function main() {
  await serve(app);
  const context = await chromium.launchPersistentContext(profile, {headless:true, viewport:{width:1280, height:720}});
  const page = context.pages()[0] || await context.newPage();
  page.on('dialog', d => d.accept());
  const errors = []; page.on('pageerror', e => errors.push(`${e.name}: ${e.message}`));
  await page.goto('http://127.0.0.1:8765/');
  await page.waitForFunction(() => typeof db !== 'undefined' && !!db, null, {timeout:20000});
  await page.evaluate(() => { $('password').value = $('confirm-password').value = 'Download OCR test 1'; return unlock({preventDefault(){}}); });
  await page.waitForFunction(() => !!key);
  const report = [];

  // The fake desktop bridge: a Piper voice that records every synthesis and
  // keeps the audio in a Map, so the test can see what was spoken and what
  // was already cached.
  await page.evaluate(() => {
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
    // The recognition engine, stubbed: every scanned page reads as one
    // sentence naming its call, so the test can tell which pages were read.
    window.__ocrCalls = [];
    window.ThingsOCR = {
      recognize: async () => { const n = window.__ocrCalls.length + 1; window.__ocrCalls.push(n); return {text: `Recognized scan text number ${n}.`, confidence: 88}; },
      cancel() {}, reset() {},
    };
  });

  // Three pages: page 1 has a text layer, pages 2 and 3 are scans (a grey
  // rectangle, no text layer).
  await page.setInputFiles('#book-files', {name:'Scanned Book.pdf', mimeType:'application/pdf', buffer:syntheticPdf(3, 1024, [2, 3])});
  await page.evaluate(() => upload({preventDefault(){}}));
  const id = await until(page, () => books[0]?.id);
  await page.evaluate(id => readBook(id), id);
  await until(page, () => ThingsReader.context()?.pdf && !ThingsReader.context()?.loading && !!document.querySelector('.pdf-transcript-label'));
  assert.doesNotMatch(await page.evaluate(() => document.querySelector('.pdf-transcript-label').textContent), /RECOGNIZED/, 'page 1 is a text page, not a recognised scan');

  // The free voice, then the download: it must recognise both scanned pages
  // and cache their audio instead of stopping at the first scan.
  await page.evaluate(() => { const ctx = ThingsReader.context(); ctx.progress.listening = null; ctx.progress.voice = 'piper:en_US-lessac-medium'; });
  await page.evaluate(() => ThingsReader.jump(0, 0));
  await until(page, () => $('narrator-voice').value.startsWith('piper:'));
  await page.evaluate(() => $('narrator-download').click());
  await until(page, () => /Offline narration ready/.test($('narrator-download-status').textContent), null, 30000);
  const status = await page.evaluate(() => $('narrator-download-status').textContent);
  assert.match(status, /2 scanned pages recognised/, `the download says how many scans it recognised (${status})`);
  assert.equal(await page.evaluate(() => window.__ocrCalls.length), 2, 'both scanned pages were recognised once');
  const spoken = await page.evaluate(() => window.__piperCalls.map(c => c.text).join(' '));
  assert(spoken.includes('Recognized scan text number 1'), 'the first scanned page was synthesised');
  assert(spoken.includes('Recognized scan text number 2'), 'the second scanned page was synthesised');
  const savedState = await page.evaluate(() => ThingsReader.context().progress.narrationDownload);
  assert.equal(savedState.state, 'complete', 'the per-book download state is complete');
  assert.equal(savedState.recognized, 2, 'the saved state records two recognised pages');
  assert.equal(savedState.skipped, 0, 'no scanned page was skipped');
  report.push('a download recognises scanned PDF pages, caches their audio, and reports the count');

  // The recognised text is saved with the book: turning to a scanned page
  // afterwards shows it, labelled as recognised text.
  await page.evaluate(() => ThingsReader.jump(1));
  await until(page, () => [...document.querySelectorAll('#reader-content .reading-article p')].map(p => p.textContent).join(' ').includes('Recognized scan text'));
  assert.match(await page.evaluate(() => document.querySelector('.pdf-transcript-label').textContent), /RECOGNIZED PAGE TEXT/);
  report.push('recognised text from the download is saved with the book and shown on the page');

  // A second download finds everything cached: no new synthesis, and no
  // recognition runs again for pages already recognised.
  await page.evaluate(() => { window.__piperCalls = []; });
  await page.evaluate(() => ThingsReader.jump(0, 0));
  await page.evaluate(() => $('narrator-download').click());
  await until(page, () => /Offline narration ready/.test($('narrator-download-status').textContent), null, 30000);
  assert.equal(await page.evaluate(() => window.__piperCalls.length), 0, 'a second download re-synthesises nothing');
  assert.equal(await page.evaluate(() => window.__ocrCalls.length), 2, 'a second download recognises nothing again');
  report.push('a second download re-makes nothing and recognises nothing again');

  // A page the engine cannot read is skipped, never failing the book: forget
  // the recognised pages, make recognition reject on the first scanned page
  // (as it does when a language is chosen with no local .traineddata file),
  // and the download still completes with that page counted as skipped.
  await page.evaluate(() => { ThingsReader.context().ocrPages?.clear(); window.__ocrCalls = []; window.__piperCalls = [];
    window.ThingsOCR.recognize = async () => { const n = window.__ocrCalls.length + 1; window.__ocrCalls.push(n);
      if (n === 1) throw new Error('Choose the local spa.traineddata file for this language.');
      return {text: 'Recognized scan text after a failure.', confidence: 88}; }; });
  await page.evaluate(() => $('narrator-download').click());
  await until(page, () => /Offline narration ready/.test($('narrator-download-status').textContent), null, 30000);
  const failStatus = await page.evaluate(() => $('narrator-download-status').textContent);
  assert.match(failStatus, /1 scanned page recognised, 1 could not be read/, `the download reports the skipped page (${failStatus})`);
  assert.equal(await page.evaluate(() => window.__ocrCalls.length), 2, 'both scanned pages were attempted');
  const failSpoken = await page.evaluate(() => window.__piperCalls.map(c => c.text).join(' '));
  assert(failSpoken.includes('Recognized scan text after a failure'), 'the readable scanned page was still synthesised');
  const failState = await page.evaluate(() => ThingsReader.context().progress.narrationDownload);
  assert.equal(failState.state, 'complete', 'the download completes despite the unreadable page');
  assert.equal(failState.recognized, 1, 'the saved state records one recognised page');
  assert.equal(failState.skipped, 1, 'the saved state records one skipped page');
  report.push('a scanned page recognition rejects on is skipped and the download still completes');

  await page.evaluate(() => { ThingsReader.stop(); delete window.ThingsBookDesktop; });
  await page.evaluate(() => closeReader());
  assert.deepEqual(errors, [], `page errors: ${JSON.stringify(errors)}`);
  await context.close();
  console.log('PASS: offline download recognises scanned PDF pages:\\n  - ' + report.join('\\n  - '));
}
main().then(() => { cleanup(profile); process.exit(0); }, error => { console.error(error); cleanup(profile); process.exit(1); });
