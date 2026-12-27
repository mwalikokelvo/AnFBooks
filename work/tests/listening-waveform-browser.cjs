'use strict';
let chromium;try{({chromium}=require('playwright'));}catch{try{({chromium}=require('playwright-core'));}catch{console.log('SKIP: Playwright is not installed.');process.exit(0);}}
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),assert=require('node:assert/strict');
const {launchOrSkip,cleanup}=require('./browser-helpers.cjs');
const app=path.resolve(__dirname,'../../outputs/ThingsBook'),profile=fs.mkdtempSync(path.join(os.tmpdir(),'tb-wave-'));
const csp=fs.readFileSync(path.join(app,'index.html'),'utf8').match(/<meta http-equiv="Content-Security-Policy"[^>]+>/)[0];
const fixture=`
const el=(tag,cls='',text='')=>{const e=document.createElement(tag);e.className=cls;e.textContent=text;return e;};
const samples=8000, bytes=new ArrayBuffer(44+samples*2), v=new DataView(bytes);
const str=(at,s)=>{for(let i=0;i<s.length;i++)v.setUint8(at+i,s.charCodeAt(i));};
str(0,'RIFF');v.setUint32(4,bytes.byteLength-8,true);str(8,'WAVE');str(12,'fmt ');v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,1,true);v.setUint32(24,8000,true);v.setUint32(28,16000,true);v.setUint16(32,2,true);v.setUint16(34,16,true);str(36,'data');v.setUint32(40,samples*2,true);
for(let i=0;i<samples;i++)v.setInt16(44+i*2,Math.round(Math.sin(i*.2)*(i<4000?1000:26000)),true);
const blob=new Blob([bytes],{type:'audio/wav'}), player=new Audio(URL.createObjectURL(blob));window.seeked=null;
window.ThingsReader={audioState:()=>({src:player.src,blob,duration:1,currentTime:0}),canSeek:()=>true,chapterQueue:()=>[],seekFraction:f=>{window.seeked=f;return true;},isSpeaking:()=>true,active:()=>true};
window.addEventListener('securitypolicyviolation',e=>{window.violations=(window.violations||[]).concat(e.violatedDirective);});
`;
(async()=>{const ctx=await launchOrSkip(chromium,profile,{headless:true,viewport:{width:1280,height:800}});try{
const page=ctx.pages()[0]||await ctx.newPage(), requests=[];await page.route('**/*',route=>{const url=new URL(route.request().url());requests.push(url.pathname);if(url.pathname==='/')return route.fulfill({contentType:'text/html',body:'<!doctype html><html><head>'+csp+'</head><body><div class="narrator-bar"></div><script src="/fixture.js"></script><script src="/listening.js"></script><script src="/listening-ui.js"></script></body></html>'});if(url.pathname==='/fixture.js')return route.fulfill({contentType:'text/javascript',body:fixture});if(['/listening.js','/listening-ui.js'].includes(url.pathname))return route.fulfill({contentType:'text/javascript',body:fs.readFileSync(path.join(app,'vendor',url.pathname.slice(1)))});return route.abort();});
await page.goto('http://localhost:8765/');
await page.waitForFunction(()=>{const c=document.querySelector('#narrator-waveform'),x=c?.getContext('2d');if(!x)return false;const height=col=>{const a=x.getImageData(col,0,1,56).data;let n=0;for(let i=3;i<a.length;i+=4)if(a[i])n++;return n;};return height(410)>height(35)+15;});
const wave=page.locator('#narrator-waveform');for(const width of [1280,390]){await page.setViewportSize({width,height:800});const rect=await wave.boundingBox();await wave.click({position:{x:Math.floor(rect.width/2),y:20}});assert.ok(Math.abs(await page.evaluate(()=>window.seeked)-.5)<.02);if(process.env.THINGS_WAVE_SCREENSHOTS)await page.screenshot({path:path.join(process.env.THINGS_WAVE_SCREENSHOTS,'wave-'+width+'.png')});}
assert.deepEqual(await page.evaluate(()=>window.violations||[]),[]);assert.ok(requests.every(p=>['/','/fixture.js','/listening.js','/listening-ui.js','/favicon.ico'].includes(p)));console.log('PASS real Chromium shipped CSP: synthetic blob peaks decode, waveform seeks desktop/narrow, no CSP violation or network request');
}finally{await ctx.close();cleanup(profile);}})().catch(e=>{console.error(e);process.exitCode=1;});
