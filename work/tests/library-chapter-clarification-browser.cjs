// Two synthetic EPUBs in real Chromium. No microphone or speech API is used.
'use strict';
let chromium;
try { ({chromium}=require('playwright')); } catch { console.log('SKIP: Playwright is not installed.'); process.exit(0); }
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'../..'),out=process.env.ANF_CHAPTER_CLARIFICATION_SHOTS;
const os=require('node:os');
const {serve,launchOrSkip,cleanup}=require('./browser-helpers.cjs');
const origin='http://127.0.0.1:8765';
if(out)fs.mkdirSync(out,{recursive:true});
const shot=(page,name)=>out?page.screenshot({path:path.join(out,name+'.png'),animations:'disabled',scale:'css'}):Promise.resolve();
const waitLocation=(page,index,title)=>page.waitForFunction(([n,title])=>{
 const s=ThingsReader.context();return s?.location===n&&!s.loading&&s.title===title;
},[index,title]);
async function checkVisibleStatus(page,expected,mobile){
 const status=page.locator('#reader-message');
 await page.waitForFunction(s=>document.getElementById('reader-message').textContent===s,expected);
 assert.equal(await status.getAttribute('aria-live'),'polite');
 const placement=await status.evaluate(box=>{
  const text=box.querySelector('.chapter-clarification'),r=document.createRange();
  if(!text)return {lines:0,complete:false};
  r.selectNodeContents(text);
  const rects=[...r.getClientRects()];
  const frame=box.getBoundingClientRect();
  return {lines:rects.length,complete:getComputedStyle(box).whiteSpace==='normal' &&
   box.scrollWidth<=box.clientWidth && box.scrollHeight<=box.clientHeight &&
   rects.length>0 && rects.every(rect=>{
     const x=(rect.left+rect.right)/2,y=(rect.top+rect.bottom)/2;
     return rect.left>=Math.max(0,frame.left)-1 && rect.right<=Math.min(innerWidth,frame.right)+1 &&
       rect.top>=Math.max(0,frame.top)-1 && rect.bottom<=Math.min(innerHeight,frame.bottom)+1 &&
       box.contains(document.elementFromPoint(x,y));
   })};
 });
 assert.equal(placement.complete,true,'entire live-region text must be visible, not simply in the DOM');
 if(mobile)assert.ok(placement.lines>=2,'long clarification wraps at 390px');
 return placement;
}
async function importBook(page,title,tag,author){
 const bytes=await page.evaluate(({title,tag,author})=>{
  const enc=s=>new TextEncoder().encode(s);
  const chap=(label,text)=>enc('<html xmlns="http://www.w3.org/1999/xhtml"><head><title>'+label+'</title></head><body><h1>'+label+'</h1><p>'+text+'</p></body></html>');
  return Array.from(ThingsArchiveLib.zipSync({
   mimetype:enc('application/epub+zip'),
   'META-INF/container.xml':enc('<container xmlns="urn:oasis:names:tc:opendocument:xmlns:container" version="1.0"><rootfiles><rootfile full-path="book.opf" media-type="application/oebps-package+xml"/></rootfiles></container>'),
   'book.opf':enc('<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="id"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:identifier id="id">'+tag+'</dc:identifier><dc:title>'+title+'</dc:title><dc:creator>'+author+'</dc:creator></metadata><manifest><item id="a" href="a.xhtml" media-type="application/xhtml+xml"/><item id="b" href="b.xhtml" media-type="application/xhtml+xml"/></manifest><spine><itemref idref="a"/><itemref idref="b"/></spine></package>'),
   'a.xhtml':chap('The Lighthouse Returns',tag+': The lookout saw a distant ship.'),
   'b.xhtml':chap('The Lighthouse',tag+': Mara kept the lantern lit through the storm.')
  }));
 },{title,tag,author});
 await page.setInputFiles('#book-files',{name:tag+'.epub',mimeType:'application/epub+zip',buffer:Buffer.from(bytes)});
 await page.evaluate(()=>upload({preventDefault(){}}));
 await page.waitForFunction(title=>books.some(b=>b.title===title),title);
}
(async()=>{
 const server=await serve(root+'/outputs/ThingsBook');
 try{
  for(const [name,width,height,mobile] of [['desktop',1280,900,false],['narrow',390,844,true]]){
   for(const theme of ['light','dark']){
    const profile=fs.mkdtempSync(path.join(os.tmpdir(),'tb-chapter-clarification-'));
    let context;
    context=await launchOrSkip(chromium,profile,{headless:true,viewport:{width,height},deviceScaleFactor:1,isMobile:mobile,hasTouch:mobile,colorScheme:theme,
      args:['--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1']});
    try{
     const page=context.pages()[0]||await context.newPage(),errs=[];
     page.on('pageerror',e=>errs.push(String(e)));
     await page.goto(origin,{waitUntil:'load'});
     await page.waitForFunction(()=>typeof db!=='undefined'&&!!db);
     await page.evaluate(()=>{$('password').value=$('confirm-password').value='Temporary synthetic test phrase only';return unlock({preventDefault(){}});});
     await page.waitForFunction(()=>!!key);
     const source='The Lantern Keeper',other='Fogbound Watch';
     await importBook(page,source,'LANTERN','Fixture Writer');
     await importBook(page,other,'FOGBOUND','Fixture Writer');
     await page.evaluate(title=>readBook(books.find(b=>b.title===title).id),source);
     await waitLocation(page,0,source);
     const switchTheme=()=>page.locator('#reader-theme').evaluate((el,color)=>{el.value=color==='light'?'light':'dark';el.dispatchEvent(new Event('change',{bubbles:true}));},theme);
     await switchTheme();
     const ambiguous=await page.evaluate(()=>window.jumpToChapter('lighthouse'));
     assert.equal(ambiguous,'Several chapters match "lighthouse". Say the chapter number or a more specific title.');
     await waitLocation(page,0,source);
     const exact=await page.evaluate(()=>window.jumpToChapter(' the   LIGHTHOUSE '));
     assert.match(exact,/^Jumping to chapter 2, "The Lighthouse"/);
     await waitLocation(page,1,source);
     await page.getByText('LANTERN: Mara kept the lantern lit through the storm.',{exact:true}).waitFor();
     assert.equal(await page.evaluate(()=>window.jumpToChapter('lighthouse')),ambiguous);
     await waitLocation(page,1,source);
     await shot(page,name+'-'+theme+'-exact-retained');
     const cross=await page.evaluate(title=>window.jumpToChapter(title,'lighthouse'),other);
     assert.equal(cross,'Opening Fogbound Watch by Fixture Writer to look for the chapter called "lighthouse".');
     await waitLocation(page,0,other);
     await switchTheme();
     const ambiguousGeometry=await checkVisibleStatus(page,ambiguous,mobile);
     await shot(page,name+'-'+theme+'-cross-book-status');
     await page.locator('#reader-dialog').evaluate(n=>n.close());
     await page.waitForFunction(()=>!ThingsReader.context());
     const missing='a title not present in either chapter of this short sample';
     const closed=await page.evaluate(([title,phrase])=>window.jumpToChapter(title,phrase),[other,missing]);
     assert.equal(closed,'Opening Fogbound Watch by Fixture Writer to look for the chapter called "'+missing+'".');
     await waitLocation(page,0,other);
     await switchTheme();
     const missingGeometry=await checkVisibleStatus(page,'No chapter matching "'+missing+'" in this book.',mobile);
     await shot(page,name+'-'+theme+'-closed-book-status');
     await page.evaluate(()=>ThingsReader.jump(1));
     await waitLocation(page,1,other);
     assert.equal(await page.locator('#reader-message .chapter-clarification').count(),0,'ordinary reader status clears the wrapper');
     assert.deepEqual(errs,[]);
     console.log('PASS',name,theme,JSON.stringify({exact,ambiguous,cross,closed,ambiguousGeometry,missingGeometry}));
    }finally{if(context)await context.close();cleanup(profile);}
   }
  }
 }finally{await server.stop();}
})().catch(err=>{console.error(err);process.exitCode=1;});
