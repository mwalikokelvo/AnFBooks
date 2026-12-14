// Edge cases for the note-only highlight count (ea00031, Kelvin approved Dec 13, 2026), in real Chromium:
// a note that is only spaces is not a note, the count line follows the tag chip while only notes are left,
// and the passage card comes back once a note-only highlight gets text. Skips without Playwright.
// (Grok, Test Writer, Dec 14)
'use strict';
let chromium; try { ({chromium} = require('playwright')); } catch { try { ({chromium} = require('playwright-core')); } catch { console.log('SKIP: Playwright is not installed.'); process.exit(0); } }
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const assert = require('node:assert/strict');
const {serve, cleanup, launchOrSkip} = require('./browser-helpers.cjs');
const app = path.resolve(process.argv[2] || path.join(__dirname, '../../outputs/ThingsBook'));
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'tb-noteonly-'));
const text = words => Buffer.from(words.map(w => `${w} paragraph of the book.`).join('\n\n') + '\n');
const spot = page => page.evaluate(() => { const c = $('highlight-of-day'); return {hidden: c.hidden, count: c.querySelector('.highlight-count')?.textContent ?? null, passage: c.querySelector('blockquote')?.textContent ?? null}; });
const clickChip = (page, key) => page.evaluate(key => document.querySelector(`#tag-row .tag-chip[data-tag="${key}"]`).click(), key);

async function main() {
  await serve(app);
  const context = await launchOrSkip(chromium, profile, {headless:true, viewport:{width:1280, height:900}});
  const page = context.pages()[0] || await context.newPage();
  const problems = []; page.on('pageerror', error => problems.push(error.message));
  await page.goto('http://127.0.0.1:8765/');
  await page.waitForFunction(() => typeof db !== 'undefined' && !!db, null, {timeout:20000});
  await page.evaluate(() => { $('password').value = $('confirm-password').value = 'Note only edges test 1'; return unlock({preventDefault(){}}); });
  await page.waitForFunction(() => !!key);
  const report = [];

  await page.setInputFiles('#book-files', [
    {name:'Lake.txt', mimeType:'text/plain', buffer:text(['Shore', 'Reeds'])},
    {name:'Field.txt', mimeType:'text/plain', buffer:text(['Wheat'])},
  ]);
  await page.evaluate(() => upload({preventDefault(){}}));
  await page.waitForFunction(() => books.length === 2, null, {timeout:30000});
  const ids = await page.evaluate(() => Object.fromEntries(books.map(b => [b.title, b.id])));

  await page.evaluate(ids => Promise.all([
    updateBook(ids.Lake, {tags:['Water'], highlights:[{id:'w', location:0, paragraph:0, text:'  ', note:'   ', created:1}]}),
    updateBook(ids.Field, {tags:['Land']}),
  ]).then(render), ids);
  assert.deepEqual(await spot(page), {hidden: true, count: null, passage: null}, 'a note of only spaces (and blank text) is not a highlight: the spot stays hidden');
  report.push('a note of only spaces with blank text keeps the spot hidden');

  await page.evaluate(id => updateBook(id, {highlights:[{id:'n', location:0, paragraph:1, text:'', note:'remember the reeds', created:2}]}).then(render), ids.Lake);
  assert.deepEqual(await spot(page), {hidden: false, count: 'You have 1 highlight across 1 book: Lake (1).', passage: null}, 'one real note: count alone');
  await clickChip(page, 'land');
  assert.deepEqual(await spot(page), {hidden: false, count: 'No highlights in books tagged land yet. Open a book and highlight a passage to save one.', passage: null}, 'the count follows the tag chip while only notes are left');
  await clickChip(page, 'water');
  assert.equal((await spot(page)).count, 'You have 1 highlight in books tagged water across 1 book: Lake (1).');
  await clickChip(page, '');
  report.push('while only notes are left the count line follows the tag chip, and "All tags" goes back');

  await page.evaluate(id => updateBook(id, {highlights:[{id:'n', location:0, paragraph:1, text:'Reeds paragraph of the book.', note:'remember the reeds', created:2}]}).then(render), ids.Lake);
  const back = await spot(page);
  assert.equal(back.hidden, false);
  assert.equal(back.passage, 'Reeds paragraph of the book.', 'once the note-only highlight gets text the passage card is back');
  assert.equal(back.count, 'You have 1 highlight across 1 book: Lake (1).');
  assert.equal(await page.evaluate(() => $('highlight-of-day').querySelectorAll('.highlight-count').length), 1, 'one count line, not two');
  report.push('when the highlight gets text the passage card comes back with a single count line');

  assert.deepEqual(problems, [], `no page errors: ${problems.join('; ')}`);
  console.log(`PASS note-only highlight count edges in Chromium:\n- ${report.join('\n- ')}`);
  await context.close();
}

main().then(() => { cleanup(profile); process.exit(0); }, error => { console.error(error); cleanup(profile); process.exit(1); });
