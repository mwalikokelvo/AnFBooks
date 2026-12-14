// The highlight count on screen, in real Chromium: the Highlight of the day card ends with a line from
// highlightCounts (5f264bf), library-wide when no tag chip is selected and for the selected tag otherwise,
// and the line changes when the tag chip changes. Skips without Playwright.
'use strict';
let chromium; try { ({chromium} = require('playwright')); } catch { try { ({chromium} = require('playwright-core')); } catch { console.log('SKIP: Playwright is not installed.'); process.exit(0); } }
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const assert = require('node:assert/strict');
const {serve, cleanup, launchOrSkip} = require('./browser-helpers.cjs');
const app = path.resolve(process.argv[2] || path.join(__dirname, '../../outputs/ThingsBook'));
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'tb-hlcount-'));
const text = words => Buffer.from(words.map(w => `${w} paragraph of the book.`).join('\n\n') + '\n');
const wait = (page, fn, arg, timeout = 20000) => page.waitForFunction(fn, arg, {timeout});
const countLine = page => page.evaluate(() => { const c = $('highlight-of-day'); return c.hidden ? null : c.querySelector('.highlight-count')?.textContent; });
const clickChip = (page, key) => page.evaluate(key => document.querySelector(`#tag-row .tag-chip[data-tag="${key}"]`).click(), key);

async function main() {
  await serve(app);
  const context = await launchOrSkip(chromium, profile, {headless:true, viewport:{width:1280, height:900}});
  const page = context.pages()[0] || await context.newPage();
  const problems = []; page.on('pageerror', error => problems.push(error.message));
  await page.goto('http://127.0.0.1:8765/');
  await wait(page, () => typeof db !== 'undefined' && !!db);
  await page.evaluate(() => { $('password').value = $('confirm-password').value = 'Highlight count card test 1'; return unlock({preventDefault(){}}); });
  await page.waitForFunction(() => !!key);
  const report = [];

  await page.setInputFiles('#book-files', [
    {name:'Harbour.txt', mimeType:'text/plain', buffer:text(['First', 'Second', 'Third'])},
    {name:'Hills.txt', mimeType:'text/plain', buffer:text(['Upland', 'Ridge'])},
    {name:'Plain.txt', mimeType:'text/plain', buffer:text(['Flat'])},
  ]);
  await page.evaluate(() => upload({preventDefault(){}}));
  await wait(page, () => books.length === 3, null, 30000);
  const ids = await page.evaluate(() => Object.fromEntries(books.map(b => [b.title, b.id])));
  await page.evaluate(ids => Promise.all([
    updateBook(ids.Harbour, {tags:['Sea'], highlights:[
      {id:'a', location:0, paragraph:0, text:'First paragraph of the book.', created:1},
      {id:'b', location:0, paragraph:1, text:'Second paragraph of the book.', created:2},
      {id:'c', location:0, paragraph:2, text:'', note:'', created:3}]}),
    updateBook(ids.Hills, {tags:['Hills'], highlights:[{id:'d', location:0, paragraph:0, text:'', note:'a note only', created:4}]}),
    updateBook(ids.Plain, {tags:['Plain']}),
  ]).then(render), ids);

  assert.equal(await countLine(page), 'You have 3 highlights across 2 books: Harbour (2), Hills (1).',
    'library-wide count with no tag chip selected (a blank highlight is not counted, a note-only one is)');
  report.push('with no tag selected the card shows the library-wide count');

  await clickChip(page, 'sea');
  assert.equal(await countLine(page), 'You have 2 highlights in books tagged sea across 1 book: Harbour (2).', 'count follows the Sea chip');
  await clickChip(page, 'plain');
  assert.equal(await countLine(page), 'No highlights in books tagged plain yet. Open a book and highlight a passage to save one.', 'a tag without highlights says so');
  await clickChip(page, '');
  assert.equal(await countLine(page), 'You have 3 highlights across 2 books: Harbour (2), Hills (1).', '"All tags" goes back to the whole library');
  report.push('tapping a tag chip switches the line to that tag, and "All tags" switches it back');

  await page.evaluate(ids => updateBook(ids.Harbour, {highlights:[]}).then(render), ids);
  // Kelvin, Dec 13, 2026: when every highlight left is note-only, the count still shows on its own in the card's spot.
  assert.equal(await countLine(page), 'You have 1 highlight across 1 book: Hills (1).', 'only a note-only highlight left: the count shows on its own');
  assert.equal(await page.evaluate(() => $('highlight-of-day').children.length), 1, 'the count line alone, no passage, eyebrow or open button');
  report.push('with only a note-only highlight left, the count shows on its own in the same spot');

  await page.evaluate(ids => updateBook(ids.Hills, {highlights:[]}).then(render), ids);
  assert.equal(await page.evaluate(() => $('highlight-of-day').hidden), true, 'no highlights at all: the spot stays hidden');
  report.push('with no highlights at all the spot stays hidden');

  assert.deepEqual(problems, [], `no page errors: ${problems.join('; ')}`);
  console.log(`PASS highlight count on the Highlight of the day card in Chromium:\n- ${report.join('\n- ')}`);
  await context.close();
}

main().then(() => { cleanup(profile); process.exit(0); }, error => { console.error(error); cleanup(profile); process.exit(1); });
