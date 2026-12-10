// Free read-aloud pipeline, round 4, in real Chromium: quoted speech is
// read in its character's free offline voice while narration keeps the
// narrator voice, a character's voice can be changed per book, a character
// voice whose files are not installed falls back to the narrator voice
// (cached under the narrator voice), and the page text never changes.
// Skips without Playwright.
'use strict';
let chromium; try { ({chromium} = require('playwright')); } catch { console.log('SKIP: Playwright is not installed.'); process.exit(0); }
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const assert = require('node:assert/strict');
const {serve, cleanup} = require('./browser-helpers.cjs');
const app = path.resolve(process.argv[2] || path.join(__dirname, '../../outputs/ThingsBook'));
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'tb-readaloud-r4-'));

// Two characters, one pronoun speaker, and narration between the lines, so
// the cast, the switch and the narrator can each be seen. Blank lines
// separate the paragraphs, so the book opens as several passages.
const TXT = 'Chapter One\r\n\r\nElizabeth walked into the garden and looked at the old stone wall.\r\n\r\n"It is a fine morning," she said. "Shall we walk to the village today?"\r\n\r\nThe garden was quiet, and the rain had stopped falling on the leaves.\r\n\r\n"I cannot agree," said Mr. Darcy. "You must be mistaken about the whole matter."\r\n';

async function until(page, check, arg, timeout = 20000) { const end = Date.now() + timeout; for (;;) { const value = await page.evaluate(check, arg); if (value) return value; if (Date.now() > end) throw new Error(`Timed out waiting for: ${check}`); await new Promise(r => setTimeout(r, 100)); } }

