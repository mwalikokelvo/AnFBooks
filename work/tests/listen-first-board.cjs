'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const {spawnSync}=require('node:child_process');
const root = path.resolve(__dirname,'..','..');
const core = require(path.join(root,'outputs/ThingsBook/vendor/prerendered.js'));
const ch = (index,state,words=1500) => ({index,state,words});

// Not-ready starts in chapter order; status-only rendered chapters must be
// brought back, never charged anew or counted as playable.
let b=core.listenFirst([ch(0,'queued'),ch(1,'queued'),ch(2,'exported')]);
assert.equal(b.canStart,false);
assert.deepEqual(b.renderOrder,[0,1,2]);
assert.match(b.verdict,/Render chapter 1 (next|first)/);
assert.match(b.verdict,/unverified/);
b=core.listenFirst([ch(0,'rendered'),ch(1,'queued'),ch(2,'ready')]);
assert.equal(b.canStart,false);
assert.equal(b.readyCount,1);
assert.deepEqual(b.renderOrder,[1]);
assert.deepEqual(b.importOrder,[0]);
assert.equal(b.remainingRenderSeconds,1500*core.SECONDS_PER_WORD);
assert.match(b.verdict,/Bring back chapter 1 and its receipt/);
assert.doesNotMatch(b.verdict,/Render chapter 1/);

// Contiguous buffer excludes the later ready chapter past the gap. An
// unknown position or duration is explicitly a chapter-start estimate.
b=core.listenFirst([ch(0,'ready'),ch(1,'rendered'),ch(2,'ready')]);
assert.equal(b.readyRun,1);
assert.equal(b.bufferMinutes,10);
assert.equal(b.stallChapter,1);
assert.equal(b.stallAfterMinutes,null);
assert.equal(b.keepsUp,false);
assert.match(b.verdict,/actual remaining time unknown/);
assert.match(b.verdict,/beyond the gap/);
assert.deepEqual(b.renderOrder,[]);
assert.equal(b.remainingRenderSeconds,0);
assert.match(b.verdict,/Bring back chapter 2/);
b=core.listenFirst([ch(0,'ready'),ch(1,'queued',100)],0,{index:0,seconds:590,duration:600,speed:1});
assert.ok(Math.abs(b.bufferMinutes-10/60)<1e-8);
assert.equal(b.keepsUp,false);
assert.match(b.verdict,/saved position/);
assert.match(b.verdict,/Expect a wait/);
b=core.listenFirst([ch(0,'ready'),ch(1,'queued',1)],0,{index:0,seconds:100,duration:600,speed:2});
assert.equal(b.bufferMinutes,250/60);
assert.equal(b.keepsUp,true);
assert.match(b.verdict,/not a live guarantee/);
b=core.listenFirst([ch(0,'ready'),ch(1,'queued',1)],0,{index:0,seconds:100});
assert.equal(b.keepsUp,false);
assert.match(b.verdict,/live keep-up is unverified/);
b=core.listenFirst([ch(0,'ready'),ch(1,'queued',100)],0,{index:0,seconds:600,duration:600,speed:1});
assert.equal(b.bufferMinutes,10,'at the end the actual player resumes from the beginning');
b=core.listenFirst([ch(0,'ready'),ch(1,'queued',10)],0,{index:0,seconds:900,duration:600,speed:1});
assert.equal(b.bufferKnown,false);
assert.equal(b.keepsUp,false);

// Mid-book wraps earlier gaps last. If ready through the end there is no
// false stall caused by a gap behind the listener.
b=core.listenFirst([ch(0,'queued'),ch(1,'ready'),ch(2,'ready'),ch(3,'queued'),ch(4,'queued')],1);
assert.equal(b.readyRun,2);
assert.deepEqual(b.renderOrder,[3,4,0]);
assert.equal(b.stallChapter,3);
b=core.listenFirst([ch(0,'queued'),ch(1,'ready'),ch(2,'ready')],1);
assert.equal(b.stallChapter,null);
assert.match(b.verdict,/Ready through the end; earlier gaps/);
b=core.listenFirst([ch(0,'ready'),ch(1,'ready')]);
assert.equal(b.allReady,true);
assert.deepEqual(b.renderOrder,[]);
assert.match(b.verdict,/Whole book ready/);
assert.equal(core.listenFirst([]).canStart,false);
assert.equal(core.listenFirst(null).canStart,false);
assert.equal(core.listenFirst([{state:'ready'}]).bufferMinutes,0);

// Match only receipt-verified local audiobook metadata for this job and
// exact chapter, not a different job, voice or unrelated audiobook.
const helper=require(path.join(root,'outputs/ThingsBook/vendor/listen-first.js'));
const job={id:'job',bookId:'book',voice:{id:'voice'},chapters:[
  {...ch(0,'ready'),audiobookId:'a'},{...ch(1,'ready'),audiobookId:'b'},{...ch(2,'queued')}]};
