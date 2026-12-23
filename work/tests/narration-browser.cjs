// Read aloud in real Chromium with a fake offline device voice (each passage "ends" after a few ms):
// long book paragraphs stay whole with their italics; turning a screen, page or chapter while reading
// carries on reading; Follow text never moves the view backwards; Read aloud starts at the screen being
// read; stopping clears the "Reading…" status; a blank PDF page is called blank and whole-book
// narration goes past it. A desktop voice list that never answers, or fails outright, never leaves
// the click silent; a slow-but-finite list does not fail a fast click; a device voice that
// never starts says so. Round 2: the free voice highlights the word being spoken,
// speed runs 0.25x–4x without re-synthesis, the sleep timer arms, and a bookmark
// made while reading keeps the spoken spot. Skips without Playwright.
'use strict';
let chromium; try { ({chromium} = require('playwright')); } catch { console.log('SKIP: Playwright is not installed.'); process.exit(0); }
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const assert = require('node:assert/strict');
const {serve, syntheticPdf, cleanup} = require('./browser-helpers.cjs');
const app = path.resolve(process.argv[2] || path.join(__dirname, '../../outputs/ThingsBook'));
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'tb-narration-'));
// Every sentence is unique (paragraph and sentence number), so spoken text can be found on the page.
let paragraphNumber = 0;
const long = n => { const p = ++paragraphNumber; return `Paragraph ${p} began *slowly* that year. ` + Array.from({length:n}, (_, i) => `Sentence ${p}-${i + 1} walks a little further along the quiet harbour road before the evening bell.`).join(' '); };
const MD = `# Arrival\n\n${long(14)}\n\nA short line.\n\n${[1,2,3,4,5,6].map(() => long(14)).join('\n\n')}\n\n# Departure\n\nThe second chapter opens here.\n\n${[1,2,3].map(() => long(14)).join('\n\n')}\n`;

async function until(page, check, arg, timeout = 20000) { const end = Date.now() + timeout; for (;;) { const value = await page.evaluate(check, arg); if (value) return value; if (Date.now() > end) throw new Error(`Timed out waiting for: ${check}`); await new Promise(r => setTimeout(r, 100)); } }
const fakeVoice = () => {
  // Installed before the app loads: one local voice; every utterance ends shortly after it starts.
  window.__spoken = [];
  class Utterance { constructor(text) { this.text = text; } }
  window.SpeechSynthesisUtterance = Utterance;
  const voice = {voiceURI:'fake-voice', name:'Fake offline voice', localService:true, lang:'en-US'};
  let timer = null;
  Object.defineProperty(window, 'speechSynthesis', {configurable:true, value:{
    paused:false, speaking:false, getVoices:() => [voice], addEventListener() {},
    speak(u) { window.__spoken.push(u.text); if (window.__speakNever) return; setTimeout(() => u.onstart?.(), 0); clearTimeout(timer); timer = setTimeout(() => u.onend?.(), window.__speakMs ?? 40); },
    cancel() { clearTimeout(timer); }, pause() { this.paused = true; }, resume() { this.paused = false; }
  }});
};

