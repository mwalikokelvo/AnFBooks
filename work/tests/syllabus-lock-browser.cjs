'use strict';
const assert=require('node:assert/strict'), path=require('node:path'), fs=require('node:fs');
let chromium; try { ({chromium}=require('playwright')); } catch { try { ({chromium}=require('playwright-core')); } catch { console.log('SKIP: Playwright missing'); process.exit(0); } }
const {launchOrSkip,cleanup}=require('./browser-helpers.cjs');
const os=require('node:os');
const app=path.resolve(__dirname,'../../outputs/ThingsBook');
const profile=fs.mkdtempSync(path.join(os.tmpdir(),'tb-syllabus-lock-'));
(async()=>{
 const context=await launchOrSkip(chromium,profile,{headless:true,...(process.env.CHROMIUM_BIN?{executablePath:process.env.CHROMIUM_BIN,args:["--no-sandbox"]}:{}),viewport:{width:1280,height:900}});
 try {
 for (const width of [1280,390]) {
 const page=await context.newPage(); await page.setViewportSize({width,height:844});
 await page.setContent('<main style="max-width:800px;margin:auto"><div id="syllabus-planner"></div></main>');
 await page.addStyleTag({path:path.join(app,'style.css')});
 await page.evaluate(()=>{
 const old={items:[{title:'Synthetic prior reading',due:'2030-01-12',sessions:[{date:'2030-01-11',label:'pp. 1–2'}]}]};
 window.calls=[]; window.next=old; window.mode='load';
 window.ThingsSyllabusStore={
 load:()=>window.mode==='load'?new Promise(resolve=>{window.release=()=>resolve(old)}):Promise.resolve(window.next),
 save:plan=>{window.calls.push(['save',plan.items[0].title]);return window.mode==='save'?new Promise(resolve=>{window.release=resolve}):Promise.resolve();},
 clear:()=>{window.calls.push(['clear']);return window.mode==='clear'?new Promise(resolve=>{window.release=resolve}):Promise.resolve();}
 };
 });
 await page.addScriptTag({path:path.join(app,'vendor/syllabus-planner.js')});
 const content=()=>page.locator('#syllabus-planner').textContent();
 const reset=()=>page.evaluate(()=>ThingsSyllabusPlanner.reset());
 const refresh=()=>page.evaluate(()=>ThingsSyllabusPlanner.refresh());
 const pending=()=>page.waitForFunction(()=>!!window.release);
 const release=()=>page.evaluate(async()=>{window.release();window.release=null;await new Promise(resolve=>setTimeout(resolve,0));});
 // Resolve a pending old load after reset.
 await page.evaluate(()=>{void ThingsSyllabusPlanner.refresh();});await pending();await reset();await release();assert.equal(await content(),'');
 // Preview approval is the only save. Queue another approve before reset.
 await page.evaluate(()=>{window.mode='save';window.next=null;});await refresh();
 await page.getByRole('textbox',{name:'Paste syllabus lines'}).fill('2030-01-12 — Synthetic private course, pp. 1-4');
 await page.getByRole('button',{name:'Preview plan — saves nothing'}).click();
 assert.equal(await page.evaluate(()=>calls.length),0);
 const approve=page.getByRole('button',{name:'Approve & save selected'});await approve.click();await pending();await approve.click();
 await reset();assert.equal(await content(),'');await release();
 assert.equal(await content(),'');assert.equal(await page.evaluate(()=>calls.length),1);
 // A delayed tick and queued clear cannot touch the next opened plan.
 await page.evaluate(()=>{window.mode='save';window.next={items:[{title:'Synthetic prior reading',due:'2030-01-12',sessions:[{date:'2030-01-11',label:'pp. 1–2'}]}]};});await refresh();
 await page.getByRole('checkbox',{name:'Mark done: Synthetic prior reading'}).check();await pending();
 await page.getByRole('button',{name:'Remove approved plan'}).click();
 await reset();
 await page.evaluate(()=>{window.mode='normal';window.next={items:[{title:'Synthetic replacement',due:'2030-02-12',sessions:[{date:'2030-02-11',label:'pp. 3–4'}]}]};});await refresh();await release();
 assert.match(await content(),/Synthetic replacement/);assert.doesNotMatch(await content(),/Synthetic prior reading/);
 assert.equal(await page.evaluate(()=>calls.length),2);
 // Clear resolution from old vault cannot remove fresh view.
 await page.evaluate(()=>{window.mode='clear'});await page.getByRole('button',{name:'Remove approved plan'}).click();await pending();await reset();
 await page.evaluate(()=>{window.mode='normal'});await refresh();await release();assert.match(await content(),/Synthetic replacement/);
 assert.equal(await page.evaluate(()=>calls.length),3);
 await page.getByRole('checkbox',{name:'Mark done: Synthetic replacement'}).check();await page.waitForFunction(()=>document.querySelector('.syllabus-saved input')?.checked===true);
 if(process.env.SYLLABUS_SHOTS) await page.screenshot({path:path.join(process.env.SYLLABUS_SHOTS,width+'-reopened.png')});
 await page.close();console.log('PASS',width,'load/approve/tick/clear across reset/reopen; no old callbacks; ordinary save');
 }
 } finally {await context.close();cleanup(profile);}
})().catch(e=>{console.error(e);process.exitCode=1;});
