// Looked-up words keeps the sentence of the occurrence the reader actually selected (AnFBooks Queued #3, Dec 14, 2026):
// in "The record was old. Please record the concert." selecting the second "record" and tapping Define saves
// "Please record the concert.", and looking the same word up again keeps one entry. Skips without Playwright.
'use strict';
let chromium; try { ({chromium} = require('playwright')); } catch { console.log('SKIP: Playwright is not installed.'); process.exit(0); }
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const assert = require('node:assert/strict');
const {serve} = require('./browser-helpers.cjs');
const app = path.resolve(process.argv[2] || path.join(__dirname, '../../outputs/ThingsBook'));
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'tb-lookup-occurrence-'));
const BOOK = 'The record was old. Please record the concert.\n\nA quiet harbour waited for the boats.\n\nThe keeper locked the door at night.\n';
async function until(page, check, arg, timeout = 20000) { const end = Date.now() + timeout; for (;;) { const value = await page.evaluate(check, arg); if (value) return value; if (Date.now() > end) throw new Error(`Timed out waiting for: ${check}`); await new Promise(r => setTimeout(r, 150)); } }
const rows = page => page.evaluate(() => [...document.querySelectorAll('#looked-up-words section')].map(s => [s.querySelector('strong').textContent, s.querySelector('blockquote').textContent]));

async function main() {
  await serve(app);
  const context = await chromium.launchPersistentContext(profile, {headless:true});
  const page = context.pages()[0] || await context.newPage();
  page.on('dialog', d => d.accept());
  const errors = []; page.on('pageerror', e => errors.push(`${e.name}: ${e.message}`));
  await page.goto('http://127.0.0.1:8765/');
  await page.waitForFunction(() => typeof db !== 'undefined' && !!db, null, {timeout:20000});
  await page.evaluate(() => { $('password').value = $('confirm-password').value = 'Lookup test password 1'; return unlock({preventDefault(){}}); });
  await page.waitForFunction(() => !!key);
  await page.setInputFiles('#book-files', {name:'Records.txt', mimeType:'text/plain', buffer:Buffer.from(BOOK)});
  await page.evaluate(() => upload({preventDefault(){}}));
  const id = await until(page, () => books[0]?.id);
  await page.evaluate(id => readBook(id), id);
  await until(page, () => document.querySelectorAll('#reader-content .reader-passage').length >= 3 && !ThingsReader.context()?.loading);
  // Selects the nth (0-based) occurrence of `word` in the first passage, then taps Define.
  const define = async (word, nth) => {
    await page.evaluate(([word, nth]) => {
      const passage = document.querySelector('#reader-content .reader-passage'), walker = document.createTreeWalker(passage, NodeFilter.SHOW_TEXT);
      let seen = 0, node, offset = -1;
      for (node = walker.nextNode(); node; node = walker.nextNode()) {
        offset = -1;
        for (let from = 0; ; ) { const at = node.data.indexOf(word, from); if (at < 0) break; if (seen++ === nth) { offset = at; break; } from = at + 1; }
        if (offset >= 0) break;
      }
      const range = document.createRange(); range.setStart(node, offset); range.setEnd(node, offset + word.length);
      const selection = getSelection(); selection.removeAllRanges(); selection.addRange(range);
      document.getElementById('reader-content').dispatchEvent(new KeyboardEvent('keyup', {bubbles:true}));
    }, [word, nth]);
    await until(page, () => !document.getElementById('selection-menu').hidden);
    await page.evaluate(() => [...document.querySelectorAll('#selection-menu button')].find(b => b.textContent === 'Define').click());
    await until(page, () => document.querySelector('dialog[id^="definition-"]')?.open);
    await page.evaluate(() => document.querySelector('dialog[id^="definition-"]').close());
  };
  const list = async () => {
    await page.evaluate(() => [...document.querySelectorAll('.sanctuary-reader-tools button')].find(b => b.textContent === 'Looked-up words').click());
    const r = await rows(page);
    await page.evaluate(() => document.getElementById('looked-up-words').close());
    return r;
  };
  await define('record', 1);
  assert.deepEqual(await list(), [['record', 'Please record the concert.']], 'the second "record" keeps its own sentence');
  await define('record', 0);
  assert.deepEqual(await list(), [['record', 'The record was old.']], 'the first occurrence still works, and the word is kept once');
  await define('concert', 0);
  assert.deepEqual(await list(), [['concert', 'Please record the concert.'], ['record', 'The record was old.']], 'a different word gets its own entry');
  assert.deepEqual(errors, []);
  await context.close();
  console.log('PASS: Define keeps the sentence of the selected occurrence; one entry per word.');
}
main().catch(e => { console.error(e); process.exit(1); }).then(() => process.exit(process.exitCode || 0));
