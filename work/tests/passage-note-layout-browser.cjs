// The per-passage "Note" button in real Chromium, narrow and desktop: the button must sit in
// its own layout space and never overlap (clip) passage text — the wrap used to be height:0,
// so the button spilled over the first line of the following passage on a phone-width reader.
// Synthetic book only. Skips without Playwright.
'use strict';
let chromium; try { ({chromium} = require('playwright')); } catch { console.log('SKIP: Playwright is not installed.'); process.exit(0); }
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const assert = require('node:assert/strict');
const {serve, launchOrSkip} = require('./browser-helpers.cjs');
const app = path.resolve(process.argv[2] || path.join(__dirname, '../../outputs/ThingsBook'));
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'tb-passage-note-layout-'));
const BOOK = [
  'The lamp stayed lit through the longest night of the year, and nobody in the harbour house slept until the ferry sounded its horn twice.',
  'The keeper wrote the hour in the ledger in a careful hand, then underlined it, then wrote it again in the margin so the morning watch could not miss it.',
  'In spring the door was painted blue, the same blue as the boats, and the gulls approved of it loudly from the roof.',
].join('\n\n') + '\n';

async function until(page, check, arg, timeout = 20000) { const end = Date.now() + timeout; for (;;) { const value = await page.evaluate(check, arg); if (value) return value; if (Date.now() > end) throw new Error(`Timed out waiting for: ${check}`); await new Promise(r => setTimeout(r, 150)); } }

const measure = () => {
  const btn = document.querySelector('.passage-note-btn');
  const content = document.getElementById('reader-content');
  if (!btn || !content) return null;
  const b = btn.getBoundingClientRect(), c = content.getBoundingClientRect();
  const overlaps = [...document.querySelectorAll('#reader-content .reader-passage')].map((p, i) => {
    const r = p.getBoundingClientRect();
    const x = Math.min(b.right, r.right) - Math.max(b.left, r.left);
    const y = Math.min(b.bottom, r.bottom) - Math.max(b.top, r.top);
    return {i, x: Math.round(x), y: Math.round(y)};
  }).filter(o => o.x > 1 && o.y > 1);
  return {btn: {left: b.left, right: b.right, top: b.top, bottom: b.bottom, height: b.height},
    content: {left: c.left, right: c.right}, overlaps, label: btn.textContent};
};

async function main() {
  await serve(app);
  const context = await launchOrSkip(chromium, profile, {headless: true});
  const page = context.pages()[0] || await context.newPage();
  page.on('dialog', d => d.accept());
  const errors = []; page.on('pageerror', e => errors.push(`${e.name}: ${e.message}`));
  await page.setViewportSize({width: 390, height: 844});
  await page.goto('http://127.0.0.1:8765/');
  await page.waitForFunction(() => typeof db !== 'undefined' && !!db, null, {timeout: 20000});
  await page.evaluate(() => { $('password').value = $('confirm-password').value = 'Passage note layout test 1'; return unlock({preventDefault() {}}); });
  await page.waitForFunction(() => !!key);
  await page.setInputFiles('#book-files', {name: 'The Lantern Keeper.txt', mimeType: 'text/plain', buffer: Buffer.from(BOOK)});
  await page.evaluate(() => upload({preventDefault() {}}));
  const id = await until(page, () => books[0]?.id);
  await page.evaluate(id => updateBook(id, {highlights: [{id: 'h1', location: 0, paragraph: 0, text: 'The lamp stayed lit', note: 'Check the harbour date.', created: 1}]}), id);
  await page.evaluate(id => readBook(id), id);
  await until(page, () => document.querySelector('.passage-note-btn') && !ThingsReader.context()?.loading);

  for (const [name, size] of [['mobile 390px', {width: 390, height: 844}], ['desktop', {width: 1280, height: 900}]]) {
    await page.setViewportSize(size);
    await page.evaluate(() => document.querySelector('.passage-note-btn').scrollIntoView({block: 'center'}));
    await page.waitForTimeout(150);
    const m = await page.evaluate(measure);
    assert.ok(m && m.btn.height > 0, `${name}: Note button is rendered`);
    assert.equal(m.label, 'Note', `${name}: button label`);
    assert.deepEqual(m.overlaps, [], `${name}: Note button overlaps passage text ${JSON.stringify(m.overlaps)} (button ${JSON.stringify(m.btn)})`);
    assert.ok(m.btn.left >= m.content.left - 1 && m.btn.right <= m.content.right + 1,
      `${name}: Note button stays inside the reader (${JSON.stringify(m.btn)} vs content ${JSON.stringify(m.content)})`);
    if (process.env.ANF_PASSAGE_NOTE_SHOT) {
      await page.screenshot({path: process.env.ANF_PASSAGE_NOTE_SHOT.replace(/\.png$/, `-${name.split(' ')[0]}.png`)});
    }
  }

  // The note still opens from the button and stays inside the reader at phone width.
  await page.setViewportSize({width: 390, height: 844});
  await page.evaluate(() => document.querySelector('.passage-note-btn').click());
  const panel = await page.evaluate(() => {
    const p = document.querySelector('.passage-note-panel'), c = document.getElementById('reader-content');
    const r = p.getBoundingClientRect(), cr = c.getBoundingClientRect();
    return {hidden: p.hidden, text: p.textContent, left: r.left, right: r.right, contentLeft: cr.left, contentRight: cr.right};
  });
  assert.equal(panel.hidden, false, 'tap opens the note panel');
  assert.match(panel.text, /Check the harbour date\./);
  assert.ok(panel.left >= panel.contentLeft - 1 && panel.right <= panel.contentRight + 1,
    `note panel stays inside the reader at 390px (${JSON.stringify(panel)})`);

  // In the dark theme the open panel must stay readable (its background used to fall back to
  // white while the text inherited the dark theme's light colour).
  await page.evaluate(() => { document.getElementById('reader-dialog').dataset.theme = 'dark'; });
  const contrast = await page.evaluate(() => {
    const s = getComputedStyle(document.querySelector('.passage-note-panel'));
    const lum = rgb => rgb.match(/\d+/g).slice(0, 3).reduce((a, v) => a + Number(v), 0) / 3;
    return Math.abs(lum(s.color) - lum(s.backgroundColor));
  });
  assert.ok(contrast > 100, `note panel text contrasts with its background in dark theme (delta ${Math.round(contrast)})`);
  await page.evaluate(() => { document.getElementById('reader-dialog').dataset.theme = ''; });
  if (process.env.ANF_PASSAGE_NOTE_SHOT) {
    await page.screenshot({path: process.env.ANF_PASSAGE_NOTE_SHOT.replace(/\.png$/, '-mobile-open.png')});
    await page.evaluate(() => { document.getElementById('reader-dialog').dataset.theme = 'dark'; document.querySelector('.passage-note-btn').scrollIntoView({block: 'center'}); });
    await page.waitForTimeout(150);
    await page.screenshot({path: process.env.ANF_PASSAGE_NOTE_SHOT.replace(/\.png$/, '-mobile-dark.png')});
  }
  assert.deepEqual(errors, [], `page errors: ${JSON.stringify(errors)}`);
  await context.close();
  console.log('PASS passage Note button never overlaps passage text at 390px or desktop, stays inside the reader, and its panel opens inside the reader');
}
main().catch(e => { console.error(e); process.exitCode = 1; }).finally(() => { require('./browser-helpers.cjs').cleanup(profile); setTimeout(() => process.exit(), 500).unref(); });
