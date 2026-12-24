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
export function render(ui,scope,modal,rows){
 rows.replaceChildren();
 const list=scope.owner.progress.lookups||[];
 for(const item of list){
  const row=ui.el('section','hub-note');
  const valid=()=>ui.owns(scope)&&modal.open&&row.isConnected&&rows.contains(row)&&(scope.owner.progress.lookups||[]).includes(item);
  row.append(ui.el('strong','',item.word),ui.el('blockquote','',item.sentence||''),ui.button('Open here',async()=>{if(valid()){modal.close();await ui.jump(item.location,item.paragraph||0);}}),ui.button('Remove',()=>{if(!valid())return;scope.owner.progress.lookups=scope.owner.progress.lookups.filter(entry=>entry!==item);ui.remember();render(ui,scope,modal,rows);}));
  rows.append(row);
 }
 if(!list.length)rows.append(ui.el('p','','Words you open with Define in this book will be kept here with their sentence.'));
}
