'use strict';
// Actual library lock lifecycle with disposable synthetic records and no outside requests.
const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
let chromium;try{({chromium}=require('playwright'));}catch{console.log('SKIP: Playwright not installed.');process.exit(0);}
const {serve,launchOrSkip,cleanup}=require('./browser-helpers.cjs');
const profile=fs.mkdtempSync(path.join(os.tmpdir(),'tb-triage-'));
(async()=>{
  const server=await serve(path.resolve(__dirname,'../../outputs/ThingsBook'));
  const context=await launchOrSkip(chromium,profile,{headless:true,viewport:{width:1280,height:900},...(process.env.ANF_CHROMIUM?{executablePath:process.env.ANF_CHROMIUM}:{})});
  try{
    const page=context.pages()[0];const requests=[];page.setDefaultTimeout(12000);
    await page.route('**/*',route=>{const url=route.request().url();requests.push(url);return url.startsWith('http://127.0.0.1:8765/')?route.continue():route.abort();});
    await page.goto('http://127.0.0.1:8765/');
    await page.waitForFunction(()=>typeof db!=='undefined'&&!!db);
    assert.ok(!requests.some(x=>x.includes('library-triage.js')));
    const unlockLibrary=()=>page.evaluate(()=>{ $('password').value=$('confirm-password').value='Synthetic triage test 1';return unlock({preventDefault(){}});});
    await unlockLibrary();
    await page.waitForFunction(()=>!!window.ThingsLibraryTriage);
    await page.evaluate(()=>{
      window.opens=[];
      showDetail=id=>opens.push(id);
      window.makeFixture=(title='Synthetic previous owner')=>{
        books=[{id:'same-id',title,status:'reading',lastRead:Date.now()-20*86400000,progress:{percent:0},highlights:[]}];
        window.ThingsLibraryTriage.refresh();
      };
      makeFixture();
    });
    const host=page.locator('#library-triage'),row=host.locator('.triage-item'),open=row.getByRole('button',{name:'Open book details'}),confirm=row.locator('.triage-confirm .primary'),cancel=row.getByRole('button',{name:'Cancel'});
    assert.match(await row.innerText(),/Reading stalled at 0%/);
    await open.click();await cancel.click();await confirm.evaluate(n=>n.click());assert.equal(await page.evaluate(()=>opens.length),0);
    await open.click();await confirm.click();await confirm.evaluate(n=>n.click());assert.equal(await page.evaluate(()=>opens.length),1);
    for(const [name,w,h] of [['desktop',1280,900],['narrow',390,844]]){
      await page.setViewportSize({width:w,height:h});await page.evaluate(()=>makeFixture());
      await open.click();await host.scrollIntoViewIfNeeded();
      if(process.env.TRIAGE_SHOTS)await page.screenshot({path:path.join(process.env.TRIAGE_SHOTS,name+'.png')});
      await cancel.click();
    }
    // Retained handlers cannot open while this panel, row or ancestor is hidden/inert.
    for (const target of ['host','row','confirm','inactive']) {
      await page.evaluate(()=>makeFixture());await open.click();
      await page.evaluate(target=>{
        const host=document.getElementById('library-triage'),row=host.querySelector('.triage-item'),yes=row.querySelector('.triage-confirm .primary');
        const el=target==='host'?host:target==='row'?row:target==='confirm'?yes:document.getElementById('app');
        if(target==='inactive')el.inert=true;else el.hidden=true;
        yes.click();
        if(target==='inactive')el.inert=false;else el.hidden=false;
        yes.click(); // the hidden attempt also disarmed the stale confirmation
      },target);
      assert.equal(await page.evaluate(()=>opens.length),1,'hidden/inactive confirmation refused: '+target);
    }
    await page.evaluate(()=>makeFixture());await open.click();
    await page.evaluate(()=>{window.oldConfirm=document.querySelector('#library-triage .triage-confirm .primary');window.ThingsLibraryTriage.refresh();oldConfirm.click();});
    assert.equal(await page.evaluate(()=>opens.length),1,'detached button inert after refresh');
    await open.click();await page.evaluate(()=>{books=[{...books[0],title:'Replacement with same id'}];});await confirm.click();
    assert.equal(await page.evaluate(()=>opens.length),1,'same id replacement not approved');
    await page.evaluate(()=>makeFixture());await open.click();
    await page.evaluate(()=>{
      window.oldConfirm=document.querySelector('#library-triage .triage-confirm .primary');
      const clear=window.ThingsPrerendered.clear.bind(window.ThingsPrerendered);
      window.ThingsPrerendered.clear=()=>new Promise(resolve=>window.releaseLock=()=>resolve(clear()));
      window.lockProof=lock();
    });
    await page.waitForFunction(()=>typeof releaseLock==='function');
    assert.equal(await host.innerText(),'');assert.equal(await page.evaluate(()=>!!key),true,'lock deliberately waiting while key still present');
    await page.evaluate(()=>{oldConfirm.click();window.ThingsLibraryTriage.refresh();});
    assert.equal(await host.innerText(),'');assert.equal(await page.evaluate(()=>opens.length),1);
    await page.evaluate(()=>{releaseLock();return lockProof;});
    await unlockLibrary();await page.evaluate(()=>{makeFixture('Synthetic new owner');oldConfirm.click();});
    assert.equal(await page.evaluate(()=>opens.length),1,'old owner cannot open same new id');
    assert.doesNotMatch(await host.innerText(),/previous owner/);
    await open.click();await confirm.click();assert.equal(await page.evaluate(()=>opens.length),2);
    assert.ok(requests.every(u=>u.startsWith('http://127.0.0.1:8765/')));
    console.log('PASS owner lock-start, delayed lock with live key, detached/cancel/replacement/one-time confirmation, same-ID new owner, desktop/narrow');
  }finally{await context.close();await server.stop();cleanup(profile);}
})().catch(e=>{console.error(e);process.exitCode=1;});
