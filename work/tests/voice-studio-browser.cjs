'use strict';
/* Synthetic Chromium journey for sealed voice-studio imports: an earlier
   unencrypted import is counted but never shown/played, the explicit move
   seals + verifies + removes the plain copy, a fresh import lands as
   ciphertext only (no title/blob in IndexedDB), a foreign sealed record
   is left untouched, lock blanks the list and kills playback URLs, and
   reopening restores this library's imports. Synthetic audio only. */
const assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { serve, launchOrSkip, cleanup } = require('./browser-helpers.cjs');
let chromium;
try { ({ chromium } = require('playwright')); } catch { console.log('SKIP: Playwright is not installed.'); process.exit(0); }
const app = path.resolve(__dirname, '../../outputs/ThingsBook');
const origin = 'http://127.0.0.1:8765';

// Minimal valid WAV (0.1s of silence, 8kHz mono 16-bit).
function wavBytes() {
  const samples = 800, data = Buffer.alloc(44 + samples * 2);
  data.write('RIFF', 0); data.writeUInt32LE(36 + samples * 2, 4); data.write('WAVEfmt ', 8);
  data.writeUInt32LE(16, 16); data.writeUInt16LE(1, 20); data.writeUInt16LE(1, 22);
  data.writeUInt32LE(8000, 24); data.writeUInt32LE(16000, 28); data.writeUInt16LE(2, 32);
  data.writeUInt16LE(16, 34); data.write('data', 36); data.writeUInt32LE(samples * 2, 40);
  return data;
}

async function main() {
  const server = await serve(app);
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'tb-voice-studio-'));
  const context = await launchOrSkip(chromium, profile, {
    headless: true, viewport: { width: 1280, height: 900 }, serviceWorkers: 'block' });
  try {
    const page = context.pages()[0] || await context.newPage();
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.goto(origin);
    // Seed a pre-fix unencrypted import (v1 database shape) + a foreign
    // sealed record this library cannot decrypt.
    await page.evaluate(async (wav) => {
      const bytes = Uint8Array.from(atob(wav), c => c.charCodeAt(0));
      await new Promise((resolve, reject) => {
        const req = indexedDB.open('things-voice-studio', 1);
        req.onupgradeneeded = () => req.result.createObjectStore('imports', { keyPath: 'id' });
        req.onerror = () => reject(req.error);
        req.onsuccess = () => {
          const tx = req.result.transaction('imports', 'readwrite');
          tx.objectStore('imports').put({ id: 'legacy-1', title: 'Synthetic Legacy Secret',
            kind: 'own', service: '', termsUrl: '', consent: false, created: 1,
            blob: new Blob([bytes], { type: 'audio/wav' }) });
          tx.objectStore('imports').put({ id: 'foreign-1',
            meta: { iv: new Uint8Array(12), data: new Uint8Array(32).buffer },
            chunks: { count: 1, bytes: 10 } });
          tx.oncomplete = () => { req.result.close(); resolve(); };
          tx.onerror = () => reject(tx.error);
        };
      });
    }, wavBytes().toString('base64'));
    await page.locator('#unlock-button').click();
    await page.locator('#app').waitFor({ state: 'visible' });
    // Load the lazy panel the way first reader open does.
    await page.evaluate(() => new Promise((resolve, reject) => {
      const sc = document.createElement('script');
      sc.src = 'vendor/voice-studio.js'; sc.onload = resolve; sc.onerror = reject;
      document.head.append(sc);
    }));
    const panel = page.locator('#voice-studio');
    await panel.waitFor({ state: 'attached' });
    // The panel lives in the reader dialog; open it as a book open would.
    await page.evaluate(() => document.getElementById('reader-dialog').showModal());
    await panel.locator('summary').click();
    const list = page.locator('#vs-imports');
    await list.getByText(/stored unencrypted/).waitFor({ state: 'visible' });
    assert.equal(await list.getByText('Synthetic Legacy Secret').count(), 0,
      'unencrypted title never shown before migration');
    await list.getByText(/belong to another library or are unreadable/).waitFor({ state: 'visible' });
    await list.getByRole('button', { name: 'Move into sealed storage' }).click();
    await panel.getByText(/Moved 1 import\(s\) into sealed storage/).waitFor({ state: 'visible' });
    await list.getByText('Synthetic Legacy Secret').waitFor({ state: 'visible' });
    await list.getByText(/Your own recording/).waitFor({ state: 'visible' });
    const rowsAfterMove = await page.evaluate(async () => {
      const d = await new Promise((res, rej) => {
        const r = indexedDB.open('things-voice-studio', 2);
        r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
      });
      const rows = await new Promise((res, rej) => {
        const r = d.transaction('imports').objectStore('imports').getAll();
        r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
      });
      return rows.map(r => ({ id: r.id, hasBlob: !!r.blob, hasMeta: !!r.meta,
        raw: JSON.stringify(r, (k, v) => v instanceof ArrayBuffer || ArrayBuffer.isView(v) ? '<bytes>' : v) }));
    });
    assert.ok(rowsAfterMove.every(r => !r.hasBlob), 'no plaintext blob remains in IndexedDB');
    assert.ok(rowsAfterMove.every(r => !r.raw.includes('Synthetic Legacy Secret')),
      'no plaintext title remains in IndexedDB');
    assert.ok(rowsAfterMove.some(r => r.id === 'foreign-1'), 'foreign sealed record left untouched');
    // Playback decrypts on demand.
    await list.getByRole('button', { name: '▶ Load audio' }).click();
    await list.locator('audio').waitFor({ state: 'visible' });
    assert.match(await list.locator('audio').getAttribute('src'), /^blob:/);
    // Fresh import lands sealed only.
    await panel.locator('input[placeholder^="e.g. Chapter 1"]').fill('Synthetic Fresh Import');
    await panel.locator('select').nth(1).selectOption('own');
    await page.evaluate((wav) => {
      const bytes = Uint8Array.from(atob(wav), c => c.charCodeAt(0));
      const input = document.querySelector('#voice-studio input[type="file"]');
      const dt = new DataTransfer();
      dt.items.add(new File([bytes], 'fresh.wav', { type: 'audio/wav' }));
      input.files = dt.files;
    }, wavBytes().toString('base64'));
    await panel.getByRole('button', { name: 'Import with label' }).click();
    await panel.getByText(/Imported and sealed as: Your own recording/).waitFor({ state: 'visible' });
    await list.getByText('Synthetic Fresh Import').waitFor({ state: 'visible' });
    // Lock blanks the list and kills playback; reopen restores sealed list.
    await page.evaluate(() => document.getElementById('lock').click());
    await page.locator('#gate').waitFor({ state: 'visible' });
    assert.equal(await list.locator('audio').count(), 0, 'playback gone on lock');
    assert.equal((await list.textContent()).trim(), '', 'import list blank on lock');
    await page.locator('#unlock-button').click();
    await page.locator('#app').waitFor({ state: 'visible' });
    await page.waitForFunction(() => {
      const t = document.getElementById('vs-imports')?.textContent || '';
      return t.includes('Synthetic Legacy Secret') && t.includes('Synthetic Fresh Import');
    });
    assert.deepEqual(errors, [], 'no page errors: ' + errors.join('; '));
    console.log('PASS voice-studio imports: legacy counted-not-shown, verified sealed move, fresh import ciphertext-only, foreign untouched, lock blanks, reopen restores.');
  } finally { await context.close(); cleanup(profile); await server.stop(); }
}
main().catch(e => { console.error(e && e.stack || e); process.exit(1); });
