// Synthetic EPUB/PDF only. Optional screenshots: ANF_RECALL_SHOTS=/tmp/recall-proof
'use strict';
let chromium;
try { ({chromium} = require('playwright')); } catch { console.log('SKIP: Playwright is not installed.'); process.exit(0); }
const assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const {serve, launchOrSkip, syntheticPdf, cleanup} = require('./browser-helpers.cjs');
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'tb-chapter-recall-'));
const app = path.resolve(__dirname, '../../outputs/ThingsBook');
const origin = 'http://127.0.0.1:8765';
const draft = 'What I remember: the keeper fixed the lamp.';
const shots = process.env.ANF_RECALL_SHOTS;

async function main() {
  await serve(app);
  const context = await launchOrSkip(chromium,profile,{headless:true});
  try {
    const page = context.pages()[0] || await context.newPage();
    const requested = [], errors = [];
    page.on('pageerror', e=>errors.push(String(e)));
    await page.route('**/*',route=>{
      const url = route.request().url();
      requested.push(url);
      return url.startsWith(origin+'/') ? route.continue() : route.abort();
    });
    await page.goto(origin);
    await page.waitForFunction(()=>typeof ThingsReader !== 'undefined' && typeof ThingsArchiveLib !== 'undefined');
    assert.ok(!requested.some(x=>x.endsWith('/vendor/reader-recall.mjs')),'no recall module on app startup');
    await page.evaluate(async ()=>{
      const enc = text=>new TextEncoder().encode(text);
      const chapter = (title,body)=>enc('<html xmlns="http://www.w3.org/1999/xhtml"><head><title>'+title+'</title></head><body><h1>'+title+'</h1><p>'+body+'</p></body></html>');
      const bytes = ThingsArchiveLib.zipSync({
        mimetype:enc('application/epub+zip'),
        'META-INF/container.xml':enc('<container xmlns="urn:oasis:names:tc:opendocument:xmlns:container" version="1.0"><rootfiles><rootfile full-path="book.opf" media-type="application/oebps-package+xml"/></rootfiles></container>'),
        'book.opf':enc('<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="id"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:identifier id="id">fixture</dc:identifier><dc:title>The Keeper</dc:title></metadata><manifest><item id="one" href="one.xhtml" media-type="application/xhtml+xml"/><item id="two" href="two.xhtml" media-type="application/xhtml+xml"/></manifest><spine><itemref idref="one"/><itemref idref="two"/></spine></package>'),
        'one.xhtml':chapter('The lamp','The keeper lit the old lamp.'),
        'two.xhtml':chapter('Morning','The keeper returned at sunrise.')
      });
      window.fixture = {saved:[], epub:new Blob([bytes])};
      const dialog=document.getElementById('reader-dialog');
      if(!dialog.open)dialog.showModal();
      await ThingsReader.open({id:'epub',format:'EPUB',title:'The Keeper',progress:{layout:'scroll'}},fixture.epub,(...args)=>{fixture.saved.push(args);});
    });
    const panel=page.locator('#reader-recall details'), summary=panel.locator('summary');
    await summary.waitFor();
    assert.equal(await panel.evaluate(n=>n.open),false);
    await summary.click();
    const area=panel.locator('textarea'), source=panel.locator('#reader-recall-source');
    await area.fill(draft);
    assert.equal(await source.textContent(),'','no source text in collapsed reveal');
    await panel.getByRole('button',{name:'Compare with a chapter excerpt'}).click();
    assert.match(await source.textContent(),/lit the old lamp/);
    assert.doesNotMatch(await source.textContent(),/sunrise/);
    if (shots) {
      fs.mkdirSync(shots,{recursive:true});
      for (const [name,width,height] of [['desktop',1280,900],['mobile',390,844]]) {
        await page.setViewportSize({width,height});
        for (const color of ['light','dark']) {
          await page.emulateMedia({colorScheme:color});
          await page.locator('#reader-theme').evaluate((n,color)=>{
            n.value=color;
            n.dispatchEvent(new Event('change',{bubbles:true}));
          },color);
          await panel.scrollIntoViewIfNeeded();
          await page.screenshot({path:path.join(shots,name+'-'+color+'.png')});
        }
      }
    }
    await page.locator('#reader-next').evaluate(n=>{if(n.disabled)throw Error('Next must stay available');n.click();});
    await page.waitForFunction(()=>ThingsReader.context()?.location === 1 && !ThingsReader.context().loading);
    await summary.waitFor();
    await summary.click();
    assert.equal(await area.inputValue(),'','chapter change clears the draft');
    assert.equal(await source.textContent(),'','chapter change clears the excerpt');
    await panel.getByRole('button',{name:'Compare with a chapter excerpt'}).click();
    assert.match(await source.textContent(),/sunrise/,'no written answer required');
    await area.fill(draft);
    await page.evaluate(()=>ThingsReader.close());
    assert.equal(await panel.count(),0,'close removes the private draft and excerpt');
    assert.doesNotMatch(await page.evaluate(()=>JSON.stringify(fixture.saved)),/keeper fixed the lamp/);
    assert.ok(!requested.some(x=>decodeURIComponent(x).includes(draft)),'draft never travels');

    const pdf = [...syntheticPdf(1,0)];
    await page.evaluate(async bytes=>{
      await ThingsReader.open({id:'pdf',format:'PDF',title:'A test page',progress:{}},new Blob([new Uint8Array(bytes)]),()=>{});
    },pdf);
    assert.equal(await panel.count(),0,'PDF pages do not mount chapter recall');
    assert.equal(await page.locator('#reader-content canvas').count(),1);
    assert.deepEqual(errors,[],'no unhandled browser errors');
    console.log('PASS two-chapter EPUB recall, free navigation, draft reset and PDF exclusion');
  } finally { await context.close(); }
}
main().catch(e=>{console.error(e);process.exitCode=1;}).finally(()=>{cleanup(profile);setTimeout(()=>process.exit(),500).unref();});
