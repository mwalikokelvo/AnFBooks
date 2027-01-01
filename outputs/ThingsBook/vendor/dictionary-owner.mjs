// The dictionary letter cache contains public bundled data. Reader-specific
// selection and results are valid only while their captured owner lives.
function definitionNodes(el,entry){
 return [el('p','',entry?.definitions?.join('\n\n')||'This word is not in the bundled dictionary.'),el('p','',entry?.synonyms?.length?'Related words: '+entry.synonyms.join(', '):'')];
}
export async function define(ui,scope,{word:raw,sentence,paragraph},rememberDialog){
 if(!ui.owns(scope))return;
 if(/\s/.test(raw.trim()))throw new Error('Select one English word.');
 const word=raw.trim().toLowerCase().replace(/[^a-z'-]/g,'');
 if(!word||word.length>80)throw new Error('Select a single English word.');
 const data=await ui.dictionaryLetter(/^[a-z]/.test(word)?word[0]:'other');
 if(!ui.owns(scope))return;
 const owner=scope.owner;
 owner.progress.lookups=SanctuaryCore.addLookup(owner.progress.lookups,{word,sentence,location:scope.location,paragraph,created:Date.now()});
 ui.remember();
 const dictionary=ui.dialog('definition-'+Date.now(),word);
 dictionary.append(...definitionNodes(ui.el,data[word]));
 dictionary.addEventListener('close',()=>dictionary.remove(),{once:true});
 rememberDialog(dictionary);dictionary.showModal();
}
export async function search(ui,scope,raw,visible,result){
 if(!ui.owns(scope)||!visible())return;
 const word=raw.trim().toLowerCase();
 if(!/^[a-z][a-z'-]{0,79}$/.test(word))throw new Error('Enter one English word.');
 const entries=await ui.dictionaryLetter(word[0]);
 if(ui.owns(scope)&&visible())result.replaceChildren(...definitionNodes(ui.el,entries[word]||entries[word.replace(/s$/,'')]));
}
export async function makeRecallCard(ui,scope,item,valid){
 if(!valid())return;
 const word=item.word,sentence=item.sentence;
 if(typeof word!=='string'||!/^[a-z][a-z'-]{0,79}$/.test(word)||typeof sentence!=='string'||!sentence.trim()||sentence.length>300||!Number.isSafeInteger(item.location)||item.location<0){ui.toast('This lookup has no usable saved context.');return;}
 const edge="[^\\p{L}\\p{M}\\p{N}'’‐‑-]";const pattern=new RegExp('(^|'+edge+')('+word+')(?=$|'+edge+')','giu');
 const front=sentence.replace(pattern,(_,prefix)=>prefix+'[…]');
 if(front===sentence){ui.toast('This lookup has no usable saved context.');return;}
 const back=word+' — '+sentence;
 try{
  await ui.updateBook(scope.owner.id,book=>{
   const cards=book.flashcards||[];
   if(cards.some(c=>c.front===front&&c.back===back&&c.location===item.location))throw new Error('Already in Daily recall.');
   if(cards.length>=1000)throw new Error('This book has reached 1000 cards.');
   return {flashcards:[...cards,{id:crypto.randomUUID(),front,back,location:item.location,created:Date.now(),schedule:FSRS.createEmptyCard(new Date()),reviews:[]}]};
  },valid);
  if(valid())ui.toast('Card saved in your encrypted library. Find it in Daily recall.');
 }catch(e){if(valid())ui.toast(e.message==='Already in Daily recall.'||e.message==='This book has reached 1000 cards.'?e.message:'Could not save the recall card.');}
}
export function render(ui,scope,modal,rows){
 rows.replaceChildren();
 const due=dueVocab(scope.owner).length;
 const tools=ui.el('div','hub-export');
 tools.append(ui.button('Review due vocab'+(due?' ('+due+')':''),()=>renderReview(ui,scope,modal,rows)));
 for(const type of ['TSV','JSON'])tools.append(ui.button('Export vocab '+type,()=>{
  const output=exportVocab(scope.owner,type);
  if(!output.count){ui.toast('No vocab cards to export yet. Make a recall card first.');return;}
  ui.download('AnF-Books-vocab.'+output.extension,output.text,output.mime,output.count);
 }));
 const list=scope.owner.progress.lookups||[];
 for(const item of list){
  const row=ui.el('section','hub-note');
  const valid=()=>ui.owns(scope)&&modal.open&&row.isConnected&&rows.contains(row)&&(scope.owner.progress.lookups||[]).includes(item);
  row.append(ui.el('strong','',item.word),ui.el('blockquote','',item.sentence||''),ui.button('Open here',async()=>{if(valid()){modal.close();await ui.jump(item.location,item.paragraph||0);}}),ui.button('Make recall card',()=>makeRecallCard(ui,scope,item,valid)),ui.button('Remove',()=>{if(!valid())return;scope.owner.progress.lookups=scope.owner.progress.lookups.filter(entry=>entry!==item);ui.remember();render(ui,scope,modal,rows);}));
  rows.append(row);
 }
 if(!list.length)rows.append(ui.el('p','','Words you open with Define in this book will be kept here with their sentence.'));
 rows.append(tools);
}

// Lookup vocab SRS: cards made above are reviewed here, in the same
// looked-up-words dialog, so due review and export live where the words
// were saved. Everything stays on-device; export is a file the reader
// explicitly saves, never an upload.
const validCard=card=>card&&typeof card.id==='string'&&typeof card.front==='string'&&card.front.trim()&&typeof card.back==='string'&&card.back.trim()&&card.schedule&&Number.isFinite(new Date(card.schedule.due).getTime());
export function dueVocab(book,now=new Date()){
 const at=now.getTime();
 return (Array.isArray(book?.flashcards)?book.flashcards:[]).filter(validCard)
  .filter(card=>new Date(card.schedule.due).getTime()<=at)
  .sort((a,b)=>new Date(a.schedule.due)-new Date(b.schedule.due));
}
// One grade per card in flight: a double-tap (or two grade buttons hit
// before the save lands) must not persist two reviews for one showing.
const grading=new Set();
export async function gradeVocab(ui,scope,cardId,rating,valid,now=new Date()){
 if(!valid()||![1,2,3,4].includes(rating))return false;
 const lock=scope.owner.id+':'+cardId;
 if(grading.has(lock))return false;
 grading.add(lock);
 try{
  const next=await ui.updateBook(scope.owner.id,book=>{
   const cards=Array.isArray(book.flashcards)?book.flashcards:[];
   const card=cards.find(item=>item?.id===cardId);
   if(!validCard(card))throw new Error('Card no longer available.');
   const schedule={...card.schedule,due:new Date(card.schedule.due),last_review:card.schedule.last_review?new Date(card.schedule.last_review):undefined};
   const result=FSRS.fsrs({enable_fuzz:false}).repeat(schedule,now)[rating];
   const graded={...card,schedule:result.card,reviews:[...(Array.isArray(card.reviews)?card.reviews:[]),{...result.log,rating}]};
   return {flashcards:cards.map(item=>item?.id===cardId?graded:item)};
  },valid);
  if(next&&Array.isArray(next.flashcards))scope.owner.flashcards=next.flashcards;
  return valid();
 }catch(e){if(valid())ui.toast(e.message==='Card no longer available.'?e.message:'Could not save that grade.');return false;}
 finally{grading.delete(lock);}
}
export function exportVocab(book,type){
 if(!['TSV','JSON'].includes(type))throw new Error('Choose TSV or JSON.');
 const cards=(Array.isArray(book?.flashcards)?book.flashcards:[]).filter(validCard);
 const rows=cards.map(card=>({front:card.front,back:card.back,bookTitle:String(book?.title||''),bookAuthor:String(book?.author||''),location:Number.isSafeInteger(card.location)&&card.location>=0?card.location:0,due:new Date(card.schedule.due).toISOString(),reviews:Array.isArray(card.reviews)?card.reviews.length:0}));
 if(type==='JSON')return {text:JSON.stringify(rows,null,2),extension:'json',mime:'application/json',count:rows.length};
 const cell=value=>String(value).replace(/[\t\r\n]+/g,' ');
 const text=rows.map(row=>[row.front,row.back,row.bookTitle,'Chapter '+(row.location+1)].map(cell).join('\t')).join('\n');
 return {text,extension:'tsv',mime:'text/tab-separated-values;charset=utf-8',count:rows.length};
}
export function renderReview(ui,scope,modal,rows,skipped=new Set()){
 rows.replaceChildren();
 const due=dueVocab(scope.owner).filter(card=>!skipped.has(card.id));
 const back=ui.button('Back to looked-up words',()=>render(ui,scope,modal,rows));
 if(!due.length){rows.append(ui.el('p','','No vocab cards are due in this book right now.'),back);return;}
 const card=due[0];
 const row=ui.el('section','hub-note');
 const valid=()=>ui.owns(scope)&&modal.open&&row.isConnected&&rows.contains(row);
 row.append(ui.el('small','',due.length+' due in this book'),ui.el('blockquote','',card.front));
 const answer=ui.el('p','',card.back);answer.hidden=true;
 const grades=ui.el('div','hub-export');grades.hidden=true;
 let busy=false;
 for(const [label,rating] of [['Again',1],['Hard',2],['Good',3],['Easy',4]])
  grades.append(ui.button(label,async()=>{if(busy)return;busy=true;for(const b of grades.children)b.disabled=true;skip.disabled=true;
   try{if(await gradeVocab(ui,scope,card.id,rating,valid))renderReview(ui,scope,modal,rows,skipped);}
   finally{busy=false;for(const b of grades.children)b.disabled=false;skip.disabled=false;}}));
 const reveal=ui.button('Show answer',()=>{if(!valid())return;answer.hidden=false;grades.hidden=false;reveal.hidden=true;});
 const skip=ui.button('Skip for now',()=>{if(!valid())return;skipped.add(card.id);renderReview(ui,scope,modal,rows,skipped);});
 row.append(reveal,answer,grades,skip,back);
 rows.append(row);
}
