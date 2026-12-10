// Tag shortcut row in real Chromium: a row of tag chips above the library (most-used first, with
// counts, tags differing only by case counted once); one tap shows only the books with that tag,
// tapping it again or "All tags" shows every book; the tag filter combines with the search box;
// the row is hidden when no book has a tag and drops a tag that no book carries any more.
// Skips without Playwright.
'use strict';
let chromium; try { ({chromium} = require('playwright')); } catch { try { ({chromium} = require('playwright-core')); } catch { console.log('SKIP: Playwright is not installed.'); process.exit(0); } }
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const assert = require('node:assert/strict');
const {serve, cleanup, launchOrSkip} = require('./browser-helpers.cjs');
const app = path.resolve(process.argv[2] || path.join(__dirname, '../../outputs/ThingsBook'));
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'tb-tagrow-'));
const wait = (page, fn, arg, timeout = 20000) => page.waitForFunction(fn, arg, {timeout});
const shownIds = page => page.evaluate(() => [...document.querySelectorAll('#shelves [data-book-id]')].map(n => n.dataset.bookId).sort());
const chips = page => page.evaluate(() => [...document.querySelectorAll('#tag-row .tag-chip')].map(c => ({text: c.textContent, pressed: c.getAttribute('aria-pressed')})));
const tap = (page, key) => page.evaluate(k => document.querySelector(`#tag-row .tag-chip[data-tag="${k}"]`).click(), key);

async function main() {
  await serve(app);
  const context = await launchOrSkip(chromium, profile, {headless:true, viewport:{width:1280, height:900}});
  const page = context.pages()[0] || await context.newPage();
  const problems = []; page.on('pageerror', error => problems.push(error.message));
  await page.goto('http://127.0.0.1:8765/');
  await wait(page, () => typeof db !== 'undefined' && !!db);
  await page.evaluate(() => { $('password').value = $('confirm-password').value = 'Tag row test password 1'; return unlock({preventDefault(){}}); });
  await page.waitForFunction(() => !!key);
  const report = [];

  await page.setInputFiles('#book-files', ['Dune', 'Emma', 'Foundation'].map(name => ({name:`${name}.txt`, mimeType:'text/plain', buffer:Buffer.from(`${name}: a private chapter for the tag row test.`)})));
  await page.evaluate(() => upload({preventDefault(){}}));
  await wait(page, () => books.length === 3, null, 30000);
  assert.equal(await page.evaluate(() => $('tag-row').hidden), true, 'no tags yet: the row is hidden');
  report.push('the row is hidden while no book has a tag');

  const ids = await page.evaluate(() => Object.fromEntries(books.map(b => [b.title.replace(/\.txt$/, ''), b.id])));
  await page.evaluate(async ids => {
    await updateBook(ids.Dune, {tags:['Sci-Fi', 'Classic']});
    await updateBook(ids.Foundation, {tags:['sci-fi']});
    await updateBook(ids.Emma, {tags:['Classic', 'Romance']});
    render();
  }, ids);
  assert.equal(await page.evaluate(() => $('tag-row').hidden), false, 'the row shows once books have tags');
  assert.deepEqual((await chips(page)).map(c => c.text), ['All tags', 'Classic2', 'Sci-Fi2', 'Romance1'], 'most-used first, with counts, case-insensitive');
  assert.equal((await chips(page))[0].pressed, 'true', '"All tags" starts selected');
  report.push('chips list every tag most-used first with counts; "Sci-Fi" and "sci-fi" are one tag');

  await tap(page, 'sci-fi');
  assert.deepEqual(await shownIds(page), [ids.Dune, ids.Foundation].sort(), 'one tap shows only the tagged books');
  assert.match(await page.evaluate(() => $('result-count').textContent), /^2 books tagged Sci-Fi/);
  assert.deepEqual((await chips(page)).filter(c => c.pressed === 'true').map(c => c.text), ['Sci-Fi2'], 'the tapped chip is marked pressed');
  report.push('tapping a tag shows only its books and says so in the result count');

  await page.fill('#search', 'dune'); await page.evaluate(() => render());
  assert.deepEqual(await shownIds(page), [ids.Dune], 'the tag filter combines with the search box');
  await page.fill('#search', ''); await page.evaluate(() => render());
  report.push('the tag filter combines with the search box');

  await tap(page, 'sci-fi');
  assert.deepEqual(await shownIds(page), Object.values(ids).sort(), 'tapping the active tag again shows every book');
  await tap(page, 'romance');
  assert.deepEqual(await shownIds(page), [ids.Emma]);
  await tap(page, '');
  assert.deepEqual(await shownIds(page), Object.values(ids).sort(), '"All tags" shows every book');
  report.push('tapping the active tag again, or "All tags", clears the filter');

  await tap(page, 'romance');
  await page.evaluate(async id => { await updateBook(id, {tags:['Classic']}); render(); }, ids.Emma);
  assert.deepEqual(await shownIds(page), Object.values(ids).sort(), 'a tag no book carries any more stops filtering');
  assert.equal((await chips(page)).some(c => /Romance/.test(c.text)), false, 'and its chip is gone');
  report.push('a tag removed from its last book drops out of the row and stops filtering');

  assert.deepEqual(problems, [], `no page errors: ${problems.join('; ')}`);
  console.log(`PASS tag shortcut row in Chromium:\n- ${report.join('\n- ')}`);
  await context.close();
}

main().then(() => { cleanup(profile); process.exit(0); }, error => { console.error(error); cleanup(profile); process.exit(1); });
