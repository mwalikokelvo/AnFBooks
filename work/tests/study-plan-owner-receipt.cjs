'use strict';
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path'),assert=require('node:assert/strict'),test=require('node:test');
const source=fs.readFileSync(path.resolve(__dirname,'../../outputs/ThingsBook/vendor/study-plan.js'),'utf8');
const KEY='anfbooks.studyPlan.v1';
const deferred=()=>{let resolve,reject;const promise=new Promise((r,j)=>{resolve=r;reject=j;});return {promise,resolve,reject};};
const flush=async()=>{for(let i=0;i<12;i++)await Promise.resolve();};
class El {
 constructor(tag){this.tag=tag;this.children=[];this.listeners={};this.attrs={};this.style={};this.dataset={};this.textContent='';this.open=false;}
 append(...xs){for(const x of xs){this.children.push(x);x.parent=this;}}
 appendChild(x){this.append(x);return x;}
 setAttribute(k,v){this.attrs[k]=v;}
 addEventListener(k,f){(this.listeners[k]??=[]).push(f);}
 emit(k){for(const f of this.listeners[k]??[])f({});}
 remove(){if(this.parent)this.parent.children=this.parent.children.filter(x=>x!==this);}
 close(){this.open=false;this.emit('close');}
 showModal(){this.open=true;}
 all(){return [this,...this.children.flatMap(x=>x.all())];}
}
function fixture(){
 const body=new El('body');let raw=null,reads=0,removes=0;
 const doc={body,readyState:'complete',createElement:t=>new El(t),createTextNode:t=>Object.assign(new El('#text'),{textContent:t}),getElementById:id=>body.all().find(x=>x.id===id)||null};
 const root={document:doc,localStorage:{getItem(k){assert.equal(k,KEY);reads++;return raw;},removeItem(k){assert.equal(k,KEY);removes++; raw=null;}},console};
 root.window=root;vm.runInNewContext(source,root);
 const dialog=()=>doc.getElementById('study-plan-dialog');
 const button=(pattern)=>{const b=dialog().all().find(x=>x.tag==='button'&&pattern.test(x.textContent));assert.ok(b,pattern);return b;};
 const tick=n=>dialog().all().find(x=>x.attrs['data-sp-done']===String(n));
 return {root,dialog,button,tick,setRaw:r=>raw=r,raw:()=>raw,reads:()=>reads,removes:()=>removes};
}
const plain=JSON.stringify({start:'2026-01-01',done:{1:true}}), replacement=JSON.stringify({start:'2026-02-01',done:{2:true}});
test('locked view never reads or shows the plain progress',async()=>{
 const f=fixture();f.setRaw(plain);f.root.ThingsStudyPlanStore={owner:()=>null,load:()=>assert.fail('locked load'),save:()=>assert.fail('locked save')};
 await f.root.StudyPlan.open();assert.equal(f.reads(),0);assert.equal(f.tick(1).checked,false);assert.equal(f.tick(1).disabled,true);assert.equal(f.raw(),plain);
});
test('a delayed open from a prior owner/visit cannot replace current view',async()=>{
 const f=fixture();let owner='A';const late=deferred();
 f.root.ThingsStudyPlanStore={owner:()=>owner,load:o=>o==='A'?late.promise:Promise.resolve({done:{2:true}}),save:()=>assert.fail('no writes')};
 const old=f.root.StudyPlan.open();await flush();owner='B';await f.root.StudyPlan.open();late.resolve({done:{1:true}});await old;
 assert.equal(f.tick(2).checked,true);assert.equal(f.tick(1).checked,false);
});
test('verified legacy receipt cannot erase a replacement copy',async()=>{
 const f=fixture();let saved=null;const late=deferred();let loads=0;f.setRaw(plain);
 f.root.ThingsStudyPlanStore={owner:()=> 'A',load:()=>++loads===2?late.promise:Promise.resolve(saved),save:async v=>{saved=v;}};
 await f.root.StudyPlan.open();f.button(/Move progress/).emit('click');await flush();f.setRaw(replacement);
 late.resolve(saved);await flush();assert.equal(f.raw(),replacement);assert.equal(f.removes(),0);
});
test('owner/visit switch during verification preserves plain copy and current dialog',async()=>{
 const f=fixture();let owner='A',saved=null,loads=0;const late=deferred();f.setRaw(plain);
 f.root.ThingsStudyPlanStore={owner:()=>owner,load:o=>o==='A'?(++loads===2?late.promise:Promise.resolve(saved)):Promise.resolve({done:{3:true}}),save:async v=>{saved=v;}};
 await f.root.StudyPlan.open();f.button(/Move progress/).emit('click');await flush();owner='B';f.root.StudyPlan.reset();f.setRaw(replacement);await f.root.StudyPlan.open();
 late.resolve(saved);await flush();assert.equal(f.raw(),replacement);assert.equal(f.removes(),0);assert.equal(f.tick(3).checked,true);
});
test('explicit current verified move removes only captured copy',async()=>{
 const f=fixture();let saved=null;f.setRaw(plain);f.root.ThingsStudyPlanStore={owner:()=> 'A',load:async()=>saved,save:async v=>{saved=v;}};
 await f.root.StudyPlan.open();f.button(/Move progress/).emit('click');await flush();assert.equal(f.raw(),null);assert.equal(f.removes(),1);assert.equal(f.tick(1).checked,true);
});
test('same-owner reopen waits for started save and stale callback cannot replace it',async()=>{
 const f=fixture();let saved={done:{}};const late=deferred();
 f.root.ThingsStudyPlanStore={owner:()=> 'A',load:async()=>saved,save:async v=>{await late.promise;saved=v;}};
 await f.root.StudyPlan.open();const tick=f.tick(1);tick.checked=true;tick.emit('change');await flush();
 const reopen=f.root.StudyPlan.open();await flush();late.resolve();await reopen;assert.equal(f.tick(1).checked,true);
});
test('closed dialog refuses a retained control before its close event',async()=>{
 const f=fixture();let writes=0;f.root.ThingsStudyPlanStore={owner:()=> 'A',load:async()=>({done:{}}),save:async()=>{writes++;}};
 await f.root.StudyPlan.open();const tick=f.tick(1);f.dialog().open=false;tick.checked=true;tick.emit('change');await flush();assert.equal(writes,0);
});

