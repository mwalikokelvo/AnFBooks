'use strict';
// Actual library UI, fake native responses, loopback only. ANF_RELEASE_CHECK_SHOTS saves screenshots.
const assert = require('node:assert/strict'), fs = require('node:fs');
const os = require('node:os'), path = require('node:path');
const { serve, launchOrSkip, cleanup } = require('./browser-helpers.cjs');
let chromium;
try { ({chromium}=require('playwright')); } catch { console.log('SKIP: Playwright is not installed.'); process.exit(0); }
const app = path.resolve(__dirname,'../../outputs/ThingsBook');
const origin = 'http://127.0.0.1:8765';
const shots = process.env.ANF_RELEASE_CHECK_SHOTS;
const label = 'Check for a newer release';
// Versions derive from the shipped package version so a release bump cannot stale this test:
// current never pops, minor+1 pops/snoozes, minor+2 pops again after Skip.
const current = require('../thingsbook-desktop/package.json').version;
const [maj,min] = current.split('.').map(Number);
const newer = `${maj}.${min+1}.0`, newest = `${maj}.${min+2}.0`;

async function test(mode, size, color) {
  const profile=fs.mkdtempSync(path.join(os.tmpdir(), 'tb-release-ui-'));
  const narrow=size==='narrow', android=mode==='android';
  const context = await launchOrSkip(chromium,profile, {
    headless:true, viewport:narrow ? {width:390,height:844} : {width:1280,height:900},
    isMobile:narrow, hasTouch:narrow, colorScheme:color, serviceWorkers:'block'
  });
  try {
    const page=context.pages()[0] || await context.newPage();
    const paths=[], remote=[], errors=[], popup=[], downloads=[];
    page.on('pageerror',error=>errors.push(error.message));
    page.on('popup',p=>popup.push(p.url()));
    page.on('download',d=>downloads.push(d.suggestedFilename()));
    if (android) await page.addInitScript(()=> {
      let syntheticKey;
      window.ThingsBookAndroid={
        protectAccess(value) { syntheticKey=value; return 'synthetic-in-memory-slot'; },
        revealAccess(slot) { return slot==='synthetic-in-memory-slot' ? syntheticKey : null; },
        updateDownload(action) { (window.updateFixture.downloads ??= []).push(action); }
      };
      // Mimic WebView's consumed navigation at the end of the real tap's dispatch.
      window.updateFixture={calls:0};
      window.addEventListener('click', event=>{
        const link=event.target.closest('.release-check a');
        if (!link || event.defaultPrevented) return;
        if (event.isTrusted && link.href===location.origin+'/update-metadata') window.updateFixture.calls++;
        event.preventDefault();
      });
    });
    else if (mode==='desktop') await page.addInitScript((currentVersion)=>{
      window.updateFixture={calls:0,settle:null};
      window.ThingsBookDesktop={version:currentVersion,platform:'linux',voices:async()=>[],customVoices:async()=>[],checkRelease(){
        window.updateFixture.calls++;
        return new Promise(resolve=>{window.updateFixture.settle=resolve;});
      },onReleaseNotice(handler){window.updateFixture.notice=handler;},
      download(kind,action){ (window.updateFixture.downloads ??= []).push(action);
        const total=12345678;
        return Promise.resolve(action==='pause' ? {state:'paused',received:6000000,total,percent:48}
          : action==='cancel' ? {state:'cancelled',received:0,total,percent:0}
          : action==='install' ? {state:'installer-opened',received:total,total,percent:100}
          : {state:'downloading',received:6000000,total,percent:48}); },
      onDownloadProgress(handler){window.updateFixture.progress=handler;}};
    }, current);
    await page.route('**/*',async route=>{
      const url=new URL(route.request().url());
      if (url.origin!==origin) { remote.push(url.href); return route.abort(); }
      paths.push(url.pathname+url.search);
      return route.continue();
    });
    await page.goto(origin);
    await page.locator('#unlock-button').click();
    await page.locator('#app').waitFor({state:'visible'});
    if (mode==='web') await page.waitForTimeout(3200); // Old code polled once at 3s; this must stay quiet.
    assert.deepEqual(remote,[]);
    const area=page.locator('.release-check'), status=area.locator('> p[role="status"]');
    if (mode==='web') {
      assert.equal(await area.count(),0,'ordinary browser has no release bridge or network check');
      assert.ok(!paths.includes('/update-metadata'));
      return;
    }
    const action=area.getByRole(android?'link':'button',{name:label});
    const count=()=>page.evaluate(()=>window.updateFixture.calls);
    const answer=value=>page.evaluate(({android,value})=>{
      if (android) window.ThingsUpdateAndroid(value);
      else window.updateFixture.settle(value);
    },{android,value});
    async function attempt(value, expected, first=false) {
      const before=await count();
      if (android) await action.tap();
      else await action.press('Enter');
      await page.waitForFunction(()=>document.querySelector('.release-check [role=status]').textContent==='Checking for an update…');
      for (let tries=0; await count()===before && tries<25; tries++) await page.waitForTimeout(20);
      assert.equal(await count(),before+1,'only the real activation reaches the bridge');
      if (first) {
        await page.keyboard.press('Enter');
        await action.evaluate(n=>n.click());
        assert.equal(await count(),before+1,'pending action ignores another key or programmatic click');
      }
      await answer(value);
      await page.waitForFunction(text=>document.querySelector('.release-check [role=status]').textContent.includes(text),expected);
    }
    // Launch notice: native pushes a version; only a newer, un-snoozed one pops.
    const fireNotice=value=>page.evaluate(({android,value})=>{
      if (android) window.ThingsUpdateAndroidAuto(value);
      else window.updateFixture.notice(value);
    },{android,value});
    const notice=page.locator('.release-notice');
    await fireNotice(current);
    assert.equal(await notice.count(),0,'current version never pops');
    await fireNotice(null);
    assert.equal(await notice.count(),0,'failed launch check stays silent');
    const pinned=v=>({version:v,size:12345678,notes:'Faster resume\nClearer shelves',
      name:(android?'AnF-Books-Android-':'AnF-Books-Linux-')+v+(android?'.apk':'.tar.gz')});
    const progress=state=>page.evaluate(({android,state})=>{
      const value={state,received:state==='done'?12345678:6000000,total:12345678,
        percent:state==='done'?100:48};
      if (android) window.ThingsUpdateProgress(JSON.stringify(value));
      else window.updateFixture.progress({kind:'update',...value});
    },{android,state});
    // Version-only info (no pinned asset): notice is honest, offers nothing.
    await fireNotice(newer);
    await notice.waitFor({state:'visible'});
    assert.ok((await notice.textContent()).includes(newer+' is available'));
    assert.ok((await notice.textContent()).includes('no in-app download for this device yet'),
      'unpinned update promises no download');
    assert.equal(await notice.getByRole('button',{name:'Download update in app'}).isVisible(),false,
      'unpinned update offers no download button');
    const unpinnedNow=notice.getByRole('button',{name:'Download now'});
    assert.equal(await unpinnedNow.isVisible(),true,'no-asset Download now stays visible');
    assert.equal(await unpinnedNow.isDisabled(),true,'no-asset Download now is honestly disabled');
    for (const name of ['Remind me later','Skip version']) {
      const b=notice.getByRole('button',{name});
      assert.equal(await b.evaluate(n=>{const r=n.getBoundingClientRect();
        return r.height>=44 && r.left>=0 && r.right<=innerWidth;}),true,name+' is a 44px in-viewport control');
    }
    if (shots) {
      fs.mkdirSync(shots,{recursive:true});
      await page.screenshot({path:path.join(shots,`${size}-${color}-notice.png`)});
    }
    const later=notice.getByRole('button',{name:'Remind me later'});
    if (android) await later.tap(); else await later.click();
    await notice.waitFor({state:'hidden'});
    await fireNotice(newer);
    assert.equal(await notice.isVisible(),false,'Remind me later snoozes that version');
    await fireNotice(pinned(newest));
    await notice.waitFor({state:'visible'});
    assert.ok((await notice.textContent()).includes('AnF Books '+newest));
    assert.ok((await notice.textContent()).includes('Downloads right here in the app'));
    assert.ok((await notice.textContent()).includes('do not uninstall first, or your on-device library is deleted'),
      'prompt carries the install-over-existing rule');
    assert.ok((await notice.textContent()).includes("What's new"),'brief notes are labelled');
    assert.ok((await notice.textContent()).includes('Faster resume'),'brief notes show');
    assert.equal(await notice.getByRole('link').count(),0,'prompt never links out to a browser or release page');
    // Declutter without deletion: duplicate idle start/note hide inside the
    // popup, the licence disclosure stays collapsed and labelled.
    await notice.locator('.inapp-download').waitFor({state:'attached'});
    assert.equal(await notice.getByRole('button',{name:'Download update in app'}).isVisible(),false,
      'duplicate idle start button hides inside the popup');
    const licence=notice.locator('.inapp-download details');
    assert.equal(await licence.locator('summary').isVisible(),true,'licence summary stays visible');
    assert.equal(await licence.evaluate(n=>n.open),false,'licence starts collapsed');
    assert.equal(await notice.getByRole('button',{name:'Download now'}).isVisible(),true,
      'pinned update offers Download now');
    assert.equal(await notice.getByRole('button',{name:'Download now'}).isDisabled(),false);
    if (shots) await page.screenshot({path:path.join(shots,`${size}-${color}-pinned.png`)});
    const skip=notice.getByRole('button',{name:'Skip version'});
    if (android) await skip.tap(); else await skip.click();
    await notice.waitFor({state:'hidden'});
    await fireNotice(newest);
    assert.equal(await notice.isVisible(),false,'Skip hides that version');
    // The shipped shelf brand link adds a same-document fragment; test the real click.
    await page.locator('a.brand').click();
    await page.waitForURL(origin + '/#');
    await action.scrollIntoViewIfNeeded();
    await action.evaluate(n=>n.click());
    assert.equal(await count(),0,'do not check before a real tap or key');
    assert.equal(await status.textContent(),'');
    await attempt(pinned(newest),newest+' is available',true);
    assert.equal(await notice.isVisible(),true,
      'manual check bypasses Skip and pops the popup again');
    const downloadNow=notice.getByRole('button',{name:'Download now'});
    if (android) await downloadNow.tap(); else await downloadNow.click();
    if (android) { await notice.locator('.inapp-download').waitFor({state:'attached'}); await progress('downloading'); }
    await notice.getByRole('button',{name:'Pause'}).waitFor({state:'visible'});
    assert.equal(await downloadNow.isVisible(),false,'Download now yields to the progress panel');
    assert.equal(await notice.locator('.inapp-download progress').isVisible(),true,'progress shows in the popup');
    assert.equal(await licence.locator('summary').isVisible(),true,'licence stays reachable while downloading');
    const pause=notice.getByRole('button',{name:'Pause'});
    if (android) await pause.tap(); else await pause.click();
    if (android) await progress('paused');
    await notice.getByRole('button',{name:'Resume'}).waitFor({state:'visible'});
    const resume=notice.getByRole('button',{name:'Resume'});
    if (android) await resume.tap(); else await resume.click();
    if (android) await progress('downloading');
    await notice.getByRole('button',{name:'Pause'}).waitFor({state:'visible'});
    await progress('done');
    const installName=android?'Install update (your system will ask you to confirm)':'Open downloaded update (manual install)';
    await notice.getByRole('button',{name:installName}).waitFor({state:'visible'});
    assert.equal(await downloadNow.isVisible(),false,'Download now stays yielded when install is ready');
    const laterAgain=notice.getByRole('button',{name:'Remind me later'});
    if (android) await laterAgain.tap(); else await laterAgain.click();
    await notice.waitFor({state:'hidden'});
    assert.equal(await area.getByRole('button',{name:installName}).isVisible(),true,
      'dismissing the popup leaves the panel reachable in the footer');
    // Manual recheck bypasses the snooze and preserves the done panel.
    await attempt(pinned(newest),newest+' is available');
    assert.equal(await notice.isVisible(),true,'manual check bypasses Remind me later');
    await notice.getByRole('button',{name:installName}).waitFor({state:'visible'});
    assert.equal(await downloadNow.isVisible(),false,'done state is not reset to idle on re-offer');
    const skipAgain=notice.getByRole('button',{name:'Skip version'});
    if (android) await skipAgain.tap(); else await skipAgain.click();
    await notice.waitFor({state:'hidden'});
    await attempt(current,"You're up to date");
    await attempt(null,'Could not check for an update');
    assert.ok(page.url()===origin+'/#','no reload, external navigation or handoff');
    assert.ok(!paths.includes('/update-metadata'),'local action was consumed rather than fetched');
    assert.deepEqual([remote,errors,popup,downloads],[[],[],[],[]]);
  } finally { await context.close(); cleanup(profile); }
}

async function main() {
  const server=await serve(app);
  try {
    await test('web','desktop','light');
    for (const color of ['light','dark']) {
      await test('desktop','desktop',color);
      await test('android','narrow',color);
    }
    console.log('PASS browser stays local; actual desktop key and narrow tap reach fake native platforms once, truthful local statuses, desktop/narrow light/dark preferences.');
  } finally { await server.stop(); }
}
main().catch(e=>{console.error(e);process.exitCode=1;});
