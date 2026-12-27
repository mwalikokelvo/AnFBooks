'use strict';
// Note & source integrity in real Chromium: open a book, open notes,
// check an uncited quote, limits banner visible before the result.
// Skips without Playwright. NOTE_INTEGRITY_SHOTS=<dir> saves
// desktop+mobile screenshots there.
let chromium; try { ({ chromium } = require('playwright')); } catch { try { ({ chromium } = require('playwright-core')); } catch { console.log('SKIP: Playwright is not installed.'); process.exit(0); } }
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const assert = require('node:assert/strict');
const { serve, cleanup, launchOrSkip } = require('./browser-helpers.cjs');
const app = path.resolve(process.argv[2] || path.join(__dirname, '../../outputs/ThingsBook'));
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'tb-integrity-'));
const BOOK = 'The lantern shone over the harbour every night of the winter. The ledger listed every boat that came home before dark.\n';
const wait = (page, fn, arg, timeout = 20000) => page.waitForFunction(fn, arg, { timeout });

async function main() {
  await serve(app);
  const context = await launchOrSkip(chromium, profile, { headless: true, viewport: { width: 1280, height: 900 },
    ...(process.env.CHROMIUM_BIN ? { executablePath: process.env.CHROMIUM_BIN } : {}) });
  const page = context.pages()[0] || await context.newPage();
  page.setDefaultTimeout(15000);
  const problems = []; page.on('pageerror', e => problems.push(e.message));
  const requests = [];
  await page.route('**/*', route => {
    const url = route.request().url(); requests.push(url);
    return url.startsWith('http://127.0.0.1:8765/') ? route.continue() : route.abort();
  });
  await page.goto('http://127.0.0.1:8765/');
  assert.ok(!requests.some(url => /reader-note-tools|note-integrity\.js/.test(url)), 'no note loader at startup');
  await wait(page, () => typeof db !== 'undefined' && !!db);
  await page.evaluate(() => { $('password').value = $('confirm-password').value = 'Note integrity test 1'; return unlock({ preventDefault() {} }); });
  await page.waitForFunction(() => !!key);
  await page.setInputFiles('#book-files', [
    { name: 'Harbour.txt', mimeType: 'text/plain', buffer: Buffer.from(BOOK) },
    { name: 'Garden.txt', mimeType: 'text/plain', buffer: Buffer.from('A separate synthetic garden story. A tree marked the path.\n') }
  ]);
  await page.evaluate(() => upload({ preventDefault() {} }));
  await wait(page, () => books.length === 2, null, 30000);
  const id = await page.evaluate(() => books.find(b => /Harbour/i.test(b.title)).id);
  await page.evaluate(id => readBook(id), id);
  // Lazy-loaded on first reader open; waitForSelector avoids eval polling under the app CSP.
  await page.waitForSelector('#note-integrity', { state: 'attached', timeout: 20000 });
  // The reader dock hides notes behind Tools → Notes; walk that path.
  const toolsButton = page.locator('.reader-dock-toggle');
  async function openNotes() {
    if (await toolsButton.getAttribute('aria-expanded') !== 'true') await toolsButton.click();
    if (!(await page.locator('#note-integrity').isVisible())) await page.locator('.reader-dock-categories').getByRole('button',{name:'Notes'}).click();
  }
  await openNotes();

  const banner = await page.locator('#note-integrity .integrity-limits').innerText();
  assert.match(banner, /Not proof of anything/);
  await page.locator('#note-integrity').scrollIntoViewIfNeeded();
  await page.locator('#note-integrity textarea').first().fill(
    '“The harbour lantern shone over the water every single night of the long winter” — copied into my note.');
  await page.getByRole('button', { name: /Check note/ }).click();
  const out = await page.locator('#note-integrity .integrity-output').innerText();
  assert.match(out, /uncited-quote/);
  assert.match(out, /missing-source/);
  assert.doesNotMatch(out, /AI-generated|human-written/i);

  const panel = page.locator('#note-integrity');
  const note = panel.getByRole('textbox',{name:'Note or quote you plan to use'});
  const source = panel.getByRole('textbox',{name:'Source title and author'});
  const copy = panel.getByRole('button',{name:'Copy receipt'});
  const check = panel.getByRole('button',{name:/Check note/});
  const saved = panel.getByRole('button',{name:/Use this book/});
  await page.evaluate(() => {
    const session=ThingsReader.context();
    session.highlights.push({id:'synthetic-highlight',location:0,paragraph:0,text:'Synthetic saved passage from the harbour.',note:'Synthetic annotation.'});
    window.copyCount=0;
    Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:()=>{window.copyCount++;return new Promise(resolve=>window.finishCopy=resolve);}}});
  });
  await copy.click();
  assert.equal(await page.evaluate(()=>copyCount),1,'only a current explicit copy reaches the mock');
  await note.fill('Edited synthetic draft');
  assert.equal(await panel.locator('.integrity-output').innerText(),'');
  await page.evaluate(()=>finishCopy());
  assert.doesNotMatch(await panel.getByRole('status').innerText(),/Receipt copied/);
  await copy.click();assert.equal(await page.evaluate(()=>copyCount),1,'edited draft cannot copy stale receipt');
  await check.click();await saved.click();
  assert.match(await note.inputValue(),/Synthetic saved passage/);
  const actualSource=await page.evaluate(()=>[ThingsReader.context().title,ThingsReader.context().author === 'Unknown author' ? '' : ThingsReader.context().author].filter(Boolean).join(' — '));
  assert.equal(await source.inputValue(),actualSource,'actual context source, not missing session.book');
  assert.equal(await panel.locator('.integrity-output').innerText(),'');
  await copy.click();assert.equal(await page.evaluate(()=>copyCount),1,'Use Saved invalidates previous receipt');
  await note.fill('“The synthetic harbour lantern shone over the water every single night of winter” (Keeper, 2024).');
  await panel.getByRole('textbox',{name:'References, one per line'}).fill('doi:10.1234/valid doi:bad\narXiv:hep-th/9901001\narXiv:2401.01234');
  await check.click();
  const receipt=await panel.locator('.integrity-output').innerText();
  assert.match(receipt,/missing-page/);
  assert.match(receipt,/reference-format/);
  assert.match(receipt,/reference-unsupported/);
  assert.match(receipt,/not an invalid-ID finding/);
  assert.match(receipt,/1 reference\(s\) parse by shape/);
  const shots = process.env.NOTE_INTEGRITY_SHOTS;
  if (shots) {
    fs.mkdirSync(shots, { recursive: true });
    for (const [name,width,height] of [['desktop',1280,900],['mobile',390,844]]) {
      await page.setViewportSize({width,height});
      for (const theme of ['light','dark']) {
        await page.locator('#reader-theme').evaluate((n,theme)=>{
          n.value=theme; n.dispatchEvent(new Event('change',{bubbles:true}));
        },theme);
        await panel.locator('.integrity-limits').evaluate(n=>n.scrollIntoView({block:'start',behavior:'instant'}));
        await page.screenshot({path:path.join(shots,name+'-'+theme+'-limits.png'),animations:'disabled'});
        await panel.locator('.integrity-output').evaluate(n=>n.scrollIntoView({block:'start',behavior:'instant'}));
        await page.screenshot({path:path.join(shots,name+'-'+theme+'-result.png'),animations:'disabled'});
      }
    }
  }
  // Actual reader close waits on a save; stale dispatches may not
  // load/check/copy any prior-book text even before that save finishes.
  await page.evaluate(()=>{
    const s=ThingsReader.context(), original=s.save;
    s.save=changes=>new Promise(resolve=>window.releaseReaderSave=()=>resolve(original(changes)));
    window.closeProof=closeReader();
  });
  await page.waitForFunction(()=>typeof releaseReaderSave==='function');
  assert.equal(await note.inputValue(),'');assert.equal(await panel.locator('.integrity-output').innerText(),'');
  await page.evaluate(()=>document.querySelectorAll('#note-integrity button').forEach(b=>b.click()));
  assert.equal(await page.evaluate(()=>copyCount),1,'disposing reader rejects all actions');
  await page.evaluate(()=>{releaseReaderSave();return closeProof;});
  const second=await page.evaluate(()=>books.find(b=>/Garden/i.test(b.title)).id);
  await page.evaluate(id=>readBook(id),second);
  await openNotes();
  assert.equal(await note.inputValue(),'');
  await saved.click();assert.doesNotMatch(await note.inputValue(),/harbour|Synthetic annotation/i);
  await note.fill('Research shows 80% of synthetic flowers remember sunlight.');await check.click();
  await page.evaluate(()=>{
    const s=ThingsReader.context(), original=s.save;
    s.save=changes=>new Promise(resolve=>window.releaseLockSave=()=>resolve(original(changes)));
    window.lockProof=lock();
  });
  await page.waitForFunction(()=>typeof releaseLockSave==='function');
  assert.equal(await note.inputValue(),'');assert.equal(await panel.locator('.integrity-output').innerText(),'');
  await page.evaluate(()=>document.querySelectorAll('#note-integrity button').forEach(b=>b.click()));
  assert.equal(await page.evaluate(()=>copyCount),1,'lock in progress rejects all actions');
  await page.evaluate(()=>{releaseLockSave();return lockProof;});
  assert.equal(await page.locator('#gate').isVisible(),true);
  assert.ok(requests.every(url=>url.startsWith('http://127.0.0.1:8765/')), 'no outbound note requests');
  assert.deepEqual(problems, [], 'no page errors: ' + problems.join('; '));
  await context.close();
  console.log('note-integrity-browser ok');
}
main().then(() => { cleanup(profile); process.exit(0); }, e => { console.error(e); cleanup(profile); process.exit(1); });
