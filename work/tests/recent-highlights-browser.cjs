'use strict';
/* Recent highlights + voice tagging in real Chromium: highlights from two
   books list newest-first, tapping opens the passage, a typed tag command
   persists (and survives reload), ambiguous/duplicate commands change
   nothing, lock blanks the panel. Skips without Playwright. */
let chromium; try { ({chromium} = require('playwright')); } catch { try { ({chromium} = require('playwright-core')); } catch { console.log('SKIP: Playwright is not installed.'); process.exit(0); } }
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const assert = require('node:assert/strict');
const {serve, cleanup, launchOrSkip} = require('./browser-helpers.cjs');
const app = path.resolve(process.argv[2] || path.join(__dirname, '../../outputs/ThingsBook'));
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'tb-rh-'));
const BOOK = 'The lantern shone over the harbour every night.\n\nThe ledger listed every boat that came home.\n';
async function unlock(page) {
  await page.waitForFunction(() => typeof db !== 'undefined' && !!db);
  await page.evaluate(() => { $('password').value = $('confirm-password').value = 'Recent highlights test 1'; return unlock({preventDefault(){}}); });
  await page.waitForFunction(() => !!key);
}
async function main() {
  await serve(app);
  const context = await launchOrSkip(chromium, profile, {headless:true, viewport:{width:1280, height:900}});
  const page = context.pages()[0] || await context.newPage();
  const problems = []; page.on('pageerror', e => problems.push(e.message));
  await page.goto('http://127.0.0.1:8765/');
  await unlock(page);
  await page.waitForFunction(() => !!document.getElementById('recent-highlights'), null, {timeout:20000});
  assert.match(await page.evaluate(() => document.getElementById('recent-highlights').textContent),
    /No highlights yet/, 'empty state is honest');

  for (const name of ['Harbour', 'Ledger']) {
    await page.setInputFiles('#book-files', {name: name + '.txt', mimeType:'text/plain', buffer: Buffer.from(BOOK + name + ' chapter.\n')});
    await page.evaluate(() => upload({preventDefault(){}}));
  }
  await page.waitForFunction(() => books.length === 2, null, {timeout:30000});
  await page.evaluate(async () => {
    const [a, b] = books;
    await updateBook(a.id, {highlights:[{id:'h1', location:0, paragraph:0, text:'The lantern shone over the harbour', created:1000}]});
    await updateBook(b.id, {highlights:[{id:'h2', location:0, paragraph:1, text:'The ledger listed every boat', note:'<img src=x onerror=alert(1)>', created:2000}]});
    render();
  });
  await page.waitForFunction(() => /The ledger listed/.test(document.getElementById('recent-highlights').textContent), null, {timeout:20000});
  const panel = await page.evaluate(() => document.getElementById('recent-highlights').textContent);
  assert.ok(panel.indexOf('The ledger listed') < panel.indexOf('The lantern shone'), 'newest first across books');
  assert.equal(await page.evaluate(() => document.querySelectorAll('#recent-highlights img').length), 0, 'note markup inert');
  assert.match(await page.evaluate(() => window.recentHighlights(2)), /most recent of 2 highlights/);

  const shotDir = process.env.RH_SHOTS;
  if (shotDir) { fs.mkdirSync(shotDir, {recursive:true});
    await page.evaluate(() => document.getElementById('recent-highlights').scrollIntoView());
    await page.screenshot({path:path.join(shotDir,'recent-highlights-desktop.png')});
    await page.setViewportSize({width:390, height:844});
    await page.evaluate(() => document.getElementById('recent-highlights').scrollIntoView());
    await page.screenshot({path:path.join(shotDir,'recent-highlights-mobile.png')});
    await page.setViewportSize({width:1280, height:900}); }

  // Voice tagging (typed route in headless Chromium): persists + receipt.
  await page.fill('.rh-command', 'tag Harbour as seaside');
  await page.evaluate(() => [...document.querySelectorAll('#recent-highlights button')].find(b => b.textContent === 'Tag it').click());
  await page.waitForFunction(() => /Tagged Harbour with seaside/.test(document.querySelector('.rh-status').textContent), null, {timeout:20000});
  assert.deepEqual(await page.evaluate(() => books.find(b => b.title === 'Harbour').tags), ['seaside']);
  // Duplicate: honest no-change.
  await page.fill('.rh-command', 'tag Harbour as seaside');
  await page.evaluate(() => [...document.querySelectorAll('#recent-highlights button')].find(b => b.textContent === 'Tag it').click());
  await page.waitForFunction(() => /already tagged/.test(document.querySelector('.rh-status').textContent));
  // Unknown book: refused.
  await page.fill('.rh-command', 'tag Nope as x');
  await page.evaluate(() => [...document.querySelectorAll('#recent-highlights button')].find(b => b.textContent === 'Tag it').click());
  await page.waitForFunction(() => /no book matching/.test(document.querySelector('.rh-status').textContent));

  // Tap a highlight opens the reader at that passage.
  await page.evaluate(() => document.querySelector('#recent-highlights .rh-row').click());
  await page.waitForFunction(() => document.getElementById('reader-dialog').open, null, {timeout:20000});
  await page.evaluate(() => document.getElementById('reader-dialog').close());

  // Tag survives reload; lock blanks the panel.
  await page.reload(); await unlock(page);
  await page.waitForFunction(() => books.length === 2);
  assert.deepEqual(await page.evaluate(() => books.find(b => b.title === 'Harbour').tags), ['seaside'], 'tag persisted sealed');
  await page.evaluate(() => lock());
  await page.waitForFunction(() => !key);
  assert.doesNotMatch(await page.evaluate(() => document.getElementById('recent-highlights').textContent),
    /lantern|ledger listed/i, 'lock blanks highlights');
  assert.deepEqual(problems, [], 'no page errors: ' + problems.join('; '));
  await context.close(); cleanup(profile);
  console.log('recent-highlights browser: PASS (cross-book list, open passage, tag persist, refusals, lock)');
}
main().then(() => process.exit(0), e => { console.error(e); process.exit(1); });
