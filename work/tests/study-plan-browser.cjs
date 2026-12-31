'use strict';
/* Synthetic Chromium journey for study-plan progress storage: an earlier
   plain-storage copy is shown but never auto-migrated or auto-deleted,
   the explicit move seals + verifies + removes the plain copy, ticks
   persist sealed across lock/reopen, and (with a fake bridge) corrupt
   copies are surfaced untouched, a failed save reverts its tick, and a
   locked library cannot read or edit progress. Synthetic data only. */
const assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { serve, launchOrSkip, cleanup } = require('./browser-helpers.cjs');
let chromium;
try { ({ chromium } = require('playwright')); } catch { console.log('SKIP: Playwright is not installed.'); process.exit(0); }
const app = path.resolve(__dirname, '../../outputs/ThingsBook');
const origin = 'http://127.0.0.1:8765';
const KEY = 'anfbooks.studyPlan.v1';

async function main() {
  const server = await serve(app);
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'tb-study-plan-'));
  const context = await launchOrSkip(chromium, profile, {
    headless: true, viewport: { width: 1280, height: 900 }, serviceWorkers: 'block' });
  try {
    const page = context.pages()[0] || await context.newPage();
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.goto(origin);
    // Seed pre-fix plain-storage progress before the library exists.
    await page.evaluate(k => localStorage.setItem(k,
      JSON.stringify({ start: '2026-12-27', extension15: false, done: { 1: true } })), KEY);
    await page.locator('#unlock-button').click();
    await page.locator('#app').waitFor({ state: 'visible' });
    await page.evaluate(() => { const b = document.querySelector('.declutter-tools'); if (b) b.open = true; });
    await page.locator('#study-plan-nav').click();
    const dlg = page.locator('#study-plan-dialog');
    await dlg.waitFor({ state: 'visible' });
    await dlg.getByText(/plain browser storage/).waitFor({ state: 'visible' });
    const day1 = dlg.locator('[data-sp-done="1"]'), day2 = dlg.locator('[data-sp-done="2"]');
    assert.equal(await day1.isChecked(), true, 'legacy tick shown');
    assert.equal(await day1.isDisabled(), true, 'no editing before the move: nothing can diverge');
    assert.notEqual(await page.evaluate(k => localStorage.getItem(k), KEY), null,
      'plain copy untouched until the user moves it');
    await dlg.getByRole('button', { name: 'Move progress into sealed storage' }).click();
    await dlg.getByText(/moved into sealed storage/).waitFor({ state: 'visible' });
    assert.equal(await page.evaluate(k => localStorage.getItem(k), KEY), null,
      'plain copy removed after verified sealed save');
    assert.equal(await day1.isChecked(), true, 'tick preserved by migration');
    assert.equal(await day1.isDisabled(), false, 'editable once sealed');
    await day2.check();
    await dlg.getByText(/Progress saved — sealed/).waitFor({ state: 'visible' });
    await page.locator('#sp-close').click();
    // Lock drops the dialog/state; reopening restores sealed progress only.
    await page.locator('#lock').click();
    await page.locator('#gate').waitFor({ state: 'visible' });
    assert.equal(await page.locator('#study-plan-dialog').count(), 0, 'dialog gone on lock');
    await page.locator('#unlock-button').click();
    await page.locator('#app').waitFor({ state: 'visible' });
    await page.locator('#study-plan-nav').click();
    await dlg.waitFor({ state: 'visible' });
    assert.equal(await day1.isChecked(), true, 'day 1 tick survived lock/reopen sealed');
    assert.equal(await day2.isChecked(), true, 'day 2 tick survived lock/reopen sealed');
    assert.equal(await dlg.getByText(/plain browser storage/).count(), 0, 'no plain copy remains');

    /* Fake-bridge scenarios on the same origin: failure honesty. */
    const scenario = (setup) => page.evaluate(async (src) => {
      StudyPlan.reset();
      localStorage.removeItem('anfbooks.studyPlan.v1');
      window.__saved = undefined;
      eval(src); // eslint-disable-line no-eval -- synthetic test setup
      await StudyPlan.open();
    }, setup);
    // Sealed copy unreadable + plain copy present: replace, preserving ticks.
    await scenario(`localStorage.setItem('anfbooks.studyPlan.v1', JSON.stringify({done:{5:true}}));
      window.ThingsStudyPlanStore = { owner: () => ({}),
        load: async () => { if (window.__saved === undefined) throw new Error('corrupt'); return window.__saved; },
        save: async v => { window.__saved = v; } };`);
    await dlg.getByText(/sealed study progress could not be read/).waitFor({ state: 'visible' });
    assert.equal(await dlg.locator('[data-sp-done="5"]').isChecked(), true, 'plain tick shown');
    assert.equal(await dlg.locator('[data-sp-done="5"]').isDisabled(), true, 'not editable while sealed copy unreadable');
    await dlg.getByRole('button', { name: /Replace the unreadable sealed progress/ }).click();
    await dlg.getByText(/moved into sealed storage/).waitFor({ state: 'visible' });
    assert.equal(await dlg.locator('[data-sp-done="5"]').isChecked(), true, 'tick preserved through replacement');
    assert.equal(await page.evaluate(k => localStorage.getItem(k), KEY), null, 'plain copy removed after verification');
    // Save failure: tick reverts and the failure is named, never swallowed.
    await scenario(`window.ThingsStudyPlanStore = { owner: () => ({}),
        load: async () => ({ extension15: false, done: {} }),
        save: async () => { throw new Error('quota'); } };`);
    await dlg.locator('[data-sp-done="1"]').click(); // click, not check: the tick must revert
    await dlg.getByText(/Could not save — your saved progress is unchanged/).waitFor({ state: 'visible' });
    assert.equal(await dlg.locator('[data-sp-done="1"]').isChecked(), false, 'failed tick reverted');
    // Corrupt plain copy, no sealed copy: surfaced, raw left untouched.
    await scenario(`localStorage.setItem('anfbooks.studyPlan.v1', '{broken');
      window.ThingsStudyPlanStore = { owner: () => ({}),
        load: async () => window.__saved ?? null,
        save: async v => { window.__saved = v; } };`);
    await dlg.getByText(/plain-storage progress is unreadable/).waitFor({ state: 'visible' });
    assert.equal(await page.evaluate(k => localStorage.getItem(k), KEY), '{broken', 'corrupt copy untouched');
    assert.equal(await dlg.locator('[data-sp-done="1"]').isDisabled(), true, 'no silent overwrite of corrupt progress');
    await dlg.getByRole('button', { name: 'Discard unreadable progress and start fresh' }).click();
    await page.waitForFunction(k => localStorage.getItem(k) === null, KEY);
    await dlg.locator('[data-sp-done="1"]:not([disabled])').waitFor({ state: 'visible' });
    // Locked: plan readable, progress neither read nor editable.
    await scenario(`window.ThingsStudyPlanStore = { owner: () => null,
        load: async () => { throw new Error('must not load while locked'); },
        save: async () => { throw new Error('must not save while locked'); } };`);
    await dlg.getByText(/Open your library to see and save study progress/).waitFor({ state: 'visible' });
    assert.equal(await dlg.locator('[data-sp-done="1"]').isDisabled(), true, 'locked progress not editable');
    assert.deepEqual(errors, [], 'no page errors: ' + errors.join('; '));
    console.log('PASS study-plan progress: verified migration, sealed lock/reopen, corrupt surfaced, save failure reverts, locked read-only.');
  } finally { await context.close(); cleanup(profile); await server.stop(); }
}
main().catch(e => { console.error(e && e.stack || e); process.exit(1); });
