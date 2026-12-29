'use strict';
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url');
const dir=path.resolve(__dirname,'../../outputs/ThingsBook');
const source=name=>fs.readFileSync(path.join(dir,name),'utf8');
const line=(name,prefix)=>{const found=source(name).split('\n').find(x=>x.trimStart().startsWith(prefix));assert.ok(found,prefix);return found;};
(async()=>{
 global.FSRS=require(path.join(dir,'vendor/fsrs.js')); global.crypto??=require('node:crypto').webcrypto;
 const mod=await import(pathToFileURL(path.join(dir,'vendor/dictionary-owner.mjs')));
 const messages=[],puts=[],owner={id:'b',location:2,progress:{lookups:[]}};
 const item={word:'quiet',sentence:'A quiet morning.',location:2};owner.progress.lookups=[item];
 const secret={},modal={open:true},rows={children:[],replaceChildren(){this.children=[];},append(x){this.children.push(x);},contains(x){return this.children.includes(x);}};
 const create=(tag,cls,text)=>({tag,text,isConnected:true,children:[],append(...c){this.children.push(...c);}});
 const button=(label,action)=>({label,action});
 let heldSeal=null,sealEntered=false,failTransaction=false;
 const context={key:secret,current:owner,lookupEpoch:3,window:{ThingsNoteIntegrityLocked:false},q:id=>id==='app'?{inert:false}:modal,metadataQueue:Promise.resolve(),books:[{id:'b',flashcards:[]}],getRecord:async()=>({}),seal:async bytes=>{sealEntered=true;if(heldSeal)await heldSeal;return bytes;},encoder:new TextEncoder(),transaction:async(stores,cb)=>{const staged=[];cb({objectStore:()=>({put:r=>staged.push(JSON.parse(Buffer.from(r.meta).toString()))})});if(failTransaction)throw new Error('synthetic abort');puts.push(...staged);},refreshLibrary(){}};
 vm.createContext(context);vm.runInContext(line('app.js','async function updateBook(')+'\n'+line('vendor/sanctuary.js','const owns=o=>')+'\nthis.lookupOwns=o=>owns(o)&&!window.ThingsNoteIntegrityLocked;',context);
 const scope={owner,secret,epoch:3,location:2};
 const ui={el:create,button,owns:context.lookupOwns,toast:x=>messages.push(x),updateBook:(...args)=>context.updateBook(...args)};
 const rowButton=()=>{mod.render(ui,scope,modal,rows);return rows.children[0].children.find(x=>x.label==='Make recall card');};
 const action=rowButton();assert.ok(action);await Promise.all([action.action(),action.action()]);assert.equal(puts.length,1);
 const card=puts[0].flashcards[0];assert.equal(card.front,'A […] morning.');assert.equal(card.back,'quiet — A quiet morning.');assert.equal(card.location,2);assert.deepEqual(card.reviews,[]);assert.ok(new Date(card.schedule.due).getTime()<=Date.now());
 const result=FSRS.fsrs({enable_fuzz:false}).repeat({...card.schedule,due:new Date(card.schedule.due),last_review:card.schedule.last_review?new Date(card.schedule.last_review):undefined},new Date())[3];assert.ok(result.card.due instanceof Date);assert.ok(result.log);
 await action.action();assert.equal(puts.length,1);assert.equal(messages.at(-1),'Already in Daily recall.');
 // Same id is not same reader visit. A detached row does not act either.
 context.current={...owner};await action.action();assert.equal(puts.length,1);context.current=owner;
 rows.replaceChildren();await action.action();assert.equal(puts.length,1);
 const malformed={word:'[',sentence:'A [ morning.',location:2};owner.progress.lookups=[malformed];await rowButton().action();assert.equal(puts.length,1);assert.match(messages.at(-1),/no usable/);
 const absent={word:'missing',sentence:'A quiet morning.',location:2};owner.progress.lookups=[absent];await rowButton().action();assert.equal(puts.length,1);assert.match(messages.at(-1),/no usable/);
 for(const entry of [{word:'he',sentence:"It's what he's doing.",location:2},{word:'he',sentence:'It’s what he’s doing.',location:2},{word:'well',sentence:'Her well-being matters.',location:2},{word:'well',sentence:'Her well‑being matters.',location:2},{word:'he',sentence:'The word héhe remains.',location:2}]){
  owner.progress.lookups=[entry];await rowButton().action();assert.equal(puts.length,1);assert.match(messages.at(-1),/no usable/);
 }
 const next={word:'morning',sentence:item.sentence,location:2};owner.progress.lookups=[next];let resolve;heldSeal=new Promise(r=>resolve=r);sealEntered=false;const before=messages.length,pending=rowButton().action();while(!sealEntered)await new Promise(r=>setImmediate(r));context.window.ThingsNoteIntegrityLocked=true;resolve();await pending;assert.equal(puts.length,1);assert.equal(messages.length,before);
 context.window.ThingsNoteIntegrityLocked=false;heldSeal=null;failTransaction=true;await rowButton().action();assert.equal(puts.length,1);assert.equal(context.books[0].flashcards.length,1);assert.equal(messages.at(-1),'Could not save the recall card.');
 failTransaction=false;await rowButton().action();assert.equal(puts.length,2);assert.equal(context.books[0].flashcards.length,2);
 console.log('Lookup recall route, FSRS, and owner/transaction fences PASS');
})().catch(e=>{console.error(e);process.exitCode=1;});
