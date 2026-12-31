// Progressive disclosure in real Chromium: library/read/listen first;
// secondary panels and the sidebar tool list start collapsed inside
// labelled sections, nothing deleted, every control still reachable
// and working when its section opens. Skips without Playwright.
// With DECLUTTER_SHOTS=<dir> it also writes desktop+mobile screenshots
// of the home screen (used for the proof pack; off in the suite).
'use strict';
let chromium; try { ({chromium} = require('playwright')); } catch { try { ({chromium} = require('playwright-core')); } catch { console.log('SKIP: Playwright is not installed.'); process.exit(0); } }
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const assert = require('node:assert/strict');
const {serve, cleanup, launchOrSkip} = require('./browser-helpers.cjs');
const app = path.resolve(process.argv[2] || path.join(__dirname, '../../outputs/ThingsBook'));
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'tb-declutter-'));
const wait = (page, fn, arg, timeout = 20000) => page.waitForFunction(fn, arg, {timeout});
const shots = process.env.DECLUTTER_SHOTS || '';

async function openLibrary(page) {
  await page.goto('http://127.0.0.1:8765/');
  await wait(page, () => typeof db !== 'undefined' && !!db);
  await page.evaluate(() => { $('password').value = $('confirm-password').value = 'Declutter test password 1'; return unlock({preventDefault(){}}); });
  await page.waitForFunction(() => !!key);
  await page.setInputFiles('#book-files', [{name:'Emma.txt', mimeType:'text/plain', buffer:Buffer.from('Emma: a private chapter for the declutter test.')}]);
  await page.evaluate(() => upload({preventDefault(){}}));
  await wait(page, () => books.length === 1, null, 30000);
  await page.waitForTimeout(800);
}

async function main() {
  await serve(app);
  const context = await launchOrSkip(chromium, profile, {headless:true, viewport:{width:1280, height:900}});
  const page = context.pages()[0] || await context.newPage();
  const problems = []; page.on('pageerror', error => problems.push(error.message));
  await openLibrary(page);
  const report = [];

  if (shots) {
    fs.mkdirSync(shots, {recursive:true});
    await page.screenshot({path:path.join(shots, 'declutter-home-desktop.png')});
    await page.setViewportSize({width:390, height:844});
    await page.waitForTimeout(400);
    await page.screenshot({path:path.join(shots, 'declutter-home-mobile.png')});
    await page.setViewportSize({width:1280, height:900});
  }

  const state = await page.evaluate(() => {
    const visible = node => !!node && node.getClientRects().length > 0;
    const boxOf = id => document.getElementById(id)?.closest('details.declutter-home');
    return {
      shelfVisible: visible(document.getElementById('shelves')),
      searchVisible: visible(document.getElementById('search')),
      addVisible: visible(document.getElementById('add-book')),
      panels: ['syllabus-planner','link-audiobook','offline-share','orbit-shelves','library-triage'].map(id => ({
        id, exists: !!document.getElementById(id),
        label: boxOf(id)?.querySelector(':scope > summary')?.textContent || '',
        open: !!boxOf(id)?.open,
        panelVisible: visible(document.getElementById(id)),
      })),
      offlineLabel: document.getElementById('offline-ready-check')?.closest('details.declutter-home')?.querySelector(':scope > summary')?.textContent || '',
      toolsLabel: document.querySelector('.sidebar-bottom .declutter-tools > summary')?.textContent || '',
      toolsOpen: !!document.querySelector('.sidebar-bottom .declutter-tools')?.open,
      toolIds: [...document.querySelectorAll('.sidebar-bottom .declutter-tools button')].map(b => b.id),
      privacyVisible: visible(document.querySelector('.sidebar-bottom strong')),
    };
  });
  assert.ok(state.shelfVisible && state.searchVisible && state.addVisible, 'bookshelf, search and add stay in front');
  for (const panel of state.panels) {
    assert.ok(panel.exists, `${panel.id} still exists`);
    assert.ok(panel.label.length > 3, `${panel.id} has a label: ${panel.label}`);
    assert.equal(panel.open, false, `${panel.id} starts collapsed`);
    assert.equal(panel.panelVisible, false, `${panel.id} panel is not laid out full-length`);
  }
  assert.match(state.offlineLabel, /^More for your library/);
  assert.equal(state.toolsLabel, 'More tools, backup & settings');
  assert.equal(state.toolsOpen, false, 'sidebar tools start collapsed');
  assert.ok(state.privacyVisible, 'privacy note stays visible');
  for (const id of ['rescan-metadata','what-was-i-reading','survival-library','study-plan-nav','writing-course','free-shelf','account-sync-open','backup','book-wiki','restore','lock'])
    assert.ok(state.toolIds.includes(id), `${id} reachable inside the collapsed tools`);
  report.push('home panels + sidebar tools collapsed and labelled; shelf/search/add in front; all 11 tool buttons present');

  // Opening a section reveals the real panel; its controls still work.
  await page.evaluate(() => { document.querySelector('details.declutter-home').open = true; });
  assert.ok(await page.evaluate(() => document.getElementById('syllabus-planner').getClientRects().length > 0), 'study planner opens');
  await page.evaluate(() => { document.querySelector('.sidebar-bottom .declutter-tools').open = true; });
  await page.click('#free-shelf');
  await wait(page, () => document.getElementById('free-shelf-dialog').open);
  await page.evaluate(() => document.getElementById('free-shelf-dialog').close());
  report.push('opened sections reveal working panels (study planner, Free Shelf dialog)');

  // Add-books explanation collapsed, picker in front.
  await page.evaluate(() => document.getElementById('add-book').click());
  await wait(page, () => document.getElementById('upload-dialog').open);
  const uploadState = await page.evaluate(() => {
    const box = document.querySelector('#upload-dialog details.declutter');
    return {label: box?.querySelector(':scope > summary')?.textContent || '', open: !!box?.open,
      note: box?.textContent.includes('Files are encrypted') || false,
      pickerVisible: document.getElementById('book-files').getClientRects().length > 0};
  });
  assert.equal(uploadState.label, 'Formats & how import works');
  assert.equal(uploadState.open, false);
  assert.ok(uploadState.note, 'explanation kept, not deleted');
  assert.ok(uploadState.pickerVisible, 'file picker stays in front');
  await page.evaluate(() => document.getElementById('upload-dialog').close());
  report.push('add-books explanation collapsed and kept; picker in front');

  assert.deepEqual(problems, [], `no page errors: ${problems.join('; ')}`);
  console.log(`PASS declutter in Chromium:\n- ${report.join('\n- ')}`);
  await context.close();
}

main().then(() => { cleanup(profile); process.exit(0); }, error => { console.error(error); cleanup(profile); process.exit(1); });
