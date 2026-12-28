'use strict';
// Actual provider module and stylesheet mounted on synthetic prerequisite DOM.
// Full-app unlock/installed routing requires separately running the app suite.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
let chromium;try{({chromium}=require('playwright'));}catch{console.log('SKIP: Playwright not installed.');process.exit(0);}
const app=path.resolve(__dirname,'../../outputs/ThingsBook'),proof=process.env.LIBRIVOX_PROOF;
const pageLink='https://librivox.org/example-story-by-an-author/';
const payload={books:[{id:'1',title:'Example story',authors:[{first_name:'An',last_name:'Author'}],language:'English',url_librivox:pageLink},{id:"2",title:"Unsupported link shape",url_librivox:"https://librivox.org/collection-example/"}]};
const shell='<link rel="stylesheet" href="/style.css"><aside class="sidebar"><button id="reading-filter">Reading</button></aside><script>let key={};let busy=false;function el(tag,className,text){const node=document.createElement(tag);if(className)node.className=className;if(text!==undefined)node.textContent=text;return node;}</script><script src="/vendor/providers.js"></script>';
(async()=>{let browser;try{browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH||undefined,args:['--no-sandbox']});}catch(e){if(!/Executable doesn't exist/.test(String(e.message)))throw e;console.log("SKIP: Playwright's Chromium is not installed.");return;}
try{for(const width of [1280,390])for(const scheme of ['light','dark']){
 const p=await browser.newPage({viewport:{width,height:900},colorScheme:scheme});let catalog=0,parser=0,mode='ok',resume=null;
 await p.route('**/*',async route=>{const u=new URL(route.request().url());if(u.origin!=='https://fixture.local')return route.abort();if(u.pathname==='/'){return route.fulfill({contentType:'text/html; charset=utf-8',body:shell});}if(u.pathname==='/style.css')return route.fulfill({path:path.join(app,'style.css'),contentType:'text/css'});
 if(u.pathname==='/vendor/providers.js'||u.pathname==='/vendor/legal-catalogs.js'){if(u.pathname.includes('legal-catalogs'))parser++;return route.fulfill({path:path.join(app,u.pathname.slice(1)),contentType:'application/javascript; charset=utf-8'});}
 if(u.pathname==='/catalog'){catalog++;assert.match(u.searchParams.get('url'),/^https:\/\/librivox\.org\/api\/feed\/audiobooks\/\?title=/);if(mode==='delay'){await new Promise(r=>resume=r);}if(mode==='429')return route.fulfill({status:429,body:''});if(mode==='offline')return route.abort();return route.fulfill({contentType:'application/json',body:JSON.stringify(mode==='empty'?{books:[]}:mode==='malformed'?{foo:1}:payload)}).catch(()=>{});}
 return route.abort();});
 const waiting=async()=>{const deadline=Date.now()+10000;while(!resume&&Date.now()<deadline)await new Promise(r=>setTimeout(r,10));assert.ok(resume,'fixture request started');};
 await p.goto('https://fixture.local');assert.equal(parser,0);
 await p.locator('#legal-catalogs-open').click();await p.locator('[data-source=librivox]').click();assert.equal(parser,1);assert.equal(catalog,0);
 const input=p.getByRole('searchbox'),search=p.getByRole('button',{name:'Search',exact:true}),consent=p.locator('.catalog-consent input');
 await input.fill('Example');await search.click();await p.getByText('Allow catalog connections first.',{exact:false}).waitFor();assert.equal(catalog,0);
 await consent.check();await search.click();await p.getByRole('link',{name:'Open on LibriVox (browser, listen there)'}).waitFor();assert.equal(await p.getByRole('link',{name:'Open on LibriVox (browser, listen there)'}).getAttribute('href'),pageLink);
 assert.equal(await p.getByRole('button',{name:'Download to library'}).count(),0);await p.getByText('Showing 1 audiobook title with supported recording links (first 20 matches).',{exact:false}).waitFor();assert.equal(await p.getByText('Unsupported link shape',{exact:true}).count(),0);assert.ok(await p.locator('dialog').evaluate(d=>d.scrollWidth<=d.clientWidth+1));
 if(proof){await p.screenshot({path:path.join(proof,width+'-'+scheme+'.png')});await p.getByRole('link',{name:'Open on LibriVox (browser, listen there)'}).scrollIntoViewIfNeeded();await p.screenshot({path:path.join(proof,width+'-'+scheme+'-result.png')});}
 for(const [m,expect] of [['empty','No matching audiobook'],['malformed','Could not reach this catalog'],['429','This catalog is busy'],['offline','Could not reach this catalog']]){
 mode=m;await input.fill('Search '+m);await search.click();await p.getByText(expect,{exact:false}).waitFor();}
 mode='delay';await input.fill('cancelled');await search.click();await waiting();await p.getByRole('button',{name:'Cancel request'}).click();resume();resume=null;await p.waitForTimeout(100);assert.equal(await p.getByRole('link',{name:'Open on LibriVox (browser, listen there)'}).count(),0);
 await input.fill('switch');await search.click();await waiting();await p.locator('[data-source=open-library]').click();resume();resume=null;await p.waitForTimeout(100);assert.equal(await p.getByRole('link',{name:'Open on LibriVox (browser, listen there)'}).count(),0);
 await p.locator('[data-source=librivox]').click();await input.fill('owner');await search.click();await waiting();await p.evaluate(()=>{key={};window.ThingsProviders.clear()});resume();resume=null;await p.waitForTimeout(100);assert.equal(await p.getByRole('link',{name:'Open on LibriVox (browser, listen there)'}).count(),0);assert.equal(await p.locator('dialog').evaluate(d=>d.open),false);
 await p.close();console.log(width,scheme,'actual provider fixture pass');
}}finally{await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1});
