'use strict';
/* Daily reading ritual in real Chromium: save an entry, it persists sealed
   across reload, and lock drops it from the page. Skips without Playwright. */
let chromium; try { ({chromium} = require('playwright')); } catch { try { ({chromium} = require('playwright-core')); } catch { console.log('SKIP: Playwright is not installed.'); process.exit(0); } }
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const assert = require('node:assert/strict');
const {serve, cleanup, launchOrSkip} = require('./browser-helpers.cjs');
const app = path.resolve(process.argv[2] || path.join(__dirname, '../../outputs/ThingsBook'));
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'tb-ritual-'));
async function unlock(page) {
  await page.waitForFunction(() => typeof db !== 'undefined' && !!db);
  await page.evaluate(() => { $('password').value = $('confirm-password').value = 'Reading ritual test 1'; return unlock({preventDefault(){}}); });
  await page.waitForFunction(() => !!key);
  await page.waitForFunction(() => !!document.getElementById('ritual-abstract'), null, {timeout:20000});
}
async function main() {
  await serve(app);
  const context = await launchOrSkip(chromium, profile, {headless:true, viewport:{width:1280, height:900}});
  const page = context.pages()[0] || await context.newPage();
  const problems = []; page.on('pageerror', e => problems.push(e.message));
  await page.goto('http://127.0.0.1:8765/');
  await unlock(page);
  await page.fill('#ritual-abstract', 'Synthetic abstract about memory and spaced practice.');
  await page.fill('#ritual-source', 'Synthetic source');
  await page.fill('#ritual-words', 'retrieval = pulling an idea back from memory');
  await page.fill('#ritual-summary', 'Practice pulling ideas back.');
  await page.fill('#ritual-transfer', 'Quiz myself after each chapter.');
  await page.evaluate(() => document.querySelector('.ritual-form button.primary').click());
  await page.waitForFunction(() => /saved|Saved|complete/i.test(document.querySelector('.ritual-status')?.textContent || ''), null, {timeout:20000});
  const sealed = await page.evaluate(() => new Promise(r => {
    const q = db.transaction('settings').objectStore('settings').get('vault');
    q.onsuccess = () => r(JSON.stringify(q.result)); q.onerror = () => r(''); }));
  assert.match(sealed, /ritualSealed/);
  assert.doesNotMatch(sealed, /Synthetic abstract/, 'abstract never stored plaintext');

  await page.reload(); await unlock(page);
  await page.waitForFunction(() => /Synthetic abstract|Practice pulling/.test(document.getElementById('reading-ritual').textContent), null, {timeout:20000});

  const shotDir = process.env.RITUAL_SHOTS;
  if (shotDir) { fs.mkdirSync(shotDir, {recursive:true});
    await page.evaluate(() => document.getElementById('reading-ritual').scrollIntoView());
    await page.screenshot({path:path.join(shotDir,'reading-ritual-desktop.png')});
    await page.setViewportSize({width:390, height:844});
    await page.evaluate(() => document.getElementById('reading-ritual').scrollIntoView());
    await page.screenshot({path:path.join(shotDir,'reading-ritual-mobile.png')}); }

  await page.evaluate(() => lock());
  await page.waitForFunction(() => !key);
  assert.doesNotMatch(await page.evaluate(() => document.getElementById('reading-ritual').textContent),
    /Synthetic abstract/, 'lock drops ritual entries from the page');
  assert.deepEqual(problems, [], 'no page errors: ' + problems.join('; '));
  await context.close(); cleanup(profile);
  console.log('reading-ritual browser: PASS (save, sealed persist, reload, lock clears)');
}
main().then(() => process.exit(0), e => { console.error(e); process.exit(1); });
