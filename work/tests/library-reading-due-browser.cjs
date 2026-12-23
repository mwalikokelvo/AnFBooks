'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {serve, cleanup, launchOrSkip} = require('./browser-helpers.cjs');
let chromium; try { ({chromium} = require('playwright')); } catch { try { ({chromium} = require('playwright-core')); } catch { console.log('SKIP: Playwright is not installed.'); process.exit(0); } }
const origin = 'http://127.0.0.1:8765';
const app = path.resolve(__dirname, '../../outputs/ThingsBook');
const shots = process.env.THINGSBOOK_DUE_SCREENSHOTS;
const password = 'Synthetic due-date fixture only';

async function check(width, height) {
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'tb-due-'));
  const context = await launchOrSkip(chromium, profile, {
    headless: true, viewport: {width, height}, timezoneId: 'America/New_York',
    ...(process.env.CHROMIUM_BIN ? {executablePath: process.env.CHROMIUM_BIN} : {}),
  });
  try {
    const external = [], problems = [];
    await context.route('**/*', route => {
      if (route.request().url().startsWith(origin + '/')) return route.continue();
      external.push(route.request().url()); return route.abort();
    });
    const page = context.pages()[0] || await context.newPage();
    page.on('pageerror', error => problems.push(error.message));
    await page.goto(origin);
    await page.waitForFunction(() => typeof db !== 'undefined' && !!db);
    await page.evaluate(pass => { $('password').value = $('confirm-password').value = pass; return unlock({preventDefault(){}}); }, password);
    await page.waitForFunction(() => !!key);
    await page.setInputFiles('#book-files', {name:'Borrowed Fixture.txt', mimeType:'text/plain', buffer:Buffer.from('An original synthetic passage.\nAnother line.\n')});
    await page.evaluate(() => upload({preventDefault(){}}));
    await page.waitForFunction(() => books.length === 1);
    const id = await page.evaluate(() => books[0].id);
    await page.evaluate(id => updateBook(id, {pages:160, progress:{percent:50}, status:'reading', lastRead:Date.now()}), id);
    assert.equal(await page.locator('#continue-reading .reading-due').count(), 0, 'no date adds no shelf text');
    const outcomes = await page.evaluate(() => {
      // The New York dates straddle the start of DST. Only calendar days count.
      const now = new Date(2026, 2, 7, 23, 45), book = {pages:160, progress:{percent:50}};
      const note = (dueDate, more) => readingDueNote({...book, dueDate, ...more}, now);
      return [
        note('2026-03-10'), note('2026-03-07'), note('2026-03-06'),
        note('2026-03-10', {status:'finished'}), note('2026-03-10', {progress:{percent:100}}),
        note('2026-03-10', {pages:null}), note('2026-02-30'), note(''), note(null),
      ];
    });
    assert.match(outcomes[0], /^Due .+about 30 min\/day to finish$/);
    assert.equal(outcomes[1], 'Due today · about 120 min/day to finish');
    assert.match(outcomes[2], /^Overdue · /);
    assert.doesNotMatch(outcomes[2], /min\/day/);
    assert.deepEqual(outcomes.slice(3,5), ['', '']);
    assert.match(outcomes[5], /^Due /); assert.doesNotMatch(outcomes[5], /min\/day/);
    assert.deepEqual(outcomes.slice(6), ['', '', '']);
    const date = await page.evaluate(() => {
      const day = new Date(); day.setDate(day.getDate() + 3);
      return [day.getFullYear(), day.getMonth() + 1, day.getDate()].map(x => String(x).padStart(2, '0')).join('-');
    });
    const bookButton = page.getByRole('button', {name:/Open Borrowed Fixture by/}).first();
    const field = page.getByLabel('Reading due date (optional)');
    await bookButton.click();
    await field.fill(date);
    if (shots) {
      await field.evaluate(node => node.scrollIntoView({block:'center'}));
      await page.screenshot({path:path.join(shots, `${width}-edit.png`)});
    }
    await page.getByRole('button', {name:'Save details'}).click();
    const due = page.locator('#continue-reading .reading-due');
    await due.waitFor();
    assert.match(await due.innerText(), /about 30 min\/day to finish/);
    if (shots) await page.screenshot({path:path.join(shots, `${width}-shelf.png`)});
    await page.reload();
    await page.waitForFunction(() => typeof db !== 'undefined' && !!db);
    await page.waitForFunction(() => typeof key !== 'undefined' && !!key);
    assert.match(await due.innerText(), /about 30 min\/day to finish/, 'saved in encrypted book metadata across reload');
    await bookButton.click();
    assert.equal(await field.inputValue(), date);
    await field.fill('');
    await page.getByRole('button', {name:'Save details'}).click();
    await due.waitFor({state:'detached'});
    await page.reload();
    await page.waitForFunction(() => typeof key !== 'undefined' && !!key);
    assert.equal(await due.count(), 0, 'cleared date stays cleared after reload');
    assert.deepEqual(external, [], 'no external requests');
    assert.deepEqual(problems, [], 'no page errors');
    console.log('PASS', width, 'calendar math, due-date form, shelf, encrypted reload and clearing');
  } finally { await context.close(); cleanup(profile); }
}

(async () => {
  if (shots) fs.mkdirSync(shots, {recursive:true});
  const server = await serve(app);
  try { await check(1280, 900); await check(390, 844); }
  finally { await server.stop(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
