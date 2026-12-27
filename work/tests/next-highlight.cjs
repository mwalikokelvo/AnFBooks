'use strict';
const fs=require('fs'),path=require('path'),assert=require('assert/strict');
const reader=fs.readFileSync(path.join(__dirname,'../../outputs/ThingsBook/reader.js'),'utf8');
assert.ok(reader.includes('Next highlight →')&&reader.includes('← Prev highlight'),'nav buttons present');
async function exercise(source){
  const section=source.slice(source.indexOf('  async function jumpToSavedPlace(item)'),source.indexOf('  function renderNotes()'));
  const run=new Function('assert',`return (async()=>{let session,epoch=0,seen=[],defer=null,bookmarkJump=null;const window={};const q=()=>({value:'device'}),markReturnPoint=()=>{},stop=()=>{},scheduleSave=()=>{},say=()=>{};const passages=()=>Array.from({length:12},()=>({textContent:'synthetic passage',querySelectorAll:()=>['a','b','c'].map(highlight=>({dataset:{highlight}}))}));let showLocation=async location=>{if(typeof clearHighlightCursor==='function')clearHighlightCursor();const owner=session;owner.location=location;if(defer)await defer;owner.loading=false;};const revealPassage=node=>{seen.push(node?.dataset?.highlight||session.paragraph);};
  ${section}
  let visited=[];const actualJump=jumpToSavedPlace;jumpToSavedPlace=async item=>{visited.push(item.id);return actualJump(item);}; const make=()=>({location:0,paragraph:4,highlights:[{id:'b',location:0,paragraph:5,start:10,end:12},{id:'a',location:0,paragraph:5,start:0,end:2},{id:'c',location:0,paragraph:9,start:1,end:3}]});
  session=make();for(let i=0;i<4;i++)await jumpHighlight(1);assert.deepEqual(visited,['a','b','c','a']);assert.deepEqual(seen,['a','b','c','a']);session=make();visited=[];for(let i=0;i<4;i++){await jumpHighlight(1);session.paragraph=3;}assert.deepEqual(visited,['a','b','c','a']);
  const reverse=[];for(let i=0;i<3;i++){await jumpHighlight(-1);reverse.push(session.highlightCursor);session.paragraph=3;}assert.deepEqual(reverse,['c','b','a']);
  clearHighlightCursor();session.paragraph=8;await jumpHighlight(1);assert.equal(session.highlightCursor,'c');
  session.highlights=session.highlights.filter(h=>h.id!=='c');clearHighlightCursor();await jumpHighlight(1);assert.equal(session.highlightCursor,'a');
  let resolve;defer=new Promise(r=>resolve=r);const old=session,late=jumpHighlight(1);session=make();const count=seen.length;resolve();await late;assert.equal(seen.length,count);assert.equal(session.highlightCursor,undefined);assert.equal(old.highlightPending,false);
  defer=new Promise(r=>resolve=r);const cancelled=jumpHighlight(1);clearHighlightCursor();resolve();await cancelled;assert.equal(seen.length,count);assert.equal(session.highlightCursor,null);
  })()`);await run(assert);
}
exercise(reader).then(()=>console.log('PASS: actual highlight order, scroll, manual reset, removal and stale owner'),e=>{console.error(e);process.exitCode=1;});
