// Free read-aloud pipeline, round 3, in real Chromium: a pronunciation
// dictionary changes what the free voice says (not what the page shows),
// a plain-text import strips page numbers and running headers and says so,
// and an offline download fills the audio cache without re-synthesising
// what is already there. Skips without Playwright.
'use strict';
let chromium; try { ({chromium} = require('playwright')); } catch { console.log('SKIP: Playwright is not installed.'); process.exit(0); }
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const assert = require('node:assert/strict');
const {serve, cleanup} = require('./browser-helpers.cjs');
const app = path.resolve(process.argv[2] || path.join(__dirname, '../../outputs/ThingsBook'));
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'tb-readaloud-r3-'));

// Windows line endings, a page number and a repeated running header: all
// three must be gone from the passages the reader shows, and the import
// must say what it skipped. Blank lines separate the paragraphs, so the
// book opens as several passages. Hermione is the pronunciation test word.
const TXT = 'THE SECRET GARDEN\r\n\r\nChapter One\r\n\r\n12\r\n\r\nHermione walked into the garden and looked at the old stone wall.\r\n\r\nTHE SECRET GARDEN\r\n\r\nThe garden was quiet, and the rain had stopped falling on the leaves.\r\n\r\nPage 13\r\n\r\nTHE SECRET GARDEN\r\n\r\nHermione smiled at the blackbird singing in the tall green tree.\r\n';

async function until(page, check, arg, timeout = 20000) { const end = Date.now() + timeout; for (;;) { const value = await page.evaluate(check, arg); if (value) return value; if (Date.now() > end) throw new Error(`Timed out waiting for: ${check}`); await new Promise(r => setTimeout(r, 100)); } }

