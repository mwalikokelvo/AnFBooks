'use strict';
/* Synthetic Chromium journey for the sealed share queue: legacy plain-text
   queue is NOT auto-migrated, explicit Move seals + verifies + removes the
   plain copy, receipt confirm uses only the checked packet, lock blanks the
   panel and leaves no title/packet in localStorage, reopen restores the
   sealed queue, and a separate library/profile starts empty. Desktop+narrow.
   Synthetic packets only; no real books, notes or clipboard. */
const assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { serve, launchOrSkip, cleanup } = require('./browser-helpers.cjs');
let chromium;
try { ({ chromium } = require('playwright')); } catch { console.log('SKIP: Playwright is not installed.'); process.exit(0); }
const app = path.resolve(__dirname, '../../outputs/ThingsBook');
const origin = 'http://127.0.0.1:8765';
const shots = process.env.ANF_SHARE_SHOTS;

function packet(title, note) {
  const body = { v: 1, kind: 'book-share', title, author: 'Synthetic Author', percent: 25, note, made: '2026-12-24' };
  const payload = Buffer.from(JSON.stringify(body), 'utf8').toString('base64url');
  let h = 0x811c9dc5;
  for (let i = 0; i < payload.length; i++) { h ^= payload.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return 'ANFB1.' + payload + '.' + h.toString(16).padStart(8, '0');
}
const legacyPacket = packet('Synthetic Legacy Book', 'legacy note');
const receivedPacket = packet('Synthetic Received Book', 'received note');

async function journey(size) {
  const narrow = size === 'narrow';
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'tb-share-'));
  const context = await launchOrSkip(chromium, profile, {
    headless: true, viewport: narrow ? { width: 390, height: 844 } : { width: 1280, height: 900 },
    isMobile: narrow, hasTouch: narrow, serviceWorkers: 'block' });
  try {
    const page = context.pages()[0] || await context.newPage();
    const remote = [], errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.route('**/*', async route => {
      const url = new URL(route.request().url());
      if (url.origin !== origin) { remote.push(url.href); return route.abort(); }
      return route.continue();
    });
    await page.goto(origin);
    // Seed a pre-fix plain-text queue before any library exists.
    await page.evaluate(p => localStorage.setItem('anfbooks-offline-share-queue-v1',
      JSON.stringify([{ packet: p, label: 'Synthetic Legacy Book', state: 'waiting', day: '2026-12-24' }])), legacyPacket);
    await page.locator('#unlock-button').click();
    await page.locator('#app').waitFor({ state: 'visible' });
    await page.evaluate(() => { const b = document.querySelector('details.declutter-home'); if (b) b.open = true; });
    const panel = page.locator('#offline-share');
    console.log('share-browser step:', size, 'seeded');
    await panel.waitFor({ state: 'visible' });
    console.log('share-browser step:', size, 'panel');
    // Not auto-migrated, not attributed: prompt shows, plain copy intact, queue empty.
    await panel.getByRole('button', { name: 'Move into sealed queue' }).waitFor({ state: 'visible' });
    console.log('share-browser step:', size, 'prompt');
    assert.equal(await page.evaluate(() => localStorage.getItem('anfbooks-offline-share-queue-v1') !== null), true,
      'legacy plain copy intact before explicit choice');
    await panel.getByText('Queue on this device (0)').waitFor({ state: 'visible' });
    // Explicit move: sealed, verified, plain copy removed.
    await panel.getByRole('button', { name: 'Move into sealed queue' }).click();
    await panel.getByText('Queue on this device (1)').waitFor({ state: 'visible' });
    console.log('share-browser step:', size, 'moved');
    assert.equal(await page.evaluate(() => localStorage.getItem('anfbooks-offline-share-queue-v1')), null,
      'plain copy removed after verified sealed move');
    const dump = await page.evaluate(() => JSON.stringify({ ...localStorage }));
    assert.ok(!dump.includes('Synthetic Legacy') && !dump.includes(legacyPacket), 'no title/packet in localStorage');
    // Saved entry reopens for copying.
    await panel.getByRole('button', { name: 'Open packet' }).first().click();
    assert.equal(await panel.locator('.share-packet-out').inputValue(), legacyPacket, 'saved packet reopened');
    console.log('share-browser step:', size, 'opened');
    // Receipt: editing after Check invalidates; confirm logs only checked packet.
    const incoming = panel.locator('.share-packet-in');
    await incoming.fill(receivedPacket);
    await panel.getByRole('button', { name: 'Check packet' }).click();
    await panel.getByRole('button', { name: 'Confirm receipt' }).waitFor({ state: 'visible' });
    await incoming.fill('ANFB1.not-a-valid-packet');
    await panel.getByRole('button', { name: 'Confirm receipt' }).waitFor({ state: 'hidden' });
    await incoming.fill(receivedPacket);
    await panel.getByRole('button', { name: 'Check packet' }).click();
    await panel.getByRole('button', { name: 'Confirm receipt' }).click();
    await panel.getByText('Queue on this device (2)').waitFor({ state: 'visible' });
    console.log('share-browser step:', size, 'received');
    if (shots) { fs.mkdirSync(shots, { recursive: true });
      await panel.scrollIntoViewIfNeeded();
      await page.screenshot({ path: path.join(shots, size + '-sealed-queue.png') }); }
    // Lock: panel blanks, nothing readable in localStorage.
    // Sidebar lock control can sit outside the visible layout; invoke its real handler.
    await page.evaluate(sel => document.querySelector(sel).click(), narrow ? '#mobile-lock' : '#lock');
    await page.locator('#gate').waitFor({ state: 'visible' });
    console.log('share-browser step:', size, 'locked');
    assert.equal(await panel.isVisible(), false, 'panel blanked on lock');
    const lockedDump = await page.evaluate(() => JSON.stringify({ ...localStorage }));
    assert.ok(!lockedDump.includes('Synthetic') && !lockedDump.includes('ANFB1.'), 'locked: no packet data in localStorage');
    // Reopen same library: sealed queue restored.
    await page.locator('#unlock-button').click();
    await page.locator('#app').waitFor({ state: 'visible' });
    await panel.getByText('Queue on this device (2)').waitFor({ state: 'visible' });
    console.log('share-browser step:', size, 'reopened');
    assert.deepEqual([remote, errors], [[], []], 'no remote requests or page errors');
  } finally { await context.close(); cleanup(profile); }
}

async function separateLibrary() {
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'tb-share-sep-'));
  const context = await launchOrSkip(chromium, profile, {
    headless: true, viewport: { width: 1280, height: 900 }, serviceWorkers: 'block' });
  try {
    const page = context.pages()[0] || await context.newPage();
    await page.goto(origin);
    await page.locator('#unlock-button').click();
    await page.locator('#app').waitFor({ state: 'visible' });
    await page.evaluate(() => { const b = document.querySelector('details.declutter-home'); if (b) b.open = true; });
    const panel = page.locator('#offline-share');
    await panel.getByText('Queue on this device (0)').waitFor({ state: 'visible' });
    assert.equal(await panel.getByRole('button', { name: 'Move into sealed queue' }).count(), 0,
      'separate library: no legacy prompt, empty sealed queue');
  } finally { await context.close(); cleanup(profile); }
}

async function main() {
  const server = await serve(app);
  try {
    await journey('desktop');
    await journey('narrow');
    await separateLibrary();
    console.log('PASS sealed share queue: explicit verified migration, checked-only receipt, lock blank, reopen restore, separate library empty (desktop+narrow).');
  } finally { await server.stop(); }
}
main().catch(e => { console.error(e && e.stack || e); process.exit(1); });
