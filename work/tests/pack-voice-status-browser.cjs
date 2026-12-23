// ThingsBook fixture only: local synthetic book, fake voice/audio, no provider.
'use strict';
let chromium;
try { ({chromium}=require('playwright')); } catch { console.log('SKIP: Playwright is not installed.'); process.exit(0); }
const assert=require('node:assert/strict'), fs=require('node:fs'), os=require('node:os'), path=require('node:path');
const {serve,launchOrSkip,cleanup}=require('./browser-helpers.cjs');
const origin='http://127.0.0.1:8765/', fixture=fs.mkdtempSync(path.join(os.tmpdir(),'tb-pack-status-'));
(async()=>{
 const server=await serve(path.resolve(__dirname,'../../outputs/ThingsBook'));
 let context;
 try{
  context=await launchOrSkip(chromium,fixture,{headless:true,viewport:{width:390,height:844},isMobile:true,hasTouch:true});
  const outbound=[];
  await context.route('**/*',route=>{
   const url=route.request().url();
   if(!url.startsWith(origin)||url.endsWith('/speech/generate')){outbound.push(url);return route.abort();}
   if(url.endsWith('/speech/status'))return route.fulfill({json:{ready:false}});
   return route.continue();
  });
  const page=context.pages()[0]||await context.newPage();
  await page.addInitScript(()=>{
   window.__voice=true;window.__speech=[];window.__samples=[];
   window.SpeechSynthesisUtterance=class {constructor(text){this.text=text;}};
   window.Audio=class {constructor(url){this.src=url;} play(){window.__samples.push(this.src);return Promise.resolve();} pause(){}};
   Object.defineProperty(window,'speechSynthesis',{value:{
    paused:false,addEventListener(type,listener){if(type==='voiceschanged')window.__fixtureVoicesChanged=listener;}, cancel(){this.paused=false;},
    getVoices(){return window.__voice?[{voiceURI:'fixture',name:'Fixture Offline Voice',lang:'en-US',localService:true}]:[];},
    speak(u){window.__speech.push(u.voice.name);setTimeout(()=>u.onstart?.(),0);},
    pause(){this.paused=true;},resume(){window.__speech.push('resumed');this.paused=false;},
   }});
  });
  await page.goto(origin);
  await page.waitForFunction(()=>typeof db!=='undefined'&&!!db);
  await page.evaluate(()=>{$('password').value=$('confirm-password').value='Synthetic narration status test';return unlock({preventDefault(){}});});
  await page.waitForFunction(()=>!!key);
  await page.setInputFiles('#book-files',{name:'Fixture.md',mimeType:'text/markdown',buffer:Buffer.from('# Fixture\n\nA lantern was lit at dawn. This book is synthetic.\n')});
  await page.evaluate(()=>upload({preventDefault(){}}));
  await page.waitForFunction(()=>books.length===1);
  const id=await page.evaluate(()=>books[0].id);
  const migrated=async()=>{
   await page.evaluate(id=>updateBook(id,b=>({progress:{...b.progress,voice:'custom:pack-burt-deep-smooth',voiceChosen:true}})),id);
   await page.evaluate(id=>readBook(id),id);
   await page.waitForFunction(()=>document.querySelector('#reader-message .reader-voice-notice')?.textContent.includes('saved pack voice'));
  };
  const status=page.locator('#reader-message');
  async function fullyVisible(){
   assert.equal(await status.evaluate(el=>{
    const range=new Range(), text=el.querySelector('.reader-voice-notice'); if(!text)return false;
    range.selectNodeContents(text);const box=el.getBoundingClientRect(),rects=[...range.getClientRects()];
    return getComputedStyle(el).whiteSpace==='normal'&&el.scrollWidth<=el.clientWidth&&el.scrollHeight<=el.clientHeight&&
     rects.length>1&&rects.every(r=>r.left>=box.left&&r.right<=box.right&&r.top>=box.top&&r.bottom<=box.bottom&&
      text.contains(document.elementFromPoint((r.left+r.right)/2,(r.top+r.bottom)/2)));
   }),true,'the complete notice, including its next step, fits the narrow reader');
  }
  async function voiceTools(){
   const toggle=page.locator('.reader-dock-toggle'), voice=page.getByRole('button',{name:'Voice',exact:true});
   if(await toggle.getAttribute('aria-expanded')!=='true')await toggle.tap();
   if(await voice.getAttribute('aria-pressed')!=='true')await voice.tap();
  }
  async function pick(id){await voiceTools();await page.locator('#narrator-voice').selectOption(id);}
  async function voicesChanged(available){
   await page.evaluate(on=>{window.__voice=on;window.__fixtureVoicesChanged(new Event('voiceschanged'));},available);
   await page.waitForFunction(id=>$('narrator-voice').value===id,available?'device:fixture':'unavailable');
  }
  const play=page.locator('#narrator-play'), pack='pack:burt-deep-smooth';
  await migrated();
  assert.equal(await page.locator('#narrator-voice').inputValue(),'device:fixture');
  assert.match(await status.textContent(),/Fixture Offline Voice is selected/);
  await fullyVisible();
  await pick(pack);
  const sample=page.locator('#narrator-sample');await sample.tap();
  assert.deepEqual(await page.evaluate(()=>window.__samples),['vendor/voice-pack/'+encodeURIComponent('Burt - deep, smooth and clear.mp3')]);
  await sample.tap();
  await play.tap();await page.waitForFunction(()=>/Narrate with…/.test(document.querySelector('#reader-message .reader-voice-notice')?.textContent));
  await fullyVisible();
  assert.deepEqual(await page.evaluate(()=>window.__speech),[]);
  await pick('device:fixture');
  await play.tap();await page.waitForFunction(()=>window.__speech.length===1);
  await play.tap();assert.match(await play.textContent(),/Resume/);
  await pick(pack);await play.tap();await fullyVisible();
  assert.deepEqual(await page.evaluate(()=>window.__speech),['Fixture Offline Voice']);
  assert.equal(await page.evaluate(()=>ThingsReader.isSpeaking()),false);
  await page.evaluate(async()=>{await closeReader();window.__voice=false;});
  await migrated();
  assert.equal(await page.locator('#narrator-voice').inputValue(),'unavailable');
  assert.match(await status.textContent(),/No offline narrator is available/);
  assert.doesNotMatch(await status.textContent(),/is selected/);
  await fullyVisible();
  await voicesChanged(true);
  assert.match(await status.textContent(),/Fixture Offline Voice is selected/);
  assert.doesNotMatch(await status.textContent(),/No offline narrator is available/);
  await fullyVisible();
  await voicesChanged(false);
  assert.match(await status.textContent(),/No offline narrator is available/);
  await play.tap();
  await page.waitForFunction(()=>/No offline narrator is available/.test(document.querySelector('#reader-message').textContent) &&
    !document.querySelector('.reader-voice-notice'));
  assert.equal(await status.evaluate(el=>getComputedStyle(el).whiteSpace),'nowrap','ordinary statuses keep their existing layout');
  assert.deepEqual(await page.evaluate(()=>window.__speech),['Fixture Offline Voice']);
  await voiceTools();await page.locator('#narrator-settings').tap();
  const help=await status.textContent();
  assert.match(help,/Choose an installed offline device voice/);
  await voicesChanged(true);
  assert.equal(await status.textContent(),help,'the voice list refresh cannot replace unrelated reader status');
  assert.deepEqual(outbound,[]);
  console.log('PASS: readable pack preview-only Read/Resume and truthful named/unavailable migration in narrow Chromium.');
 }finally{if(context)await context.close();cleanup(fixture);await server.stop();}
})().catch(error=>{console.error(error);process.exitCode=1;});
