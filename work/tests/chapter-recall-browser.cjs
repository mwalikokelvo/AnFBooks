// Synthetic EPUB/PDF only (two text chapters and an image-only section). Optional screenshots: ANF_RECALL_SHOTS=/tmp/recall-proof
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
  const context = await launchOrSkip(chromium,profile,{headless:true,...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{}),viewport:{width:390,height:844},hasTouch:true,isMobile:true});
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
      const chapter = (title,body)=>enc('<html xmlns="http://www.w3.org/1999/xhtml"><head><title>'+title+'</title></head><body><h1>'+title+'</h1>'+body+'</body></html>');
      const bytes = ThingsArchiveLib.zipSync({
        mimetype:enc('application/epub+zip'),
        'META-INF/container.xml':enc('<container xmlns="urn:oasis:names:tc:opendocument:xmlns:container" version="1.0"><rootfiles><rootfile full-path="book.opf" media-type="application/oebps-package+xml"/></rootfiles></container>'),
        'book.opf':enc('<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="id"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:identifier id="id">fixture</dc:identifier><dc:title>The Keeper</dc:title></metadata><manifest><item id="one" href="one.xhtml" media-type="application/xhtml+xml"/><item id="two" href="two.xhtml" media-type="application/xhtml+xml"/><item id="pic" href="pic.xhtml" media-type="application/xhtml+xml"/><item id="dot" href="dot.png" media-type="image/png"/></manifest><spine><itemref idref="one"/><itemref idref="two"/><itemref idref="pic"/></spine></package>'),
        'one.xhtml':chapter('The lamp','<ul><li>The keeper lit the old lamp.</li></ul><p>The path was quiet.</p><p>Current private marker.</p><p>Future private marker.</p>'+('<p>Long synthetic later text. '+ 'A neutral line. '.repeat(60)+'</p>').repeat(6)),
        'two.xhtml':chapter('Morning','<pre>The keeper returned at sunrise.\nThe bell answered.</pre>'),
        'pic.xhtml':chapter('Illustration','<img src="dot.png" alt="A dot"/>'),
        'dot.png':Uint8Array.from(atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aItkAAAAASUVORK5CYII='),c=>c.charCodeAt(0))
      });
      window.fixture = {saved:[], epub:new Blob([bytes])};
      const dialog=document.getElementById('reader-dialog');
      if(!dialog.open)dialog.showModal();
      await ThingsReader.open({id:'epub',format:'EPUB',title:'The Keeper',progress:{layout:'scroll'}},fixture.epub,(...args)=>{fixture.saved.push(args);});
    });
    const dock=page.locator('#reader-dialog.has-reader-dock .reader-dock');
    await dock.waitFor();
    const notes=page.locator('#reader-tools-notes'), tools=dock.locator('.reader-dock-toggle');
    async function openNotes(){
      if (await tools.getAttribute('aria-expanded') !== 'true') await tools.tap();
      if (!(await notes.isVisible())) await dock.getByRole('button',{name:'Notes',exact:true}).tap();
      await notes.waitFor();
    }
    await openNotes();
    const panel=notes.locator('#reader-recall-exercise');
    const toggle=notes.getByRole('button',{name:'Recall this chapter',exact:true});
    await toggle.waitFor();
    assert.equal(await toggle.getAttribute('aria-expanded'),'false','Notes itself cannot auto-open the exercise');
    await toggle.scrollIntoViewIfNeeded();
    assert.equal(await toggle.evaluate(n=>{
      const b=n.getBoundingClientRect();
      const target=document.elementFromPoint((b.left+b.right)/2,(b.top+b.bottom)/2);
      return !!target && n.contains(target);
    }),true,'collapsed 390px control is not covered by the shipped dock');
    await toggle.tap();
    assert.equal(await toggle.getAttribute('aria-expanded'),'true','first real tap opens the exercise');
    await toggle.press('Enter');
    assert.equal(await toggle.getAttribute('aria-expanded'),'false','keyboard closes the exercise');
    await toggle.press('Space');
    assert.equal(await toggle.getAttribute('aria-expanded'),'true','keyboard opens the exercise');
    const area=panel.locator('textarea'), source=panel.locator('#reader-recall-source');
    await area.fill(draft);
    assert.equal(await source.textContent(),'','no source text in collapsed reveal');
    await panel.getByRole('button',{name:'Compare with a chapter excerpt'}).click();
    assert.match(await source.textContent(),/lit the old lamp/);
    assert.doesNotMatch(await source.textContent(),/sunrise/);
    const reviewBtn=panel.getByRole('button',{name:'Review earlier passages',exact:true});
    const review=panel.locator('#reader-earlier-review');
    await reviewBtn.waitFor();
    assert.equal(await review.textContent(),'','earlier source is absent before reveal');
    async function citedReview(){
      if(await review.isVisible()) await reviewBtn.click();
      await reviewBtn.scrollIntoViewIfNeeded();
      await page.waitForTimeout(150); // wait for the reader's scroll event to settle
      await page.evaluate(()=>ThingsReader.seek(3));
      await page.waitForFunction(()=>ThingsReader.context()?.paragraph===3);
      await reviewBtn.click();
      assert.match(await review.textContent(),/Chapter 1, passage 2:.*lit the old lamp/);
      assert.match(await review.textContent(),/Chapter 1, passage 3:.*path was quiet/);
      assert.doesNotMatch(await review.textContent(),/Current private marker|Future private marker|sunrise/);
      assert.match(await review.textContent(),/not a summary or proof/);
    }
    await page.evaluate(()=>{
      window.recapFrameCalls=0;
      const original=window.requestAnimationFrame;
      window.requestAnimationFrame=function(fn){
        if(new Error().stack.includes('reader-recall.mjs')) window.recapFrameCalls++;
        return original.call(this,fn);
      };
    });
    await citedReview();
    await page.waitForTimeout(300);
    assert.equal(await page.evaluate(()=>window.recapFrameCalls),0,'visible recap never schedules animation frame polling');
    assert.equal(await review.isVisible(),true,'idle reveal stays visible');
    await page.evaluate(()=>{const button=document.querySelector('.reader-dock-toggle');button.click();button.click();});
    await review.waitFor({state:'hidden'});
    assert.equal(await review.textContent(),'','same-task dock hide/show invalidates source');
    await citedReview();
    await page.evaluate(()=>{ThingsPrivacy.show();ThingsPrivacy.hide();});
    await review.waitFor({state:'hidden'});
    assert.equal(await review.textContent(),'','same-task privacy cover show/hide invalidates source');
    await citedReview();
    await page.evaluate(()=>ThingsReader.seek(1));
    await review.waitFor({state:'hidden'});
    assert.equal(await review.textContent(),'');
    await reviewBtn.click();
    assert.match(await review.textContent(),/No complete earlier passage/);
    await reviewBtn.click();
    await citedReview();
    await page.evaluate(()=>window.ThingsPrivacy.show());
    await review.waitFor({state:'hidden'});
    assert.equal(await review.textContent(),'','privacy cover clears source');
    await page.evaluate(()=>window.ThingsPrivacy.hide());
    await panel.waitFor();
    await citedReview();
    await reviewBtn.evaluate(n=>window.oldCitedControl=n);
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
          await citedReview();
          assert.equal(await reviewBtn.evaluate(n=>n.getBoundingClientRect().height>=44),true,'comfortable reveal control');
          await review.scrollIntoViewIfNeeded();
          await page.screenshot({path:path.join(shots,name+'-'+color+'.png')});
        }
      }
    }
    await page.locator('#reader-content').evaluate(n=>n.scrollTop=n.scrollHeight);
    await page.waitForFunction(()=>ThingsReader.context()?.paragraph>3);
    await review.waitFor({state:'hidden'});
    assert.equal(await review.textContent(),'','real content scrolling invalidates the reviewed cursor');
    await page.locator('#reader-content').evaluate(n=>n.scrollTop=0);
    await page.waitForFunction(()=>ThingsReader.context()?.paragraph<3);
    assert.equal(await review.textContent(),'','scrolling back does not auto-reveal');
    await page.locator('#reader-next').evaluate(n=>{if(n.disabled)throw Error('Next must stay available');n.click();});
    await page.waitForFunction(()=>ThingsReader.context()?.location === 1 && !ThingsReader.context().loading);
    await openNotes();
    await toggle.tap();
    assert.equal(await area.inputValue(),'','chapter change clears the draft');
    assert.equal(await source.textContent(),'','chapter change clears the excerpt');
    await page.evaluate(()=>window.oldCitedControl.click());
    assert.equal(await review.textContent(),'','detached prior chapter control cannot reveal');
    await panel.getByRole('button',{name:'Compare with a chapter excerpt'}).click();
    assert.match(await source.textContent(),/sunrise\.\nThe bell answered/,'verse lines remain; no answer required');
    await area.fill(draft);
    await page.evaluate(()=>ThingsReader.close());
    assert.equal(await panel.count(),0,'close removes the private draft and excerpt');
    await page.evaluate(()=>window.oldCitedControl.click());
    assert.equal(await review.count(),0,'old control cannot restore after close');
    assert.doesNotMatch(await page.evaluate(()=>JSON.stringify(fixture.saved)),/keeper fixed the lamp/);
    assert.ok(!requested.some(x=>decodeURIComponent(x).includes(draft)),'draft never travels');

    // Actual app lock lifecycle with a directly opened synthetic reader (not a real vault import).
    await page.evaluate(async ()=>{
      const dialog=document.getElementById('reader-dialog');if(!dialog.open)dialog.showModal();
      await ThingsReader.open({id:'before-lock',format:'EPUB',title:'Lock fixture',progress:{layout:'scroll'}},fixture.epub,()=>{});
    });
    await openNotes(); await toggle.waitFor(); await toggle.tap();
    await citedReview();
    await reviewBtn.evaluate(n=>window.oldLockedControl=n);
    await page.evaluate(()=>lock());
    await page.waitForFunction(()=>ThingsReader.context()===null);
    assert.equal(await review.count(),0,'actual lock removes previous reader source');
    await page.evaluate(()=>window.oldLockedControl.click());
    assert.equal(await review.count(),0,'locked detached button cannot restore source');
    await page.evaluate(async ()=>{
      const dialog=document.getElementById('reader-dialog');if(!dialog.open)dialog.showModal();
      await ThingsReader.open({id:'after-lock',format:'EPUB',title:'New owner fixture',progress:{layout:'scroll'}},fixture.epub,()=>{});
    });
    await openNotes(); await toggle.waitFor(); await toggle.tap();
    await page.evaluate(()=>window.oldLockedControl.click());
    assert.equal(await review.textContent(),'','old owner cannot reveal into new reader');

    await page.evaluate(()=>ThingsReader.open({id:'image',format:'EPUB',title:'Illustration',progress:{location:2,layout:'scroll'}},fixture.epub,()=>{}));
    assert.equal(await page.locator('#reader-content img').count(),1,'image-only section is readable as artwork');
    assert.equal(await toggle.count(),0,'image-only EPUB section has no recall');
    const pdf = [...syntheticPdf(1,0)];
    await page.evaluate(async bytes=>{
      await ThingsReader.open({id:'pdf',format:'PDF',title:'A test page',progress:{}},new Blob([new Uint8Array(bytes)]),()=>{});
    },pdf);
    assert.equal(await toggle.count(),0,'PDF pages do not mount chapter recall');
    assert.equal(await page.locator('#reader-content canvas').count(),1);
    assert.equal(await page.evaluate(()=>window.recapFrameCalls),0,'no recap frame polling after navigation or close');
    assert.deepEqual(errors,[],'no unhandled browser errors');
    console.log('PASS two-chapter EPUB recall, free navigation, draft reset and PDF exclusion');
  } finally { await context.close(); }
}
main().catch(e=>{console.error(e);process.exitCode=1;}).finally(()=>{cleanup(profile);setTimeout(()=>process.exit(),500).unref();});
