'use strict';
// Inert DOM only: run the actual lazy module with synthetic records and direct dialog close events.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
class Element {
  constructor(tag) {this.tagName=tag;this.children=[];this.parent=null;this.attrs={};this.listeners={};this.hidden=false;this.disabled=false;this.open=false;this.textContent='';this.value='';}
  get isConnected() {return this.attached===true || !!this.parent?.isConnected;}
  append(...nodes) {for(const n of nodes){n.parent=this;this.children.push(n);}}
  replaceChildren(...nodes) {for(const n of this.children)n.parent=null;this.children=[];this.append(...nodes);}
  contains(n){return this===n || this.children.some(c=>c.contains(n));}
  closest(){for(let n=this;n;n=n.parent)if(n.hidden || n.attrs.inert!==undefined || n.attrs['aria-hidden']==='true')return n;return null;}
  getClientRects(){return this.isConnected && !this.closest() ? [{}]:[];}
  setAttribute(name,value){this.attrs[name]=value;}
  focus(){}
  checkVisibility(){return !this.closest();}
  addEventListener(name,fn){(this.listeners[name] ||= []).push(fn);}
  close(){this.open=false;for(const f of this.listeners.close || [])f();}
}
function controls(host) {const all=[];function walk(n){all.push(n);for(const c of n.children)walk(c);}walk(host);return all;}
const button=(host,label)=>{const n=controls(host).find(n=>n.tagName==='button' && n.textContent===label);assert.ok(n,label);return n;};
const draft=host=>controls(host).find(n=>n.tagName==='textarea');
const host=new Element('section'),dialog=new Element('dialog');host.attached=dialog.attached=true;
let currentHost=host,opens=0;
const ownerA={},ownerB={},ownerC={};
const makeBook=title=>({id:'same-id',title,status:'reading',added:1,progress:{percent:0},highlights:[]});
const sandbox={console,key:true,ThingsTriageOwner:ownerA,books:[makeBook('Synthetic A')],
  document:{createElement:tag=>new Element(tag),getElementById:id=>id==='detail-dialog'?dialog:id==='library-triage'?currentHost:null},
  getComputedStyle:()=>({visibility:'visible'}), showDetail(id){assert.equal(id,'same-id');opens++;dialog.open=true;}};
vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../../outputs/ThingsBook/vendor/library-triage.js'),'utf8'),sandbox);
const T=sandbox.ThingsLibraryTriage;
const open=host=>button(host,'Open book details');
const confirm=host=>button(host,'Confirm');
const visit=host=>{const a=open(host);assert.equal(a.disabled,false,'new visit must be available without unrelated refresh');a.onclick();const y=confirm(host);assert.equal(y.parent.hidden,false);y.onclick();return {a,y};};
T.refresh();
button(host,'Draft a progress note').onclick();draft(host).value='edited synthetic draft';draft(host).oninput();
const first=visit(host);assert.equal(opens,1);assert.equal(first.a.disabled,true);first.y.onclick();assert.equal(opens,1);
// Direct close: no other render/refresh, no auto-open, same-owner draft maintained.
dialog.close();assert.equal(opens,1);assert.notEqual(open(host),first.a,'closing details renews the actual mounted snapshot');assert.equal(draft(host).value,'edited synthetic draft');
first.a.onclick();first.y.onclick();assert.equal(opens,1,'old detached handler never replays');
const second=visit(host);assert.equal(opens,2);assert.equal(dialog.listeners.close.length,1,'one direct listener');
draft(host).value='';draft(host).oninput();dialog.close();assert.equal(draft(host).value,'');assert.equal(draft(host).parent.hidden,false,'empty edited draft survives');
const thirdRow=open(host);dialog.close();assert.equal(open(host),thirdRow,'unrelated/repeated close does not remount');
// An already-remounted generation while the detail is up must not be replaced by close.
visit(host);T.refresh();const current=open(host);dialog.close();assert.equal(open(host),current);assert.equal(opens,3);
// Close delivery while still open is ignored, preserving the current visit for real close.
visit(host);const before=open(host);for(const f of dialog.listeners.close)f();assert.equal(open(host),before);dialog.close();assert.notEqual(open(host),before);assert.equal(opens,4);
// Hidden panel cannot trigger a new snapshot; ordinary explicit refresh still recovers it.
visit(host);const hiddenRow=open(host);host.attrs.inert='';dialog.close();assert.equal(open(host),hiddenRow);delete host.attrs.inert;T.refresh();assert.equal(opens,5);
// Lock and reset clears draft and pending visit; stale close cannot repopulate.
const pending=visit(host);sandbox.ThingsTriageOwner=null;T.reset();sandbox.key=false;dialog.close();assert.equal(host.children.length,0);assert.equal(host.hidden,true);pending.a.onclick();pending.y.onclick();assert.equal(opens,6);
// New owner with same book ID cannot be remounted by the old close event.
sandbox.key=true;sandbox.ThingsTriageOwner=ownerB;sandbox.books=[makeBook('Synthetic B')];T.refresh();visit(host);
sandbox.ThingsTriageOwner=ownerC;sandbox.books=[makeBook('Synthetic C')];T.refresh();const otherOwner=open(host);dialog.close();assert.equal(open(host),otherOwner);assert.equal(opens,7);assert.equal(draft(host).parent.hidden,true);
// Detached/replaced host cannot be revived, even if owner remains unchanged.
visit(host);const newHost=new Element('section');newHost.attached=true;host.attached=false;currentHost=newHost;dialog.close();assert.equal(newHost.children.length,0);assert.equal(opens,8);T.refresh();assert.equal(open(newHost).disabled,false);assert.equal(dialog.listeners.close.length,1);
console.log('library triage fresh visit: actual lazy mount, direct close, consumed tickets, draft and owner fences PASS');
