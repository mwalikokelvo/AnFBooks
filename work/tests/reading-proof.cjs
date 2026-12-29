'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
(async()=>{
const root=path.resolve(__dirname,'../../outputs/ThingsBook');
const source=fs.readFileSync(path.join(root,'vendor/reading-proof.js'),'utf8');
let clicks=0,blobs=[],revokes=[],nodes=[],downloads=[],onBlob=()=>{};
class Node{constructor(tag){this.tag=tag;this.children=[];this.listeners={};}append(n){this.children.push(n);nodes.push(n)}setAttribute(){}addEventListener(n,f){this.listeners[n]=f}showModal(){this.open=true}close(){this.open=false;this.listeners.close?.()}remove(){this.removed=true}click(){clicks++}}
const body=new Node('body'),doc={body,createElement:t=>new Node(t),querySelector:()=>({content:'1.20.0'})};
const ctx={window:{document:doc,ThingsBookAndroid:{},downloadBlob:async(blob,name,current)=>{downloads.push([name,typeof current,current()]);},Blob:class{constructor(a){blobs.push(JSON.parse(a[0]));onBlob();}},URL:{createObjectURL:()=> 'blob:synthetic',revokeObjectURL:v=>revokes.push(v)},setTimeout:f=>f()},module:{exports:{}}};
vm.runInNewContext(source,ctx);const {receipt}=ctx.module.exports;
let r=receipt({version:'SECRET',platform:'ID'},{reading:'Book secret',ears:'my name'},'pack:private');
assert.equal(r.version,'UNVERIFIED');assert.equal(r.platform,'UNVERIFIED');assert.equal(r.narration.pack_played,'UNVERIFIED');assert.equal(r.narration.engine,'UNVERIFIED');
assert(!JSON.stringify(r).match(/SECRET|Book secret|my name|private/));
for(const engine of ['windows','personal','piper','piper-narrator-fallback','android','device','pack-unavailable']){
 r=receipt({version:'1.20.0',platform:'desktop'},{reading:'read',ears:'heard'},engine);
 assert.equal(r.narration.engine,engine);assert.equal(r.narration.pack_played,'UNVERIFIED');
 assert.equal(r.learner_report.source,'self-reported');assert.equal(r.self_test,'UNVERIFIED');assert.equal(r.crash_status,'UNVERIFIED');
}
assert.equal(receipt({}, {},'pack-unavailable').narration.source,'pack-refused-no-play');
assert.equal(receipt({}, {},'android').narration.source,'native-queue-accepted');
assert.equal(receipt({}, {},'piper-narrator-fallback').narration.engine,'piper-narrator-fallback');
let allowed=true,read=0;
const api=ctx.window.ReadingProof;
api.open(()=>allowed,()=>{read++;return 'piper-narrator-fallback'});
assert.equal(read,0);assert.equal(clicks,0);assert.equal(blobs.length,0);
const btn=()=>nodes.filter(n=>n.textContent==='Request local proof file').at(-1);
await btn().onclick();assert.equal(read,1);assert.deepEqual(downloads,[['anfbooks-reading-proof.json','function',true]],'export routes through app downloadBlob with fence');assert.equal(clicks,0,'no blob-anchor bypass');assert.equal(blobs[0].platform,'android');assert.equal(blobs[0].narration.engine,'piper-narrator-fallback');
allowed=false;await btn().onclick();assert.equal(read,1);assert.equal(downloads.length,1);
allowed=true;api.open(()=>allowed,()=>{read++;return 'windows'});
onBlob=()=>{allowed=false;api.reset()};await btn().onclick();assert.equal(downloads.length,1);assert.equal(revokes.length,0);
api.open(()=>false,()=>{throw Error('locked')});assert.equal(downloads.length,1);
const reader=fs.readFileSync(path.join(root,'reader.js'),'utf8'),app=fs.readFileSync(path.join(root,'app.js'),'utf8'),index=fs.readFileSync(path.join(root,'index.html'),'utf8');
assert(reader.includes('await playAudio();if(myEpoch===speechEpoch&&playing){session.proof='));
assert(reader.includes('session.proof="pack-unavailable"'));assert(reader.includes("session.proof='android'"));assert(reader.includes("fallback(index)?'piper-narrator-fallback'"));
assert(reader.includes('session===owner&&!owner.disposing'));assert(app.includes('if(proofGate%2)proofGate++;window.ReadingProof?.reset()'));assert(app.includes('proofGate+=proofGate%2?2:1'));
assert(index.includes('id="reading-proof"'));assert(!index.includes('src="vendor/reading-proof.js"'));
// Execute the actual exported library gate and the generation increments.
const gateDecl=app.match(/let proofGate=0;window\.readingProofGate=.*?;/)[0];
const lockGate=app.match(/if\(proofGate%2\)proofGate\+\+;window\.ReadingProof\?\.reset\(\);/)[0];
const unlockGate=app.match(/proofGate\+=proofGate%2\?2:1;/)[0];
const gctx={window:{},key:{},busy:false};vm.createContext(gctx);
vm.runInContext(gateDecl,gctx);assert.equal(gctx.window.readingProofGate(),null);
vm.runInContext(unlockGate,gctx);const first=gctx.window.readingProofGate();
vm.runInContext(lockGate,gctx);assert.equal(gctx.window.readingProofGate(),null);
vm.runInContext(unlockGate,gctx);assert.notEqual(gctx.window.readingProofGate(),first);
const second=gctx.window.readingProofGate();vm.runInContext(unlockGate,gctx);assert.notEqual(gctx.window.readingProofGate(),second);
gctx.busy=true;assert.equal(gctx.window.readingProofGate(),null);
console.log('reading proof: explicit export, refusal/fallback, strict allowlist, stale owner/lock and no eager module PASS');
// Execute the complete production refusal and lock entrypoints with inert
// adapters. Never read a book, play audio, or reach a synthesis backend.
(async()=>{
 const slice=(text,start,end)=>text.slice(text.indexOf(start),text.indexOf(end,text.indexOf(start)));
 const speechCode=slice(reader,'  function sayVoiceNotice(','  const spokenText =')+slice(reader,'  function packRefusal(){','  function spokenVoice(){')+
   slice(reader,'  async function speakCurrent(','  function showReturnButton(){');
 for(const choice of ['pack:fixture','custom:pack-fixture']){
  for(const resume of [false,true]){
   const calls=[],session={proof:'windows'},ctx={session,playing:true,paused:resume,window:{},
     q:id=>{if(id==='reader-message')return {replaceChildren:n=>{assert.equal(n.className,'reader-voice-notice');calls.push(n.textContent)}};assert.equal(id,'narrator-voice');return {value:choice}},document:{createElement:tag=>{assert.equal(tag,'span');return {}}},stop:()=>calls.push('stop'),say:message=>calls.push(message)};
   vm.createContext(ctx);vm.runInContext(speechCode,ctx);
   await vm.runInContext(resume?'playPause()':'speakCurrent()',ctx);
   assert.equal(session.proof,'pack-unavailable');
   assert.equal(calls.length,2);assert.equal(calls[0],'stop');assert.match(calls[1],/cannot read live/);
  }
 }
 const lockCode=slice(app,'let proofGate=0;','async function unlock(event)');
 let resolveClear;const events=[],lctx={key:{},busy:false,clearBackupDialog:()=>events.push('clearBackupDialog'),cancelImport:()=>events.push('cancelImport'),window:{
  ThingsTriageOwner:{},ThingsPrerendered:{clear:()=>{events.push('await');return new Promise(resolve=>{resolveClear=resolve})}}
 }};
 vm.createContext(lctx);vm.runInContext(lockCode,lctx);vm.runInContext(unlockGate,lctx);
 const checkBoth=()=>{assert.equal(lctx.window.ThingsTriageOwner,null);assert.equal(lctx.window.readingProofGate(),null)};
 lctx.window.ReadingProof={reset:()=>{checkBoth();events.push('proof')}};
 lctx.window.ThingsLibraryTriage={reset:()=>{checkBoth();events.push('triage')}};
 lctx.window.ThingsOrbitShelves={reset:()=>{checkBoth();events.push('orbit')}};
 void vm.runInContext('lock()',lctx);
 checkBoth();assert.deepEqual(events,['clearBackupDialog','proof','triage','orbit','cancelImport','await']);assert.equal(typeof resolveClear,'function');
 console.log('actual pack start/resume refusal and sync lock invalidation PASS');
})().catch(e=>{console.error(e);process.exitCode=1});

// Use actual scheduler with fake byte arrays (not audio) and deferred failure.
(async()=>{
 const {createScheduler}=require(path.join(root,'vendor/readaloud-scheduler.js'));
 let attempt=0,late,notice=0;
 const miss=()=>Object.assign(new Error('fixture unavailable'),{fallbackVoiceId:'narrator'});
 const character={id:'character',synthesize:()=>{attempt++;if(attempt===1)return Promise.reject(miss());if(attempt===3)return new Promise((_,reject)=>{late=reject});return Promise.resolve(Uint8Array.of(2));}};
 const narrator={id:'narrator',synthesize:async()=>Uint8Array.of(1)};
 const scheduler=createScheduler({engine:narrator,engineFor:id=>id==='character'?character:narrator,cache:{get:async()=>null,put:async()=>{}},lookahead:0,onVoiceFallback:()=>notice++});
 const chunks=[{text:'fixture',voiceId:'character'}];
 scheduler.setChunks(chunks,'narrator');assert.equal((await scheduler.get(0))[0],1);assert.equal(scheduler.fallback(0),true);
 scheduler.setChunks(chunks,'narrator');assert.equal((await scheduler.get(0))[0],2);assert.equal(scheduler.fallback(0),false);
 scheduler.setChunks(chunks,'narrator');const prior=scheduler.get(0).catch(e=>e.message);
 while(!late)await new Promise(r=>setImmediate(r));
 scheduler.cancel();scheduler.setChunks(chunks,'narrator');late(miss());
 assert.equal((await scheduler.get(0))[0],2);assert.equal(await prior,'Narration was stopped.');assert.equal(notice,1);assert.equal(scheduler.fallback(0),false);
 console.log('scheduler fallback evidence: retries and canceled-generation callback PASS');
})().catch(e=>{console.error(e);process.exitCode=1});

})().catch(e=>{console.error(e);process.exitCode=1});
