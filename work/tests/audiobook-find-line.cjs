'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const core = require('../../outputs/ThingsBook/vendor/audiobook-find-line.js');
const player = fs.readFileSync(path.join(__dirname, '../../outputs/ThingsBook/vendor/prerendered.js'), 'utf8');
const source = '\uFEFFWEBVTT\r\n\r\nNOTE private author data\r\nignored\r\n\r\ncue-one\r\n00:00.100 --> 00:01.250 align:start\r\nA quiet room.\r\n\r\n00:01.250 --> 00:02.000\r\nThe key is here.\r\n\r\n00:00:02.500 --> 00:00:03.000\r\nA quiet room.\r\n\r\n00:03.000 --> 00:04.000\r\n<img src=x onerror=boom> Some literal text.\r\n';
const cues = core.parse(source, 4);
assert.deepEqual(cues.map(c => [c.start,c.end]), [[.1,1.25],[1.25,2],[2.5,3],[3,4]]);
assert.deepEqual(core.find(cues,'QUIET   room').matches.map(c => c.start), [.1,2.5]);
assert.equal(core.find(cues,'quiet room. The key').count,0, 'never invent across-cue timing');
assert.equal(core.find(cues,'').count,0);
assert.equal(core.timestamp(3600.123),'1:00:00.123');
assert.equal(core.find(Array(51).fill(cues[0]),'room').count,51);
assert.equal(core.find(Array(51).fill(cues[0]),'room').matches.length,50);
for (const bad of ['WEBVTT\n\n00:01.000 --> 00:01.000\nno',
  'WEBVTT\n\n00:00.000 --> 00:05.000\noutside',
  'WEBVTT\n\n00:00.000 --> 00:01.000\nok\n\nbroken cue',
  'WEBVTT\n\n00:02.000 --> 00:03.000\nlater\n\n00:01.000 --> 00:02.000\nearlier',
  'WEBVTT\n\n00:62.000 --> 00:63.000\nbad',
  'WEBVTT\n\n00:00.000 --> 00:01.000\n',
  'WEBVTT\n\nSTYLE\n::cue { color:red; }',
  'not WebVTT\n\n00:00.000 --> 00:01.000\nfake']) assert.throws(() => core.parse(bad,4));
assert.throws(() => core.parse(source,NaN));
assert.throws(() => core.parse(source + 'x'.repeat(2*1024*1024),4));

class Node {
  constructor(tag) { this.tag = tag; this.children=[]; this.value=''; this.textContent=''; this.listeners={}; }
  append(...nodes) { for(const node of nodes){node.parent=this;this.children.push(node);} }
  replaceChildren() { this.children=[]; }
  remove() { if(this.parent)this.parent.children=this.parent.children.filter(x=>x!==this); }
  setAttribute() {}
  addEventListener(name,fn){this.listeners[name]=fn;}
}
const all = node => [node,...(node.children||[]).flatMap(all)];
const by = (node,id) => all(node).find(x=>x.id===id);
const button = (node,label) => all(node).find(x=>x.tag==='button'&&x.textContent===label);
const make = (tag,content,cls) => {const n=new Node(tag);n.textContent=content||'';n.className=cls||'';return n;};
global.document = {createElement:tag=>new Node(tag),head:new Node('head')};
global.window = {ThingsAudiobookFindLine:core};
let plays=0;
const audio={duration:4,currentTime:0,paused:true,currentSrc:'blob:existing',readyState:1,play(){plays++;}};
const tickFile = (file,value,size=value.length) => {
  file.files=[{size,text:async()=>value}]; return file.onchange();
};
const deferred = () => {let resolve,reject;const promise=new Promise((done,no)=>{resolve=done;reject=no;});return {promise,resolve,reject};};

