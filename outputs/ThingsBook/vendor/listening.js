'use strict';
window.ListeningCore=(()=>{
  const integer=value=>Math.max(0,Math.floor(Number(value)||0));
  function level(value,fallback=1){if(value===''||value==null)return fallback;const number=Number(value);return Number.isFinite(number)?Math.max(0,Math.min(1,number)):fallback;}
  function fingerprint(text){let hash=2166136261;for(let i=0;i<text.length;i++)hash=Math.imul(hash^text.charCodeAt(i),16777619);return text.length+':'+(hash>>>0).toString(16);}
  function safeOffset(text,value){let offset=Math.min(text.length,integer(value));if(offset>0&&offset<text.length&&/[\uD800-\uDBFF]/.test(text[offset-1])&&/[\uDC00-\uDFFF]/.test(text[offset]))offset--;return offset;}
  function checkpoint(position,text){return {version:1,location:integer(position.location),paragraph:integer(position.paragraph),chunk:integer(position.chunk),character:integer(position.character),fingerprint:fingerprint(text)};}
  function resume(saved,position,text,chunks){if(!saved||saved.version!==1||saved.location!==position.location||saved.paragraph!==position.paragraph||saved.fingerprint!==fingerprint(text))return {chunk:0,character:0,valid:false};const chunk=Math.min(integer(saved.chunk),Math.max(0,chunks.length-1));return {chunk,character:safeOffset(chunks[chunk]||'',saved.character),valid:true};}
  function rechunk(saved,position,text,oldChunks,newChunks){
    const old=resume(saved,position,text,oldChunks);if(!old.valid)return saved;
    const starts=chunks=>{let cursor=0;return chunks.map(chunk=>{const at=text.indexOf(chunk,cursor);if(at<0)throw Error('Narration chunks no longer match the passage');cursor=at+chunk.length;return at;});};
    const before=starts(oldChunks),after=starts(newChunks),offset=before[old.chunk]+old.character;
    let chunk=0;while(chunk+1<after.length&&after[chunk+1]<=offset)chunk++;
    return {...saved,chunk,character:safeOffset(newChunks[chunk]||'',Math.max(0,offset-after[chunk])),audioSeconds:0};
  }
  function fade(remaining,total,span=10000){return Math.max(0,Math.min(1,remaining/Math.max(1,Math.min(total,span))));}
  function pitch(value){if(value===''||value==null)return 1;const n=Number(value);return Number.isFinite(n)?Math.max(0.5,Math.min(2,Math.round(n*20)/20)):1;}
  function sleepChapters(value){const m=/^chapter([1-9])?$/.exec(String(value||''));return m?Number(m[1]||1):0;}
  function chapterEnded(left){const n=integer(left);return n<=1?{stop:true,left:0}:{stop:false,left:n-1};}
  function sanitizeQueue(queue,count){const seen=new Set(),out=[];for(const item of Array.isArray(queue)?queue:[]){if(!Number.isInteger(item)||item<0)continue;const loc=item;if(loc<count&&!seen.has(loc)){seen.add(loc);out.push(loc);}if(out.length>=50)break;}return out;}
  function queueAdd(queue,location,count){const q=sanitizeQueue(queue,count);const loc=location;if(Number.isInteger(loc)&&loc>=0&&loc<count&&!q.includes(loc)&&q.length<50)q.push(loc);return q;}
  function queueNext(queue,count){const q=sanitizeQueue(queue,count);return q.length?{location:q[0],queue:q.slice(1)}:null;}
  function peaks(samples,bars=48){const out=new Array(bars).fill(0);if(!samples||!samples.length)return out;const per=samples.length/bars;for(let i=0;i<bars;i++){let peak=0;const start=Math.floor(i*per),end=Math.max(start+1,Math.floor((i+1)*per));for(let j=start;j<end&&j<samples.length;j++)peak=Math.max(peak,Math.abs(samples[j]||0));out[i]=Math.min(1,peak);}return out;}
  function seekTime(fraction,duration){if(!Number.isFinite(duration)||duration<=0)return null;const f=Math.max(0,Math.min(1,Number(fraction)||0));return Math.min(duration-0.05,f*duration);}
  return Object.freeze({level,checkpoint,resume,rechunk,safeOffset,fade,fingerprint,pitch,sleepChapters,chapterEnded,sanitizeQueue,queueAdd,queueNext,peaks,seekTime});
})();
