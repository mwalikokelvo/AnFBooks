// Unread and Finished shortcuts in real Chromium: the sidebar lists All books, Currently reading, Unread and
// Finished together, above the library tools; each status shortcut shows only the books with that reading status,
// marks itself active and names the view; a status change moves the book between views; an empty view says so;
// the status view combines with the search box and a tag. Skips without Playwright.
'use strict';
let chromium; try { ({chromium} = require('playwright')); } catch { try { ({chromium} = require('playwright-core')); } catch { console.log('SKIP: Playwright is not installed.'); process.exit(0); } }
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const assert = require('node:assert/strict');
const {serve, cleanup, launchOrSkip} = require('./browser-helpers.cjs');
const app = path.resolve(process.argv[2] || path.join(__dirname, '../../outputs/ThingsBook'));
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'tb-status-'));
const wait = (page, fn, arg, timeout = 20000) => page.waitForFunction(fn, arg, {timeout});
const shownIds = page => page.evaluate(() => [...document.querySelectorAll('#shelves [data-book-id]')].map(n => n.dataset.bookId).sort());
const view = page => page.evaluate(() => ({location: $('location').textContent, heading: $('library-heading').textContent, active: [...document.querySelectorAll('.sidebar .nav-item.active')].map(n => n.id).filter(Boolean)}));
const tap = (page, id) => page.evaluate(i => document.getElementById(i).click(), id);

async function main() {
  await serve(app);
  const context = await launchOrSkip(chromium, profile, {headless:true, viewport:{width:1280, height:900}});
  const page = context.pages()[0] || await context.newPage();
  const problems = []; page.on('pageerror', error => problems.push(error.message));
  await page.goto('http://127.0.0.1:8765/');
  await wait(page, () => typeof db !== 'undefined' && !!db);
  await page.evaluate(() => { $('password').value = $('confirm-password').value = 'Status shortcut test password 1'; return unlock({preventDefault(){}}); });
  await page.waitForFunction(() => !!key);
  const report = [];

  const order = await page.evaluate(() => [...document.querySelector('.sidebar').children].map(n => n.id || n.className).filter(x => x !== 'brand' && x !== 'nav-label'));
  assert.deepEqual(order.slice(0, 5), ['all-books', 'reading-filter', 'unread-filter', 'finished-filter', 'library-tools-disclosure'], `status shortcuts sit together above the library tools: ${order.join(', ')}`);
  report.push('All books, Currently reading, Unread and Finished sit together, above the library tools');

  await page.setInputFiles('#book-files', ['Dune', 'Emma', 'Foundation', 'Middlemarch'].map(name => ({name:`${name}.txt`, mimeType:'text/plain', buffer:Buffer.from(`${name}: a private chapter for the status shortcut test.`)})));
  await page.evaluate(() => upload({preventDefault(){}}));
  await wait(page, () => books.length === 4, null, 30000);
  const ids = await page.evaluate(() => Object.fromEntries(books.map(b => [b.title.replace(/\.txt$/, ''), b.id])));

  await tap(page, 'finished-filter');
  assert.deepEqual(await shownIds(page), [], 'nothing finished yet');
  assert.match(await page.evaluate(() => $('shelves').textContent), /Books you finish will gather here\./, 'an empty Finished view says so');
  await tap(page, 'unread-filter');
  assert.deepEqual(await shownIds(page), Object.values(ids).sort(), 'new books are unread');
  report.push('new books show under Unread; an empty Finished view says so');

  await page.evaluate(async ids => {
    await updateBook(ids.Dune, {status:'finished'});
    await updateBook(ids.Middlemarch, {status:'finished', tags:['Classic']});
    await updateBook(ids.Emma, {status:'reading', tags:['Classic']});
    render();
  }, ids);
  assert.deepEqual(await shownIds(page), [ids.Foundation], 'Unread shows only unread books');
  assert.deepEqual(await view(page), {location:'To read', heading:'To read', active:['unread-filter']});
  await tap(page, 'finished-filter');
  assert.deepEqual(await shownIds(page), [ids.Dune, ids.Middlemarch].sort(), 'Finished shows only finished books');
  assert.deepEqual(await view(page), {location:'Finished', heading:'Finished', active:['finished-filter']});
  assert.match(await page.evaluate(() => $('result-count').textContent), /^2 books /);
  await tap(page, 'reading-filter');
  assert.deepEqual(await shownIds(page), [ids.Emma], 'Currently reading still works');
  assert.deepEqual((await view(page)).active, ['reading-filter']);
  report.push('each shortcut shows only its books, is marked active and names the view');

  await tap(page, 'finished-filter');
  await page.evaluate(async id => { await updateBook(id, {status:'reading'}); render(); }, ids.Dune);
  assert.deepEqual(await shownIds(page), [ids.Middlemarch], 'a book moved back to reading leaves Finished');
  report.push('changing a book\'s status moves it between views');

  await page.evaluate(() => document.querySelector('#tag-row .tag-chip[data-tag="classic"]').click());
  assert.deepEqual(await shownIds(page), [ids.Middlemarch], 'status view combines with a tag');
  await page.evaluate(() => document.querySelector('#tag-row .tag-chip[data-tag=""]').click());
  await page.fill('#search', 'emma'); await page.evaluate(() => render());
  assert.deepEqual(await shownIds(page), [], 'status view combines with the search box');
  await page.fill('#search', ''); await page.evaluate(() => render());
  report.push('a status view combines with tags and search');

  await tap(page, 'all-books');
  assert.deepEqual(await shownIds(page), Object.values(ids).sort(), 'All books shows every book again');
  assert.deepEqual(await view(page), {location:'All books', heading:'Your bookshelf', active:['all-books']});
  report.push('All books shows every book again');

  assert.deepEqual(problems, [], `no page errors: ${problems.join('; ')}`);
  console.log(`PASS Unread and Finished shortcuts in Chromium:\n- ${report.join('\n- ')}`);
  await context.close();
}

main().then(() => { cleanup(profile); process.exit(0); }, error => { console.error(error); cleanup(profile); process.exit(1); });
