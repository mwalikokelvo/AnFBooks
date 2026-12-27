'use strict';
// Note & source integrity in real Chromium: open a book, open notes,
// check an uncited quote, limits banner visible before the result.
// Skips without Playwright. NOTE_INTEGRITY_SHOTS=<dir> saves
// desktop+mobile screenshots there.
let chromium; try { ({ chromium } = require('playwright')); } catch { try { ({ chromium } = require('playwright-core')); } catch { console.log('SKIP: Playwright is not installed.'); process.exit(0); } }
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const assert = require('node:assert/strict');
const { serve, cleanup, launchOrSkip } = require('./browser-helpers.cjs');
const app = path.resolve(process.argv[2] || path.join(__dirname, '../../outputs/ThingsBook'));
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'tb-integrity-'));
const BOOK = 'The lantern shone over the harbour every night of the winter. The ledger listed every boat that came home before dark.\n';
const wait = (page, fn, arg, timeout = 20000) => page.waitForFunction(fn, arg, { timeout });

async function main() {
  await serve(app);
  const context = await launchOrSkip(chromium, profile, { headless: true, viewport: { width: 1280, height: 900 },
    ...(process.env.CHROMIUM_BIN ? { executablePath: process.env.CHROMIUM_BIN } : {}) });
  const page = context.pages()[0] || await context.newPage();
  page.setDefaultTimeout(15000);
  const problems = []; page.on('pageerror', e => problems.push(e.message));
  await page.goto('http://127.0.0.1:8765/');
  await wait(page, () => typeof db !== 'undefined' && !!db);
  await page.evaluate(() => { $('password').value = $('confirm-password').value = 'Note integrity test 1'; return unlock({ preventDefault() {} }); });
  await page.waitForFunction(() => !!key);
  await page.setInputFiles('#book-files', { name: 'Harbour.txt', mimeType: 'text/plain', buffer: Buffer.from(BOOK) });
  await page.evaluate(() => upload({ preventDefault() {} }));
  await wait(page, () => books.length === 1, null, 30000);
  const id = await page.evaluate(() => books[0].id);
  await page.evaluate(id => readBook(id), id);
  // Lazy-loaded on first reader open; waitForSelector avoids eval polling under the app CSP.
  await page.waitForSelector('#note-integrity', { state: 'attached', timeout: 20000 });
  // The reader dock hides notes behind Tools → Notes; walk that path.
  await page.getByRole('button', { name: 'Show reader tools' }).click();
  await page.locator('.reader-dock-categories').getByRole('button', { name: 'Notes' }).click();

  const banner = await page.locator('#note-integrity .integrity-limits').innerText();
  assert.match(banner, /Not proof of anything/);
  await page.locator('#note-integrity').scrollIntoViewIfNeeded();
  await page.locator('#note-integrity textarea').first().fill(
    '“The harbour lantern shone over the water every single night of the long winter” — copied into my note.');
  await page.getByRole('button', { name: /Check note/ }).click();
  const out = await page.locator('#note-integrity .integrity-output').innerText();
  assert.match(out, /uncited-quote/);
  assert.match(out, /missing-source/);
  assert.doesNotMatch(out, /AI-generated|human-written/i);

  const shots = process.env.NOTE_INTEGRITY_SHOTS;
  if (shots) {
    fs.mkdirSync(shots, { recursive: true });
    await page.locator('#note-integrity').scrollIntoViewIfNeeded();
    await page.screenshot({ path: path.join(shots, 'desktop-note-integrity.png') });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.locator('#note-integrity').scrollIntoViewIfNeeded();
    await page.screenshot({ path: path.join(shots, 'mobile-note-integrity.png') });
  }
  // Privacy lifecycle: closing the reader blanks the pasted note.
  await page.evaluate(() => closeReader());
  await wait(page, () => !document.getElementById('note-integrity').textContent.includes('harbour lantern shone over the water'));
  assert.deepEqual(problems, [], 'no page errors: ' + problems.join('; '));
  await context.close();
  console.log('note-integrity-browser ok');
}
main().then(() => { cleanup(profile); process.exit(0); }, e => { console.error(e); cleanup(profile); process.exit(1); });
