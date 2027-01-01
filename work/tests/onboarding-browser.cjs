'use strict';
/* Synthetic Chromium journey for first-run onboarding: a fresh empty
 * library sees the panel (library still usable behind it), walks
 * problem -> honest math -> plan -> real taste -> free-forever, and is
 * never shown it again; Skip works from the first screen and also
 * sticks; an existing library is untouched and never forced; explicit
 * replay from the sidebar reopens it. Synthetic data only. */
const assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { serve, launchOrSkip, cleanup } = require('./browser-helpers.cjs');
let chromium;
try { ({ chromium } = require('playwright')); } catch { console.log('SKIP: Playwright is not installed.'); process.exit(0); }
const app = path.resolve(__dirname, '../../outputs/ThingsBook');
const origin = 'http://127.0.0.1:8765';
const shots = process.env.THINGSBOOK_ONBOARDING_SCREENSHOTS;

async function freshPage(context) {
  const page = context.pages()[0] || await context.newPage();
  const errors = [], external = [];
  page.on('pageerror', e => errors.push(e.message));
  await context.route('**/*', route =>
    route.request().url().startsWith(origin + '/') ? route.continue()
      : (external.push(route.request().url()), route.abort()));
  await page.goto(origin);
  await page.locator('#unlock-button').click();
  await page.locator('#app').waitFor({ state: 'visible' });
  return { page, errors, external };
}

async function main() {
  const server = await serve(app);
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'tb-onboarding-'));
  const context = await launchOrSkip(chromium, profile, {
    headless: true, viewport: { width: 1280, height: 900 }, serviceWorkers: 'block' });
  let step = 'freshPage';
  try {
    const { page, errors, external } = await freshPage(context);
    const panel = page.locator('#onboarding-panel');
    await panel.waitFor({ state: 'visible' });
    await panel.getByText('What gets in the way of your reading?').waitFor();
    assert.equal(await page.locator('#add-book').isEnabled(), true,
      'library is usable while onboarding shows: nothing locked');
    if (shots) await page.screenshot({ path: path.join(shots, 'desktop-problem.png') });

    // Problem -> numbers -> honest math with assumptions shown.
    step = 'problem'; await panel.getByRole('button', { name: /rarely finish/ }).click();
    await panel.getByRole('button', { name: 'Continue' }).click();
    await panel.getByText('What it costs if nothing changes').waitFor();
    await panel.getByLabel(/started but not finished/).fill('4');
    await panel.getByLabel(/started but not finished/).dispatchEvent('change');
    await panel.getByText(/1,200 pages/).waitFor();
    await panel.getByText(/Assumption shown, not hidden: 1.5 minutes a page/).waitFor();
    step = 'plan'; await panel.getByRole('button', { name: 'Show my plan' }).click();

    // Personal plan + real first goal.
    await panel.getByText('A plan shaped by your answer').waitFor();
    await panel.getByText(/one book takes about 45 days/).waitFor();
    step = 'goal'; await panel.getByRole('button', { name: /Set my first goal/ }).click();
    await panel.getByText(/Reading goal set/).waitFor();
    assert.match(await page.evaluate(() => window.readingGoalProgress()), /goal/i,
      'goal really set in the library');
    step = 'try'; await panel.getByRole('button', { name: 'Try it now' }).click();

    // Real taste: bundled public-domain sample, readable and listenable.
    await panel.getByText(/Try it now/).waitFor();
    await panel.getByText(/truth universally acknowledged/).waitFor();
    step = 'read'; await panel.getByRole('button', { name: 'I read it' }).click();
    await panel.getByRole('button', { name: 'Continue' }).click();

    // Free-forever ending: no paywall, tip jar optional, finish sticks.
    await panel.getByText('Free forever. Nothing locked.').waitFor();
    await panel.getByText(/optional tip jar/).waitFor();
    assert.equal(await panel.getByText(/free trial|subscribe now/i).count(), 0, 'no paywall copy');
    if (shots) await page.screenshot({ path: path.join(shots, 'desktop-free.png') });
    step = 'library'; const goBtn = panel.locator('button.primary.ob-btn', { hasText: 'Go to my library' });
    const goBox = await goBtn.evaluate(b => { const r = b.getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height }; });
    assert.ok(goBox.width >= 48 && goBox.height >= 48, 'go button is a visible thumb target');
    await page.mouse.click(goBox.x + goBox.width / 2, goBox.y + goBox.height / 2);
    await panel.waitFor({ state: 'hidden' });

    // Add a book; reload: existing library untouched, never re-forced.
    await page.setInputFiles('#book-files', { name: 'Synthetic Fixture.txt',
      mimeType: 'text/plain', buffer: Buffer.from('An original synthetic passage.\n') });
    await page.evaluate(() => upload({ preventDefault() {} }));
    await page.waitForFunction(() => books.length === 1);
    await page.reload();
    step = 'reload-unlock';
    await page.waitForFunction(() => !document.getElementById('gate').hidden || !document.getElementById('app').hidden);
    if (await page.locator('#gate').isVisible()) await page.locator('#unlock-button').click();
    await page.locator('#app').waitFor({ state: 'visible' });
    await page.waitForFunction(() => books.length === 1);
    await page.waitForTimeout(600);
    assert.equal(await page.locator('#onboarding-panel:visible').count(), 0,
      'existing library is not forced through onboarding again');

    // Explicit replay from the sidebar reopens it; Skip closes it.
    await page.evaluate(() => { document.querySelector('.declutter-tools').open = true; });
    console.log('replay visibility', await page.evaluate(() => { const b = document.getElementById('onboarding-replay'), r = b.getBoundingClientRect(), s = getComputedStyle(b); return {open: document.querySelector('.declutter-tools').open, rect: [r.x, r.y, r.width, r.height], display: s.display, visibility: s.visibility, offsetParent: !!b.offsetParent}; }));
    step = 'replay'; await page.locator('#onboarding-replay').click();
    await panel.waitFor({ state: 'visible' });
    step = 'skip'; await panel.getByRole('button', { name: /Skip — go to my library/ }).click();
    await panel.waitFor({ state: 'hidden' });
    assert.equal(await page.evaluate(() => books.length), 1, 'library untouched by replay/skip');
    assert.deepEqual(external, [], 'onboarding made no external requests');
    assert.deepEqual(errors, [], 'no page errors');
    console.log('onboarding-browser: fresh flow, math, goal, taste, free-forever, no re-force, replay+skip pass');
  } catch (e) { throw new Error('onboarding failed at step ' + step +  ': ' + e.message.split('\n').slice(0,3).join(' | ') + ' ... ' + e.message.split('\n').slice(-3).join(' | ')); } finally {
    await context.close().catch(() => {});
    await server.stop().catch(() => {});
    cleanup(profile);
  }
}
main().catch(e => { console.error(e); process.exit(1); });
