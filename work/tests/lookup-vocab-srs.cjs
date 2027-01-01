'use strict';
// Lookup vocab SRS: due selection, FSRS grade persistence, skip, export.
// Cards are the ones dictionary-owner makeRecallCard saves into
// book.flashcards; this covers the review/export half of the card.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url');
const dir=path.resolve(__dirname,'../../outputs/ThingsBook');
(async()=>{
 global.FSRS=require(path.join(dir,'vendor/fsrs.js'));global.crypto??=require('node:crypto').webcrypto;
 const mod=await import(pathToFileURL(path.join(dir,'vendor/dictionary-owner.mjs')));
 const now=new Date();const day=86400000,iso=offset=>new Date(now.getTime()+offset*day).toISOString();
 const card=(id,word,due)=>({id,front:'A […] morning.',back:word+' — A '+word+' morning.',location:2,created:1,schedule:{...FSRS.createEmptyCard(new Date(due)),due:new Date(due)},reviews:[]});
 const owner={id:'b',title:'A Book',author:'An Author',location:2,progress:{lookups:[{word:'quiet',sentence:'A quiet morning.',location:2}]},
  flashcards:[card('later','later',iso(2)),card('due-b','calm',iso(-1)),card('due-a','quiet',iso(-2)),
   {id:'broken',front:'',back:'x',schedule:{due:'nope'}},null]};
 // Due only, oldest first, malformed rows ignored.
 assert.deepEqual(mod.dueVocab(owner,now).map(c=>c.id),['due-a','due-b']);
 assert.deepEqual(mod.dueVocab(null,now),[]);
 // Export: TSV is Anki-importable front/back/book/chapter; JSON keeps fields.
 const tsv=mod.exportVocab(owner,'TSV');assert.equal(tsv.count,3);
 assert.match(tsv.text,/A \[…\] morning\.\tquiet — A quiet morning\.\tA Book\tChapter 3/);
 assert.ok(!tsv.text.includes('\r'));
 const json=JSON.parse(mod.exportVocab(owner,'JSON').text);
 assert.equal(json[0].bookTitle,'A Book');assert.equal(json[0].reviews,0);assert.ok(json[0].due);
 assert.throws(()=>mod.exportVocab(owner,'CSV'),/TSV or JSON/);
 // Grading persists schedule + review log through updateBook, once.
 const messages=[];let puts=0;
 const ui={owns:()=>true,toast:x=>messages.push(x),
  updateBook:async(id,changes,guard)=>{assert.equal(id,'b');assert.ok(guard());puts++;
   const patch=changes(owner);Object.assign(owner,patch);return owner;}};
 const scope={owner};
 assert.equal(await mod.gradeVocab(ui,scope,'due-a',3,()=>true,now),true);
 assert.equal(puts,1);
 const graded=owner.flashcards.find(c=>c.id==='due-a');
 assert.equal(graded.reviews.length,1);assert.equal(graded.reviews[0].rating,3);
 assert.ok(new Date(graded.schedule.due).getTime()>now.getTime(),'grade moves due forward');
 assert.equal(graded.schedule.reps,1);
 assert.deepEqual(mod.dueVocab(owner,now).map(c=>c.id),['due-b'],'graded card leaves due set');
 // Invalid rating / unknown card / stale visit never write.
 assert.equal(await mod.gradeVocab(ui,scope,'due-b',9,()=>true,now),false);
 assert.equal(await mod.gradeVocab(ui,scope,'due-b',3,()=>false,now),false);
 assert.equal(puts,1);
 assert.equal(await mod.gradeVocab(ui,scope,'missing',3,()=>true,now),false);
 assert.match(messages.at(-1),/no longer available/);
 // Review surface: one calm card, reveal, grade buttons, one-tap skip.
 const create=(tag,cls,text)=>({tag,cls,text,hidden:false,isConnected:true,children:[],append(...c){this.children.push(...c);}});
 const rows={children:[],replaceChildren(){this.children=[];},append(x){this.children.push(x);},contains(x){return this.children.includes(x);}};
 const modal={open:true};
 const downloads=[];
 const ui2={...ui,el:create,button:(label,action)=>({label,action,hidden:false}),
  download:(...args)=>downloads.push(args)};
 mod.renderReview(ui2,scope,modal,rows);
 let row=rows.children[0];
 assert.match(row.children[0].text,/1 due/);
 const reveal=row.children.find(x=>x.label==='Show answer');assert.ok(reveal);
 const answer=row.children.find(x=>x.tag==='p');assert.equal(answer.hidden,true);
 reveal.action();assert.equal(answer.hidden,false);
 const grades=row.children.find(x=>x.cls==='hub-export');assert.equal(grades.hidden,false);
 assert.deepEqual(grades.children.map(x=>x.label),['Again','Hard','Good','Easy']);
 await grades.children[2].action();
 assert.equal(owner.flashcards.find(c=>c.id==='due-b').reviews.length,1);
 assert.match(rows.children[0].text,/No vocab cards are due/);
 // Double-grade race: two grades for one showing persist exactly one review,
 // whether fired concurrently at gradeVocab or as a UI double-tap.
 const owner2={id:'c',title:'B',author:'A',progress:{lookups:[]},
  flashcards:[card('skip-a','alpha',iso(-2)),card('skip-b','beta',iso(-1))]};
 let puts2=0;
 const ui3={...ui2,updateBook:async(id,changes,guard)=>{puts2++;await new Promise(r=>setTimeout(r,20));
   const patch=changes(owner2);Object.assign(owner2,patch);return owner2;}};
 const scope2={owner:owner2};
 const both=await Promise.all([mod.gradeVocab(ui3,scope2,'skip-a',3,()=>true,now),
  mod.gradeVocab(ui3,scope2,'skip-a',4,()=>true,now)]);
 assert.deepEqual(both.sort(),[false,true],'second concurrent grade refused');
 assert.equal(puts2,1);assert.equal(owner2.flashcards[0].reviews.length,1);
 // Skip: one tap moves to the next due card without grading or writing;
 // skipping the last due card ends the session, cards stay due for later.
 owner2.flashcards.push(card('skip-c','gamma',iso(-1)));
 mod.renderReview(ui3,scope2,modal,rows);
 row=rows.children[0];assert.match(row.children[0].text,/2 due/);
 const skipBtn=row.children.find(x=>x.label==='Skip for now');assert.ok(skipBtn);
 skipBtn.action();
 row=rows.children[0];assert.match(row.children[0].text,/1 due/);
 assert.equal(puts2,1,'skip writes nothing');
 assert.equal(owner2.flashcards.find(c=>c.id==='skip-b').reviews.length,0,'skipped card ungraded');
 // UI double-tap on Good: one save, one review, then session ends.
 row.children.find(x=>x.label==='Show answer').action();
 const grades2=row.children.find(x=>x.cls==='hub-export');
 const good=grades2.children[2];
 await Promise.all([good.action(),good.action(),grades2.children[3].action()]);
 assert.equal(puts2,2,'double-tap saves once');
 assert.equal(owner2.flashcards.find(c=>c.id==='skip-c').reviews.length,1);
 assert.ok(grades2.children.every(x=>x.disabled===false),'buttons re-enabled after save');
 assert.match(rows.children[0].text,/No vocab cards are due/);
 assert.deepEqual(mod.dueVocab(owner2,now).map(c=>c.id),['skip-b'],'skipped card still due next visit');
 // Download confirm: export is gated on an explicit unencrypted-file
 // confirm in sanctuary.js before any blob is handed to the device.
 const sanctuary=fs.readFileSync(path.join(dir,'vendor/sanctuary.js'),'utf8');
 const confirmAt=sanctuary.indexOf("confirm('Export '+count+' vocab cards as an unencrypted file");
 assert.ok(confirmAt>0,'unencrypted-export confirm present');
 assert.ok(sanctuary.indexOf('downloadBlob',confirmAt)>confirmAt,'confirm precedes download');
 assert.match(sanctuary,/if\(busy\|\|!key\)return;if\(!confirm\(/,'no export while busy or locked');
 // Looked-up words list gains review/export tools, list itself first.
 mod.render(ui2,scope,modal,rows);
 assert.equal(rows.children[0].children.find(x=>x.label==='Make recall card').label,'Make recall card');
 const tools=rows.children.at(-1);
 assert.deepEqual(tools.children.map(x=>x.label),['Review due vocab','Export vocab TSV','Export vocab JSON']);
 tools.children[1].action();assert.equal(downloads.length,1);
 assert.equal(downloads[0][0],'AnF-Books-vocab.tsv');assert.equal(downloads[0][3],3);
 console.log('Lookup vocab SRS due/grade/skip/export PASS');
})().catch(e=>{console.error(e);process.exitCode=1;});