const item=(id,index,lastPlayed)=>({id,narration:{jobId:'job',bookId:'book',chapterIndex:index},
  receipt:{verified:true,narratorId:'voice'},position:590,duration:600,speed:1,lastPlayed});
const a=item('a',0,1), recent=item('b',1,2);
const wrongVoice={...recent,lastPlayed:101,receipt:{verified:true,narratorId:'different'}};
const wrong={...recent,lastPlayed:99,narration:{...recent.narration,jobId:'other'}};
const unverified={...recent,lastPlayed:100,receipt:{verified:false,narratorId:'voice'}};
assert.equal(helper.playbackForJob(job,[wrong,unverified,wrongVoice]),null);
let p=helper.playbackForJob(job,[wrong,a,recent,unverified]);
assert.deepEqual(p,{index:1,seconds:590,duration:600,speed:1});
assert.equal(helper.playbackForJob(job,[recent],a).index,0);
b=core.listenFirst(job.chapters,p.index,p);
assert.equal(b.readyRun,1);
assert.ok(b.bufferMinutes<1);
assert.equal(b.keepsUp,false);
const source=fs.readFileSync(path.join(root,'outputs/ThingsBook/vendor/prerendered.js'),'utf8');
assert.match(source,/script.src='vendor\/listen-first.js'/);
assert.match(source,/const board = boardFor\(job\)/);
assert.match(source,/listenFirst: \{renderOrder: boardFor\(job\)/);
assert.doesNotMatch(fs.readFileSync(path.join(root,'outputs/ThingsBook/index.html'),'utf8'),/src="vendor\/listen-first.js"/);

// Test the real shipped Python dry-run, not a toy ordering function. Fixtures
// are inert text/bytes; no audio engine, rendering, media or output writes.
const sha=s=>crypto.createHash('sha256').update(s).digest('hex');
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'listen-first-plan-'));
try {
  const chapters=[0,1,2].map(index=>({index,title:'Fixture '+index,text:'inert fixture '+index,sha256:sha('inert fixture '+index)}));
  const pack={schema:'anf-narration-job/1',jobId:'fixture-job',book:{title:'Fixture'},narrator:{id:'fixture',label:'Fixture'},chapters};
  fs.writeFileSync(path.join(tmp,'reference'),'inert placeholder, never audio');
  const out=path.join(tmp,'out'),pkg=path.join(tmp,'job.json');
  function dry(order,extra=[]) {
    fs.writeFileSync(pkg,JSON.stringify(order===undefined?pack:{...pack,listenFirst:{renderOrder:order}}));
    return spawnSync(process.platform==='win32'?'python':'python3',[path.join(root,'work/prerender/prerender.py'),'--job-package',pkg,
      '--engine-name','fixture','--reference',path.join(tmp,'reference'),'--out-dir',out,'--dry-run',...extra],{encoding:'utf8'});
  }
  function expect(order,extra,re) {
    const actual=dry(order,extra);
    assert.equal(actual.status,0,actual.stderr);
    assert.match(actual.stdout,re);
    assert.equal(fs.existsSync(out),false);
  }
  expect([2,0],['--max-chapters','1'],/planned new rendering this run: chapters 3\./);
  expect([2,0],[],/chapters 3, 1\./);
  expect([],[],/chapters none\./);
  expect(undefined,['--max-chapters','1'],/chapters 1\./);
  expect([2,0],['--all-chapters'],/chapters 1, 2, 3\./);
  // An already-verified local file does not consume --max-chapters.
  // Inert fake bytes are enough for receipt matching; no media is decoded.
  fs.mkdirSync(out);
  const bytes='fake receipt fixture, not audio';
  fs.writeFileSync(path.join(out,'003-Fixture-2.m4b'),bytes);
  fs.writeFileSync(path.join(out,'003-Fixture-2.anf-receipt.json'),JSON.stringify({
    schema:core.SCHEMA,job:{id:pack.jobId,chapterIndex:2,chapterSha256:chapters[2].sha256},
    audio:{bytes:Buffer.byteLength(bytes),sha256:sha(bytes)}
  }));
  let completed=dry([2,0],['--max-chapters','1']);
  assert.equal(completed.status,0,completed.stderr);
  assert.match(completed.stdout,/Chapter 3 already rendered/);
  assert.match(completed.stdout,/planned new rendering this run: chapters 1\./);
  assert.equal(fs.readdirSync(out).length,2,'dry-run writes no state or media');
  fs.rmSync(out,{recursive:true,force:true});
  for(const invalid of [[0,0],[9],[-1],[true],['1'],null,{}]) {
    const actual=dry(invalid);
    assert.notEqual(actual.status,0,JSON.stringify(invalid));
    assert.match(actual.stderr,/Invalid listen-first render order/);
  }
  assert.equal(fs.existsSync(out),false);
} finally {fs.rmSync(tmp,{recursive:true,force:true});}
console.log('listen-first-board: all assertions passed');
