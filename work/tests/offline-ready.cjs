'use strict';
// The actual import record (pages are optional; no excerpt is written).
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const root = path.resolve(__dirname, '../..');
const read = name => fs.readFileSync(path.join(root, name), 'utf8');
const m = require(path.join(root, 'outputs/ThingsBook/vendor/offline-ready.js'));
const epub = { id:'synthetic-1', title:'Synthetic EPUB', format:'EPUB', filename:'sample.epub', size:5242880, pages:null };
const pdf = { id:'synthetic-2', title:'Synthetic PDF', format:'PDF', filename:'sample.pdf', size:1024, pages:120 };
assert.deepEqual(m.gapsFor(epub), []);
assert.deepEqual(m.gapsFor(pdf), []);
assert.deepEqual(m.gapsFor({id:'synthetic-3',title:'Manual',size:0,pages:null,format:'TXT',filename:'manual.txt'}), ['no local file size recorded']);
assert.deepEqual(m.gapsFor(null), ['no title recorded','no book ID recorded','no local file size recorded','no file name recorded','no format recorded']);
assert.deepEqual(m.gapsFor({title:'Manual',size:100,format:'TXT',filename:'manual.txt'}), ['no book ID recorded']);
assert.deepEqual(m.gapsFor({...epub,filename:'',format:''}), ['no file name recorded','no format recorded']);
assert.deepEqual(m.gapsFor({...epub,format:'MOBI'}), ['unrecognized stored format']);
assert.deepEqual(m.gapsFor({...epub,format:'TXT',filename:'sample.txt'}), []);
let r = m.check([epub,pdf]);
assert.equal(r.ready.length,2); assert.equal(r.totalBytes,5243904);
assert.match(r.verdict,/Basic reader records complete: 2 of 2 books \(5\.0 MB recorded file sizes\)/);
assert.match(r.verdict,/File contents and narration not checked.*Wi-Fi off/);
r = m.check([{id:'s',title:'Incomplete',size:0,filename:'sample.txt',format:'TXT'}]);
assert.match(r.verdict,/0 B recorded file sizes.*Incomplete \(no local file size recorded\)/);
assert.match(m.check([]).verdict,/library is empty/);
assert.match(m.check(null).verdict,/library is empty/);
r = m.check([1,2,3,4,5].map(n => ({title:'Book '+n})));
assert.match(r.verdict,/and 2 more/);
// Test the shipped click callback and lazy loader in a synthetic DOM, not the whole app.
const shell=read('outputs/ThingsBook/index.html'), app=read('outputs/ThingsBook/app.js');
assert.ok(!shell.includes('vendor/offline-ready.js'));
assert.match(shell, /id="offline-ready-check"/);
assert.match(shell, /id="offline-ready-result"[^>]*role="status"/);
assert.ok(app.includes("key = null; $('offline-ready-result').textContent=''") );
const loader=app.slice(app.indexOf('async function offlineReadyCheck()'),app.indexOf('window.offlineReadyCheck = offlineReadyCheck;')+'window.offlineReadyCheck = offlineReadyCheck;'.length);
const start=app.indexOf("  $('offline-ready-check').onclick");
assert.ok(start>=0);
const end=app.indexOf('\n  };',start);
assert.ok(end>start,'offline-ready click handler must end independently');
const handler=app.slice(start,end+'\n  };'.length);
const nodes={'offline-ready-check':{},'offline-ready-result':{textContent:''}};
let script, loads=0;
const ctx=vm.createContext({key:{},busy:false,books:[epub,pdf],window:{},$:id=>nodes[id],document:{
  createElement:()=>({}),head:{append(sc){loads++;script=sc;}}
}});
vm.runInContext(loader+'\n'+handler,ctx);
(async()=>{
  let click=nodes['offline-ready-check'].onclick();
  assert.equal(loads,1);assert.equal(script.src,'vendor/offline-ready.js');
  script.onerror();await click;assert.match(nodes['offline-ready-result'].textContent,/Could not load/);
  click=nodes['offline-ready-check'].onclick();
  assert.equal(loads,2);ctx.window.OfflineReady=m;script.onload();await click;
  assert.match(nodes['offline-ready-result'].textContent,/Basic reader records complete: 2 of 2/);
  await nodes['offline-ready-check'].onclick();assert.equal(loads,2,'already loaded');
  ctx.window.OfflineReady=undefined;
  click=nodes['offline-ready-check'].onclick();ctx.key=null;nodes['offline-ready-result'].textContent='';ctx.window.OfflineReady=m;script.onload();await click;
  assert.equal(nodes['offline-ready-result'].textContent,'','locked result not repopulated');
  assert.match(await ctx.window.offlineReadyCheck(),/Open the library/);
  console.log('offline-ready: ok');
})().catch(e=>{console.error(e);process.exitCode=1;});
