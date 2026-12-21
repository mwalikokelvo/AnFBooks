// "Copy as study card" in real Chromium: the clipboard gets a neutral plain-text draft —
// blank question, the highlight as the answer, the book title — and never the saved private
// note or any language label. Rendering the notes list touches nothing, a denied clipboard
// write reports failure, and "Copy quote" still copies only the quote. Skips without Playwright.
'use strict';
let chromium; try { ({chromium} = require('playwright')); } catch { console.log('SKIP: Playwright is not installed.'); process.exit(0); }
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const assert = require('node:assert/strict');
const {serve, launchOrSkip} = require('./browser-helpers.cjs');
const app = path.resolve(process.argv[2] || path.join(__dirname, '../../outputs/ThingsBook'));
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'tb-study-card-'));
const HIGHLIGHT = 'The lamp stayed lit';
const NOTE = 'PRIVATE-NOTE-MUST-NOT-TRAVEL: what this meant to me';
const BOOK = `${HIGHLIGHT} through the longest night of the year.\n\nThe keeper wrote the hour in the ledger.\n\nIn spring the door was painted blue.\n`;

async function until(page, check, arg, timeout = 20000) { const end = Date.now() + timeout; for (;;) { const value = await page.evaluate(check, arg); if (value) return value; if (Date.now() > end) throw new Error(`Timed out waiting for: ${check}`); await new Promise(r => setTimeout(r, 150)); } }

async function main() {
  await serve(app);
  const context = await launchOrSkip(chromium, profile, {headless:true});
  const page = context.pages()[0] || await context.newPage();
  page.on('dialog', d => d.accept());
  const errors = []; page.on('pageerror', e => errors.push(`${e.name}: ${e.message}`));
  await page.goto('http://127.0.0.1:8765/');
  await page.waitForFunction(() => typeof db !== 'undefined' && !!db, null, {timeout:20000});
  await page.evaluate(() => { $('password').value = $('confirm-password').value = 'Study card test password 1'; return unlock({preventDefault(){}}); });
  await page.waitForFunction(() => !!key);
  await page.setInputFiles('#book-files', {name:'The Lantern Keeper.txt', mimeType:'text/plain', buffer:Buffer.from(BOOK)});
  await page.evaluate(() => upload({preventDefault(){}}));
  const id = await until(page, () => books[0]?.id);
  const title = await page.evaluate(() => books[0].title);
  assert.ok(title, 'imported book has a title');

  // One highlight carrying a saved private note; a clipboard that records every write.
  await page.evaluate(({id, HIGHLIGHT, NOTE}) => updateBook(id, {highlights:[{id:'h1', location:0, paragraph:0, text:HIGHLIGHT, note:NOTE, created:1}]}), {id, HIGHLIGHT, NOTE});
  await page.evaluate(() => {
    window.__clip = {writes:[], deny:false};
    Object.defineProperty(navigator, 'clipboard', {configurable:true, value:{writeText: async text => { if (window.__clip.deny) throw new Error('denied'); window.__clip.writes.push(text); }}});
  });
  await page.evaluate(id => readBook(id), id);
  await until(page, () => document.querySelectorAll('#reader-content .reader-passage').length >= 3 && !ThingsReader.context()?.loading);
  await until(page, () => [...document.querySelectorAll('#reader-saved-notes button')].some(b => b.textContent === 'Copy as study card'));
  assert.deepEqual(await page.evaluate(() => window.__clip.writes), [], 'opening the book and rendering the notes list writes nothing to the clipboard');

  const click = label => page.evaluate(label => [...document.querySelectorAll('#reader-saved-notes button')].find(b => b.textContent === label).click(), label);
  const message = () => page.evaluate(() => document.getElementById('reader-message').textContent);

  await click('Copy as study card');
  await until(page, () => window.__clip.writes.length === 1);
  const draft = await page.evaluate(() => window.__clip.writes[0]);
  assert.equal(draft, `Question: \nAnswer: ${HIGHLIGHT}\nSource: ${title}`, 'blank question, highlight as answer, book title — nothing else');
  assert.ok(!draft.includes(NOTE) && !draft.includes('PRIVATE-NOTE'), 'the saved private note never travels');
  assert.ok(!/"(es|en)"|\b(es|en)\s*:/.test(draft), 'no source/translation language labels');
  assert.match(await message(), /copied/i);

  // A denied write is reported as failure, not success, and records nothing.
  await page.evaluate(() => { window.__clip.deny = true; });
  await click('Copy as study card');
  await until(page, () => /Could not copy the study card/.test(document.getElementById('reader-message').textContent));
  assert.equal(await page.evaluate(() => window.__clip.writes.length), 1);

  // Copy quote is unchanged: only the quote.
  await page.evaluate(() => { window.__clip.deny = false; });
  await click('Copy quote');
  await until(page, () => window.__clip.writes.length === 2);
  assert.equal(await page.evaluate(() => window.__clip.writes[1]), HIGHLIGHT);

  if (process.env.ANF_STUDY_CARD_SHOT) {
    await page.evaluate(() => { let n = document.getElementById('reader-saved-notes'); for (let e = n; e; e = e.parentElement) { if (e.tagName === 'DETAILS') e.open = true; e.hidden = false; } n.scrollIntoView(); });
    await page.screenshot({path: process.env.ANF_STUDY_CARD_SHOT});
    await page.setViewportSize({width: 390, height: 844});
    await page.evaluate(() => document.getElementById('reader-saved-notes').scrollIntoView());
    await page.screenshot({path: process.env.ANF_STUDY_CARD_SHOT.replace(/\.png$/, '-mobile.png')});
  }
  assert.deepEqual(errors, [], `page errors: ${JSON.stringify(errors)}`);
  await context.close();
  console.log('PASS study card copies a blank question, the highlight and the title only — no private note, no language labels; denied clipboard reports failure; Copy quote unchanged');
}
main().catch(e => { console.error(e); process.exitCode = 1; }).finally(() => { require('./browser-helpers.cjs').cleanup(profile); setTimeout(() => process.exit(), 500).unref(); });
