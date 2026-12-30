'use strict';
// Actual extras callbacks and sealed-write seam, using inert owner, DOM,
// media and transaction adapters. No real file, audio or user data.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const app = path.resolve(__dirname, '../../outputs/ThingsBook/vendor');
const extrasSource = fs.readFileSync(path.join(app, 'prerendered-player.js'), 'utf8');
const playerSource = fs.readFileSync(path.join(app, 'prerendered.js'), 'utf8');
const deferred = () => { let resolve, reject; const promise = new Promise((ok, no) => { resolve = ok; reject = no; }); return {promise, resolve, reject}; };
class Node {
  constructor(tag, label = '') { this.tag = tag; this.textContent = label; this.children = []; this.value = ''; this.isConnected = true; }
  append(...children) { for(const child of children) { child.parent=this; child.isConnected=true; this.children.push(child); } }
  replaceChildren(...children) { for(const child of this.children) { child.parent=null; child.isConnected=false; } this.children=[];this.append(...children); }
  remove() { if(this.parent) this.parent.children=this.parent.children.filter(child=>child!==this);this.parent=null;this.isConnected=false; }
  contains(child) { return this.children.some(node => node === child || node.contains?.(child)); }
  setAttribute() {}
}
const all = node => [node, ...(node.children || []).flatMap(all)];
const by = (node, id) => all(node).find(el => el.id === id);
const button = (node, label) => all(node).find(el => el.tag === 'button' && el.textContent === label);
const make = (tag, cls, label) => new Node(tag, label);
const drain = async () => { for(let i=0; i<10; i++) await Promise.resolve(); };
async function extrasCases() {
  const notices = [], timers = [], pending = [];
  let generation = 0, active = true, current = null, waveGate = null, decodes = 0;
  const audio = {currentTime:12,duration:60,volume:1,paused:true,addEventListener(){},play(){return Promise.resolve();},pause(){}};
  const playerBox = new Node('section'), chapterSelect = {value:'0'};
  const sandbox = {window:{AudioContext:function(){decodes++;throw new Error('unexpected decode');},AudioDecoder:Object.assign(function(){decodes++;throw new Error('unexpected decode');},{isConfigSupported:async()=>({supported:true})}),EncodedAudioChunk:function(){}},document:{createElement:tag=>new Node(tag)},el:make,
    setTimeout:fn=>{timers.push(fn);return timers.length;},clearTimeout(){},console};
  vm.runInNewContext(extrasSource,sandbox);
  const pane = sandbox.window.ThingsPrerenderedPlayer;
  const install = name => {
    const item = {id:'same',kind:'mp3',chapters:[{title:name,start:0},{title:'Second',start:20}],bytes:417*40,bookmarks:[],queue:[]};
    const waveBlob = {size:item.bytes,arrayBuffer:()=>waveGate.promise};
    current = item; active = true;
    const mine = generation;
    const context = {audio,playerBox,chapterSelect,core:{chapterAt:()=>0,formatTime:String},say:value=>notices.push(value),
      generation:()=>generation,active:()=>active && current===item && generation===mine,switching:()=>false,
      blob:()=>waveGate && waveBlob,size:String,
      save:()=>{const gate=deferred();pending.push(gate);return gate.promise;}};
    pane.attach(context,item); return item;
  };
  const clear = () => { generation++;active=false;pane.clear(); };
  const a = install('Synthetic A');
  const mark = () => by(playerBox,'audiobook-bookmark-add');
  const queue = () => by(playerBox,'audiobook-queue-add');
  const pitch = () => by(playerBox,'audiobook-keep-pitch');
  let promise = mark().onclick();
  const oldMark = button(by(playerBox,'audiobook-bookmarks'),'Delete');
  clear();const detached=!by(playerBox,'audiobook-extras');const b=install('Synthetic B');
  const before=notices.length;pending.shift().resolve(true);await promise;
  assert.equal(notices.length,before,'old bookmark receipt never reaches the reopened player');
  assert.equal(detached,true,'clear removes private extras immediately');
  oldMark.onclick();assert.deepEqual(Array.from(b.bookmarks),[],'detached old row cannot mutate new owner');
  promise = queue().onclick();
  const oldQueue=button(by(playerBox,'audiobook-queue'),'Remove');
  clear();const c=install('Synthetic C');pending.shift().resolve(true);await promise;
  assert.equal(notices.length,before,'old queue receipt never uses a new chapter');
  oldQueue.onclick();assert.deepEqual(Array.from(c.queue),[],'detached old queue row cannot mutate new owner');
  pitch().checked=false;promise=pitch().onchange();clear();const d=install('Synthetic D');
  pending.shift().reject(new Error('private old error'));await promise;await drain();
  assert.equal(notices.length,before,'old preset failure never reaches reopened owner');
  assert.equal(d.keepPitch,true,'new owner keeps own preset');
  promise=mark().onclick();pending.shift().resolve(false);await promise;
  assert.match(notices.at(-1),/Could not keep that bookmark/);
  assert.ok(!notices.at(-1).includes('kept on this device'));
  audio.currentTime=13;promise=mark().onclick();pending.shift().resolve(true);await promise;
  assert.match(notices.at(-1),/Bookmarked at 13 in Synthetic D, kept on this device/);
  // Superseding same-attachment edits suppress prior receipts too.
  audio.currentTime=14;const first=mark().onclick();audio.currentTime=15;const second=mark().onclick();
  const count=notices.length;pending.shift().resolve(true);await first;assert.equal(notices.length,count);
  pending.shift().resolve(true);await second;assert.match(notices.at(-1),/Bookmarked at 15/);
  // Current queue save rejection is honest and generic.
  promise=queue().onclick();pending.shift().reject(new Error('private arbitrary error'));await promise;
  assert.match(notices.at(-1),/Could not keep the chapter queue/);assert.ok(!notices.at(-1).includes('private arbitrary'));
  // A stale sleep completion may not append its kept message to new panes.
  const sleep=by(playerBox,'audiobook-sleep');sleep.value='minutes:5';sleep.onchange();timers.at(-1)();
  clear();install('Synthetic E');const note=by(playerBox,'audiobook-sleep-note');pending.shift().resolve(true);await drain();
  assert.equal(note.textContent,'');
  // An old waveform read cannot decode for a replacement attachment or
  // write any rejection message into its view. No real decoding occurs.
  audio.duration=40*1152/44100;waveGate=deferred();let waveRead=by(playerBox,'audiobook-waveform-show').onclick();
  install('Synthetic F');waveGate.resolve(new ArrayBuffer(0));await waveRead;
  assert.equal(decodes,0);assert.equal(by(playerBox,'audiobook-waveform-note').textContent,'');
  waveGate=deferred();waveRead=by(playerBox,'audiobook-waveform-show').onclick();
  install('Synthetic G');waveGate.reject(new Error('private waveform error'));await waveRead;
  assert.equal(decodes,0);assert.equal(by(playerBox,'audiobook-waveform-note').textContent,'');
  // Old DOM click after generation changes but before clear is inert.
  const previous=notices.length;generation++;const oldCount=pending.length;await mark().onclick();
  assert.equal(notices.length,previous);assert.equal(pending.length,oldCount);
}
async function hostCases() {
  const start=playerSource.indexOf('  let saveChain =');
  const end=playerSource.indexOf('  async function playItem',start);
  assert.ok(start>=0&&end>start,'actual host savePosition seam');
  const seals=[], puts=[], commits=[];
  const host = new Function('deferred','seals','puts','commits',`
    let current=null,key=null,generation=0,switching=false,savedAt=0;
    const audio={ended:false,currentTime:12},speed={value:'1'};
    const ThingsVault={sealJSON:(meta,owner)=>{const gate=deferred();seals.push({gate,meta,owner});return gate.promise;}};
    const transaction=(stores,action)=>{const gate=deferred();action({objectStore:()=>({put:record=>puts.push(record)})});commits.push(gate);return gate.promise;};
    ${playerSource.slice(start,end)}
    return { save:savePosition, install:(item,owner)=>{current=item;key=owner;generation++;return generation;}, setSwitching:value=>{switching=value;} };
  `)(deferred,seals,puts,commits);
  const itemA={id:'same',chunks:{count:1}},keyA={},mineA=host.install(itemA,keyA);
  // Old queued work and a seal held over lock/reopen cannot put.
  const one=host.save(itemA,keyA,mineA),two=host.save(itemA,keyA,mineA);await drain();
  assert.equal(seals.length,1);
  const itemB={id:'same',chunks:{count:1}},keyB={},mineB=host.install(itemB,keyB);
  seals.shift().gate.resolve('old seal');assert.equal(await one,false);assert.equal(await two,false);
  assert.equal(puts.length,0);assert.equal(seals.length,0);assert.equal(itemB.position,undefined);
  assert.equal(await host.save(itemA,keyA,mineA),false);
  host.setSwitching(true);assert.equal(await host.save(itemB,keyB,mineB),false);host.setSwitching(false);
  // A kept receipt awaits actual transaction completion, not sealing or put.
  let complete=false;const good=host.save(itemB,keyB,mineB).then(value=>{complete=true;return value;});
  await drain();seals.shift().gate.resolve('new seal');await drain();
  assert.equal(puts.length,1);assert.equal(puts[0].meta,'new seal');assert.equal(complete,false);
  commits.shift().resolve();assert.equal(await good,true);
  // Even a committed old transaction cannot produce a current receipt.
  const late=host.save(itemB,keyB,mineB);await drain();seals.shift().gate.resolve('late seal');await drain();
  host.install({id:'same',chunks:{count:1}},{});commits.shift().resolve();assert.equal(await late,false);
}
const watchdog=setTimeout(()=>{console.error('receipt test did not settle');process.exitCode=1;},5000);
(async()=>{await extrasCases();await hostCases();console.log('PASS prerendered receipt owner: durable, stale callbacks, lock/reopen, same-id, queue/preset and sleep');})().then(()=>clearTimeout(watchdog),error=>{clearTimeout(watchdog);console.error(error);process.exitCode=1;});
