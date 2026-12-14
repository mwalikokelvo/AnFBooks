// Unread and Finished shortcuts (9fc9ec7), the paths the first test does not take, in real Chromium:
// - on a phone and on a desktop, after every late sidebar button has been added (Discover, Connections,
//   Highlights, sync), All books, Currently reading, Unread and Finished still sit next to each other;
// - opening a book from Unread moves it to Currently reading once the reader closes;
// - "mark as finished" and "I'm on page 0" by voice move a book between the views without a manual refresh;
// - more than 60 books in a status view page by 60, and switching view starts again at the first page;
// - choosing a shelf, then a status, keeps exactly one item active and the title on the chosen view;
// - after closing and reopening the library the active item and the title still agree.
// Skips without Playwright. (Grok, Test Writer)
'use strict';
let chromium; try { ({chromium} = require('playwright')); } catch { try { ({chromium} = require('playwright-core')); } catch { console.log('SKIP: Playwright is not installed.'); process.exit(0); } }
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const assert = require('node:assert/strict');
const {serve, cleanup, launchOrSkip} = require('./browser-helpers.cjs');
const app = path.resolve(process.argv[2] || path.join(__dirname, '../../outputs/ThingsBook'));
const profiles = [];
const wait = (page, fn, arg, timeout = 20000) => page.waitForFunction(fn, arg, {timeout});
const shownIds = page => page.evaluate(() => [...document.querySelectorAll('#shelves [data-book-id]')].map(n => n.dataset.bookId).sort());
const view = page => page.evaluate(() => ({location: $('location').textContent, active: [...document.querySelectorAll('.sidebar .nav-item.active')].map(n => n.id || n.textContent.replace(/\d+$/, '').replace(/^\W+/, '').trim())}));
const tap = (page, id) => page.evaluate(i => document.getElementById(i).click(), id);
const PASSWORD = 'Status shortcut edge test password 1';
const STATUS_IDS = ['all-books', 'reading-filter', 'unread-filter', 'finished-filter'];

async function open(viewport) {
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'tb-status-edges-')); profiles.push(profile);
  const context = await launchOrSkip(chromium, profile, {headless:true, viewport});
  const page = context.pages()[0] || await context.newPage();
  const problems = []; page.on('pageerror', error => problems.push(error.message));
  await page.goto('http://127.0.0.1:8765/');
  await wait(page, () => typeof db !== 'undefined' && !!db);
  await page.evaluate(p => { $('password').value = $('confirm-password').value = p; return unlock({preventDefault(){}}); }, PASSWORD);
  await page.waitForFunction(() => !!key);
  await page.waitForTimeout(1500); // late sidebar buttons (Discover, Connections, sync…) are added after load
  return {context, page, problems};
}
const statusBlock = page => page.evaluate(ids => {
  const kids = [...document.querySelector('.sidebar').querySelectorAll('button, details')].filter(n => n.offsetParent !== null || n.tagName === 'DETAILS');
  const at = ids.map(id => kids.indexOf(document.getElementById(id)));
  return {at, between: kids.slice(at[0], at[3] + 1).map(n => n.id || n.textContent.trim().slice(0, 30))};
}, STATUS_IDS);

