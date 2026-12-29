'use strict';
// Full real app index/unlock route using existing first-party test harness.
// No remote request or user profile: catalog metadata is a synthetic response.
const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
let chromium;try{({chromium}=require('playwright'));}catch{console.log('SKIP: Playwright not installed.');process.exit(0);}
const {serve,launchOrSkip,cleanup}=require('./browser-helpers.cjs');
const profile=fs.mkdtempSync(path.join(os.tmpdir(),'tb-librivox-'));
const origin='http://127.0.0.1:8765';
const remote='https://librivox.org/api/feed/audiobooks/?title=Caf%C3%A9%20%26%20Story&format=json&limit=20&fields=%7Bid%2Ctitle%2Cauthors%2Clanguage%2Curl_librivox%7D';
const pageLink='https://librivox.org/fixture-story-by-fixture-author/';
const payload={books:[{id:'1',title:'Fixture story',language:'English',authors:[{first_name:'Fixture',last_name:'Author'}],url_librivox:pageLink},{id:'2',title:'Unsupported collection',url_librivox:'https://librivox.org/collection-fixture/'}]};
(async()=>{
 const server=await serve(path.resolve(__dirname,'../../outputs/ThingsBook'));
 let context;
 try{
  context=await launchOrSkip(chromium,profile,{headless:true,viewport:{width:1280,height:900},...(process.env.ANF_CHROMIUM?{executablePath:process.env.ANF_CHROMIUM}:{})});
  const page=context.pages()[0],catalog=[],parser=[];page.setDefaultTimeout(12000);
  await page.route('**/*',async route=>{
   const req=route.request(),u=new URL(req.url());
   if(u.origin!==origin)return route.abort(); // no live external activity
   if(u.pathname==='/vendor/legal-catalogs.js')parser.push(u.href);
   if(u.pathname==='/catalog'){
    catalog.push(u.searchParams.get('url'));
    assert.equal(req.method(),'GET');
    assert.equal(u.searchParams.size,1);
    assert.equal(catalog.at(-1),remote);
    return route.fulfill({status:200,contentType:'application/json',body:JSON.stringify(payload)});
   }
   return route.continue();
  });
  await page.goto(origin+'/');
  await page.waitForFunction(()=>typeof db!=='undefined'&&!!db);
  assert.equal(parser.length,0,'parser absent before unlock');
  assert.equal(catalog.length,0,'no catalog request before unlock');
  await page.locator('#unlock-button').click();
  await page.waitForFunction(()=>!!key&&!document.getElementById('app').hidden);
  assert.equal(parser.length,0,'parser remains lazy after unlock');
  assert.equal(await page.evaluate(()=>books.length),0);
  await page.locator('#legal-catalogs-open').click();
  const dialog=page.locator('#legal-catalogs-dialog');
  await dialog.waitFor({state:'visible'});
  assert.equal(parser.length,1,'catalog tap loads local parser exactly once');
  assert.equal(catalog.length,0,'catalog open alone sends nothing');
  await dialog.locator('[data-source=librivox]').click();
  const input=dialog.getByRole('searchbox');
  await input.fill('Café & Story');
  const search=dialog.getByRole('button',{name:'Search',exact:true});
  await search.click();
  await dialog.getByText('Allow catalog connections first.',{exact:false}).waitFor();
  assert.equal(catalog.length,0,'no request before visit consent');
  await dialog.locator('.catalog-consent input').check();
  await search.click();
  await dialog.getByText('Showing 1 audiobook title with supported recording links (first 20 matches).',{exact:false}).waitFor();
  assert.deepEqual(catalog,[remote]);
  assert.equal(await dialog.getByRole('link',{name:'Open on LibriVox (browser, listen there)'}).getAttribute('href'),pageLink);
  assert.equal(await dialog.getByText('Unsupported collection',{exact:true}).count(),0);
  assert.equal(await dialog.getByRole('button',{name:'Download to library'}).count(),0);
  assert.equal(await page.evaluate(()=>books.length),0);
  await dialog.getByRole('button',{name:'Close',exact:true}).click();
  await page.locator('#legal-catalogs-open').click();
  assert.equal(parser.length,1,'revisit reuses local parser');
  assert.equal(await dialog.locator('.catalog-consent input').isChecked(),false);
  assert.equal(catalog.length,1);
  await page.evaluate(()=>lock());
  assert.equal(await dialog.isVisible(),false);
  assert.equal(await page.evaluate(()=>!!key),false);
  console.log('LibriVox full app synthetic unlock, lazy parser, consent, exact metadata and lock checks passed');
 }finally{if(context)await context.close();await server.stop();cleanup(profile);}
})().catch(e=>{console.error(e);cleanup(profile);process.exitCode=1});
