'use strict';
const assert=require('node:assert/strict');
const L=require('../../outputs/ThingsBook/vendor/legal-catalogs.js');
const {allowed,allowedAny,handle}=require('../thingsbook-desktop/catalog.cjs');
const {isExternalLink}=require('../thingsbook-desktop/external-links.cjs');
const fs=require('node:fs'),path=require('node:path');
const url=L.librivoxSearchUrl('  A & B / C  ');
assert.match(url,/title=A%20%26%20B%20%2F%20C&format=json&limit=20/);
assert.ok(allowed(url));
assert.ok(allowed(L.librivoxSearchUrl('Café')));
assert.throws(()=>L.librivoxSearchUrl('  '),/Enter a title/);
for(const bad of [url.replace('limit=20','limit=21'),url+'&title=x',url.replace('title=','author='),url.replace('https://','http://'),url.replace('librivox.org/','librivox.org:443/'),url.replace('librivox.org/','librivox.org.evil.test/'),url.replace('A%20%26%20B%20%2F%20C','%FF'),url.replace('A%20%26%20B%20%2F%20C','%0A'),url+'#x',url.replace('/api/','/%61pi/'),url.replace('A%20%26%20B%20%2F%20C','a'.repeat(161))])assert.equal(allowed(bad),false,bad);
assert.equal(allowedAny(url.replace('limit=20','limit=21')),false);
assert.equal(allowedAny(url.replace('/api/','/%61pi/')),false);
const page='https://librivox.org/example-story-by-an-author/';
assert.equal(L.librivoxPageUrl(page),page);assert.ok(isExternalLink(page));
for(const bad of [page+'?x',page+'#x',page+'\n',page.replace('https://','http://'),page.replace('librivox.org','librivox.org.evil.test'),page.replace('librivox.org','evil.test@librivox.org'),page+'audio.mp3','https://librivox.org/api/feed/audiobooks/','https://librivox.org/about/']){assert.equal(L.librivoxPageUrl(bad),'');assert.equal(isExternalLink(bad),false);}
const row={id:'1',title:'Example story',authors:[{first_name:'An',last_name:'Author'}],url_librivox:page,url_zip_file:'https://evil.test/audio.zip',language:'English'};
const result=L.parseLibrivox({books:[row,row,{...row,id:'2',url_librivox:page+'?x'},{...row,id:'3',title:42}]});assert.equal(result.books.length,1);assert.equal(result.more,false);assert.equal(result.books[0].author,'An Author');assert.equal(result.books[0].pageUrl,page);assert.equal(result.books[0].downloadUrl,undefined);assert.equal(result.books[0].coverUrl,undefined);
assert.equal(L.parseLibrivox({books:Array.from({length:30},(_,i)=>({...row,id:String(i+1)}))}).books.length,20);
assert.deepEqual(L.parseLibrivox({books:[]}),{books:[],more:false});
assert.throws(()=>L.parseLibrivox({invalid:true}),/invalid metadata/);
(async()=>{const req=()=>new Request('https://app.local/catalog?url='+encodeURIComponent(url));
 let n=0;let res=await handle(req(),async(u,o)=>{n++;assert.equal(u,url);assert.equal(o.credentials,'omit');assert.equal(o.redirect,'manual');return new Response(JSON.stringify({books:[row]}));});assert.equal(res.status,200);assert.equal(n,1);assert.match(res.headers.get('content-type'),/application\/json/);
 n=0;res=await handle(req(),async()=>{n++;return new Response(null,{status:302,headers:{location:'https://gutendex.com/books?copyright=false&search=foo'}});});assert.equal(res.status,502);assert.equal(n,1);
 // The selected source, not a server redirect, determines whether metadata is requested.
 const catalog='https://gutendex.com/books?copyright=false&search=origin';
 const second='https://gutendex.com/books?copyright=false&search=next';
 const feed='https://example.test/rss.xml';
 const requestFrom=u=>new Request('https://app.local/catalog?url='+encodeURIComponent(u));
 const lookup=async()=>[{address:'93.184.216.34',family:4}];
 for(const origin of [catalog,feed]){
   const seen=[];res=await handle(requestFrom(origin),async u=>{seen.push(u);return new Response(null,{status:302,headers:{location:url}});},lookup);
   assert.equal(res.status,502);assert.deepEqual(seen,[origin],'non-LibriVox source must never fetch metadata');
 }
 const chain=[];res=await handle(requestFrom(catalog),async u=>{chain.push(u);return new Response(null,{status:302,headers:{location:u===catalog?second:url}});});
 assert.equal(res.status,502);assert.deepEqual(chain,[catalog,second],'redirect chain cannot enter LibriVox');
 const legacy=[];res=await handle(requestFrom(catalog),async u=>{legacy.push(u);return u===catalog?new Response(null,{status:302,headers:{location:second}}):new Response('{}');});
 assert.equal(res.status,200);assert.deepEqual(legacy,[catalog,second],'other allowed redirects unchanged');
 // Native-source parity check complements desktop runtime fixtures; Android compile is separate.
 const java=fs.readFileSync(path.join(__dirname,'../../outputs/ThingsBook/android/java/com/thingsbook/library/BookCatalog.java'),'utf8');
 assert.match(java,/if\(librivox\)throw new IOException\(\);String location=/);
 assert.match(java,/value=new URL\(new URL\(value\),location\)\.toString\(\);if\(value\.startsWith\("https:\/\/librivox\.org\/api\/feed\/audiobooks\/\?"\)\)throw new IOException\(\);continue;/);
 res=await handle(req(),async()=>new Response(null,{status:429}));assert.equal(res.status,429);
 console.log('LibriVox parser, strict request/link and synthetic proxy checks pass');
})().catch(e=>{console.error(e);process.exitCode=1;});
