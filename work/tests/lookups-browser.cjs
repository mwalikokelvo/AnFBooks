// Words you looked up, in real Chromium: Define on a selected word keeps it with its sentence, the list shows it,
// it survives reopening the book, and Remove deletes it. Skips without Playwright.
'use strict';
let chromium; try { ({chromium} = require('playwright')); } catch { console.log('SKIP: Playwright is not installed.'); process.exit(0); }
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const assert = require('node:assert/strict');
const {serve} = require('./browser-helpers.cjs');
const app = path.resolve(process.argv[2] || path.join(__dirname, '../../outputs/ThingsBook'));
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'tb-lookups-'));
const BOOK = 'The lantern shone over the harbour every night of the winter. Nobody was weary of it.\n\nThe ledger listed every boat that came home before dark.\n\nIn spring the keeper painted the door a bright blue.\n';
async function until(page, check, arg, timeout = 20000) { const end = Date.now() + timeout; for (;;) { const value = await page.evaluate(check, arg); if (value) return value; if (Date.now() > end) throw new Error(`Timed out waiting for: ${check}`); await new Promise(r => setTimeout(r, 150)); } }
const open = async (page, id) => { await page.evaluate(id => readBook(id), id); await until(page, () => document.querySelectorAll('#reader-content .reader-passage').length >= 3 && !ThingsReader.context()?.loading); };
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
  await page.setInputFiles('#book-files', {name:'Harbour.txt', mimeType:'text/plain', buffer:Buffer.from(BOOK)});
  await page.evaluate(() => upload({preventDefault(){}}));
  const id = await until(page, () => books[0]?.id);
  await open(page, id);
  const define = async word => {
    await page.evaluate(word => {
      const passage = document.querySelector('#reader-content .reader-passage'), walker = document.createTreeWalker(passage, NodeFilter.SHOW_TEXT);
      let node, offset; for (node = walker.nextNode(); node; node = walker.nextNode()) { offset = node.data.indexOf(word); if (offset >= 0) break; }
      const range = document.createRange(); range.setStart(node, offset); range.setEnd(node, offset + word.length);
      const selection = getSelection(); selection.removeAllRanges(); selection.addRange(range);
      document.getElementById('reader-content').dispatchEvent(new KeyboardEvent('keyup', {bubbles:true}));
    }, word);
    await until(page, () => !document.getElementById('selection-menu').hidden);
    await page.evaluate(() => [...document.querySelectorAll('#selection-menu button')].find(b => b.textContent === 'Define').click());
    await until(page, () => document.querySelector('dialog[id^="definition-"]')?.open);
    await page.evaluate(() => document.querySelector('dialog[id^="definition-"]').close());
  };
  await define('lantern'); await define('weary');
  await page.evaluate(() => [...document.querySelectorAll('.sanctuary-reader-tools button')].find(b => b.textContent === 'Looked-up words').click());
  assert.deepEqual(await rows(page), [['weary', 'Nobody was weary of it.'], ['lantern', 'The lantern shone over the harbour every night of the winter.']]);
  await page.evaluate(() => document.getElementById('looked-up-words').close());

  await page.evaluate(() => closeReader());
  await until(page, id => books.find(b => b.id === id).progress?.lookups?.length === 2, id);
  await open(page, id);
  await page.evaluate(() => [...document.querySelectorAll('.sanctuary-reader-tools button')].find(b => b.textContent === 'Looked-up words').click());
  assert.equal((await rows(page)).length, 2, 'kept after reopening');
  await page.evaluate(() => [...document.querySelectorAll('#looked-up-words button')].find(b => b.textContent === 'Remove').click());
  assert.deepEqual((await rows(page)).map(r => r[0]), ['lantern']);
  assert.deepEqual(errors, []);
  await context.close();
  console.log('PASS: Define keeps the word with its sentence, the list shows it, it survives reopening, Remove deletes it.');
}
main().catch(e => { console.error(e); process.exit(1); }).then(() => process.exit(process.exitCode || 0));