test('merge preserves the current sealed ticks and earlier queued tick, not only the opened snapshot',async()=>{
 const f=fixture();let saved={done:{2:true}};let writes=0;const late=deferred();f.setRaw(plain);
 f.root.ThingsStudyPlanStore={owner:()=> 'A',load:async()=>saved,save:async v=>{if(++writes===2)await late.promise;saved=v;}};
 await f.root.StudyPlan.open();
 const third=f.tick(3);third.checked=true;third.emit('change');await flush();
 assert.equal(saved.done[3],true);
 const fourth=f.tick(4);fourth.checked=true;fourth.emit('change');await flush();
 f.button(/Merge plain copy/).emit('click');await flush();late.resolve();await flush();
 assert.deepEqual(Object.keys(saved.done).sort(),['1','2','3','4']);
 assert.equal(f.raw(),null);assert.equal(f.removes(),1);
});

for (const [id,change] of [
 ['sp-ext',e=>{e.checked=true;}],
 ['sp-start',e=>{e.value='2026-02-01';}]
]) {
 test('same dialog queued ticks survive '+id+' refresh',async()=>{
  const f=fixture();let saved={start:'2026-01-01',done:{}},writes=0;const late=deferred(),second=deferred();
  f.root.ThingsStudyPlanStore={owner:()=> 'A',load:async()=>saved,save:async v=>{const n=++writes;if(n===1)await late.promise;if(n===2)await second.promise;saved=v;}};
  await f.root.StudyPlan.open();
  const control=f.dialog().all().find(e=>e.id===id);assert.ok(control);change(control);control.emit('change');await flush();
  const first=f.tick(1);first.checked=true;first.emit('change');late.resolve();await flush();
  const next=f.tick(2);next.checked=true;next.emit('change');second.resolve();await flush();await flush();await flush();
  assert.equal(writes,3);assert.equal(saved.done[1],true);assert.equal(saved.done[2],true);
  assert.equal(f.tick(1).checked,true);assert.equal(f.tick(2).checked,true);
  if(id==='sp-ext')assert.equal(saved.extension15,true);else assert.equal(saved.start,'2026-02-01');
 });
}

test('ordinary queued ticks survive a verified explicit merge refresh',async()=>{
 const f=fixture();let saved={done:{2:true}},writes=0;const merge=deferred(),tickSave=deferred();f.setRaw(plain);
 f.root.ThingsStudyPlanStore={owner:()=> 'A',load:async()=>saved,save:async v=>{if(++writes===1)await merge.promise;if(writes===2)await tickSave.promise;saved=v;}};
 await f.root.StudyPlan.open();f.button(/Merge plain copy/).emit('click');await flush();
 const third=f.tick(3);third.checked=true;third.emit('change');
 merge.resolve();await flush();
 assert.equal(writes,2);
 const fourth=f.tick(4);fourth.checked=true;fourth.emit('change');
 tickSave.resolve();await flush();await flush();await flush();
 assert.equal(writes,3);
 assert.deepEqual(Object.keys(saved.done).sort(),['1','2','3','4']);
 assert.equal(f.tick(1).checked,true);assert.equal(f.tick(3).checked,true);assert.equal(f.tick(4).checked,true);
 assert.match(f.dialog().all().find(e=>e.id==='sp-status').textContent,/merged into sealed storage/);
});

test('failed explicit merge leaves the plain copy and still drains an ordinary accepted tick',async()=>{
 const f=fixture();let saved={done:{2:true}},writes=0;const merge=deferred();f.setRaw(plain);
 f.root.ThingsStudyPlanStore={owner:()=> 'A',load:async()=>saved,save:async v=>{if(++writes===1)await merge.promise;saved=v;}};
 await f.root.StudyPlan.open();const dialog=f.dialog();
 f.button(/Merge plain copy/).emit('click');await flush();
 const third=f.tick(3);third.checked=true;third.emit('change');
 merge.reject(new Error('synthetic save failure'));await flush();await flush();
 assert.equal(writes,2);assert.equal(f.dialog(),dialog);
 assert.deepEqual(Object.keys(saved.done).sort(),['2','3']);
 assert.equal(f.raw(),plain);assert.equal(f.removes(),0);
});
