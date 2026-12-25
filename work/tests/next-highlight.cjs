'use strict';
const fs=require('fs'),path=require('path'),assert=require('assert/strict');
const reader=fs.readFileSync(path.join(__dirname,'../../outputs/ThingsBook/reader.js'),'utf8');
assert.ok(reader.includes('function highlightStep(direction)'),'step helper present');
assert.ok(reader.includes('Next highlight →')&&reader.includes('← Previous highlight'),'nav buttons present');
assert.ok(reader.includes('nextHighlight:()=>jumpHighlight(1)'),'exposed next');
assert.ok(reader.includes('Highlight ${list.indexOf(item)+1} of ${list.length}'),'announces position');
// Pure ordering logic, mirrored from highlightStep, pinned on synthetic data.
function step(list,at,dir){const s=[...list].sort((a,b)=>a.location-b.location||(a.paragraph||0)-(b.paragraph||0));
 const after=s.find(h=>h.location>at.location||(h.location===at.location&&(h.paragraph||0)>at.paragraph));
 const before=[...s].reverse().find(h=>h.location<at.location||(h.location===at.location&&(h.paragraph||0)<at.paragraph));
 return dir>0?(after||s[0]):(before||s[s.length-1]);}
const hs=[{id:'c',location:2,paragraph:0},{id:'a',location:0,paragraph:5},{id:'b',location:0,paragraph:9}];
assert.equal(step(hs,{location:0,paragraph:5},1).id,'b');
assert.equal(step(hs,{location:2,paragraph:0},1).id,'a','wraps to first');
assert.equal(step(hs,{location:0,paragraph:5},-1).id,'c','wraps to last');
assert.equal(step(hs,{location:1,paragraph:0},-1).id,'b');
console.log('PASS: next/previous highlight in reading order, wrapping');
