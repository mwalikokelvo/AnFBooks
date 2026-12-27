'use strict';
const assert=require('node:assert/strict');
(async()=>{
  const {estimate,pickBooks,bookTags}=await import('../../outputs/ThingsBook/vendor/local-book-picker.mjs');
  const b=(id,pages,tags=[],status='unread',progress)=>({id,title:id,pages,tags,status,progress});
  const rows=[
    b('A',100,[' Calm ','Fast'],'reading',{percent:60}),
    b('B',60,['Calm','Fast']),b('C',20,['calming','Fast']),b('D',10,['Calm','Fast','Romance']),
    b('E',10,['Calm','Fast','DNF']),b('E2',10,['Calm','Fast','did-not-finish']),
    b('E3',10,['Calm','Fast','Did Not Finish']),b('F',10,['Calm','Fast'],'finished'),
    b('G',50,['Calm','Fast'],'reading'),b('H',undefined,['Calm','Fast']),b('I',1,['Calm','Fast'],'reading',{percent:100}),
    b('J',41,['Calm','Fast']),b('K',20,['Calm','Fast'])
  ];
  assert.deepEqual(estimate(rows[0]),{pages:40,minutes:60});
  assert.deepEqual(estimate(b('edge',101,[],'reading',{percent:50})),{pages:51,minutes:76});
  for(const pages of [NaN,0,Infinity,-5,'50',undefined]) assert.equal(estimate(b('x',pages)),null);
  for(const percent of [NaN,-1,Infinity,101,'50',undefined]) assert.equal(estimate(b('x',10,[],'reading',{percent})),null);
  assert.deepEqual(pickBooks(rows,{pages:40,minutes:60,include:['calm','FAST'],exclude:['romance']}).map(x=>x.book.id),['K','A']);
  assert.deepEqual(pickBooks(rows,{pages:40,minutes:59,include:['calm','Fast'],exclude:['romance']}).map(x=>x.book.id),['K']);
  assert.deepEqual(pickBooks(rows.reverse(),{pages:60,minutes:90,include:['calm','Fast'],exclude:['romance']}).map(x=>x.book.id),['K','A','J']);
  assert.equal(pickBooks([rows.find(x=>x.id==='G')])[0].estimate,null);
  assert.deepEqual(pickBooks(rows,{include:['calm','not-a-tag']}),[]);
  assert.deepEqual(pickBooks([b('abandoned',1,['did-not-finish']),b('still-reading',2,['did-not-finish-yet'])]).map(x=>x.book.id),['still-reading']);
  assert.ok(bookTags(rows).includes('calm'));
  for(const limit of [0,NaN,Infinity,-1,'60']) assert.throws(()=>pickBooks(rows,{pages:limit}),RangeError);
  console.log('local picker: exact compound limits and tags, unknowns, deterministic cap, strict filters PASS');
})().catch(e=>{console.error(e);process.exitCode=1;});