// Execute the actual production player seam in an inert DOM.
const seamStart=player.indexOf('  const findLineButton =');
const seamEnd=player.indexOf('\n  dialog.append(heading, intro',seamStart);
assert.ok(seamStart>=0&&seamEnd>seamStart,'production player seam must be wired');
const host=new Node('section');
const constructs=[
  "const dialog=el('dialog'),close=el('button'),nowTitle=el('h3'),nowTruth=el('p'),controls=el('div');",
  "dialog.open=true;dialog.close=()=>{dialog.open=false;dialog.listeners.close();};",
  "let current={},key={},generation=0,switching=false,objectUrl='blob:existing'; const say=()=>{};",
  player.slice(seamStart,seamEnd),
  "findReady=current;",
  "return {open:()=>findLineButton.onclick(),close:()=>close.onclick(),reopen:()=>{dialog.open=true;},",
  "switchItem:()=>{findMediaVisit++;findReady=null;clearFindLine();current={};findReady=current;},",
  "lock:()=>{generation++;findMediaVisit++;findReady=null;clearFindLine();key=null;},",
  "rotate:()=>{key={};},dialog};"
].join('\n');
const construct=new Function('el','playerBox','audio','document','window',constructs);
const view=construct(make,host,audio,global.document,global.window);
assert.match(player,/const findVisit = \+\+findMediaVisit; findReady = null; clearFindLine\(\); cancelFindMetadata\?\.\(\);[\s\S]*?await savePosition\(\)\.catch\(\(\) => \{\}\);\s*if \(!owns\(\)\) return;/);
assert.match(player,/async function stop\(\) \{\s*const mine=\+\+generation; closing=true; findMediaVisit\+\+; findReady = null; clearFindLine\(\); cancelFindMetadata\?\.\(\);/);
assert.match(player,/if \(!dialog\.open\) \{ clearFindLine\(\); dialog\.showModal\(\); \}/);

const watchdog=setTimeout(()=>{console.error('find-line test did not settle');process.exitCode=1;},5000);
(async()=>{
  await view.open();
  let panel=by(host,'audiobook-find-line');
  let file=by(panel,'audiobook-find-transcript'), query=by(panel,'audiobook-find-query'), result=by(panel,'audiobook-find-results');
  assert.equal(query.disabled,true);
  await tickFile(file,source);
  assert.equal(file.value,'');assert.equal(query.disabled,false);
  query.value='quiet room';button(panel,'Find').onclick();
  assert.equal(result.children.length,2,'ambiguous lines offer two separate choices');
  assert.equal(audio.currentTime,0);
  const stale=result.children[0].children[0];
  result.children[1].children[0].onclick();assert.equal(audio.currentTime,2.5);assert.equal(audio.paused,true);assert.equal(plays,0);
  assert.ok(all(panel).some(n=>String(n.textContent).includes('Seek requested at 00:02.500')));
  Object.defineProperty(audio,'currentTime',{configurable:true,get:()=>2.5,set:()=>{throw Error('seek not ready');}});
  stale.onclick();assert.ok(all(panel).some(n=>n.textContent==='This player could not seek to that transcript time.'));
  Object.defineProperty(audio,'currentTime',{configurable:true,writable:true,value:2.5});
  query.value='literal';query.oninput();stale.onclick();assert.equal(audio.currentTime,2.5,'old result cannot seek after query changes');
  button(panel,'Find').onclick();assert.equal(result.children[0].children[1].textContent,'<img src=x onerror=boom> Some literal text.');
  assert.equal(all(result).some(n=>n.tag==='img'),false,'cue payload remained literal text');
  let read=false;
  file.files=[{size:2*1024*1024+1,text:()=>{read=true;return source;}}];await file.onchange();
  assert.equal(read,false,'oversize file rejected before reading');assert.equal(query.disabled,true);
  let hold=deferred();
  file.files=[{size:source.length,text:()=>hold.promise}];
  const pending=file.onchange();view.switchItem();hold.resolve(source);await pending;
  assert.equal(by(host,'audiobook-find-line'),undefined);assert.equal(query.value,'');assert.equal(result.children.length,0);
  await view.open();panel=by(host,'audiobook-find-line');file=by(panel,'audiobook-find-transcript');
  hold=deferred();file.files=[{size:source.length,text:()=>hold.promise}];
  const closed=file.onchange();view.close();hold.resolve(source);await closed;
  assert.equal(by(host,'audiobook-find-line'),undefined);
  view.reopen();await view.open();panel=by(host,'audiobook-find-line');file=by(panel,'audiobook-find-transcript');query=by(panel,'audiobook-find-query');
  await tickFile(file,source);query.value='key';button(panel,'Find').onclick();
  const late=by(panel,'audiobook-find-results').children[0].children[0];
  view.lock();late.onclick();assert.equal(audio.currentTime,2.5);assert.equal(by(host,'audiobook-find-line'),undefined);
  assert.equal(plays,0);

  // Real playItem body + real find-line view. Resolve A/B decryption and
  // metadata out of request order with inert adapters (no actual audio).
  const start=player.indexOf('  async function playItem(id) {');
  const end=player.indexOf('\n  function syncChapter()',start);
  assert.ok(start>=0&&end>start);
  const gates=new Map([['A',deferred()],['B',deferred()]]);
  let readCount=0, mediaPlays=0, sequence=0, saveGate=null, playGate=null;
  const notices=[], revoked=[], selected=[];
  const media={duration:4,currentTime:0,paused:true,readyState:0,play(){mediaPlays++;return playGate?playGate.promise:Promise.resolve();}};
  Object.defineProperty(media,'src',{get(){return this.assignedSrc;},set(value){this.assignedSrc=value;this.currentSrc=value;this.readyState=1;}});
  const realHost=new Node('section');
  const extrasStart=player.indexOf('  const extras = item => {');
  const extrasEnd=player.indexOf('\n  // A lock invalidates',extrasStart);
  assert.ok(extrasStart>=0&&extrasEnd>extrasStart);
  const extraAttaches=[];
  const extraCtxs=[];window.ThingsPrerenderedPlayer={attach:(ctx,item)=>{extraAttaches.push(item.id);extraCtxs.push(ctx);},clear:()=>{}};
  const raceBody=[
    "const dialog=el('dialog'),close=el('button'),nowTitle=el('h3'),nowTruth=el('p'),controls=el('div'),chapterSelect=el('select'),speed=el('select');",
    "dialog.open=true;dialog.close=()=>{dialog.open=false;dialog.listeners.close();};",
    "let current=null,key={},generation=0,switching=false,savedAt=0,objectUrl=null,currentBlob=null,extrasAt=null;",
    "const items=['A','B'].map(id=>({id,title:id,kind:'mp3',position:id==='A'?1:2,chapters:[],chunks:{count:1}}));",
    "const say=msg=>notices.push(msg);const size=String;const syncChapter=()=>{};const render=()=>{};const announce=()=>selected.push(current.id);",
    "const core={truthLabel:()=>({narrator:'unknown',detail:'synthetic'}),formatTime:String,resumeAt:(resume)=>resume};",
    player.slice(seamStart,seamEnd),
    player.slice(extrasStart,extrasEnd),
    player.slice(start,end),
    "return {play:playItem,open:()=>findLineButton.onclick(),owner:()=>current?.id,title:()=>nowTitle.textContent,",
    "isSwitching:()=>switching,rotate:()=>{key={};generation++;},lock:()=>{generation++;findMediaVisit++;findReady=null;clearFindLine();cancelFindMetadata?.();key=null;}};"
  ].join('\n');
  const raceView=new Function('el','playerBox','audio','document','window','ThingsChunks','Blob','URL','savePosition','notices','selected',raceBody)(
    make,realHost,media,global.document,global.window,
    {piece:({id})=>{readCount++;return gates.get(id).promise;}},
    class InertBlob {},
    {createObjectURL:()=> 'blob:synthetic-'+(++sequence),revokeObjectURL:value=>revoked.push(value)},
    ()=>saveGate?saveGate.promise:Promise.resolve(),notices,selected);
  const drain=async()=>{for(let i=0;i<10;i++)await Promise.resolve();};
  const first=raceView.play('A');await drain();assert.equal(readCount,1);
  const second=raceView.play('B');await drain();assert.equal(readCount,2);
  gates.get('B').resolve({});await drain();assert.equal(raceView.owner(),'B');
  media.onloadedmetadata();await second;
  await raceView.open();
  const bp=by(realHost,'audiobook-find-line');
  await tickFile(by(bp,'audiobook-find-transcript'),source);
  by(bp,'audiobook-find-query').value='key';button(bp,'Find').onclick();
  const beforeLate={plays:mediaPlays,notices:notices.length,selected:selected.length,revoked:revoked.length};
  gates.get('A').resolve({});await drain();
  assert.equal(raceView.owner(),'B','stale decrypt cannot replace the current audiobook');await first;
  assert.equal(raceView.owner(),'B');assert.equal(raceView.title(),'B');
  assert.equal(by(realHost,'audiobook-find-line'),bp);
  assert.equal(by(bp,'audiobook-find-results').children.length,1);
  assert.deepEqual({plays:mediaPlays,notices:notices.length,selected:selected.length,revoked:revoked.length},beforeLate);
  // A has reached metadata; B supersedes it, and retained A callbacks
  // cannot settle B or alter its switching state. The old promise settles.
  const oldWait=raceView.play('A');await drain();assert.equal(raceView.owner(),'A');
  const oldLoaded=media.onloadedmetadata,oldError=media.onerror;
  const newWait=raceView.play('B');await drain();await oldWait;
  assert.equal(raceView.owner(),'B');assert.equal(raceView.isSwitching(),true);
  const currentLoaded=media.onloadedmetadata;
  media.currentTime=3;
  const beforeMetadata={at:media.currentTime,plays:mediaPlays,notices:notices.length,selected:selected.length};
  oldLoaded();oldError();await drain();assert.equal(media.onloadedmetadata,currentLoaded);
  assert.equal(raceView.isSwitching(),true);
  assert.deepEqual({at:media.currentTime,plays:mediaPlays,notices:notices.length,selected:selected.length},beforeMetadata);
  currentLoaded();await newWait;assert.equal(raceView.isSwitching(),false);
  assert.equal(media.currentTime,2);assert.equal(mediaPlays,beforeMetadata.plays+1);
  // Re-selecting the already-playing book wins over an earlier decrypt.
  gates.set('A',deferred());
  const again=raceView.play('A');await drain();
  const resumed=raceView.play('B');await drain();media.onloadedmetadata?.();await resumed;const beforeResume=mediaPlays;
  gates.get('A').resolve({});await again;
  assert.equal(raceView.owner(),'B');assert.equal(mediaPlays,beforeResume);
  const beforeFast={reads:readCount,plays:mediaPlays};await raceView.play('B');
  assert.deepEqual({reads:readCount,plays:mediaPlays}, {reads:beforeFast.reads,plays:beforeFast.plays+1}, 'settled same-item resume does not decrypt again');
  // A play promise may finish after a newer book; its old receipt is suppressed.
  const oldPlay=raceView.play('A');await drain();
  playGate=deferred();const heldPlay=playGate;media.onloadedmetadata();await drain();
  playGate=null;const newest=raceView.play('B');await drain();media.onloadedmetadata();await newest;
  const beforePlay={plays:mediaPlays,notices:notices.length,selected:selected.length};
  heldPlay.resolve();await oldPlay;
  assert.deepEqual({plays:mediaPlays,notices:notices.length,selected:selected.length},beforePlay);
  assert.equal(raceView.owner(),'B');
  // Failed metadata leaves a source assigned, but not a playable source.
  // The same-book retry must reload rather than bless the stale duration.
  const failedPlay=raceView.play('A');const rejection=assert.rejects(failedPlay,/could not play that audio file/);
  await drain();media.currentSrc='';media.readyState=0;media.onerror();await rejection;
  await raceView.open();assert.equal(by(realHost,'audiobook-find-line'),undefined);
  const beforeRetry={reads:readCount,plays:mediaPlays};const retry=raceView.play('A');await drain();
  assert.equal(readCount,beforeRetry.reads+1);assert.equal(raceView.isSwitching(),true);
  const retryLoaded=media.onloadedmetadata;media.readyState=0;retryLoaded();await drain();
  assert.equal(raceView.isSwitching(),true);assert.equal(mediaPlays,beforeRetry.plays);
  media.readyState=1;media.currentSrc='blob:obsolete';retryLoaded();await drain();
  assert.equal(raceView.isSwitching(),true);assert.equal(mediaPlays,beforeRetry.plays);
  await raceView.open();assert.equal(by(realHost,'audiobook-find-line'),undefined);
  media.currentSrc=media.assignedSrc;retryLoaded();await retry;assert.equal(mediaPlays,beforeRetry.plays+1);
  await raceView.open();assert.ok(by(realHost,'audiobook-find-line'));
  // A failed switch (decrypt rejects) must not strand the previous,
  // still-playing book: Find reopens, extras stay live, same-item play
  // takes the fast path with no re-decrypt.
  gates.set('B',deferred());
  const failedSwitch=raceView.play('B');const switchRejection=assert.rejects(failedSwitch,/private decrypt/);
  await drain();gates.get('B').reject(new Error('private decrypt'));await switchRejection;
  assert.equal(raceView.owner(),'A','failed switch keeps previous book current');
  assert.equal(extraCtxs.at(-1).active(),true,'extras stay live for the still-playing book');
  await raceView.open();assert.ok(by(realHost,'audiobook-find-line'),'Find reopens after failed switch');
  const beforeFastA={reads:readCount,plays:mediaPlays};await raceView.play('A');
  assert.deepEqual({reads:readCount,plays:mediaPlays},{reads:beforeFastA.reads,plays:beforeFastA.plays+1},'same-item resume after failed switch does not decrypt again');
  // Same-book reload failure: A ready -> B decrypt gated (findReady
  // cleared) -> A re-selected (full re-decrypt) -> A rejects. A's old
  // source is still live, so ready state must restore all the same.
  gates.set('B',deferred());const gatedB=raceView.play('B');await drain();
  gates.set('A',deferred());const reloadA=raceView.play('A');
  const reloadRejection=assert.rejects(reloadA,/private reload/);
  await drain();gates.get('A').reject(new Error('private reload'));await reloadRejection;
  gates.get('B').resolve({});await gatedB;
  assert.equal(raceView.owner(),'A','failed same-book reload keeps A current');
  assert.equal(extraCtxs.at(-1).active(),true,'extras live after failed same-book reload');
  await raceView.open();assert.ok(by(realHost,'audiobook-find-line'),'Find reopens after failed reload');
  const beforeFastReload={reads:readCount,plays:mediaPlays};await raceView.play('A');
  assert.deepEqual({reads:readCount,plays:mediaPlays},{reads:beforeFastReload.reads,plays:beforeFastReload.plays+1},'A fast-paths after failed reload');
  // A different owner before save finishes cannot even begin decryption.
  saveGate=deferred();
  const oldOwner=raceView.play('B');const beforeOwner={reads:readCount,notices:notices.length};
  raceView.rotate();saveGate.resolve();await oldOwner;
  assert.deepEqual({reads:readCount,notices:notices.length},beforeOwner);
  assert.ok(extraAttaches.includes('A')&&extraAttaches.includes('B'),'existing player extras attach for successful current source');

  // Actual lazy extras closure. A pending module load can only attach to
  // the matching source and same unlocked owner; current item identity alone
  // is insufficient (the same item may have been reopened).
  const scripts=[], lazyAttaches=[];
  const lazyWindow={};
  const lazyDocument={head:{append(s){scripts.push(s);}}};
  const lazyBody=[
    "const playerBox={},chapterSelect={},core={},say=()=>{},size=String,savePosition=()=>{};",
    "let key={},generation=0,current={id:'A'},findReady=current,objectUrl='blob:A',currentBlob={},switching=false,extrasAt=null;",
    "const audio={currentSrc:objectUrl,readyState:1};const findMediaReady=()=>!!objectUrl&&audio.currentSrc===objectUrl&&audio.readyState>=1;",
    player.slice(extrasStart,extrasEnd),
    "return {request:()=>extras(current),sourceSwap:()=>{objectUrl='blob:new';audio.currentSrc=objectUrl;},",
    "beginSwitch:()=>{findReady=null;},lock:()=>{generation++;key=null;findReady=null;},restore:()=>{key={};findReady=current;},",
    "switchItem:()=>{current={id:'B'};findReady=current;objectUrl='blob:B';audio.currentSrc=objectUrl;}};"
  ].join('\n');
  const lazyFactory=new Function('el','window','document',lazyBody);
  const exercise=async(change,shouldAttach)=>{
    scripts.length=0;lazyAttaches.length=0;delete lazyWindow.ThingsPrerenderedPlayer;
    const v=lazyFactory(make,lazyWindow,lazyDocument);v.request();assert.equal(scripts.length,1);
    change(v);
    lazyWindow.ThingsPrerenderedPlayer={attach:(_ctx,item)=>lazyAttaches.push(item.id)};
    scripts[0].onload();await drain();assert.deepEqual(lazyAttaches,shouldAttach);
  };
  await exercise(()=>{},['A']);
  await exercise(v=>v.sourceSwap(),[]);
  await exercise(v=>v.beginSwitch(),[]);
  await exercise(v=>v.switchItem(),[]);
  await exercise(v=>{v.lock();v.restore();},[]);

  console.log('Audiobook find-line: cue parser, explicit seek, ambiguity, literal text, bounded read, switch/close/lock and stale callbacks PASS');
})().then(()=>clearTimeout(watchdog),error=>{clearTimeout(watchdog);console.error(error);process.exitCode=1;});