async function main() {
  await serve(app);
  const context = await chromium.launchPersistentContext(profile, {headless:true, viewport:{width:1280, height:720}});
  const page = context.pages()[0] || await context.newPage();
  page.on('dialog', d => d.accept());
  const errors = []; page.on('pageerror', e => errors.push(`${e.name}: ${e.message}`));
  await page.goto('http://127.0.0.1:8765/');
  await page.waitForFunction(() => typeof db !== 'undefined' && !!db, null, {timeout:20000});
  await page.evaluate(() => { $('password').value = $('confirm-password').value = 'Read-aloud round 4 test 1'; return unlock({preventDefault(){}}); });
  await page.waitForFunction(() => !!key);
  const report = [];
  const open = async id => { await page.evaluate(id => readBook(id), id); await until(page, () => !ThingsReader.context()?.loading && document.querySelectorAll('#reader-content .reader-passage').length > 0); };

  // The fake desktop bridge: a Piper voice that records every synthesis
  // (with the model id it was asked for) and keeps the audio in a Map, so
  // the test can see which voice said what and what was already cached.
  // Setting window.__rejectVoice to a model id makes that voice fail as a
  // missing model file, the way the real bridge reports it.
  const installPiperDesktop = () => page.evaluate(() => {
    window.__piperCalls = [];
    window.__piperCache = new Map();
    window.__rejectVoice = null;
    // Every reader message, in order: the "not installed" notice is
    // transient (later passages overwrite it), so the test reads history.
    window.__messages = [];
    new MutationObserver(() => { const t = document.querySelector('#reader-message')?.textContent; if (t) window.__messages.push(t); }).observe(document.querySelector('#reader-message'), {childList: true, characterData: true, subtree: true});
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
      piperSynthesize: (text, voiceId) => {
        window.__piperCalls.push({text, voiceId});
        if (window.__rejectVoice && voiceId === window.__rejectVoice) return Promise.reject(new Error('The free voice file is missing. Install it first.'));
        return Promise.resolve(wav);
      },
      stopSpeech() {},
    };
    window.ThingsPronunciation = {load: () => Promise.resolve([]), save: () => Promise.resolve()};
  });

  await installPiperDesktop();
  await page.setInputFiles('#book-files', [{name:'Garden.txt', mimeType:'text/plain', buffer:Buffer.from(TXT)}]);
  await page.evaluate(() => upload({preventDefault(){}}));
  await until(page, () => books.length === 1);
  const bookId = await page.evaluate(() => books[0].id);
  await open(bookId);
  const shown = await page.evaluate(() => [...document.querySelectorAll('#reader-content .reader-passage')].map(p => p.textContent));
  assert(shown.some(t => t.includes('"It is a fine morning,"')), 'the dialogue is shown on the page');

  // The character editor lists the speakers of this chapter, each cast to
  // a distinct free voice, with narration keeping the narrator voice.
  const cast = await page.evaluate(() => [...document.querySelectorAll('#narrator-characters select')].map(select => ({speaker: select.previousElementSibling?.textContent, voice: select.value})));
  assert.deepEqual(cast.map(c => c.speaker), ['she', 'Mr. Darcy'], 'the chapter’s speakers are listed');
  assert.equal(cast[0].voice, 'piper:en_US-amy-medium', 'the first character gets the first voice');
  assert.equal(cast[1].voice, 'piper:en_US-ryan-medium', 'the second character gets the second voice');
  assert.notEqual(cast[0].voice, cast[1].voice, 'two characters never share a voice');
  report.push('the character editor lists the chapter’s speakers, each with a distinct free voice');

  // Narration switches voice at speaker changes: dialogue in the
  // character's voice, narration in the narrator voice, page text unchanged.
  await page.evaluate(() => { const ctx = ThingsReader.context(); ctx.progress.listening = null; ctx.progress.voice = 'piper:en_US-lessac-medium'; });
  await page.evaluate(() => ThingsReader.jump(0, 0));
  await page.click('#narrator-play');
  await until(page, () => window.__piperCalls.some(c => c.text.includes('It is a fine morning') && c.voiceId === 'en_US-amy-medium'), null, 20000);
  await until(page, () => window.__piperCalls.some(c => c.text.includes('I cannot agree') && c.voiceId === 'en_US-ryan-medium'), null, 20000);
  const calls = await page.evaluate(() => window.__piperCalls);
  const spokenBy = text => calls.find(c => c.text.includes(text))?.voiceId;
  assert.equal(spokenBy('It is a fine morning'), 'en_US-amy-medium', 'her line is read in her voice');
  assert.equal(spokenBy('I cannot agree'), 'en_US-ryan-medium', 'his line is read in his voice');
  assert.equal(spokenBy('The garden was quiet'), 'en_US-lessac-medium', 'narration keeps the narrator voice');
  assert.equal(spokenBy('she said'), 'en_US-lessac-medium', 'the attribution is narration, not dialogue');
  const stillShown = await page.evaluate(() => [...document.querySelectorAll('#reader-content .reader-passage')].map(p => p.textContent).join(' '));
  assert(stillShown.includes('"It is a fine morning,"'), 'the page text still shows the dialogue');
  assert(stillShown.includes('"I cannot agree,"'), 'the page text still shows his line');
  report.push('dialogue is read in its character’s voice and narration in the narrator’s, with the page text unchanged');
  await page.evaluate(() => ThingsReader.stop());

  // A character's voice can be changed for this book, and the next play
  // uses the new voice.
  await page.evaluate(() => {
    const select = [...document.querySelectorAll('#narrator-characters select')].find(s => s.previousElementSibling?.textContent === 'Mr. Darcy');
    select.value = 'piper:en_US-joe-medium';
    select.dispatchEvent(new Event('change'));
  });
  assert.equal(await page.evaluate(() => ThingsReader.context().progress.characterVoices['Mr. Darcy']), 'piper:en_US-joe-medium', 'the new voice is saved with the book');
  await page.evaluate(() => { window.__piperCalls = []; const ctx = ThingsReader.context(); ctx.progress.listening = null; });
  await page.evaluate(() => ThingsReader.jump(0, 0));
  await page.click('#narrator-play');
  await until(page, () => window.__piperCalls.some(c => c.text.includes('I cannot agree') && c.voiceId === 'en_US-joe-medium'), null, 20000);
  assert.equal(await page.evaluate(() => window.__piperCalls.find(c => c.text.includes('I cannot agree'))?.voiceId), 'en_US-joe-medium', 'his line is now read in the chosen voice');
  report.push('changing a character’s voice in the editor changes the voice that reads them');
  await page.evaluate(() => ThingsReader.stop());

  // A character voice whose files are not installed falls back to the
  // narrator voice: the line is still read, playback carries on to the
  // next line, the reader says the voice is not installed, and the audio is
  // cached under the narrator voice — never under the missing one.
  await page.evaluate(() => { window.__rejectVoice = 'en_US-amy-medium'; window.__piperCalls = []; window.__piperCache.clear(); const ctx = ThingsReader.context(); ctx.progress.listening = null; });
  await page.evaluate(() => ThingsReader.jump(0, 0));
  await page.click('#narrator-play');
  await until(page, () => window.__piperCalls.some(c => c.text.includes('It is a fine morning') && c.voiceId === 'en_US-lessac-medium'), null, 20000);
  await until(page, () => window.__piperCalls.some(c => c.text.includes('I cannot agree')), null, 20000);
  const fallbackCalls = await page.evaluate(() => window.__piperCalls);
  const morningCalls = fallbackCalls.filter(c => c.text.includes('It is a fine morning'));
  assert.deepEqual(morningCalls.map(c => c.voiceId), ['en_US-amy-medium', 'en_US-lessac-medium'], 'the missing voice is tried once, then the line falls back to the narrator voice');
  assert(await page.evaluate(() => window.__messages.some(m => /not installed/.test(m))), 'the reader says the character voice is not installed');
  const cacheKeys = await page.evaluate(() => [...window.__piperCache.keys()]);
  const dialogueKey = await page.evaluate(() => ThingsReadAloudCache.keyFor('piper:en_US-lessac-medium', '"It is a fine morning,"'));
  assert(cacheKeys.includes(dialogueKey), 'the fallback audio is cached under the narrator voice');
  assert(!cacheKeys.some(k => k.startsWith('piper:en_US-amy-medium:')), 'nothing is cached under the missing voice');
  report.push('a missing character voice falls back to the narrator voice, says so, and caches under the narrator voice');
  await page.evaluate(() => ThingsReader.stop());

  // An offline download speaks with the same voices: dialogue cached under
  // the character's voice, narration under the narrator's.
  await page.evaluate(() => { window.__rejectVoice = null; window.__piperCalls = []; window.__piperCache.clear(); });
  await page.evaluate(() => $('narrator-download').click());
  await until(page, () => /Offline narration ready/.test($('narrator-download-status').textContent), null, 30000);
  const downloadCalls = await page.evaluate(() => window.__piperCalls);
  const downloadVoices = [...new Set(downloadCalls.map(c => c.voiceId))];
  assert(downloadVoices.includes('en_US-amy-medium'), 'the download reads her line in her voice');
  assert(downloadVoices.includes('en_US-joe-medium'), 'the download reads his line in the voice chosen for him');
  assert(downloadVoices.includes('en_US-lessac-medium'), 'the download reads narration in the narrator voice');
  assert.equal(await page.evaluate(() => window.__piperCalls.find(c => c.text.includes('It is a fine morning'))?.voiceId), 'en_US-amy-medium', 'the download’s dialogue uses the character voice');
  report.push('an offline download caches each line under the voice that reads it');
  await page.evaluate(() => { ThingsReader.stop(); delete window.ThingsBookDesktop; });
  await page.evaluate(() => closeReader());

  assert.deepEqual(errors, []);
  await context.close();
  console.log('PASS: free read-aloud round 4 in Chromium:\n  - ' + report.join('\n  - '));
}
main().then(() => { cleanup(profile); process.exit(0); }, error => { console.error(error); cleanup(profile); process.exit(1); });
