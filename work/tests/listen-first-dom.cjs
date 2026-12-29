'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const {webcrypto,createHash}=require('node:crypto');
const root=path.resolve(__dirname,'..','..','outputs','ThingsBook','vendor');
const read=name=>fs.readFileSync(path.join(root,name),'utf8');
class Node {
  constructor(tag,klass='',text=''){this.tag=tag;this.klass=klass;this.children=[];this.textContent=text;this.dataset={};}
  append(...nodes){this.children.push(...nodes);}
  replaceChildren(...nodes){this.children=nodes;}
  insertBefore(node,before){this.children.splice(this.children.indexOf(before),0,node);}
  setAttribute(){}
  addEventListener(){}
  showModal(){this.open=true;}
  close(){this.open=false;}
  remove(){}
  pause(){}
  removeAttribute(){}
  load(){}
  find(fn){if(fn(this))return this;for(const child of this.children){const result=child?.find?.(fn);if(result)return result;}}
}
const deferred=()=>{let resolve;const promise=new Promise(r=>resolve=r);return {promise,resolve};};
function fixture(job,records,options={}) {
  const body=new Node('body'),head=new Node('head'),reads=[],downloads=[],writes=[];
  const document={body,head,createElement:tag=>new Node(tag),createTextNode:text=>new Node('#text','',text),querySelector:()=>null};
  const owners={A:{jobs:[job],records,books:[]},B:{jobs:[{...job,id:'B-job',title:'B fixture',chapters:[{index:0,title:'B',state:'queued',words:1}]}],records:[],books:[]}};
  const context=vm.createContext({document,window:{},el:(...args)=>new Node(...args),$:()=>null,key:'A',
    db:{objectStoreNames:{contains:()=>true},transaction:name=>{
      const owner=context.key;reads.push([owner,name]);
      return {objectStore:()=>({getAll:()=>owners[owner].records,get:()=>options.getJobs?.(owner)??{jobs:owners[owner].jobs}})};
    }},
    request:async value=>value,ThingsVault:{readJSON:async value=>value,sealJSON:async value=>value},
    books:owners.A.books,toast:()=>{},confirm:()=>true,Blob,TextEncoder,crypto:webcrypto,
    ReaderCore:{decodeText:data=>new TextDecoder().decode(data)},
    bookBlob:options.bookBlob??(()=>{throw new Error('unexpected book read');}),
    downloadBlob:async(...args)=>{downloads.push(args);return options.downloadWait?.promise;},
    transaction:async(...args)=>{writes.push(args);}});
  let loads=0,script;
  const finish=()=>{vm.runInContext(read('listen-first.js'),context);script.onload();};
  head.append=node=>{assert.equal(node.src,'vendor/listen-first.js');loads++;script=node;if(!options.deferScript)finish();};
  vm.runInContext(read('prerendered.js'),context);
  return {context,owners,api:context.window.ThingsPrerendered,body,reads,downloads,writes,finish,
    loads:()=>loads,switchToB:()=>{context.key='B';context.books=owners.B.books;},
    line:()=>body.find(n=>n.klass==='fine listen-first'),
    button:()=>body.find(n=>n.dataset.action==='export')};
}
const watchdog=setTimeout(()=>{console.error("listen-first DOM timed out");process.exitCode=1;},3000);
(async()=>{
  const job={id:'job',bookId:'book',title:'Fixture',voice:{id:'voice',name:'Fixture'},chapters:[
    {index:0,title:'First',state:'ready',words:1500,audiobookId:'a'},
    {index:1,title:'Second',state:'ready',words:1500,audiobookId:'b'},
    {index:2,title:'Third',state:'rendered',words:1500},
    {index:3,title:'Fourth',state:'queued',words:1000}]};
  const item=(id,index,lastPlayed)=>({id,narration:{jobId:'job',bookId:'book',chapterIndex:index},
    receipt:{verified:true,narratorId:'voice'},position:590,duration:600,speed:1,lastPlayed});
  const records=[item('a',0,1),item('b',1,2)].map(meta=>({id:meta.id,meta}));
  const normal=fixture(job,records);
  assert.equal(normal.loads(),0);
  await normal.api.openJobs();
  const line=normal.line();
  assert.match(line.textContent,/Ready from chapter 2: 1 chapter ready in a row/);
  assert.match(line.textContent,/Bring back chapter 3 and its receipt/);
  assert.match(line.textContent,/Render next, in this order: chapter 4/);
  assert.doesNotMatch(line.textContent,/Render next, in this order: chapter 3/);
  assert.match(line.textContent,/2\/4 chapters ready/);
  assert.equal(normal.loads(),1);
  await normal.api.openJobs();
  assert.equal(normal.loads(),1);

  // A request awaiting first-use script load must never consume B's
  // records or overwrite B's board after the library changes.
  const lazy=fixture(job,records,{deferScript:true});
  const old=lazy.api.openJobs();
  assert.equal(lazy.reads.length,0);
  await lazy.api.clear(); lazy.switchToB();
  const newer=lazy.api.openJobs();
  lazy.finish(); await Promise.all([old,newer]);
  assert.deepEqual(lazy.reads,[['B','audiobooks'],['B','settings']]);
  assert.equal(lazy.api.jobs()[0].id,'B-job');
  assert.equal(lazy.loads(),1);

  // A pending old settings read must not clear a newer owner's jobs.
  const waiting=deferred(),started=deferred();
  const late=fixture(job,records,{getJobs:owner=>{if(owner==='A'){started.resolve();return waiting.promise;}}});
  const oldRead=late.api.openJobs(); await started.promise;
  await late.api.clear();late.switchToB();
  await late.api.openJobs();
  waiting.resolve({jobs:[job]});await oldRead;
  assert.equal(late.api.jobs()[0].id,'B-job');

  // An export from a detached old dialog cannot read the new owner's book.
  const text='inert fixture text';
  const exportJob={...job,created:1,chapters:[{index:0,title:'The book',words:3,state:'queued',sha256:createHash('sha256').update(text).digest('hex')}]};
  const book={id:'book',format:'TXT'};
  let bookReads=0;
  const opening=fixture(exportJob,[],{bookBlob:()=>{bookReads++;throw new Error('stale read');}});
  opening.owners.A.books.push(book); opening.owners.B.books.push({...book});
  await opening.api.openJobs();
  const stale=opening.button().onclick;
  const exportPending=stale(); // yields inside jobPackage before book lookup
  await opening.api.clear();opening.switchToB();
  await exportPending;await stale();
  assert.equal(bookReads,0);
  assert.equal(opening.downloads.length,0);assert.equal(opening.writes.length,0);

  // A read started with A may finish, but may never read its bytes or
  // publish, save, or display an export after clear and B.
  const blobWait=deferred(),blobStarted=deferred();
  let byteReads=0;
  const extract=fixture(exportJob,[],{bookBlob:()=>{blobStarted.resolve();return blobWait.promise;}});
  extract.owners.A.books.push(book);extract.owners.B.books.push(book);
  await extract.api.openJobs();const extraction=extract.button().onclick();await blobStarted.promise;
  await extract.api.clear();extract.switchToB();await extract.api.openJobs();
  blobWait.resolve({arrayBuffer:()=>{byteReads++;return new TextEncoder().encode(text);}});await extraction;
  assert.equal(byteReads,0);assert.equal(extract.downloads.length,0);assert.equal(extract.writes.length,0);
  assert.equal(extract.api.jobs()[0].id,'B-job');

  // The final package digest is also an await boundary.
  const digestWait=deferred(),digestStarted=deferred();let digestCalls=0;
  const hashing=fixture(exportJob,[],{bookBlob:async()=>({arrayBuffer:async()=>new TextEncoder().encode(text)})});
  hashing.context.crypto={subtle:{digest:(...args)=>{if(++digestCalls===2){digestStarted.resolve();return digestWait.promise;}return webcrypto.subtle.digest(...args);}}};
  hashing.owners.A.books.push(book);await hashing.api.openJobs();
  const digestExport=hashing.button().onclick();await digestStarted.promise;
  await hashing.api.clear();hashing.switchToB();await hashing.api.openJobs();
  digestWait.resolve(new Uint8Array(32));await digestExport;
  assert.equal(hashing.downloads.length,0);assert.equal(hashing.writes.length,0);assert.equal(hashing.api.jobs()[0].id,'B-job');

  // A legitimately started download cannot cause an old job mutation or
  // an additional board read after a library switch.
  const downloadWait=deferred(),downloading=fixture(exportJob,[],{
    bookBlob:async()=>({arrayBuffer:async()=>new TextEncoder().encode(text)}),downloadWait});
  downloading.owners.A.books.push(book);await downloading.api.openJobs();
  const downloadExport=downloading.button().onclick();
  while(!downloading.downloads.length)await new Promise(resolve=>setImmediate(resolve));
  await downloading.api.clear();downloading.switchToB();await downloading.api.openJobs();
  const readCount=downloading.reads.length;
  downloadWait.resolve();await downloadExport;
  assert.equal(downloading.writes.length,0);assert.equal(downloading.reads.length,readCount);
  assert.equal(exportJob.chapters[0].state,'queued');assert.equal(downloading.api.jobs()[0].id,'B-job');
  console.log('listen-first DOM: actual first-use, saved-position and owner-race guards OK');
})().catch(e=>{console.error(e);process.exitCode=1;}).finally(()=>clearTimeout(watchdog));
