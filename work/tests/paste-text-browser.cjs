'use strict';
/* Core journey: paste an owned transcript -> encrypted book in library ->
   open it and read the cleaned text. Screenshots land in proof-pack/. */
const assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { serve, launchOrSkip, cleanup } = require('./browser-helpers.cjs');
let chromium;
try { ({ chromium } = require('playwright')); } catch { console.log('SKIP: Playwright is not installed.'); process.exit(0); }
const app = path.resolve(__dirname, '../../outputs/ThingsBook');
const proof = path.resolve(__dirname, '../../proof-pack');
const origin = 'http://127.0.0.1:8765';

async function journey(context, shot) {
  const page = context.pages()[0] || await context.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto(origin);
  await page.locator('#unlock-button').click();
  await page.locator('#app').waitFor({ state: 'visible' });
  await page.locator('#add-book').click();
  await page.locator('#paste-box summary').click();
  await page.locator('#paste-text').fill(
    'My Morning Notes\n[00:01] The first sentence is mine to keep.\n[00:05] The second sentence follows it, ready to read and listen.');
  // Rights not chosen yet: refused plainly, nothing added.
  await page.locator('#paste-add').click();
  assert.match(await page.locator('#upload-error').textContent(), /whose text/i);
  await page.locator('#paste-rights').selectOption('mine');
  assert.match(await page.locator('#paste-status').textContent(), /narration chunk/);
  assert.match(await page.locator('#paste-status').textContent(), /timestamp lines removed/);
  await page.screenshot({ path: path.join(proof, shot) });
  await page.locator('#paste-add').click();
  await page.locator('#upload-dialog').waitFor({ state: 'hidden' });
  const book = page.locator('#shelves').getByText('My Morning Notes').first();
  await book.waitFor({ state: 'visible' });
  await book.click();
  await page.locator('#book-detail').getByText(/Open book/).click();
  await page.locator('#reader-dialog').waitFor({ state: 'visible' });
  await page.waitForFunction(() =>
    document.getElementById('reader-dialog').textContent.includes('The first sentence is mine to keep.'));
  assert(!await page.evaluate(() =>
    document.getElementById('reader-dialog').textContent.includes('[00:01]')), 'timestamps stripped in book');
  assert.deepStrictEqual(errors, [], 'no page errors: ' + errors.join('; '));
  await page.close();
}

(async () => {
  const server = await serve(app);
  const profiles = [];
  try {
    for (const [viewport, shot] of [
      [{ width: 1280, height: 900 }, 'paste-text-desktop.png'],
      [{ width: 390, height: 844 }, 'paste-text-mobile.png'],
    ]) {
      const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'tb-paste-'));
      profiles.push(profile);
      const context = await launchOrSkip(chromium, profile, {
        headless: true, viewport, serviceWorkers: 'block' });
      try { await journey(context, shot); } finally { await context.close(); }
    }
    console.log('paste-text-browser: paste -> library -> reader journey ok (desktop+mobile)');
  } finally {
    await server.stop();
    profiles.forEach(cleanup);
  }
})().catch(err => { console.error(err); process.exit(1); });