async function main() {
  await serve(app);
  const context = await chromium.launchPersistentContext(profile, {headless:true, viewport:{width:1280, height:720}});
  const page = context.pages()[0] || await context.newPage();
  page.on('dialog', d => d.accept());
  const errors = []; page.on('pageerror', e => errors.push(`${e.name}: ${e.message}`));
  await page.goto('http://127.0.0.1:8765/');
  await page.waitForFunction(() => typeof db !== 'undefined' && !!db, null, {timeout:20000});
  await page.evaluate(() => { $('password').value = $('confirm-password').value = 'Read-aloud round 3 test 1'; return unlock({preventDefault(){}}); });
  await page.waitForFunction(() => !!key);
  const report = [];
  const open = async id => { await page.evaluate(id => readBook(id), id); await until(page, () => !ThingsReader.context()?.loading && document.querySelectorAll('#reader-content .reader-passage').length > 0); };

  // The fake desktop bridge: a Piper voice that records every synthesis and
  // keeps the audio in a Map, so the test can see what was spoken and what
  // was already cached.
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
    // The pronunciation dictionary, as the profile bridge would hold it.
    window.ThingsPronunciation = {
      load: () => Promise.resolve(window.__pronunciation || []),
      save: entries => { window.__pronunciation = entries; return Promise.resolve(); },
    };
  });

  // Smart imports: a plain-text book opens without its page numbers and
  // running header, and the import says what it skipped. The fake desktop
  // bridge and the pronunciation dictionary are installed before the book
  // opens, so the reader loads the dictionary when it opens.
  await installPiperDesktop();
  await page.evaluate(() => { window.__pronunciation = [{word: 'Hermione', say: 'Her-my-oh-nee'}]; });
  await page.setInputFiles('#book-files', [{name:'Garden.txt', mimeType:'text/plain', buffer:Buffer.from(TXT)}]);
  await page.evaluate(() => upload({preventDefault(){}}));
  await until(page, () => books.length === 1);
  const bookId = await page.evaluate(() => books[0].id);
  await open(bookId);
  const shown = await page.evaluate(() => [...document.querySelectorAll('#reader-content .reader-passage')].map(p => p.textContent));
  assert(shown.length >= 3, `the book opens as passages (${shown.length})`);
  assert(shown.every(t => !/THE SECRET GARDEN/.test(t)), 'the running header is not shown');
  assert(shown.every(t => !/^12$|^Page 13$/m.test(t)), 'the page numbers are not shown');
  assert(shown.some(t => t.includes('Hermione walked into the garden')), 'the prose itself is kept');
  assert.match(await page.evaluate(() => $('reader-message').textContent), /Smart import skipped/, 'the import says what it skipped on first open');
  assert.equal(await page.evaluate(() => ThingsReader.context().progress.smartImport), await page.evaluate(() => $('reader-message').textContent), 'the import summary is recorded with the book');
  assert.equal(await page.evaluate(() => $('narrator-pronunciation').value.trim()), 'Hermione = Her-my-oh-nee', 'the dictionary loads into its editor');
  report.push('a plain-text import strips page numbers and running headers, and says what it skipped');

  // Pronunciation: the dictionary changes what the free voice says, and
  // the page text itself never changes.
  await page.evaluate(() => { const ctx = ThingsReader.context(); ctx.progress.listening = null; ctx.progress.voice = 'piper:en_US-lessac-medium'; });
  await page.evaluate(() => ThingsReader.jump(0, 0));
  await page.click('#narrator-play');
  // The first passage has no Hermione in it; reading moves on to the next
  // passage, so wait until a synthesised chunk carries the pronunciation.
  await until(page, () => window.__piperCalls.some(c => c.text.includes('Her-my-oh-nee')), null, 15000);
  const spoken = await page.evaluate(() => window.__piperCalls.map(c => c.text).join(' '));
  assert(spoken.includes('Her-my-oh-nee'), `the free voice says the dictionary pronunciation (${spoken.slice(0, 120)})`);
  assert(!spoken.includes('Hermione'), 'the free voice does not say the written form');
  const stillShown = await page.evaluate(() => [...document.querySelectorAll('#reader-content .reader-passage')].map(p => p.textContent).join(' '));
  assert(stillShown.includes('Hermione'), 'the page text still shows the written word');
  report.push('a pronunciation entry changes what the free voice says, not what the page shows');
  // The highlight box is fixed to the viewport now, not positioned inside
  // the passage host.
  await until(page, () => !!document.querySelector('#reader-word-highlight'));
  const boxPosition = await page.evaluate(() => { const el = document.querySelector('#reader-word-highlight'); return el ? getComputedStyle(el).position : null; });
  assert.equal(boxPosition, 'fixed', 'the word highlight box is fixed to the viewport');
  report.push('the word highlight box is fixed to the viewport');
  await page.evaluate(() => ThingsReader.stop());

  // Offline downloads: the whole book's narration is generated once into
  // the cache, and a second download synthesises nothing new.
  await page.evaluate(() => { window.__piperCalls = []; window.__piperCache.clear(); });
  await page.evaluate(() => $('narrator-download').click());
  await until(page, () => /Offline narration ready/.test($('narrator-download-status').textContent), null, 30000);
  const firstCalls = await page.evaluate(() => window.__piperCalls.length);
  const cached = await page.evaluate(() => window.__piperCache.size);
  assert(firstCalls > 0, 'the download synthesised the book');
  assert(cached >= firstCalls, 'every synthesised chunk is in the cache');
  assert.match(await page.evaluate(() => $('narrator-download-status').textContent), /Offline narration ready: \d+ of \d+ passages cached/, 'the download reports its state');
  const savedState = await page.evaluate(() => ThingsReader.context().progress.narrationDownload);
  assert.equal(savedState.state, 'complete', 'the per-book download state is complete');
  assert.equal(savedState.ready, savedState.total, 'every chunk is ready');
  await page.evaluate(() => $('narrator-download').click());
  await until(page, () => /Offline narration ready/.test($('narrator-download-status').textContent), null, 30000);
  assert.equal(await page.evaluate(() => window.__piperCalls.length), firstCalls, 'a second download re-synthesises nothing');
  report.push('an offline download caches the whole book once, and a second download re-makes nothing');
  await page.evaluate(() => { ThingsReader.stop(); delete window.ThingsBookDesktop; });
  await page.evaluate(() => closeReader());

  assert.deepEqual(errors, []);
  await context.close();
  console.log('PASS: free read-aloud round 3 in Chromium:\n  - ' + report.join('\n  - '));
}
main().then(() => { cleanup(profile); process.exit(0); }, error => { console.error(error); cleanup(profile); process.exit(1); });
