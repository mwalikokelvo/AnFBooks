// Production reader with a synthetic two-chapter EPUB and no external connections.
'use strict';
let chromium;
try { ({chromium} = require('playwright')); } catch { console.log('SKIP: Playwright is not installed.'); process.exit(0); }
const assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const {serve, launchOrSkip, cleanup} = require('./browser-helpers.cjs');
const profile = fs.mkdtempSync(path.join(os.tmpdir(),'tb-reentry-'));
const origin = 'http://127.0.0.1:8765', shots = process.env.ANF_REENTRY_SHOTS;
const draft = 'Synthetic answer must not be saved';

async function main() {
  const server = await serve(path.resolve(__dirname,'../../outputs/ThingsBook'));
  const context = await launchOrSkip(chromium,profile,{
    headless:true,viewport:{width:390,height:844},hasTouch:true,isMobile:true,
    ...(process.env.ANF_CHROMIUM ? {executablePath:process.env.ANF_CHROMIUM} : {})
  });
  try {
    const page = context.pages()[0], requests = [];
    page.setDefaultTimeout(8000);
    await page.route('**/*', route => {
      const url = route.request().url();
      requests.push(url);
      return url.startsWith(origin+'/') ? route.continue() : route.abort();
    });
    await page.goto(origin);
    await page.waitForFunction(()=>typeof ThingsReader !== 'undefined' && typeof ThingsArchiveLib !== 'undefined');
    assert.ok(!requests.some(x=>x.endsWith('reader-reentry.mjs')),'feature not loaded at startup');
    await page.evaluate(()=>{
      const enc = s=>new TextEncoder().encode(s);
      const chapter = (title,lines)=>enc('<html xmlns="http://www.w3.org/1999/xhtml"><head><title>'+title+'</title></head><body>'+lines.map(s=>'<p>'+s+'</p>').join('')+'</body></html>');
      const epub = new Blob([ThingsArchiveLib.zipSync({
        mimetype:enc('application/epub+zip'),
        'META-INF/container.xml':enc('<container xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="book.opf"/></rootfiles></container>'),
        'book.opf':enc('<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="id"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:identifier id="id">fixture</dc:identifier><dc:title>The Lantern</dc:title></metadata><manifest><item id="one" href="one.xhtml" media-type="application/xhtml+xml"/><item id="two" href="two.xhtml" media-type="application/xhtml+xml"/></manifest><spine><itemref idref="one"/><itemref idref="two"/></spine></package>'),
        'one.xhtml':chapter('The workshop',['The keeper checked the lamp.']),
        'two.xhtml':chapter('The return',['The gate was unlocked.','The keeper stopped here.',...Array(55).fill('The next line is a future spoiler, and it is not part of the re-entry card.')])
      })]);
      window.reentryProof = {epub,saves:[]};
      const now = Date.now(); Date.now = ()=>now;
      window.openReentryFixture = async ({id='lantern',age=14*86400000,theme='dark',location=1,scheme=2,onlyPrevious=false,blank=false,bookStatus='reading',layout='scroll',scroll=.01}={})=>{
        const dialog=document.getElementById('reader-dialog');
        if(!dialog.open)dialog.showModal();
        const older={location:0,paragraph:0,text:'The keeper checked the lamp.',created:1};
        const earlier={location:1,paragraph:0,text:'gate was unlocked',start:4,end:21,created:2};
        const highlights=blank?[]: [older,...(onlyPrevious?[]:[earlier]),
          {location:1,paragraph:0,text:'foreign unverified passage',created:3},
          {location:1,paragraph:1,text:'The keeper stopped here.',created:4},
          {location:1,paragraph:2,text:'The next line is a future spoiler, and it is not part of the re-entry card.',created:5}];
        await ThingsReader.open({id,format:'EPUB',status:bookStatus,title:'The Lantern',lastRead:now-age,
          progress:{location,paragraph:1,passageScheme:scheme,scroll,percent:45,layout,theme},highlights},
          epub,changes=>reentryProof.saves.push({id,changes}));
      };
    });
    const card=page.getByRole('dialog',{name:'Where you left off'});
    const open=options=>page.evaluate(options=>openReentryFixture(options),options);
    await open({age:14*86400000-1});
    assert.equal(await card.count(),0,'not before fourteen complete days');
    assert.ok(!requests.some(x=>x.endsWith('reader-reentry.mjs')),'recent EPUB does not request feature');
    const pos=()=>page.evaluate(()=> {
      const state=ThingsReader.context(), content=document.getElementById('reader-content');
      return [state.location,state.paragraph,content.scrollTop,content.scrollLeft];
    });
    await open({});
    await card.waitFor();
    // The saved position must already be restored when the modal is visible,
    // not still moving behind it. A smooth-scroll animation raced a quick tap
    // on the hosted Chromium runner.
    const atOpen=await pos(), target=await page.evaluate(()=>{const c=document.getElementById('reader-content');return .01*(c.scrollHeight-c.clientHeight);});
    assert.ok(Math.abs(atOpen[2]-target)<=1,'saved scroll restored before card opens: '+JSON.stringify({atOpen,target}));
    assert.match(await card.innerText(),/The return/);
    assert.match(await card.getByLabel('Earlier highlight').innerText(),/^gate was unlocked$/);
    assert.doesNotMatch(await card.innerText(),/spoiler|foreign|stopped here/);
    const resume=card.getByRole('button',{name:'Skip to saved place'});
    await card.getByLabel(/What do you remember/).fill(draft);
    assert.equal(await resume.evaluate(n=>{
      const r=n.getBoundingClientRect();
      return n.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
    }),true,'narrow one-tap control is unobscured');
    const before=await pos(); assert.deepEqual(before.slice(0,2),[1,1]);
    assert.ok(Math.abs(before[2]-atOpen[2])<=1,'no pending scroll animation while card is open');
    await resume.tap();
    await card.waitFor({state:'detached'});
    const after=await pos();
    assert.deepEqual(after.slice(0,2),before.slice(0,2),'one tap keeps the exact chapter and passage');
    assert.ok(after.slice(2).every((v,i)=>Math.abs(v-before[i+2])<=1),'offset stays within a rendered pixel');
    await open({layout:'paged',scroll:.2}); await card.waitFor();
    const pagedBefore=await pos(), pageTarget=await page.evaluate(()=>{const c=document.getElementById('reader-content'),s=getComputedStyle(c),span=Math.max(1,c.clientWidth-parseFloat(s.paddingLeft)-parseFloat(s.paddingRight)+40);return Math.min(c.scrollWidth-c.clientWidth,Math.round(.2*(c.scrollWidth-c.clientWidth)/span)*span);});
    assert.deepEqual(pagedBefore.slice(0,2),[1,1]);
    assert.ok(Math.abs(pagedBefore[3]-pageTarget)<=1,'paged restore preserves the existing rounded page offset');
    await resume.tap(); await card.waitFor({state:'detached'});
    const pagedAfter=await pos();
    assert.deepEqual(pagedAfter.slice(0,2),pagedBefore.slice(0,2));
    assert.ok(Math.abs(pagedAfter[3]-pagedBefore[3])<=1,'paged Skip retains exact offset');
    await open({onlyPrevious:true}); await card.waitFor();
    assert.equal(await card.getByLabel('Earlier highlight').innerText(),'The keeper checked the lamp.');
    await card.getByLabel(/What do you remember/).fill(draft);
    await open({id:'different-book',blank:true});
    await card.waitFor();
    assert.equal(await card.getByLabel(/What do you remember/).inputValue(),'');
    assert.equal(await card.getByLabel('Earlier highlight').count(),0,'book switch never leaks prior highlight');
    await page.keyboard.press('Escape'); await card.waitFor({state:'detached'});
    await open({location:9}); assert.equal(await card.count(),0,'clamped saved location not called exact');
    await open({scheme:1}); assert.equal(await card.count(),0,'legacy passage position not presented as exact');
    await open({bookStatus:'finished'}); assert.equal(await card.count(),0,'finished book excluded');
    if (shots) {
      fs.mkdirSync(shots,{recursive:true});
      for (const [mode,width,height] of [['desktop',1280,900],['narrow',390,844]]) {
        await page.setViewportSize({width,height});
        for (const theme of ['light','dark']) {
          await open({theme}); await card.waitFor();
          await page.screenshot({animations:'disabled',path:path.join(shots,mode+'-'+theme+'.png')});
        }
      }
    }
    await open({}); await card.waitFor();
    await card.getByLabel(/What do you remember/).fill(draft);
    await page.evaluate(()=>lock()); // existing shipped idle/manual lock path
    await card.waitFor({state:'detached'});
    assert.equal(await page.locator('#gate').isVisible(),true,'library returns to locked gate');
    assert.doesNotMatch(await page.evaluate(()=>JSON.stringify(reentryProof.saves)),new RegExp(draft));
    assert.ok(requests.every(x=>x.startsWith(origin+'/')&&!x.includes(encodeURIComponent(draft))));
    console.log('reader-reentry-browser: exact two-week threshold, verified prior highlight, one-tap exact place, keyboard, book switch, lock and no saved draft passed');
  } finally { await context.close(); await server.stop(); cleanup(profile); }
}
main().catch(e=>{console.error(e);process.exitCode=1;});
