'use strict';
/* Reading queue in real Chromium, hostile storage: corrupt stored data is
   blocked (never overwritten), a refused write claims nothing, and a late
   file read cannot repopulate a cleared queue. Skips without Playwright. */
let chromium; try { ({chromium} = require('playwright')); } catch { try { ({chromium} = require('playwright-core')); } catch { console.log('SKIP: Playwright is not installed.'); process.exit(0); } }
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const assert = require('node:assert/strict');
const {serve, cleanup, launchOrSkip} = require('./browser-helpers.cjs');
const app = path.resolve(process.argv[2] || path.join(__dirname, '../../outputs/ThingsBook'));
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'tb-rq-'));
const KEY = 'anfbooks-reading-queue-v1';
async function main() {
  await serve(app);
  const context = await launchOrSkip(chromium, profile, {headless:true, viewport:{width:1280, height:900}});
  const page = context.pages()[0] || await context.newPage();
  const problems = []; page.on('pageerror', e => problems.push(e.message));
  await page.goto('http://127.0.0.1:8765/');
  await page.waitForFunction(() => typeof db !== 'undefined' && !!db);
  await page.evaluate(() => { $('password').value = $('confirm-password').value = 'Reading queue test 1'; return unlock({preventDefault(){}}); });
  await page.waitForFunction(() => !!key);
  await page.waitForFunction(() => !!document.getElementById('reading-queue'), null, {timeout:20000});
  const status = () => page.evaluate(() => document.querySelector('#reading-queue [role="status"]').textContent);
  const listText = () => page.evaluate(() => document.getElementById('rq-list').textContent);

  // Import works and persists.
  await page.evaluate(() => {
    const input = document.querySelector('#reading-queue input[type="file"]');
    const dt = new DataTransfer();
    dt.items.add(new File(['["Dune","Emma"]'], 'q.json', {type:'application/json'}));
    input.files = dt.files; input.dispatchEvent(new Event('change', {bubbles:true}));
  });
  await page.waitForFunction(() => /Imported 2/.test(document.querySelector('#reading-queue [role="status"]').textContent));
  assert.match(await listText(), /Dune/);
  assert.match(await page.evaluate(k => localStorage.getItem(k), KEY), /Dune/);

  // Refused write: clear must claim nothing and keep the queue.
  await page.evaluate(() => { window.__set = localStorage.setItem.bind(localStorage);
    localStorage.setItem = () => { throw new Error('quota'); }; });
  await page.evaluate(() => [...document.querySelectorAll('#reading-queue button')].find(b => b.textContent === 'Clear queue').click());
  assert.match(await status(), /Could not clear/);
  assert.match(await listText(), /Dune/, 'queue unchanged after refused clear');
  await page.evaluate(() => { localStorage.setItem = window.__set; });

  // Late file read after Clear cannot repopulate.
  await page.evaluate(() => {
    window.__release = null;
    const input = document.querySelector('#reading-queue input[type="file"]');
    const dt = new DataTransfer();
    const f = new File(['["Late Book"]'], 'q.json', {type:'application/json'});
    f.text = () => new Promise(r => { window.__release = () => r('["Late Book"]'); });
    dt.items.add(f); input.files = dt.files; input.dispatchEvent(new Event('change', {bubbles:true}));
  });
  await page.evaluate(() => [...document.querySelectorAll('#reading-queue button')].find(b => b.textContent === 'Clear queue').click());
  assert.match(await status(), /Queue cleared/);
  await page.evaluate(() => window.__release());
  await page.waitForFunction(() => /Import cancelled/.test(document.querySelector('#reading-queue [role="status"]').textContent));
  assert.doesNotMatch(await listText(), /Late Book/);
  assert.equal(await page.evaluate(k => localStorage.getItem(k), KEY), '[]');

  // Corrupt stored data: blocked, untouched, explicit discard only.
  await page.evaluate(k => localStorage.setItem(k, '{corrupt'), KEY);
  await page.reload();
  await page.waitForFunction(() => typeof db !== 'undefined' && !!db);
  await page.evaluate(() => { $('password').value = 'Reading queue test 1'; return unlock({preventDefault(){}}); });
  await page.waitForFunction(() => !!key);
  await page.waitForFunction(() => !!document.getElementById('reading-queue'), null, {timeout:20000});
  assert.match(await listText(), /could not be read/);
  assert.equal(await page.evaluate(k => localStorage.getItem(k), KEY), '{corrupt', 'corrupt data not overwritten');
  await page.evaluate(() => [...document.querySelectorAll('#reading-queue button')].find(b => /Discard unreadable/.test(b.textContent)).click());
  assert.match(await status(), /discarded/);
  assert.equal(await page.evaluate(k => localStorage.getItem(k), KEY), null);

  const shotDir = process.env.RQ_SHOTS;
  if (shotDir) { fs.mkdirSync(shotDir, {recursive:true});
    await page.screenshot({path:path.join(shotDir,'reading-queue-desktop.png')});
    await page.setViewportSize({width:390, height:844});
    await page.screenshot({path:path.join(shotDir,'reading-queue-mobile.png')}); }
  assert.deepEqual(problems, [], 'no page errors: ' + problems.join('; '));
  await context.close(); cleanup(profile);
  console.log('reading-queue browser: PASS (import, refused-write honesty, late-read fence, corrupt-blocked)');
}
main().then(() => process.exit(0), e => { console.error(e); process.exit(1); });
