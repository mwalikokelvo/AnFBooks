'use strict';
/* Rendered thumb-target proof: every visible tappable on the gate, home,
   every dialog, the reader with each dock category open, and tools.html
   measures at least 48px in both dimensions at phone and desktop sizes.
   Labelled exceptions only: caption labels (their control is the target,
   measured separately) and prose links inside a sentence or the book
   text. A checkbox/radio is credited with its wrapping label's hit area.
   Optional screenshots: ANF_THUMB_SHOTS=/tmp/thumb-proof */
let chromium;
try { ({chromium} = require('playwright')); } catch { console.log('SKIP: Playwright is not installed.'); process.exit(0); }
const assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const {serve, launchOrSkip, cleanup} = require('./browser-helpers.cjs');
const app = path.resolve(__dirname, '../../outputs/ThingsBook');
const origin = 'http://127.0.0.1:8765';
const shots = process.env.ANF_THUMB_SHOTS;

const MEASURE = `() => {
  const sel = 'button,a[href],input,select,textarea,[role="button"],[role="tab"],[role="switch"],summary,label';
  const out = [];
  for (const el of document.querySelectorAll(sel)) {
    const r = el.getBoundingClientRect(), cs = getComputedStyle(el);
    if (!r.width || !r.height || cs.visibility === 'hidden' || cs.display === 'none') continue;
    if (el.classList.contains('visually-hidden')) continue;
    let hitW = r.width, hitH = r.height;
    const lab = el.closest('label');
    if (lab && lab !== el) { const lr = lab.getBoundingClientRect(); hitW = Math.max(hitW, lr.width); hitH = Math.max(hitH, lr.height); }
    out.push({
      tag: el.tagName.toLowerCase(), id: el.id || '',
      cls: String(el.className || '').slice(0, 60),
      text: (el.innerText || el.getAttribute('aria-label') || '').trim().replace(/\\s+/g, ' ').slice(0, 40),
      hitW: Math.round(hitW * 10) / 10, hitH: Math.round(hitH * 10) / 10,
      prose: !!el.closest('p,li,td,th,#reader-content,.reading-article'),
      caption: el.tagName === 'LABEL' && !el.querySelector('input[type=checkbox],input[type=radio]')
    });
  }
  return out;
}`;

async function main() {
  const server = await serve(app);
  for (const vp of [{name: 'mobile', width: 390, height: 844}, {name: 'desktop', width: 1280, height: 800}]) {
    const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'tb-thumb-'));
    const context = await launchOrSkip(chromium, profile, {
      headless: true, viewport: {width: vp.width, height: vp.height},
      ...(process.env.CHROMIUM_PATH ? {executablePath: process.env.CHROMIUM_PATH} : {})
    });
    try {
      const page = context.pages()[0] || await context.newPage();
      const errors = [];
      page.on('pageerror', e => errors.push(String(e)));
      await page.goto(origin + '/index.html');
      await page.waitForTimeout(1200);
      const states = {};
      const measure = async name => { states[name] = await page.evaluate('(' + MEASURE + ')()'); };
      await measure('gate');
      const confirm = await page.$('#confirm-password');
      if (confirm && await confirm.isVisible().catch(() => false)) await confirm.fill('thumbtest123');
      await page.click('#unlock-button');
      await page.waitForTimeout(2200);
      await measure('home');
      if (shots) await page.screenshot({path: `${shots}-${vp.name}-home.png`});
      const dlgIds = await page.evaluate(() => [...document.querySelectorAll('dialog')].map(d => d.id).filter(Boolean));
      for (const id of dlgIds) {
        await page.evaluate(id => { const d = document.getElementById(id); if (d && !d.open) d.showModal(); }, id);
        await page.waitForTimeout(200);
        await measure('dialog:' + id);
        await page.evaluate(id => { const d = document.getElementById(id); if (d && d.open) d.close(); }, id);
      }
      await page.evaluate(async () => {
        const enc = t => new TextEncoder().encode(t);
        const bytes = ThingsArchiveLib.zipSync({
          mimetype: enc('application/epub+zip'),
          'META-INF/container.xml': enc('<container xmlns="urn:oasis:names:tc:opendocument:xmlns:container" version="1.0"><rootfiles><rootfile full-path="book.opf" media-type="application/oebps-package+xml"/></rootfiles></container>'),
          'book.opf': enc('<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="id"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:identifier id="id">fixture</dc:identifier><dc:title>The Keeper</dc:title></metadata><manifest><item id="one" href="one.xhtml" media-type="application/xhtml+xml"/></manifest><spine><itemref idref="one"/></spine></package>'),
          'one.xhtml': enc('<html xmlns="http://www.w3.org/1999/xhtml"><head><title>One</title></head><body><h1>One</h1>' + ('<p>The keeper lit the old lamp and walked the quiet path home. </p>').repeat(30) + '</body></html>')
        });
        const d = document.getElementById('reader-dialog');
        if (!d.open) d.showModal();
        await ThingsReader.open({id: 'epub', format: 'EPUB', title: 'The Keeper', progress: {layout: 'scroll'}}, new Blob([bytes]), () => {});
      });
      await page.waitForTimeout(1400);
      await measure('reader');
      await page.evaluate(() => document.querySelector('.reader-dock-toggle')?.click());
      await page.waitForTimeout(450);
      const cats = await page.evaluate(() => [...document.querySelectorAll('.reader-dock-categories button')].map(b => b.textContent.trim()));
      assert.ok(cats.length >= 4, 'reader dock categories present: ' + cats.join(','));
      for (let i = 0; i < cats.length; i++) {
        await page.evaluate(i => document.querySelectorAll('.reader-dock-categories button')[i]?.click(), i);
        await page.waitForTimeout(400);
        await measure('reader-cat:' + cats[i]);
      }
      if (shots) await page.screenshot({path: `${shots}-${vp.name}-reader-dock.png`});
      await page.goto('file://' + path.join(app, 'tools.html')); // tools packaging is a separate lane; measure the shipped file
      await page.waitForTimeout(700);
      await measure('tools');
      if (shots) await page.screenshot({path: `${shots}-${vp.name}-tools.png`});
      assert.deepEqual(errors, [], 'page errors: ' + errors.join(' | '));

      const seen = new Map();
      for (const [state, items] of Object.entries(states))
        for (const it of items) {
          const key = `${it.tag}.${it.cls}#${it.id}|${it.text}`;
          if (!seen.has(key)) seen.set(key, {...it, state});
        }
      const all = [...seen.values()];
      const targets = all.filter(i => !i.caption && !i.prose);
      const under48 = targets.filter(i => i.hitW < 48 || i.hitH < 48);
      const under44 = targets.filter(i => i.hitW < 44 || i.hitH < 44);
      console.log(`thumb-targets ${vp.name}: audited=${all.length} targets=${targets.length} ` +
        `caption-labels=${all.filter(i => i.caption).length} prose=${all.filter(i => i.prose && !i.caption).length} ` +
        `under48=${under48.length} under44=${under44.length}`);
      assert.deepEqual(under48.map(i => `${i.hitW}x${i.hitH} [${i.state}] ${i.tag}#${i.id}.${i.cls} "${i.text}"`), [],
        'every tappable must reach the 48px thumb floor');
    } finally {
      await context.close().catch(() => {});
      cleanup(profile);
    }
  }
  await server.stop();
  console.log('thumb-targets-browser: every rendered tappable is at least 48px at phone and desktop sizes');
}
main().catch(e => { console.error(e); process.exit(1); });
