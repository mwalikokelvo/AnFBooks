'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const root=path.resolve(__dirname,'../..');
const ui=fs.readFileSync(path.join(root,'outputs/ThingsBook/vendor/listening-ui.js'),'utf8');
const reader=fs.readFileSync(path.join(root,'outputs/ThingsBook/reader.js'),'utf8');
const source=reader.slice(reader.indexOf('  async function nextPassage('),reader.indexOf('  async function speakCurrent('));
(async()=>{
  const session={location:0,paragraph:0,count:1,chapterQueue:[0],narrationChunk:2,narrationChar:30,progress:{listening:{chunk:2}}};
  const piper={index:2,chunks:[1,2,3]}, calls=[];
  const sandbox={session,piperSession:piper,playing:true,paused:false,sleepDeadline:0,speechEpoch:1,completedSpeechEpoch:0,selectionNarration:null,narrationChunks:()=>[1,2,3],passages:()=>[{textContent:'synthetic passage'}],piperActive:()=>true,q:()=>({value:'chapter'}),window:{ListeningCore:{queueNext:()=>({location:0,queue:[]})},ThingsListening:{stateChanged(){}}},clearSpeech:()=>{session.progress.listening={chunk:2};},showLocation:async location=>{assert.equal(location,0);assert.equal(sandbox.piperSession,null);assert.equal(session.progress.listening,null);assert.equal(session.narrationChunk,0);},scheduleSave:()=>{},speakCurrent:async(...args)=>calls.push(args),stop:()=>{},say:()=>{}};
  vm.runInNewContext(source+';this.next=nextPassage;',sandbox);await sandbox.next(1);
  assert.deepEqual(calls,[[]]);assert.equal(session.chapterQueue.length,0);
  // A genuine continuation does not reset the current Piper session/checkpoint.
  sandbox.completedSpeechEpoch=0;sandbox.piperSession=piper;session.narrationChunk=0;session.progress.listening={chunk:0};calls.length=0;
  await sandbox.next(1);assert.equal(sandbox.piperSession,piper);assert.deepEqual(calls,[[1]]);
  // Exact UI source, local bytes only, fake audio decoder with distinct peaks.
  const elements={},bars=[];let seeks=[],decodes=0,fetches=0;
  const make=()=>({append(){},setAttribute(k,v){this[k]=v;},style:{},getBoundingClientRect(){return {left:0,width:480};},getContext(){return {clearRect(){bars.length=0;},fillRect(x,y,w,h){bars.push(h);}}}});
  let state={src:'blob:fixture',duration:10,currentTime:0,blob:{arrayBuffer:async()=>new ArrayBuffer(4)}};
  const ThingsReader={audioState:()=>state,seekFraction:f=>{seeks.push(f);return true;},canSeek:()=>true,chapterQueue:()=>[]};
  const uiBox={window:{AudioContext:class{async decodeAudioData(){decodes++;return {getChannelData:()=>[0.1,0.9]};}close(){}},ListeningCore:{peaks:()=>[.1,.9]}},ThingsReader,document:{querySelector:make,getElementById:()=>null},navigator:{},el:()=>{const e=make();Object.defineProperty(e,'id',{set(id){elements[id]=e;}});return e;},fetch:()=>{fetches++;throw Error('CSP');}};
  vm.runInNewContext(ui,uiBox);await new Promise(r=>setImmediate(r));assert.equal(decodes,1);assert.equal(fetches,0);assert.ok(bars[1]>bars[0]);
  elements['narrator-waveform'].onclick({clientX:240});assert.deepEqual(seeks,[.5]);
  state=null;uiBox.window.ThingsListening.stateChanged();assert.ok(bars.every(h=>h===14));
  console.log('PASS queued replay resets before location and ordinary continuation preserves Piper; local bytes decode and seek without fetch; no stale peaks');
})().catch(e=>{console.error(e);process.exitCode=1;});
