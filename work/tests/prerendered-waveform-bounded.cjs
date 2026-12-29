'use strict';
// Synthetic MP3 headers and inert decoder/DOM adapters only. Never decode
// real audio. Test the shipped preflight, bounded decoder and UI lifecycle.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const core = require('../../outputs/ThingsBook/vendor/prerendered-player.js');
const source = fs.readFileSync(path.resolve(__dirname, '../../outputs/ThingsBook/vendor/prerendered-player.js'), 'utf8');
const RATE = 48000, SAMPLES = 1152, LENGTH = 96;
const stream = (count, mono = false) => {
  const bytes = new Uint8Array(count * LENGTH);
  for (let i=0; i<count; i++) bytes.set([255,251,20,mono ? 192 : 0], i*LENGTH); // MPEG1 L3, 32kbps, 48k, no padding
  return bytes;
};
const plan = (data, duration = data.length / LENGTH * SAMPLES / RATE, kind = 'mp3') =>
  core.waveformPlan({bytes:data.length,duration,kind,data});
const bytes=stream(20), good=plan(bytes);
assert.equal(core.waveformPlan({bytes:5e6,duration:600,kind:'mp3'}).ok,false,'duration and bytes alone never authorize decoding');
assert.equal(good.ok,true);assert.equal(good.rate,RATE);assert.equal(good.channels,2);assert.equal(good.samples,20*SAMPLES);
assert.equal(good.decodedBytes,20*SAMPLES*2*4);
assert.equal(plan(stream(2,true)).channels,1);
assert.equal(plan(bytes,600,'m4b').ok,false);
assert.equal(plan(bytes,NaN).reason,'unknown-duration');
assert.equal(plan(bytes,60).reason,'duration-mismatch');
assert.equal(plan(stream(25000)).reason,'too-long-to-decode'); // 2.4 MB compressed, 230 MB source PCM
assert.equal(core.waveformInputPlan({bytes:core.WAVEFORM_MAX_BYTES+1,duration:1,kind:'mp3'}).ok,false);
for (const modify of [
  b=>b[0]=0, b=>b[1]=243, b=>b[2]=4, b=>b[2]=28, b=>b[3]=2,
  b=>b[LENGTH+2]=16, b=>b[LENGTH+3]=192
]) {
  const bad=stream(2);modify(bad);assert.equal(plan(bad).reason,'unverified-frame-stream');
}
assert.equal(plan(bytes.subarray(0,bytes.length-1)).reason,'unverified-frame-stream');
assert.equal(plan(bytes,bytes.length/LENGTH*SAMPLES/RATE,'aac').ok,false);

const deferred=()=>{let resolve,reject;const promise=new Promise((ok,no)=>{resolve=ok;reject=no;});return{promise,resolve,reject};};
const counters={created:0,closed:0,frames:0,released:0,peakQueue:0,fullDecodes:0};
let support=true,badOutput=false,outputHold=null;
class Chunk {
  constructor(value) { Object.assign(this,value);assert.equal(value.type,'key');assert.equal(value.data.byteLength,LENGTH); }
}
class Decoder {
  static async isConfigSupported(config){assert.equal(config.codec,'mp3');return {supported:support};}
  constructor(callbacks){this.callbacks=callbacks;this.state='configured';this.decodeQueueSize=0;this.pending=[];counters.created++;}
  configure(config){this.config=config;assert.equal(config.sampleRate,RATE);}
  decode(chunk){
    this.decodeQueueSize++;counters.peakQueue=Math.max(counters.peakQueue,this.decodeQueueSize);
    const held=outputHold;
    const p=Promise.resolve(held?.promise).then(()=>{
      if(this.state==='closed')return;
      this.decodeQueueSize--;
      const ordinal=counters.frames++;const decoder=this;
      this.callbacks.output({numberOfFrames:SAMPLES,numberOfChannels:badOutput?6:decoder.config.numberOfChannels,
        sampleRate:RATE,timestamp:chunk.timestamp,
        copyTo(samples,{planeIndex}){samples.fill(planeIndex===1?0.5:ordinal%2?0.25:1);},
        close(){counters.released++;}});
      this.ondequeue?.();
    });
    this.pending.push(p);
  }
  flush(){return Promise.all(this.pending);}
  close(){assert.notEqual(this.state,'closed');this.state='closed';counters.closed++;}
}

