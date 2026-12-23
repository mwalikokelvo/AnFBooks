'use strict';
// Passage timeline replay in real Chromium: open a book, scrub the timeline,
// tracks stay aligned (latest-at highlight), layout preset is stored apart
// from book data, and a pack voice refuses replay instead of substituting.
// Skips without Playwright.
let chromium; try { ({ chromium } = require('playwright')); } catch { try { ({ chromium } = require('playwright-core')); } catch { console.log('SKIP: Playwright is not installed.'); process.exit(0); } }
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const assert = require('node:assert/strict');
const { serve, cleanup, launchOrSkip } = require('./browser-helpers.cjs');
const app = path.resolve(process.argv[2] || path.join(__dirname, '../../outputs/ThingsBook'));
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'tb-timeline-'));
const BOOK = 'The lantern shone over the harbour every night of the winter. The ledger listed every boat that came home before dark. In spring the keeper painted the door a bright blue.\n';
const wait = (page, fn, arg, timeout = 20000) => page.waitForFunction(fn, arg, { timeout });

async function main() {
  await serve(app);
  const context = await launchOrSkip(chromium, profile, { headless: true, viewport: { width: 1280, height: 900 } });
  const page = context.pages()[0] || await context.newPage();
  const problems = []; page.on('pageerror', e => problems.push(e.message));
  await page.goto('http://127.0.0.1:8765/');
  await wait(page, () => typeof db !== 'undefined' && !!db);
  await page.evaluate(() => { $('password').value = $('confirm-password').value = 'Passage timeline test 1'; return unlock({ preventDefault() {} }); });
  await page.waitForFunction(() => !!key);
  await page.setInputFiles('#book-files', { name: 'Harbour.txt', mimeType: 'text/plain', buffer: Buffer.from(BOOK) });
  await page.evaluate(() => upload({ preventDefault() {} }));
  await wait(page, () => books.length === 1, null, 30000);
  const id = await page.evaluate(() => books[0].id);
  await page.evaluate(id => updateBook(id, { highlights: [{ id: 'h1', location: 0, paragraph: 0, text: 'The ledger listed every boat that came home before dark.', note: 'homecoming', created: 2 }] }).then(render), id);
  await page.evaluate(id => readBook(id), id);
  await wait(page, () => $('reader-dialog').open && document.querySelectorAll('#reader-content .reader-passage').length >= 1 && !ThingsReader.context()?.loading);
  await page.evaluate(() => { document.querySelector('.reader-notes').open = true; document.getElementById('timeline-refresh')?.click(); });
  await wait(page, () => !!document.getElementById('passage-timeline') && document.querySelectorAll('.timeline-track').length >= 3);

  const scrubTo = value => page.evaluate(v => { const s = $('timeline-scrub'); s.value = String(v); s.dispatchEvent(new Event('input', { bubbles: true })); }, value);
  const track = name => page.evaluate(n => document.querySelector(`.timeline-track[data-track="${n}"]`)?.textContent || '', name);

  await scrubTo(0);
  assert.match(await track('highlight'), /No highlight at or before here/);
  assert.match(await track('text'), /lantern shone/);
  await scrubTo(1000);
  assert.match(await track('highlight'), /ledger listed/);
  assert.match(await track('highlight'), /homecoming/);
  assert.match(await track('state'), /100% through the passage/);
  assert.match(await track('audio'), /Segment 3 of 3/);

  // Blueprint preset: layout only, stored apart from the book record.
  const bookBefore = await page.evaluate(() => JSON.stringify(books[0].highlights));
  await page.evaluate(() => { const p = $('timeline-preset'); p.value = 'compact'; p.dispatchEvent(new Event('change', { bubbles: true })); });
  await wait(page, () => document.querySelectorAll('.timeline-track').length === 2);
  const stored = await page.evaluate(() => localStorage.getItem('anfbooks.timeline-blueprint'));
  assert.deepEqual(JSON.parse(stored), { preset: 'compact' });
  assert.equal(await page.evaluate(() => JSON.stringify(books[0].highlights)), bookBefore, 'preset never edits book data');

  // Voice truth: pack choice is preview only; replay refuses, no substitute.
  await page.evaluate(() => {
    const select = $('narrator-voice');
    const pack = [...select.options].find(o => o.value.startsWith('pack:'));
    if (pack) select.value = pack.value;
    $('timeline-refresh').click();
  });
  await page.evaluate(() => $('timeline-replay').click());
  const status = await page.evaluate(() => $('timeline-status').textContent);
  assert.match(status, /preview only|Start Read aloud first/, 'replay never substitutes a voice: ' + status);

  // Privacy lifecycle: closing the reader blanks cached tracks and notes.
  await page.evaluate(() => closeReader());
  await wait(page, () => document.querySelectorAll('.timeline-track').length === 0 && !document.getElementById('passage-timeline').textContent.includes('homecoming'));

  assert.deepEqual(problems, [], `no page errors: ${problems.join('; ')}`);
  console.log('PASS Passage timeline replay in Chromium: scrub aligns text/latest-at highlight/audio/state, preset stored apart from book data, pack replay refuses.');
  await context.close();
}
main().then(() => { cleanup(profile); process.exit(0); }, e => { console.error(e); cleanup(profile); process.exit(1); });
