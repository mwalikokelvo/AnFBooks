'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const Tools = require('../../outputs/ThingsBook/vendor/pdf-photo-tools.js');
const hash = bytes => createHash('sha256').update(Uint8Array.from(bytes)).digest('hex');
const file = (name, data) => ({
  name, type:'image/png', size:data.length, lastModified:1,
  arrayBuffer:async()=>Uint8Array.from(data).buffer
});
function memoryDb(seed, {failHash, editBeforeFirstWrite}={}) {
  let durable = new Map(seed.map(row=>[row.hash,{...row}]));
  let transactions=0, writes=[], closed=0;
  const db = {
    close(){closed++;},
    transaction(_name,mode){
      transactions++;
      if (mode==='readwrite' && editBeforeFirstWrite) {
        editBeforeFirstWrite(durable); editBeforeFirstWrite=null;
      }
      let pending=0, aborted=false, error;
      const draft=new Map([...durable].map(([k,v])=>[k,{...v}]));
      const tx={error:null, objectStore:()=>store, abort(){
        if(aborted)return;aborted=true;tx.error=error;
        queueMicrotask(()=>{tx.onerror?.();tx.onabort?.();});
      }};
      function op(run){
        const req={};pending++;
        queueMicrotask(()=>{
          if(aborted)return;
          try {req.result=run(); req.onsuccess?.();}
          catch(e){error=e;req.error=e;req.onerror?.();tx.abort();}
          pending--;
          if(!pending&&!aborted)queueMicrotask(()=>{
            if(aborted)return;
            if(mode==='readwrite')durable=draft;
            tx.oncomplete?.();
          });
        });
        return req;
      }
      const write=(row,onlyNew)=>op(()=>{
        if(row.hash===failHash)throw new Error('synthetic quota');
        if(onlyNew&&draft.has(row.hash))throw new Error('duplicate');
        writes.push(row.hash);draft.set(row.hash,{...row});
      });
      const store={getAll:()=>op(()=>[...draft.values()].map(v=>({...v}))),add:row=>write(row,true),put:row=>write(row,false)};
      return tx;
    }
  };
  global.indexedDB={open(){const req={result:db};queueMicrotask(()=>req.onsuccess());return req;}};
  return {rows:()=>[...durable.values()],writes,transactions:()=>transactions,closed:()=>closed};
}
test('import writes only new rows and preserves newer prior metadata',async()=>{
  const old={hash:hash([1]),name:'existing.png',album:'Old'};
  const fresh=file('fresh.png',[2]);
  const db=memoryDb([old],{editBeforeFirstWrite(rows){rows.set(old.hash,{...old,album:'Edited'});}});
  const r=await Tools.importPhotos([file('same.png',[1]),fresh,fresh]);
  assert.equal(r.added,1);assert.equal(r.duplicates,2);
  assert.deepEqual(db.writes,[hash([2])]);
  assert.equal(db.rows().find(p=>p.hash===old.hash).album,'Edited');
  assert.equal(db.transactions(),1);
});
test('failed later insert rolls back all new rows and retry is truthful',async()=>{
  const old={hash:hash([1]),name:'existing.png',album:'Unchanged'};
  const inputs=[file('one.png',[2]),file('two.png',[3])];
  const db=memoryDb([old],{failHash:hash([3])});
  await assert.rejects(Tools.importPhotos(inputs),/synthetic quota/);
  assert.deepEqual(db.rows(),[old]);
  const retry=memoryDb(db.rows());
  const r=await Tools.importPhotos(inputs);
  assert.equal(r.added,2);assert.equal(r.duplicates,0);
  assert.deepEqual(retry.rows().map(p=>p.hash),[old.hash,hash([2]),hash([3])]);
});
test('import screen retains selections and committed receipt even if refresh fails',async()=>{
  const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
  const html=fs.readFileSync(path.join(__dirname,'../../outputs/ThingsBook/tools.html'),'utf8');
  const end=html.indexOf("$('photo-q').oninput");
  let start=html.lastIndexOf("let importingPhotos = false;",end);
  if(start<0)start=html.lastIndexOf("$('photo-import').onclick",end);
  const picker={files:[file('fixture.png',[1])]},button={};
  let calls=0,resolve,receipt='',failed='';
  const T={importPhotos(){calls++;return new Promise(r=>resolve=r);}};
  vm.runInNewContext(html.slice(start,end),{T,$:id=>id==='photo-import'?button:picker,
    refresh:async()=>{throw Error('synthetic refresh failure');},
    say:(_id,msg)=>{receipt=msg;},fail:(_id,e)=>{failed=e.message;}});
  const first=button.onclick(),second=button.onclick();
  assert.equal(calls,1);assert.equal(button.disabled,true);
  resolve({added:1,duplicates:0});await first;await second;
  assert.match(receipt,/Imported 1 new photo/);assert.match(receipt,/could not refresh/);
  assert.equal(failed,'');assert.equal(button.disabled,false);assert.equal(picker.files.length,1);
});
