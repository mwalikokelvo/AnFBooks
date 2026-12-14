'use strict';
// Citation drafts use only saved metadata; missing publication details stay visible.
window.ThingsCitation=(()=>{
 const clean=(v,fallback='')=>String(v??fallback).replace(/[\u0000-\u001f\u007f]/g,' ').replace(/\s+/g,' ').trim().slice(0,500)||fallback;
 // Stable key: the id's letters and digits as before; an id with none (or no id at all) gets a short hash of the whole id, so different books never share a key.
 const hash=v=>{let h=0x811c9dc5;for(let i=0;i<v.length;i++){h^=v.charCodeAt(i);h=Math.imul(h,0x01000193)>>>0;}return h.toString(16).padStart(8,'0');};
 const bibKey=book=>{const id=String(book.id??''),base=id.replace(/[^a-z0-9]/gi,'');return 'thingsbook_'+(base||(id?'x'+hash(id):'book'));};
 function format(book,style='APA',page=null){
  if(!book)return 'Missing book metadata';
  const author=clean(book.author,'Unknown author'),title=clean(book.title,'Untitled'),year=clean(book.year,'n.d.'),publisher=clean(book.publisher),edition=clean(book.edition),series=clean(book.series),isbn=clean(book.isbn),url=clean(book.url||book.doi),kind=String(style).toLowerCase();
  const hasPage=page!==null&&page!==undefined&&clean(page);
  if(kind==='bibtex'){const safe=v=>String(v).replace(/[{}\\]/g,'').replace(/[&%#_$]/g,c=>'\\'+c);
    const fields=[['title',title],['author',author],['year',year],['publisher',publisher],['edition',edition],['series',series],['isbn',isbn],['url',url]].filter(([,v])=>v).map(([k,v])=>'  '+k+' = {'+(k==='url'?String(v).replace(/[{}\\]/g,''):safe(v))+'}');
    if(hasPage)fields.push('  pages = {'+safe(clean(page).replace(/\s*[-–—]+\s*/g,'--'))+'}');
    return '@book{'+bibKey(book)+',\n'+fields.join(',\n')+'\n}';}
  const end=v=>/[.!?]$/.test(v)?v:v+'.';
  const editionNote=edition?' '+end(edition.endsWith('ed.')||/edition/i.test(edition)?edition:edition+' edition'):'';
  let text;
  if(kind==='mla')text=end(author)+' '+end(title)+(editionNote?' '+editionNote.trim():'')+(publisher?' '+publisher+',':'')+' '+end(year)+(isbn?' ISBN '+isbn+'.':'');
  else if(kind==='chicago')text=end(author)+' '+end(title)+(editionNote?' '+editionNote.trim():'')+(series?' '+end(series):'')+(publisher?' '+publisher+',':'')+' '+end(year)+(isbn?' ISBN '+isbn+'.':'');
  else text=end(author)+' ('+year+'). '+end(title+(edition?' ('+(edition.endsWith('ed.')||/edition/i.test(edition)?edition:edition+' ed.')+')':''))+(publisher?' '+end(publisher):'')+(url?' '+(url.startsWith('http')?url:'https://doi.org/'+url):'');
  if(hasPage)text+=' '+(kind==='mla'?'Page '+clean(page)+'.':kind==='chicago'?clean(page)+'.':'(p. '+clean(page)+').');
  return text;
 }
 return {format};
})();
