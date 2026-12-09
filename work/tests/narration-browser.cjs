// Read aloud in real Chromium with a fake offline device voice (each passage "ends" after a few ms):
// long book paragraphs stay whole with their italics; turning a screen, page or chapter while reading
// carries on reading; Follow text never moves the view backwards; Read aloud starts at the screen being
// read; stopping clears the "Reading…" status; a blank PDF page is called blank and whole-book
// narration goes past it. A desktop voice list that never answers, or fails outright, never leaves
// the click silent; a slow-but-finite list does not fail a fast click; a device voice that
// never starts says so. Skips without Playwright.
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
  assert.match(await page.evaluate(() => $('reader-message').textContent), /Reading aloud/);
  report.push('a desktop voice list that never answers does not stall the click: reading still starts');
  await page.evaluate(() => ThingsReader.stop());

  // A device voice that never starts must say so instead of sitting silent.
  await page.evaluate(() => { delete window.ThingsBookDesktop; window.__speakNever = true; window.__spoken = []; });
  await page.click('#narrator-play');
  await until(page, () => /The device voice did not start/.test($('reader-message').textContent), null, 20000);
  assert.equal(await page.evaluate(() => ThingsReader.isSpeaking()), false, 'the wedged voice is stopped, not left half-reading');
  report.push('a device voice that never starts says so instead of sitting silent');
  await page.evaluate(() => { window.__speakNever = false; });
  await page.evaluate(() => closeReader());

  // A desktop voice list that fails outright must say so instead of sitting silent.
  // Fresh page, so no voice is cached from the earlier reading: the click has nothing
  // to fall back on, and the failure must be visible.
  await page.reload();
  await page.waitForFunction(() => typeof db !== 'undefined' && !!db, null, {timeout:20000});
  await page.evaluate(() => { $('password').value = $('confirm-password').value = 'Narration test password 1'; return unlock({preventDefault(){}}); });
  await page.waitForFunction(() => !!key);
  await until(page, () => books.length === 2);
  await page.evaluate(() => { window.ThingsBookDesktop = {customVoices: () => Promise.reject(new Error('voice list failed')), voices: () => Promise.reject(new Error('voice list failed')), stopSpeech() {}}; });
  await open(epub);
  await page.click('#narrator-play');
  await until(page, () => /No offline narrator is available/.test($('reader-message').textContent), null, 15000);
  report.push('a desktop voice list that fails outright says so instead of sitting silent');
  await page.evaluate(() => { delete window.ThingsBookDesktop; });
  await page.evaluate(() => closeReader());

  // A slow-but-finite desktop voice list must not fail a fast click: with no voice
  // known yet, the click waits briefly for the list instead of failing with a false
  // "no voice" error. The Windows voice answers after 1 s; the click must reach the
  // Windows narration path, not the "No offline narrator" error.
  await page.evaluate(() => { window.ThingsBookDesktop = {customVoices: () => Promise.resolve([]), voices: () => new Promise(resolve => setTimeout(() => resolve([{id:'win-voice-1', name:'Slow Windows Voice'}]), 1000)), synthesize: () => new Promise(() => {}), stopSpeech() {}}; });
  await open(epub);
  await page.click('#narrator-play');
  await until(page, () => /Preparing narration with your offline Windows voice/.test($('reader-message').textContent), null, 15000);
  report.push('a slow desktop voice list does not fail a fast click: reading still starts');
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
