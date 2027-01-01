// Owner bugs #279/#280 core journey, desktop + mobile.
// #280: close the IndexedDB connection, lock, Open my library must still work.
// #279: home -> PDF & photos -> working buttons -> back to library, no dead end.
// Screenshots land in $PROOF_SHOTS when set (CI uploads them as proof-shots).
'use strict';
const assert = require('node:assert/strict'), fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const {serve, cleanup, launchOrSkip} = require('./browser-helpers.cjs');
let chromium; try { ({chromium} = require('playwright')); } catch { ({chromium} = require('playwright-core')); }
const origin = 'http://127.0.0.1:8765', app = path.resolve(__dirname, '../../outputs/ThingsBook');
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8Xw8AAwMCAO+ip1sAAAAASUVORK5CYII=', 'base64');

async function check(width) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tb-tools-'));
  const ctx = await launchOrSkip(chromium, dir, {headless:true, acceptDownloads:true,
    viewport:{width, height:844}, hasTouch:width === 390, isMobile:width === 390,
    ...(process.env.CHROMIUM_BIN ? {executablePath:process.env.CHROMIUM_BIN} : {})});
  try {
    await ctx.route('**/*', r => r.request().url().startsWith(origin + '/') ? r.continue() : r.abort());
    const p = ctx.pages()[0] || await ctx.newPage();
    const tap = loc => width === 390 ? loc.tap() : loc.click();
    const shot = async name => { if (process.env.PROOF_SHOTS) {
      fs.mkdirSync(process.env.PROOF_SHOTS, {recursive:true});
      await p.screenshot({path:path.join(process.env.PROOF_SHOTS, `${name}-${width}.png`)}); } };
    await p.goto(origin);
    await p.waitForFunction(() => typeof db !== 'undefined' && !!db && !!document.getElementById('unlock-button').textContent);
    await tap(p.locator('#unlock-button'));
    await p.locator('#app').waitFor({state:'visible'});
    // #280: the connection closes under the gate; Open my library reopens it.
    await p.evaluate(() => lock());
    await p.locator('#gate').waitFor({state:'visible'});
    await p.evaluate(() => { if (db) db.close(); });
    await tap(p.locator('#unlock-button'));
    await p.locator('#app').waitFor({state:'visible'});
    assert.equal(await p.locator('#gate-error').innerText(), '', 'no raw database error on the gate (#280)');
    // Direct reads after a close reopen too (not only unlock/writes), and
    // concurrent taps share one reopen; a stale handler cannot drop it.
    await p.evaluate(async () => {
      const stale = db; stale.close();
      const [rec, meta, chunk] = await Promise.all(
        [getRecord('missing-id'), allMetadata(), getChunk('missing-id', 0), liveDb(), openDb()]);
      if (rec !== undefined || chunk !== undefined || !Array.isArray(meta))
        throw new Error('direct reads after close returned wrong shapes');
      if (!db || db === stale) throw new Error('direct reads did not reopen the database');
      stale.onclose && stale.onclose();
      if (!db) throw new Error('stale onclose dropped the live connection');
      db.close();
      const sizes = await recordSizes();
      if (!Array.isArray(sizes) || !db) throw new Error('recordSizes did not reopen');
    });
    await shot('tools-home');
    // #279: PDF & photos opens the real tools page, buttons work, back home.
    await tap(p.locator('a[href="tools.html"]'));
    await p.waitForURL(/tools\.html$/);
    await p.locator('h1').waitFor({state:'visible'});
    assert.match(await p.locator('h1').innerText(), /PDF & photo tools/, 'tools page, not Webpage not available (#279)');
    const back = p.locator('.backbar a');
    assert.ok((await back.boundingBox()).height >= 48, 'back-to-library is a 48px target');
    await p.locator('#txt').fill('A short synthetic page for the tools journey.');
    const download = p.waitForEvent('download');
    await tap(p.locator('#txt-run'));
    assert.match((await download).suggestedFilename(), /anfbooks-text\.pdf/, 'text PDF downloads in-app');
    await p.waitForFunction(() => document.getElementById('pdf-out').textContent.startsWith('Done.'));
    await p.locator('#photo-files').setInputFiles({name:'synthetic.png', mimeType:'image/png', buffer:PNG});
    await tap(p.locator('#photo-import'));
    await p.waitForFunction(() => document.getElementById('photo-out').textContent.includes('1 photo(s)'));
    assert.equal(await p.locator('#grid figure').count(), 1, 'imported photo shows in the grid');
    await shot('tools-page');
    await tap(back);
    await p.waitForURL(/index\.html$|\/$/);
    await p.locator('#app').waitFor({state:'visible'});
    assert.ok(await p.locator('a[href="tools.html"]').isVisible(), 'back home, PDF & photos link present again (#279)');
    console.log(width, 'tools journey PASS');
  } finally { await ctx.close(); cleanup(dir); }
}
(async () => { const srv = await serve(app);
  try { for (const width of [1280, 390]) await check(width); }
  finally { await srv.stop(); } })().catch(e => { console.error(e); process.exitCode = 1; });
