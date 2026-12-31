'use strict';
process.env.TZ = 'Asia/Tokyo';
const assert = require('node:assert/strict');
const test = require('node:test');
const vm = require('node:vm');
const fs = require('node:fs');
const path = require('node:path');
const SOURCE = fs.readFileSync(path.join(__dirname, '../../outputs/ThingsBook/vendor/study-plan.js'), 'utf8');

class E {
  constructor(tag) { this.tag=tag; this.children=[]; this.attrs={}; this.listeners={}; this.value=''; this.checked=false; this.style={}; this.dataset={}; this.open=false; }
  append(...xs) { this.children.push(...xs); xs.forEach(e=>{if(e&&typeof e==='object')e.parent=this;}); }
  appendChild(x) { this.append(x); }
  setAttribute(k,v) { this.attrs[k]=v; }
  addEventListener(k,f) { this.listeners[k]=f; }
  click() { this.listeners.click?.(); }
  fire(k) { this.listeners[k]?.(); }
  focus() {}
  dispatchEvent() {}
  showModal() { this.open=true; }
  close() { this.open=false; }
  remove() { if(this.parent)this.parent.children=this.parent.children.filter(x=>x!==this); }
}
const all=e=>[e,...e.children.flatMap(all)];
test('local-calendar default anchors on successful progress edit; variant label is not searched', async () => {
  let instant='2027-03-13T15:30:00Z',saved=null,fail=false,writes=0;
  class Clock extends Date { constructor(...a){super(...(a.length?a:[instant]));} }
  const body=new E('body'),search=new E('input');search.id='search';body.append(search);
  const document={body,readyState:'complete',createElement:t=>new E(t),
    createTextNode:t=>Object.assign(new E('#text'),{textContent:t}),getElementById:id=>all(body).find(e=>e.id===id)};
  const owner={};
  const bridge={owner:()=>owner,load:async()=>saved,save:async v=>{writes++;if(fail)throw Error('quota');saved=JSON.parse(JSON.stringify(v));}};
  const ctx={document,Date:Clock,localStorage:{getItem:()=>null},ThingsStudyPlanStore:bridge,Event:class{}};
  vm.runInNewContext(SOURCE,ctx);
  const sp=ctx.StudyPlan,get=fn=>{const e=all(body).find(fn);assert.ok(e);return e;},
    day=n=>get(e=>e.attrs['data-sp-done']===String(n)),start=()=>get(e=>e.id==='sp-start'),flush=()=>new Promise(r=>setImmediate(r));
  await sp.open();assert.equal(start().value,'2027-03-14');assert.equal(writes,0);
  fail=true;day(1).checked=true;day(1).fire('change');await flush();assert.equal(saved,null);assert.equal(day(1).checked,false);
  fail=false;day(1).checked=true;day(1).fire('change');await flush();assert.equal(saved.start,'2027-03-14');assert.equal(saved.done[1],true);
  instant='2027-03-14T15:30:00Z';await sp.open();assert.equal(start().value,'2027-03-14');assert.equal(day(1).checked,true);
  let ext=get(e=>e.id==='sp-ext');ext.checked=true;ext.fire('change');await flush();assert.equal(saved.start,'2027-03-14');
  get(e=>e.attrs['data-sp-find']==='Personal branding (15-day variant)').click();assert.equal(search.value,'Personal branding');
  assert.deepEqual(Array.from(sp.buildPlan('2027-03-13').slice(0,3).map(d=>d.date)),['2027-03-13','2027-03-14','2027-03-15']);
});