async function main() {
  await serve(app);
  const context = await chromium.launchPersistentContext(profile, {headless:true, viewport:{width:1280, height:720}});
  const page = context.pages()[0] || await context.newPage();
  await page.addInitScript(fakeVoice);
  page.on('dialog', d => d.accept());
  const errors = []; page.on('pageerror', e => errors.push(`${e.name}: ${e.message}`));
  await page.goto('http://127.0.0.1:8765/');
  await page.waitForFunction(() => typeof db !== 'undefined' && !!db, null, {timeout:20000});
  await page.evaluate(() => { $('password').value = $('confirm-password').value = 'Narration test password 1'; return unlock({preventDefault(){}}); });
  await page.waitForFunction(() => !!key);
  await page.setInputFiles('#book-files', [{name:'Harbour.md', mimeType:'text/markdown', buffer:Buffer.from(MD)}, {name:'Pages.pdf', mimeType:'application/pdf', buffer:syntheticPdf(4, 1000, [], [2])}]);
  await page.evaluate(() => upload({preventDefault(){}}));
  await until(page, () => books.length === 2);
  const [epub, pdf] = await page.evaluate(() => [books.find(b => b.format === 'EPUB').id, books.find(b => b.format === 'PDF').id]);
  const report = [];
  const open = async id => { await page.evaluate(id => readBook(id), id); await until(page, () => !ThingsReader.context()?.loading && (document.querySelectorAll('#reader-content .reader-passage').length > 0 || !!document.querySelector('#reader-content canvas'))); };

  // Long paragraphs stay whole and keep their italics.
  await open(epub);
  const passages = await page.evaluate(() => [...document.querySelectorAll('#reader-content .reader-passage')].map(p => ({length:p.textContent.length, em:!!p.querySelector('em'), end:p.textContent.trim().slice(-20)})));
  assert.equal(passages.length, 9, 'heading, seven long paragraphs and a short one');
  assert(passages[1].length > 1000 && passages[1].em, `a long paragraph is one passage with its italics (${JSON.stringify(passages[1])})`);
  assert(passages.every(p => /[.!?]$|Arrival$/.test(p.end)), `no passage ends mid-sentence: ${JSON.stringify(passages.map(p => p.end))}`);
  report.push('long book paragraphs stay whole (no mid-sentence splits) and keep their italics');

  // Chapter names come from the book's table of contents.
  assert.deepEqual(await page.evaluate(() => [...$('reader-location').options].map(o => o.textContent)), ['Arrival', 'Departure']);
  // A place saved by 1.14.0, which split long paragraphs into several passages, opens at the same words:
  // old passage 1 + (pieces of the first long paragraph) was "A short line.", now passage 2.
  const firstLong = await page.evaluate(() => document.querySelectorAll('#reader-content .reader-passage')[1].textContent);
  const oldPieces = text => { let count = 1, rest = text; while (rest.length > 650) { let stop = rest.lastIndexOf(' ', 650); if (stop < 200) stop = 650; rest = rest.slice(stop).trim(); if (rest) count++; } return count; };
  await page.evaluate(() => closeReader());
  await page.evaluate(([id, paragraph]) => updateBook(id, {progress:{location:0, paragraph, scroll:0}}), [epub, 1 + oldPieces(firstLong)]);
  await open(epub);
  assert.equal(await page.evaluate(() => ThingsReader.context().paragraph), 2, 'a 1.14.0 saved place maps to the same paragraph');
  report.push('chapter names come from the table of contents, and a place saved by 1.14.0 reopens at the same paragraph');

  // Details in the reader edits the book's title without leaving it.
  await page.evaluate(() => $('reader-details').click());
  await until(page, () => $('detail-dialog').open);
  await page.evaluate(() => { const form = document.querySelector('#book-detail form'); form.querySelector('input').value = 'Harbour Days'; form.requestSubmit(); });
  await until(page, () => !$('detail-dialog').open && $('reader-title').textContent === 'Harbour Days');
  assert.equal(await page.evaluate(id => books.find(b => b.id === id).detailsTidied, epub), 1);
  report.push('"Details" in the reader renames the book and the reader heading follows');

  // Read aloud starts at the screen being looked at.
  // Larger text, so the first long paragraph runs on from screen 1 onto screen 2.
  await page.evaluate(() => { $('reader-size').value = 26; $('reader-size').oninput(); $('reader-layout').value = 'paged'; $('reader-layout').onchange(); });
  await page.waitForTimeout(300);
  // Wait until the page turn has finished scrolling (two equal readings in a row).
  await page.click('#reader-screen-next'); await until(page, () => { const left = $('reader-content').scrollLeft, same = window.__lastLeft === left; window.__lastLeft = left; return same && left >= 1000 && !/^Screen 1 /.test($('reader-screen-status').textContent); });
  const screen = await page.evaluate(() => $('reader-screen-status').textContent);
  assert(await page.evaluate(() => $('reader-content').scrollLeft > 0), 'the next screen is shown');
  assert.doesNotMatch(screen, /^Screen 1 /, 'the screen counter follows the page turn');
  await page.evaluate(() => { window.__speakMs = 400; window.__spoken = []; });
  await page.click('#narrator-play');
  await until(page, () => window.__spoken.length >= 1);
  // Where the first spoken words are: found in the passage text (they may span <em> and plain text).
  const firstOnScreen = await page.evaluate(() => { const spoken = window.__spoken[0].slice(0, 40), view = $('reader-content').getBoundingClientRect();
    for (const node of document.querySelectorAll('#reader-content .reader-passage')) { const at = node.textContent.indexOf(spoken); if (at < 0) continue; const walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT); let seen = 0;
      for (let t = walker.nextNode(); t; t = walker.nextNode()) { if (seen + t.data.length > at) { const r = document.createRange(); r.setStart(t, at - seen); r.setEnd(t, at - seen + 1); const box = r.getClientRects()[0]; return !!box && box.left >= view.left - 2 && box.right <= view.right + 2; } seen += t.data.length; } }
    return false; });
  assert(firstOnScreen, `Read aloud on ${screen} starts with words on that screen, not the saved place (first words: ${await page.evaluate(() => window.__spoken[0].slice(0, 60))})`);
  assert.notEqual(await page.evaluate(() => window.__spoken[0]), 'Arrival', 'not from the start of the chapter');
  report.push(`Read aloud on "${screen}" starts with words on that screen`);

  // Follow text never moves backwards while reading goes on.
  await page.evaluate(() => { window.__speakMs = 30; window.__left = []; window.__watch = setInterval(() => window.__left.push($('reader-content').scrollLeft), 20); });
  await until(page, () => window.__spoken.length >= 14, null, 30000);
  const lefts = await page.evaluate(() => { clearInterval(window.__watch); return window.__left; });
  for (let i = 1; i < lefts.length; i++) assert(lefts[i] >= lefts[i - 1] - 2, `view moved back from ${lefts[i - 1]} to ${lefts[i]}`);
  assert(lefts.at(-1) > lefts[0], `the view followed the reading forward (${lefts[0]} → ${lefts.at(-1)})`);
  report.push(`Follow text only moved forward (${lefts[0]} → ${lefts.at(-1)} px) while reading`);

  // Turning the screen and the chapter while reading keeps reading.
  await page.evaluate(() => { window.__speakMs = 400; });
  await page.click('#reader-screen-next');
  await page.waitForTimeout(150);
  assert.equal(await page.evaluate(() => ThingsReader.isSpeaking()), true, 'next screen keeps reading');
  const before = await page.evaluate(() => window.__spoken.length);
  await until(page, n => window.__spoken.length > n, before);
  await page.evaluate(() => $('reader-next').click());
  await until(page, () => ThingsReader.context().location === 1 && !ThingsReader.context().loading);
  await until(page, () => /Departure|second chapter/.test(window.__spoken.at(-1)));
  assert.equal(await page.evaluate(() => ThingsReader.isSpeaking()), true, 'next chapter keeps reading');
  report.push('turning a screen or chapter while reading carries on reading from the new place');

  // Stopping clears the reading status.
  await page.click('#narrator-stop');
  const message = await page.evaluate(() => $('reader-message').textContent);
  assert.match(message, /stopped/i); assert.doesNotMatch(message, /Reading/);
  report.push(`stopping says "${message}"`);

  // A desktop voice list that never answers must not stall the click: reading still
  // starts promptly with the voices already known.
  await page.evaluate(() => { window.ThingsBookDesktop = {customVoices: () => new Promise(() => {}), voices: () => new Promise(() => {}), stopSpeech() {}}; window.__spoken = []; });
  await page.click('#narrator-play');
  await until(page, () => window.__spoken.length >= 1, null, 15000);
  assert.match(await page.evaluate(() => $('reader-message').textContent), /Reading (aloud|with the device voice matched to)/);
  report.push('a desktop voice list that never answers does not stall the click: reading still starts');
  await page.evaluate(() => ThingsReader.stop());

  // A device voice that never starts must say so instead of sitting silent.
  await page.evaluate(() => { delete window.ThingsBookDesktop; window.__speakNever = true; window.__spoken = []; });
  await page.click('#narrator-play');
  await until(page, () => /The device voice did not start/.test($('reader-message').textContent), null, 20000);
  assert.equal(await page.evaluate(() => ThingsReader.isSpeaking()), false, 'the wedged voice is stopped, not left half-reading');
  report.push('a device voice that never starts says so instead of sitting silent');
  await page.evaluate(() => { window.__speakNever = false; });

  // A pronunciation entry changes what a device voice says, and the
  // Sanctuary highlight still follows the displayed words: the spoken form
  // is not a substring of the passage, so the highlight must be given the
  // displayed words, never the substituted spoken form. The entry is
  // cleared again at the end of this section, so the later free-voice
  // sections still hear the written words.
  await page.evaluate(() => { $('narrator-voice').value = 'device:fake-voice'; $('narrator-pronunciation').value = 'harbour = HAR-ber'; $('narrator-pronunciation-save').click(); window.__spoken = []; window.__speakMs = 1000; });
  await until(page, () => /1 pronunciation saved/.test($('narrator-pronunciation-status').textContent), null, 15000);
  assert.equal(await page.evaluate(() => $('narrator-voice').value), 'device:fake-voice', 'the device voice is selected');
  await page.evaluate(() => { const ctx = ThingsReader.context(); ctx.progress.listening = null; });
  await page.evaluate(() => ThingsReader.jump(1, 1));
  await page.click('#narrator-play');
  await until(page, () => window.__spoken.some(t => t.includes('HAR-ber')) && !!CSS.highlights.get('narration'), null, 15000);
  assert(!await page.evaluate(() => window.__spoken.some(t => t.includes('harbour'))), 'the device voice says the dictionary form, not the written word');
  report.push('a pronunciation entry changes what a device voice says, and its highlight still follows the displayed words');
  await page.evaluate(() => ThingsReader.stop());
  await page.evaluate(() => { $('narrator-pronunciation').value = ''; $('narrator-pronunciation-save').click(); delete window.__speakMs; });
  await until(page, () => /No pronunciations saved/.test($('narrator-pronunciation-status').textContent), null, 15000);
  await page.evaluate(() => closeReader());

  // A desktop voice list that fails outright must say so instead of sitting silent.
  // Fresh page, so no voice is cached from the earlier reading. The free voice is
  // now the fallback, so the failure shown is that it is not connected — the
  // bridge method is missing — and the click still ends visibly, not silently.
  await page.reload();
  await page.waitForFunction(() => typeof db !== 'undefined' && !!db, null, {timeout:20000});
  await page.evaluate(() => { $('password').value = $('confirm-password').value = 'Narration test password 1'; return unlock({preventDefault(){}}); });
  await page.waitForFunction(() => !!key);
  await until(page, () => books.length === 2);
  await page.evaluate(() => { window.ThingsBookDesktop = {customVoices: () => Promise.reject(new Error('voice list failed')), voices: () => Promise.reject(new Error('voice list failed')), readaloudCacheGet: () => Promise.resolve(null), readaloudCachePut: () => Promise.resolve(), readaloudCacheDelete: () => Promise.resolve(), readaloudCacheKeys: () => Promise.resolve([]), stopSpeech() {}}; });
  await open(epub);
  await page.click('#narrator-play');
  await until(page, () => /not connected yet/.test($('reader-message').textContent), null, 15000);
  report.push('a desktop voice list that fails outright says the free voice is not connected instead of sitting silent');
  await page.evaluate(() => { delete window.ThingsBookDesktop; });
  await page.evaluate(() => closeReader());

  // A slow-but-finite desktop voice list must not fail a fast click: with no voice
  // known yet, the click waits briefly for the list instead of failing with a false
  // "no voice" error. The Windows voice answers after 1 s; the click must reach the
  // Windows narration path, not the "No offline narrator" error.
  // Fresh page, so no voice is cached from the earlier reading: with the free voice
  // already known, the click would rightly start with it instead of waiting. The
  // saved voice is the Windows one (a saved pack sample would now rightly refuse:
  // pack voices never narrate live, Dec 23, 2026 truth gate).
  await page.evaluate(([id]) => updateBook(id, book => ({progress: {...book.progress, voice: 'windows:win-voice-1', voiceChosen: true}})), [epub]);
  await page.reload();
  await page.waitForFunction(() => typeof db !== 'undefined' && !!db, null, {timeout:20000});
  await page.evaluate(() => { $('password').value = $('confirm-password').value = 'Narration test password 1'; return unlock({preventDefault(){}}); });
  await page.waitForFunction(() => !!key);
  await until(page, () => books.length === 2);
  await page.evaluate(() => { window.ThingsBookDesktop = {customVoices: () => Promise.resolve([]), voices: () => new Promise(resolve => setTimeout(() => resolve([{id:'win-voice-1', name:'Slow Windows Voice'}]), 1000)), synthesize: () => new Promise(() => {}), stopSpeech() {}}; });
  await open(epub);
  await page.click('#narrator-play');
  await until(page, () => /Preparing narration with your offline Windows voice/.test($('reader-message').textContent), null, 15000);
  report.push('a slow desktop voice list does not fail a fast click: reading still starts');
  await page.evaluate(() => { ThingsReader.stop(); delete window.ThingsBookDesktop; });
  await page.evaluate(() => closeReader());

  // The same slow list, but with the free voice already known and a Windows voice
  // saved: the click must still wait briefly for the saved voice instead of
  // starting with the free voice and persisting the switch away from it.
  await page.reload();
  await page.waitForFunction(() => typeof db !== 'undefined' && !!db, null, {timeout:20000});
  await page.evaluate(() => { $('password').value = $('confirm-password').value = 'Narration test password 1'; return unlock({preventDefault(){}}); });
  await page.waitForFunction(() => !!key);
  await until(page, () => books.length === 2);
  await page.evaluate(([id]) => updateBook(id, book => ({progress: {...book.progress, voice: 'windows:win-voice-1', voiceChosen: true}})), [epub]);
  await page.evaluate(() => { window.ThingsBookDesktop = {customVoices: () => Promise.resolve([]), voices: () => Promise.reject(new Error('voice list failed')), stopSpeech() {}}; });
  await open(epub);
  await until(page, () => $('narrator-voice').value === 'piper:en_US-lessac-medium', null, 15000);
  // The book record alone carries the saved voice: opening the reader keeps it, even
  // though the failed list shows only the free voice, and a save after the reader
  // settles (a scroll) must not swap it for the free voice either. Before the fix the
  // open (and any late scroll save) wrote the select's free voice over it, so the click
  // read with the free voice; CI hit this intermittently (AnFBooks PR #121, run 49077680738).
  assert.equal(await page.evaluate(() => ThingsReader.context().progress.voice), 'windows:win-voice-1', 'opening the reader keeps the saved Windows voice while the list is unavailable');
  await page.evaluate(() => $('reader-content').dispatchEvent(new Event('scroll')));
  await new Promise(r => setTimeout(r, 200));
  assert.equal(await page.evaluate(() => ThingsReader.context().progress.voice), 'windows:win-voice-1', 'a late save does not replace the saved Windows voice with the free voice');
  await page.evaluate(() => { window.ThingsBookDesktop = {customVoices: () => Promise.resolve([]), voices: () => new Promise(resolve => setTimeout(() => resolve([{id:'win-voice-1', name:'Slow Windows Voice'}]), 1000)), synthesize: () => new Promise(() => {}), stopSpeech() {}}; });
  await page.click('#narrator-play');
  await until(page, () => /Preparing narration with your offline Windows voice/.test($('reader-message').textContent), null, 15000);
  assert.equal(await page.evaluate(() => $('narrator-voice').value), 'windows:win-voice-1', 'the saved Windows voice stays selected');
  await page.evaluate(() => { ThingsReader.stop(); delete window.ThingsBookDesktop; });
  await page.evaluate(() => closeReader());
  await until(page, ([id]) => books.find(b => b.id === id)?.progress?.voice === 'windows:win-voice-1', [epub], 5000);
  report.push('a slow desktop voice list still reaches the saved Windows voice when the free voice is already known');

  // Reopening a book keeps its saved Windows voice when the list does have it, even
  // though the voice picker still shows another voice from the last reading.
  await page.evaluate(([id]) => updateBook(id, book => ({progress: {...book.progress, voice: 'windows:win-voice-1', voiceChosen: true}})), [epub]);
  await page.evaluate(() => { window.ThingsBookDesktop = {customVoices: () => Promise.resolve([]), voices: () => Promise.resolve([{id:'win-voice-1', name:'Windows One'}, {id:'win-voice-2', name:'Windows Two'}]), stopSpeech() {}}; });
  await page.evaluate(() => { const select = $('narrator-voice'); const other = document.createElement('option'); other.value = 'piper:en_US-lessac-medium'; select.append(other); select.value = other.value; });
  await open(epub);
  await until(page, () => [...$('narrator-voice').options].some(o => o.value === 'windows:win-voice-2'), null, 15000);
  assert.equal(await page.evaluate(() => $('narrator-voice').value), 'windows:win-voice-1', 'reopening a book selects its saved Windows voice');
  assert.equal(await page.evaluate(() => ThingsReader.context().progress.voice), 'windows:win-voice-1', 'reopening a book keeps its saved Windows voice in the session');
  await page.evaluate(() => { delete window.ThingsBookDesktop; });
  await page.evaluate(() => closeReader());
  report.push('reopening a book keeps its saved Windows voice instead of the voice the picker showed last');

  // The free offline voice (Piper) reads through the pipeline: sentences are grouped
  // into chunks, the next chunks are prepared ahead into the disk cache, and the
  // reading position resumes from the saved checkpoint.
  const installPiperDesktop = (mode, samples = 2205) => page.evaluate(([impl, samples]) => {
    window.__piperCalls = [];
    window.__piperCache = new Map();
    const wav = (() => { const buf = new ArrayBuffer(44 + samples * 2), v = new DataView(buf);
      const ws = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
      ws(0, 'RIFF'); v.setUint32(4, 36 + samples * 2, true); ws(8, 'WAVE'); ws(12, 'fmt ');
      v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
      v.setUint32(24, 22050, true); v.setUint32(28, 44100, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true);
      ws(36, 'data'); v.setUint32(40, samples * 2, true);
      return new Uint8Array(buf); })();
    const desktop = {
      customVoices: () => Promise.resolve([]),
      voices: () => Promise.resolve([]),
      readaloudCacheGet: key => Promise.resolve(window.__piperCache.get(key) ?? null),
      readaloudCachePut: (key, audio) => { window.__piperCache.set(key, audio); return Promise.resolve(); },
      readaloudCacheDelete: key => { window.__piperCache.delete(key); return Promise.resolve(); },
      readaloudCacheKeys: () => Promise.resolve([...window.__piperCache.entries()].map(([key, audio]) => ({key, bytes: audio.length, mtimeMs: Date.now()}))),
      stopSpeech() {},
    };
    if (impl !== 'absent') desktop.piperSynthesize = (text, voiceId) => { window.__piperCalls.push({text, voiceId}); return impl === 'reject' ? Promise.reject(new Error('The free Piper voice is not installed yet. Download Piper and the voice files, then put them in the Piper folder.')) : Promise.resolve(wav); };
    window.ThingsBookDesktop = desktop;
  }, [mode, samples]);
  // The pipeline chunks for one passage, computed with the same modules the reader uses.
  const pipelineChunks = i => page.evaluate((index) => {
    const text = document.querySelectorAll('#reader-content .reader-passage')[index].textContent;
    const cleaned = ThingsReadAloudCleaner.cleanText(text).text;
    const sentences = ReaderCore.sentenceSplit(cleaned);
    const offsets = []; let from = 0;
    for (const s of sentences) { const at = cleaned.indexOf(s.slice(0, 40), from); offsets.push(at >= 0 ? at : from); from = (at >= 0 ? at : from) + Math.max(1, s.length - 2); }
    return ThingsReadAloudChunker.groupSentences(sentences.map((t, j) => ({text: t, offset: offsets[j]}))).map(c => c.text);
  }, i);
  // The pipeline chunk a bookmark's reader chunk resumes from: the reader
  // chunk's first words, displayed to cleaned, into the pipeline chunk
  // holding them. A bookmark stores a reader chunk (the same for every
  // voice); the free voice resumes from a pipeline chunk, so the jump
  // converts back the same way.
  const pipelineChunkForReaderChunk = (paragraph, readerChunk) => page.evaluate(([p, rc]) => {
    const text = document.querySelectorAll('#reader-content .reader-passage')[p].textContent;
    const cleaned = ThingsReadAloudCleaner.cleanText(text);
    const readerChunks = ReaderCore.speechChunks(text, 600);
    const offsets = []; let from = 0;
    for (const c of readerChunks) { const at = text.indexOf(c.slice(0, 40), from); offsets.push(at >= 0 ? at : from); from = (at >= 0 ? at : from) + Math.max(1, c.length - 2); }
    const cleanAt = cleaned.map.toCleaned(offsets[Math.min(rc, offsets.length - 1)] || 0);
    const sentences = ReaderCore.sentenceSplit(cleaned.text);
    const sOffsets = []; let sFrom = 0;
    for (const s of sentences) { const at = cleaned.text.indexOf(s.slice(0, 40), sFrom); sOffsets.push(at >= 0 ? at : sFrom); sFrom = (at >= 0 ? at : sFrom) + Math.max(1, s.length - 2); }
    const chunks = ThingsReadAloudChunker.groupSentences(sentences.map((t, j) => ({text: t, offset: sOffsets[j]})));
    for (let i = 0; i < chunks.length; i++) { const c = chunks[i]; if (cleanAt >= c.charOffset && cleanAt < c.charOffset + c.charLength) return i; }
    return 0;
  }, [paragraph, readerChunk]);
  // Start the free voice on the first long paragraph, from a clean saved place.
  // jump() is the reader's own navigation: it puts the passage on screen in the
  // paged layout, where a raw scrollIntoView does not reliably reach it.
  const startPiper = async () => {
    await page.evaluate(() => { const ctx = ThingsReader.context(); ctx.progress.listening = null; ctx.progress.voice = 'piper:en_US-lessac-medium'; });
    await page.evaluate(() => ThingsReader.jump(0, 1));
    await page.click('#narrator-play');
  };

  // The free voice reads through the pipeline: the first chunk played is the first
  // pipeline chunk, the scheduler prepares the next chunks ahead, and the audio is cached.
  await installPiperDesktop('ok');
  await open(epub);
  await page.evaluate(() => ThingsReader.context().location === 0 ? null : ThingsReader.jump(0, 0));
  const expectedChunks = await pipelineChunks(1);
  assert(expectedChunks.length >= 3, `the first long paragraph groups into several chunks (${expectedChunks.length})`);
  await startPiper();
  await until(page, () => window.__piperCalls.length >= 3, null, 15000);
  assert.equal(await page.evaluate(() => $('narrator-voice').value), 'piper:en_US-lessac-medium', 'the free voice is selected');
  assert.equal(await page.evaluate(() => window.__piperCalls[0].text), expectedChunks[0], 'the first chunk played is the first pipeline chunk');
  assert.equal(await page.evaluate(() => window.__piperCalls[0].voiceId), 'en_US-lessac-medium', 'the voice id reaches the bridge');
  // The message alternates with the buffering notice while short chunks play, so
  // wait for it to name the free voice instead of reading it once.
  await until(page, () => /free offline voice/.test($('reader-message').textContent), null, 15000);
  await until(page, () => window.__piperCache.size >= 2, null, 15000);
  await until(page, () => ThingsReader.context().narrationChunk >= 1, null, 15000);
  assert.equal(await page.evaluate(() => ThingsReader.isSpeaking()), true, 'reading carries on past the first chunk');
  report.push('the free offline voice reads through the pipeline with lookahead and a disk cache');
  await page.evaluate(() => ThingsReader.stop());

  // A missing Piper install fails visibly with install instructions, never silently:
  // first when the bridge rejects, then when the bridge method is missing entirely.
  await installPiperDesktop('reject');
  await startPiper();
  await until(page, () => /not installed yet/.test($('reader-message').textContent), null, 15000);
  assert.equal(await page.evaluate(() => ThingsReader.isSpeaking()), false, 'the failed voice is stopped, not left half-reading');
  report.push('a missing Piper install says so with install instructions instead of sitting silent');
  await installPiperDesktop('absent');
  await startPiper();
  await until(page, () => /not connected yet/.test($('reader-message').textContent), null, 15000);
  assert.equal(await page.evaluate(() => ThingsReader.isSpeaking()), false, 'the unconnected voice is stopped, not left half-reading');
  report.push('a missing Piper bridge method says the voice is not connected instead of sitting silent');
  await page.evaluate(() => { delete window.ThingsBookDesktop; });
  await page.evaluate(() => closeReader());

  // A saved Piper position resumes at the saved chunk, and a stale checkpoint restarts at the top.
  await page.reload();
  await page.waitForFunction(() => typeof db !== 'undefined' && !!db, null, {timeout:20000});
  await page.evaluate(() => { $('password').value = $('confirm-password').value = 'Narration test password 1'; return unlock({preventDefault(){}}); });
  await page.waitForFunction(() => !!key);
  await until(page, () => books.length === 2);
  await installPiperDesktop('ok');
  await open(epub);
  await page.evaluate(() => ThingsReader.context().location === 0 ? null : ThingsReader.jump(0, 0));
  const resumeChunks = await pipelineChunks(1);
  assert(resumeChunks.length >= 3, `the first long paragraph groups into several chunks (${resumeChunks.length})`);
  const fingerprint = await page.evaluate(() => { const text = document.querySelectorAll('#reader-content .reader-passage')[1].textContent; return window.ListeningCore.fingerprint(ThingsReadAloudCleaner.cleanText(text).text); });
  await page.evaluate(() => closeReader());
  await page.evaluate(([id, print]) => updateBook(id, book => ({progress: {...book.progress, location: 0, paragraph: 1, scroll: 0, voice: 'piper:en_US-lessac-medium', listening: {version: 1, location: 0, paragraph: 1, chunk: 1, character: 0, fingerprint: print}}})), [epub, fingerprint]);
  await open(epub);
  await page.evaluate(() => ThingsReader.jump(0, 1));
  await page.click('#narrator-play');
  await until(page, () => window.__piperCalls.length >= 1, null, 15000);
  assert.equal(await page.evaluate(() => window.__piperCalls[0].text), resumeChunks[1], 'reading resumes at the saved chunk, not the top');
  assert.equal(await page.evaluate(() => ThingsReader.isSpeaking()), true, 'resumed reading is playing');
  report.push('a saved Piper position resumes at the saved chunk');
  await page.evaluate(() => ThingsReader.stop());
  // A stale checkpoint (the text changed, so the fingerprint no longer matches)
  // restarts at the top instead of the middle of the wrong passage.
  await page.evaluate(() => { window.__piperCalls = []; window.__piperCache.clear(); });
  await page.evaluate(() => closeReader());
  await page.evaluate(([id]) => updateBook(id, book => ({progress: {...book.progress, location: 0, paragraph: 1, scroll: 0, voice: 'piper:en_US-lessac-medium', listening: {version: 1, location: 0, paragraph: 1, chunk: 1, character: 0, fingerprint: '0:deadbeef'}}})), [epub]);
  await open(epub);
  await page.evaluate(() => ThingsReader.jump(0, 1));
  await page.click('#narrator-play');
  await until(page, () => window.__piperCalls.length >= 1, null, 15000);
  assert.equal(await page.evaluate(() => window.__piperCalls[0].text), resumeChunks[0], 'a stale checkpoint restarts at the top');
  report.push('a stale Piper checkpoint restarts at the top');
  await page.evaluate(() => { ThingsReader.stop(); delete window.ThingsBookDesktop; });
  await page.evaluate(() => closeReader());

  // Round 2 — the listening experience, on the same free voice: the word being
  // spoken is highlighted and kept in view, speed runs 0.25x–4x, the sleep
  // timer arms, and a bookmark made while reading keeps the spoken spot.
  // A one-second fake clip, so the checks below can watch playback in progress
  // instead of racing a 0.1-second one.
  await page.reload();
  await page.waitForFunction(() => typeof db !== 'undefined' && !!db, null, {timeout:20000});
  await page.evaluate(() => { $('password').value = $('confirm-password').value = 'Narration test password 1'; return unlock({preventDefault(){}}); });
  await page.waitForFunction(() => !!key);
  await until(page, () => books.length === 2);
  await installPiperDesktop('ok', 22050);
  await open(epub);
  await page.evaluate(() => ThingsReader.context().location === 0 ? null : ThingsReader.jump(0, 0));
  const r2Chunks = await pipelineChunks(1);
  assert(r2Chunks.length >= 3, `the first long paragraph groups into several chunks (${r2Chunks.length})`);
  await startPiper();
  await until(page, () => ThingsReader.isSpeaking(), null, 15000);
  // The highlight box is visible, over the passage being read, and it hides on stop.
  const box = await until(page, () => { const el = document.querySelector('#reader-word-highlight'); return el && getComputedStyle(el).display === 'block' ? el.getBoundingClientRect().toJSON() : null; }, null, 15000);
  assert(box.width > 0 && box.height > 0, 'the word highlight has a size');
  const speaking = await page.evaluate(() => document.querySelector('#reader-content .reader-passage.speaking').getBoundingClientRect().toJSON());
  assert(box.left >= speaking.left - 2 && box.right <= speaking.right + 2 && box.top >= speaking.top - 2 && box.bottom <= speaking.bottom + 2, 'the word highlight sits inside the passage being read');
  report.push('the free voice highlights the word being spoken, inside the passage being read');
  await page.evaluate(() => ThingsReader.stop());
  assert.equal(await page.evaluate(() => getComputedStyle(document.querySelector('#reader-word-highlight')).display), 'none', 'the word highlight hides on stop');
  report.push('the word highlight hides when narration stops');
  // Speed: the full 0.25x–4x range is offered, and changing it mid-reading
  // keeps reading without re-synthesising a chunk that was already made.
  await startPiper();
  await until(page, () => ThingsReader.isSpeaking(), null, 15000);
  const speeds = await page.evaluate(() => [...$('narrator-speed').options].map(o => o.value));
  assert(speeds.includes('0.25') && speeds.includes('4'), 'the speed range runs 0.25x–4x');
  await page.evaluate(() => { $('narrator-speed').value = '4'; $('narrator-speed').onchange(); });
  await new Promise(r => setTimeout(r, 1500));
  assert.equal(await page.evaluate(() => ThingsReader.isSpeaking()), true, 'reading carries on after a speed change');
  const playedTexts = await page.evaluate(() => window.__piperCalls.map(c => c.text));
  assert.equal(new Set(playedTexts).size, playedTexts.length, 'a speed change needs no re-synthesis');
  report.push('playback speed runs 0.25x–4x and changes mid-reading without re-synthesis');
  // Sleep: arming the timer sets a deadline about five minutes out, and Off clears it.
  const now = Date.now();
  await page.evaluate(() => { $('narrator-sleep').value = '5'; $('narrator-sleep').onchange(); });
  const state = await page.evaluate(() => ThingsReader.narrationState());
  assert(state.sleepDeadline > now + 4 * 60 * 1000 && state.sleepDeadline < now + 6 * 60 * 1000, 'the sleep timer arms about five minutes out');
  await page.evaluate(() => { $('narrator-sleep').value = '0'; $('narrator-sleep').onchange(); });
  assert.equal(await page.evaluate(() => ThingsReader.narrationState().sleepDeadline), 0, 'Off clears the sleep timer');
  const sleeps = await page.evaluate(() => [...$('narrator-sleep').options].map(o => o.value));
  assert(sleeps.includes('90') && sleeps.includes('120'), 'the sleep timer offers 90 and 120 minutes');
  report.push('the sleep timer arms a deadline and Off clears it');
  // Bookmarks: one made while reading keeps the spoken chunk, and jumping to
  // it resumes from there instead of from where reading stopped.
  await page.evaluate(() => $('reader-bookmark').click());
  const mark = await page.evaluate(() => ThingsReader.context().bookmarks.at(-1));
  assert.equal(typeof mark.chunk, 'number', 'a bookmark made while reading keeps its chunk');
  assert.equal(typeof mark.character, 'number', 'a bookmark made while reading keeps its character');
  await page.evaluate(() => ThingsReader.stop());
  await page.evaluate(() => document.querySelector('.saved-note button.secondary').click());
  // The bookmark's chunk is a reader chunk; the free voice resumes from the
  // pipeline chunk holding its first words, so the saved checkpoint carries
  // the pipeline index, not the reader one.
  const markPipeline = await pipelineChunkForReaderChunk(mark.paragraph, mark.chunk);
  await until(page, ([chunk]) => ThingsReader.context().progress.listening?.chunk === chunk, [markPipeline], 15000);
  const markChunks = await pipelineChunks(mark.paragraph);
  await page.evaluate(() => { window.__piperCalls = []; window.__piperCache.clear(); });
  await page.click('#narrator-play');
  await until(page, () => window.__piperCalls.length >= 1, null, 15000);
  assert.equal(await page.evaluate(() => window.__piperCalls[0].text), markChunks[markPipeline], 'pressing play after a bookmark jump resumes at the bookmarked chunk');
  report.push('a bookmark made while reading keeps the spoken spot, and jumping to it resumes there');
  await page.evaluate(() => { ThingsReader.stop(); delete window.ThingsBookDesktop; });
  await page.evaluate(() => closeReader());

  // PDF: blank page 2 is called blank; whole-book reading goes from page 1 past it to page 3.
  await open(pdf);
  await page.evaluate(() => { $('narrator-scope').value = 'book'; window.__speakMs = 30; window.__spoken = []; });
  await page.evaluate(() => $('reader-next').click());
  await until(page, () => ThingsReader.context().location === 1 && !ThingsReader.context().loading);
  assert.match(await page.evaluate(() => $('reader-message').textContent), /blank/i);
  await page.evaluate(() => $('reader-previous').click());
  await until(page, () => ThingsReader.context().location === 0 && !ThingsReader.context().loading);
  // With the screen off the page is hidden and gets no animation frames; reading must still turn pages.
  await page.evaluate(() => { Object.defineProperty(document, 'hidden', {configurable:true, get:() => true}); window.requestAnimationFrame = () => 0; });
  await page.click('#narrator-play');
  await until(page, () => window.__spoken.some(t => t.includes('marker-4')), null, 20000);
  assert(await page.evaluate(() => window.__spoken.some(t => t.includes('marker-3'))));
  report.push('a blank PDF page says it is blank, and whole-book reading continues past it, also with the screen off (no animation frames)');
  await page.evaluate(() => ThingsReader.stop());

  assert.deepEqual(errors, []);
  await context.close();
  console.log('PASS: narration in Chromium:\n  - ' + report.join('\n  - '));
}
main().then(() => { cleanup(profile); process.exit(0); }, error => { console.error(error); cleanup(profile); process.exit(1); });