class Node {
  constructor(tag,label=''){this.tag=tag;this.textContent=label;this.children=[];this.value='';this.isConnected=true;}
  append(...children){for(const child of children){child.parent=this;child.isConnected=true;this.children.push(child);}}
  replaceChildren(...children){this.children=[];this.append(...children);}
  remove(){this.parent&&(this.parent.children=this.parent.children.filter(child=>child!==this));this.isConnected=false;}
  setAttribute(){}
  getContext(){return {clearRect(){},fillRect(){}};}
}
const all=node=>[node,...node.children.flatMap(all)],by=(node,id)=>all(node).find(n=>n.id===id);
const make=(tag,cls,label)=>new Node(tag,label);
const drain=async()=>{for(let i=0;i<30;i++)await Promise.resolve();};
async function run() {
  const peaks=await core.boundedWaveform(bytes,good,Decoder,Chunk,()=>true);
  assert.equal(peaks.length,240);assert.ok(peaks.every(n=>Number.isFinite(n)&&n>=0&&n<=1));
  assert.ok(peaks.includes(1));assert.ok(peaks.includes(0.5));
  assert.equal(counters.created,1);assert.equal(counters.closed,1);assert.equal(counters.released,20);
  assert.ok(counters.peakQueue<=8,'fixed decoder request window');
  support=false;assert.equal(await core.boundedWaveform(bytes,good,Decoder,Chunk,()=>true),null);support=true;
  assert.equal(counters.created,1,'unsupported codec does not instantiate decoder');
  badOutput=true;await assert.rejects(()=>core.boundedWaveform(bytes,good,Decoder,Chunk,()=>true));badOutput=false;
  assert.equal(counters.created,counters.closed,'bad output closes decoder');assert.equal(counters.frames,counters.released,'all AudioData closed');

  let reads=0,generation=0,held=deferred(),blob,active=true;
  const audio={currentTime:0,duration:20*SAMPLES/RATE,paused:true,volume:1,addEventListener(){},pause(){},play(){return Promise.resolve();}};
  const playerBox=new Node('section'), browser={AudioDecoder:Decoder,EncodedAudioChunk:Chunk,
    AudioContext:function(){counters.fullDecodes++;throw Error('Full decode forbidden');}};
  const sandbox={window:browser,document:{createElement:tag=>new Node(tag)},el:make,setTimeout,clearTimeout,console};
  vm.runInNewContext(source,sandbox);
  const pane=browser.ThingsPrerenderedPlayer;
  function attach(name,kind='mp3',readGate=null,size=bytes.length){
    const item={id:name,kind,bytes:size,chapters:[{title:'Synthetic',start:0}],bookmarks:[],queue:[]};
    active=true;
    blob={size,arrayBuffer(){reads++;return readGate?readGate.promise:Promise.resolve(bytes.buffer);}};
    pane.attach({audio,playerBox,chapterSelect:{value:'0'},core:{chapterAt:()=>0,formatTime:String},
      say(){},save:async()=>true,generation:()=>generation,active:()=>active,switching:()=>false,blob:()=>blob,size:String},item);
  }
  const click=()=>by(playerBox,'audiobook-waveform-show').onclick();
  const note=()=>by(playerBox,'audiobook-waveform-note').textContent;
  attach('one','mp3',held);
  const before={created:counters.created,closed:counters.closed},first=click();
  await Promise.all([click(),click()]);
  assert.equal(reads,1,'three rapid taps start just one bounded read');
  assert.equal(counters.created,before.created,'no decoder before preflight');
  held.resolve(bytes.buffer);await first;
  assert.equal(counters.created,before.created+1);assert.equal(counters.closed,before.closed+1);
  assert.equal(by(playerBox,'audiobook-waveform').hidden,false);
  assert.match(note(),/verified local MP3 frame sequence/);

  held=deferred();attach('old','mp3',held);const old=click(),expectedReads=reads;
  generation++;active=false;pane.clear();attach('new');
  await click();assert.equal(reads,expectedReads,'new owner cannot start while old read is pending');
  held.resolve(bytes.buffer);await old;
  assert.doesNotMatch(note(),/verified local MP3/);
  assert.equal(by(playerBox,'audiobook-waveform').hidden,true);

  // A decoder may have begun before the owner changes. Its late output is
  // closed and cannot paint a newly attached player or release the slot early.
  attach('late');outputHold=deferred();const heldDecode=outputHold;const current=click();
  await drain();const already=reads,started=counters.created;
  generation++;active=false;pane.clear();attach('later');await click();
  assert.equal(reads,already);heldDecode.resolve();await current;outputHold=null;
  assert.equal(counters.created,started);assert.equal(counters.created,counters.closed);
  assert.equal(counters.frames,counters.released);
  assert.equal(by(playerBox,'audiobook-waveform').hidden,true);

  attach('container','m4b');const refusedReads=reads;await click();assert.equal(reads,refusedReads);
  attach('oversize','mp3',null,core.WAVEFORM_MAX_BYTES+1);await click();assert.equal(reads,refusedReads);
  attach('unknown');audio.duration=NaN;await click();assert.equal(reads,refusedReads);audio.duration=20*SAMPLES/RATE;
  attach('no-decoder');delete browser.AudioDecoder;await click();assert.equal(reads,refusedReads);
  assert.equal(counters.fullDecodes,0,'never instantiate AudioContext full decode');
  console.log('PASS bounded waveform: strict preflight, fixed queue, no full decode, stale owner and release');
}
const watchdog=setTimeout(()=>{console.error('waveform test did not settle');process.exitCode=1;},5000);
run().then(()=>clearTimeout(watchdog),error=>{clearTimeout(watchdog);console.error(error);process.exitCode=1;});
