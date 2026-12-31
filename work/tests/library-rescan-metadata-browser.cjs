// "Re-scan metadata" in real Chromium: a book imported earlier with stale details picks up the details in
// its stored file, while reading progress, notes, highlights, shelf, rating and existing cover/tags stay.
// Skips without Playwright.
'use strict';
let chromium; try { ({chromium} = require('playwright')); } catch { try { ({chromium} = require('playwright-core')); } catch { console.log('SKIP: Playwright is not installed.'); process.exit(0); } }
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const assert = require('node:assert/strict');
const {serve, cleanup, launchOrSkip} = require('./browser-helpers.cjs');
const app = path.resolve(process.argv[2] || path.join(__dirname, '../../outputs/ThingsBook'));
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'tb-rescan-'));
const wait = (page, fn, arg, timeout = 20000) => page.waitForFunction(fn, arg, {timeout});

async function main() {
  await serve(app);
  const context = await launchOrSkip(chromium, profile, {headless:true, viewport:{width:1280, height:900}});
  const page = context.pages()[0] || await context.newPage();
  const problems = []; page.on('pageerror', error => problems.push(error.message));
  page.on('dialog', dialog => dialog.accept());
  await page.goto('http://127.0.0.1:8765/');
  await wait(page, () => typeof db !== 'undefined' && !!db);
  await page.evaluate(() => { $('password').value = $('confirm-password').value = 'Re-scan metadata test 1'; return unlock({preventDefault(){}}); });
  await page.waitForFunction(() => !!key);
  const report = [];

  const epub = await page.evaluate(() => {
    const enc = s => new TextEncoder().encode(s);
    return Array.from(ThingsArchiveLib.zipSync({
      'mimetype': enc('application/epub+zip'),
      'META-INF/container.xml': enc('<container><rootfiles><rootfile full-path="book.opf"/></rootfiles></container>'),
      'book.opf': enc('<package xmlns:dc="http://purl.org/dc/elements/1.1/"><metadata><dc:title>The Lantern Keeper</dc:title><dc:creator>Test Author</dc:creator><dc:publisher>Fixture Press</dc:publisher><dc:date>2011-05-01</dc:date><dc:subject>Sea stories</dc:subject></metadata><manifest><item id="a" href="a.xhtml" media-type="application/xhtml+xml"/></manifest><spine><itemref idref="a"/></spine></package>'),
      'a.xhtml': enc('<html><body><p>Mara kept the lantern lit through the storm.</p></body></html>'),
    }));
  });
  await page.setInputFiles('#book-files', [
    {name:'lantern.epub', mimeType:'application/epub+zip', buffer:Buffer.from(epub)},
    {name:'Notes.txt', mimeType:'text/plain', buffer:Buffer.from('Some notes.\n')},
  ]);
  await page.evaluate(() => upload({preventDefault(){}}));
  await wait(page, () => books.length === 2, null, 30000);
  const id = await page.evaluate(() => books.find(b => b.format === 'EPUB').id);
  const fresh = await page.evaluate(id => ({...books.find(b => b.id === id)}), id);
  assert.equal(fresh.title, 'The Lantern Keeper'); assert.equal(fresh.publisher, 'Fixture Press');

  // Make it look like a book imported by an older version, with the reader's own data on it.
  await page.evaluate(id => updateBook(id, {title:'lantern (z-library)', author:'Unknown author', publisher:'', year:null, tags:[],
    notes:'Continue at the storm', progress:{percent:42, location:0}, status:'reading', rating:3,
    highlights:[{id:'h1', location:0, paragraph:0, text:'Mara kept the lantern', created:1}]}), id);
  const shelfBefore = await page.evaluate(id => books.find(b => b.id === id).shelfId, id);

  assert(await page.evaluate(() => !!$('rescan-metadata')), 'library button exists');
  await page.evaluate(() => { const box = document.querySelector('.sidebar-bottom .declutter-tools'); if (box) box.open = true; });
  await page.click('#rescan-metadata');
  await wait(page, () => /Metadata re-scanned/.test($('toast').textContent));
  const message = await page.evaluate(() => $('toast').textContent);
  assert.match(message, /1 updated/, message);
  assert.match(message, /1 without embedded details/, message);
  const after = await page.evaluate(id => ({...books.find(b => b.id === id)}), id);
  assert.equal(after.title, 'The Lantern Keeper', 'title read again from the file');
  assert.equal(after.author, 'Test Author', 'author read again from the file');
  assert.equal(after.publisher, 'Fixture Press', 'blank publisher filled');
  assert.equal(after.year, 2011, 'blank year filled');
  assert.deepEqual(after.tags, ['sea-stories'], 'blank tags filled');
  assert.equal(after.notes, 'Continue at the storm');
  assert.equal(after.progress.percent, 42);
  assert.equal(after.status, 'reading');
  assert.equal(after.rating, 3);
  assert.equal(after.highlights.length, 1);
  assert.equal(after.shelfId, shelfBefore);
  report.push(`library button: ${message}`);

  // Saved to storage, not only in memory.
  await page.reload();
  await wait(page, () => typeof db !== 'undefined' && !!db);
  await page.waitForFunction(() => !!key, null, {timeout:20000}).catch(() => {});
  if (!await page.evaluate(() => !!key)) {
    await page.evaluate(() => { $('password').value = 'Re-scan metadata test 1'; return unlock({preventDefault(){}}); }).catch(() => {});
    await page.waitForFunction(() => !!key, null, {timeout:20000});
  }
  await wait(page, () => books.length === 2);
  assert.equal(await page.evaluate(id => books.find(b => b.id === id).title, id), 'The Lantern Keeper', 're-scanned title survives a reload');
  report.push('the re-scanned details are saved and survive a reload');

  // Per-book button in Book details; a title the reader changed after the earlier re-scan is kept.
  await page.evaluate(id => updateBook(id, {title:'My lantern book', publisher:''}), id);
  await page.evaluate(id => showDetail(id), id);
  const clicked = await page.evaluate(() => { const b = [...$('book-detail').querySelectorAll('button')].find(b => b.textContent === 'Re-scan metadata'); if (b) b.click(); return !!b; });
  assert(clicked, 'Book details has a Re-scan metadata button');
  await wait(page, () => books.find(b => b.format === 'EPUB').publisher === 'Fixture Press');
  const edited = await page.evaluate(id => ({...books.find(b => b.id === id)}), id);
  assert.equal(edited.title, 'My lantern book', 'a title changed after an earlier re-scan is kept');
  assert.equal(edited.highlights.length, 1);
  report.push('Book details button: blank publisher filled again, the reader\'s own title kept');

  // Second library run changes nothing.
  await page.evaluate(() => $('detail-dialog').close());
  await page.evaluate(() => { const box = document.querySelector('.sidebar-bottom .declutter-tools'); if (box) box.open = true; });
  await page.click('#rescan-metadata');
  await wait(page, () => /already up to date/.test($('toast').textContent) && !busy);
  assert.match(await page.evaluate(() => $('toast').textContent), /0 updated, 1 already up to date/);
  report.push('running it again reports the book as already up to date');

  assert.deepEqual(problems, [], `no page errors: ${problems.join('; ')}`);
  console.log(`PASS re-scan metadata in Chromium:\n- ${report.join('\n- ')}`);
  await context.close();
}

main().then(() => { cleanup(profile); process.exit(0); }, error => { console.error(error); cleanup(profile); process.exit(1); });