async function main() {
  await serve(app);
  const report = [];

  // Phone: the four views stay together and one tap away.
  {
    const {context, page, problems} = await open({width:390, height:844});
    const block = await statusBlock(page);
    assert.deepEqual(block.between, STATUS_IDS, `phone: nothing sits between the status shortcuts: ${block.between.join(', ')}`);
    for (const id of STATUS_IDS) assert.equal(await page.evaluate(i => document.getElementById(i).closest('details') === null, id), true, `phone: ${id} is not folded into the library tools`);
    assert.deepEqual(problems, [], `phone: no page errors: ${problems.join('; ')}`);
    await context.close();
    report.push('on a 390 px phone the four views sit together, outside the library tools fold');
  }

  const {context, page, problems} = await open({width:1280, height:900});
  const block = await statusBlock(page);
  assert.deepEqual(block.between, STATUS_IDS, `desktop: nothing sits between the status shortcuts: ${block.between.join(', ')}`);
  report.push('on a desktop the four views still sit together after the late sidebar buttons are added');

  await page.setInputFiles('#book-files', ['Ivanhoe', 'Kidnapped', 'Lorna Doone'].map(name => ({name:`${name}.txt`, mimeType:'text/plain', buffer:Buffer.from(`${name}: chapter one of the status edge test.`)})));
  await page.evaluate(() => upload({preventDefault(){}}));
  await wait(page, () => books.length === 3, null, 30000);
  const ids = await page.evaluate(() => Object.fromEntries(books.map(b => [b.title.replace(/\.txt$/, ''), b.id])));

  // Opening a book from Unread.
  await tap(page, 'unread-filter');
  assert.deepEqual(await shownIds(page), Object.values(ids).sort());
  await page.evaluate(id => readBook(id), ids.Ivanhoe);
  await wait(page, () => $('reader-dialog').open);
  await page.evaluate(() => { $('reader-dialog').close(); return closeReader(); });
  await wait(page, id => !document.querySelector(`#shelves [data-book-id="${id}"]`), ids.Ivanhoe);
  assert.deepEqual(await shownIds(page), [ids.Kidnapped, ids['Lorna Doone']].sort(), 'a book opened from Unread leaves Unread');
  assert.deepEqual(await view(page), {location:'To read', active:['unread-filter']}, 'the view stays on Unread');
  await tap(page, 'reading-filter');
  assert.deepEqual(await shownIds(page), [ids.Ivanhoe], 'and shows under Currently reading');
  report.push('a book opened from Unread moves to Currently reading when the reader closes');

  // Voice commands change the status with no manual render.
  await tap(page, 'unread-filter');
  assert.match(await page.evaluate(() => markAsFinished('Kidnapped')), /marked as finished/);
  await wait(page, id => !document.querySelector(`#shelves [data-book-id="${id}"]`), ids.Kidnapped);
  await tap(page, 'finished-filter');
  assert.deepEqual(await shownIds(page), [ids.Kidnapped], '"mark as finished" moves the book to Finished');
  assert.match(await page.evaluate(() => setProgress('Kidnapped', 0)), /0 percent read/);
  await wait(page, id => !document.querySelector(`#shelves [data-book-id="${id}"]`), ids.Kidnapped);
  assert.match(await page.evaluate(() => $('shelves').textContent), /Books you finish will gather here\./, 'Finished is empty again and says so');
  await tap(page, 'unread-filter');
  assert.deepEqual(await shownIds(page), [ids.Kidnapped, ids['Lorna Doone']].sort(), 'progress set back to 0 returns the book to Unread');
  report.push('"mark as finished" and progress 0 by voice move a book between Finished and Unread with no manual refresh');

  // More than 60 books in a status view: pages of 60, back to the first page on another view.
  const extra = await page.evaluate(() => {
    const base = books[0], added = [];
    for (let i = 0; i < 65; i++) { const id = `edge-${i}`; books.push({...base, id, title:`Edge book ${String(i).padStart(2, '0')}`, status:'unread', progress:{percent:0}, tags:[]}); added.push(id); }
    render(); return added;
  });
  const pager = () => page.evaluate(() => document.querySelector('.library-pages')?.textContent || '');
  assert.equal((await shownIds(page)).length, 60, 'a status view shows the first 60 books');
  assert.match(await pager(), /1–60 of 67/, 'and says how many there are');
  await page.evaluate(() => [...document.querySelectorAll('.library-pages button')].find(b => /Next/.test(b.textContent)).click());
  assert.equal((await shownIds(page)).length, 7, 'the second page holds the other 7');
  assert.match(await pager(), /61–67 of 67/);
  await tap(page, 'reading-filter');
  assert.deepEqual(await shownIds(page), [ids.Ivanhoe], 'another view starts at its first page');
  await tap(page, 'unread-filter');
  assert.match(await pager(), /1–60 of 67/, 'coming back to Unread starts at page 1 again');
  await page.evaluate(added => { books = books.filter(b => !added.includes(b.id)); render(); }, extra);
  report.push('more than 60 books in a status view page by 60; another view starts at the first page');

  // Shelf, then status: one active item, the title follows.
  const shelfName = await page.evaluate(() => shelves[0].name);
  await page.evaluate(() => document.querySelector('#shelf-nav .nav-item').click());
  assert.deepEqual(await view(page), {location:shelfName, active:[shelfName]}, 'a shelf is the only active item');
  await tap(page, 'finished-filter');
  assert.deepEqual(await view(page), {location:'Finished', active:['finished-filter']}, 'a status view after a shelf is the only active item');
  report.push('moving between a shelf and a status view keeps one active item and the matching title');

  // Close and reopen the library.
  await page.evaluate(() => lock());
  await page.waitForFunction(() => !key);
  await page.evaluate(p => { $('password').value = p; return unlock({preventDefault(){}}); }, PASSWORD);
  await page.waitForFunction(() => !!key && books.length === 3, null, {timeout:20000});
  const after = await view(page);
  const named = {'all-books':'All books', 'reading-filter':'Currently reading', 'unread-filter':'To read', 'finished-filter':'Finished'};
  assert.equal(after.active.length, 1, `one active item after reopening: ${after.active.join(', ')}`);
  assert.equal(named[after.active[0]] || after.active[0], after.location, 'after reopening the title names the active item');
  report.push(`after closing and reopening the library the active item and the title agree (${after.location})`);

  assert.deepEqual(problems, [], `no page errors: ${problems.join('; ')}`);
  console.log(`PASS Unread and Finished shortcut edges in Chromium:\n- ${report.join('\n- ')}`);
  await context.close();
}

main().then(() => { profiles.forEach(cleanup); process.exit(0); }, error => { console.error(error); profiles.forEach(cleanup); process.exit(1); });
