'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os');
let chromium; try{({chromium}=require('playwright'));}catch{try{({chromium}=require('playwright-core'));}catch{console.log('SKIP: Playwright is not installed.');process.exit(0);}}
const {serve,cleanup,launchOrSkip}=require('./browser-helpers.cjs');
const app=path.resolve(__dirname,'../../outputs/ThingsBook');
const out=process.env.PICKER_SHOTS;
const wait=(page,fn,arg)=>page.waitForFunction(fn,arg);
async function run(viewport,colorScheme){
  const profile=fs.mkdtempSync(path.join(os.tmpdir(),'tb-picker-'));
  const context=await launchOrSkip(chromium,profile,{headless:true,viewport,colorScheme,hasTouch:viewport.width===390,isMobile:viewport.width===390,...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{})});
  try{
    const p=context.pages()[0];let loads=0;const errors=[];p.on('pageerror',e=>errors.push(e.message));
    await context.route('**/*',route=>route.request().url().startsWith('http://127.0.0.1:8765/')?route.continue():route.abort());
    p.on('request',r=>{if(r.url().endsWith('local-book-picker.mjs'))loads++;});
    await p.goto('http://127.0.0.1:8765/');await wait(p,()=>typeof db!=='undefined'&&!!db);
    await p.evaluate(()=>unlock({preventDefault(){}}));await wait(p,()=>!!key);
    assert.equal(loads,0,'lazy module not requested on unlock');
    const press=locator=>viewport.width===390?locator.tap():locator.click();
    const open=async()=>{ await press(p.locator('#constraint-picker'));await p.locator('#local-book-picker').waitFor(); };
    const dialog=p.locator('#local-book-picker'), result=dialog.locator('li');
    await open();await press(dialog.getByRole('button',{name:'Find matches'}));assert.match(await dialog.innerText(),/library is empty/);
    if(out)await p.screenshot({path:path.join(out,`empty-${viewport.width}-${colorScheme}.png`)});
    await dialog.getByRole('button',{name:'Close'}).click();
    await p.setInputFiles('#book-files',['Quiet Harbor','Fast River','Romance Cove','Unknown','Abandoned','Finished','Substring'].map(name=>({name:name+'.txt',mimeType:'text/plain',buffer:Buffer.from(name+' synthetic page. No private content.')})));
    await p.evaluate(()=>upload({preventDefault(){}}));await wait(p,()=>books.length===7&&!busy);
    const ids=await p.evaluate(async()=>{
      const configs=[['Quiet Harbor',100,['Calm','Fast'],'reading',60],['Fast River',20,['Calm','Fast'],'unread',0],['Romance Cove',10,['Calm','Fast','Romance'],'unread',0],['Unknown',null,['Calm','Fast'],'unread',0],['Abandoned',10,['Calm','Fast','DNF'],'unread',0],['Finished',10,['Calm','Fast'],'finished',100],['Substring',10,['Calming','Fast'],'unread',0]];
      const ids={};for(const [name,pages,tags,status,percent] of configs){const b=books.find(b=>b.title.startsWith(name));ids[name]=b.id;await updateBook(b.id,{pages,tags,status,progress:{percent}});}return ids;
    });
    await open();
    await dialog.locator('[name=pages]').fill('40');await dialog.locator('[name=minutes]').fill('60');
    await dialog.locator('[name=include]').selectOption(['calm','fast']);await dialog.locator('[name=exclude]').selectOption(['romance']);
    await press(dialog.getByRole('button',{name:'Find matches'}));
    assert.equal(await result.count(),2);assert.match(await result.nth(0).innerText(),/Fast River.*20 pages.*30 min/s);assert.match(await result.nth(1).innerText(),/Quiet Harbor.*40 pages.*60 min/s);
    assert.match(await result.nth(0).innerText(),/Tags: calm, fast/);
    if(out)await p.screenshot({path:path.join(out,`matches-${viewport.width}-${colorScheme}.png`)});
    assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
    await dialog.locator('[name=minutes]').fill('1');await press(dialog.getByRole('button',{name:'Find matches'}));assert.match(await dialog.innerText(),/No exact match/);assert.equal(await result.count(),0);
    if(out)await p.screenshot({path:path.join(out,`no-match-${viewport.width}-${colorScheme}.png`)});
    await dialog.locator('[name=minutes]').fill('');await dialog.locator('[name=pages]').fill('');await press(dialog.getByRole('button',{name:'Find matches'}));
    assert.match(await dialog.innerText(),/remaining pages and time unknown/);
    // Stale result on in-place metadata mutation must not open anything.
    await p.evaluate(id=>{books.find(b=>b.id===id).pages=21;},ids['Fast River']);
    await result.nth(0).getByRole('button').click();await dialog.waitFor({state:'detached'});assert.equal(await p.locator('#reader-dialog').evaluate(d=>d.open),false);
    await open();await press(dialog.getByRole('button',{name:'Find matches'}));
    await p.evaluate(id=>{books=books.map(b=>b.id===id?{...b}:b);},ids['Romance Cove']); // same ID replaced
    const stale=dialog.getByRole('button',{name:/Open Romance Cove/});
    if(await stale.count()){await stale.click();await dialog.waitFor({state:'detached'});assert.equal(await p.locator('#reader-dialog').evaluate(d=>d.open),false);}
    else await dialog.getByRole('button',{name:'Close'}).click();
    await open();await press(dialog.getByRole('button',{name:'Find matches'}));
    await p.evaluate(()=>{$('app').inert=true;});await dialog.waitFor({state:'detached'});await p.evaluate(()=>{$('app').inert=false;});
    await open();await press(dialog.getByRole('button',{name:'Find matches'}));await p.evaluate(()=>lock());await dialog.waitFor({state:'detached'});assert.equal(await p.locator('body').textContent().then(t=>t.includes('Matching books')),false);
    await p.evaluate(()=>unlock({preventDefault(){}}));await wait(p,()=>!!key&&!busy);
    await open();await dialog.locator('[name=include]').selectOption(['calm','fast']);await dialog.locator('[name=exclude]').selectOption(['romance']);await press(dialog.getByRole('button',{name:'Find matches'}));
    await press(dialog.getByRole('button',{name:/Open Fast River/}));await wait(p,()=>document.getElementById('reader-dialog').open);assert.match(await p.locator('#reader-title').innerText(),/Fast River/);
    assert.deepEqual(errors,[]);console.log(`picker browser PASS ${viewport.width} ${colorScheme}`);
  }finally{await context.close();cleanup(profile);}
}
(async()=>{await serve(app);if(out)fs.mkdirSync(out,{recursive:true});for(const viewport of [{width:1280,height:900},{width:390,height:844}])for(const color of ['light','dark'])await run(viewport,color);})().then(()=>process.exit(0),e=>{console.error(e);process.exit(1);});
