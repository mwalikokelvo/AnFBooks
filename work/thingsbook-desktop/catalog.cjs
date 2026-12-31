/* Legal free-book catalogs + user-added reading feeds only: Project Gutenberg (OPDS + Gutendex),
   Standard Ebooks public feed/downloads, Open Library search/trending/covers and
   public-domain Internet Archive text. No cookies or credentials. */
'use strict';
function params(u,allowedKeys){const keys=[...u.searchParams.keys()];return keys.every(k=>allowedKeys.includes(k))&&allowedKeys.every(k=>u.searchParams.getAll(k).length<=1);}
function allowed(value){
 try{const u=new URL(value);if(u.protocol!=='https:'||u.port||u.username||u.password||u.hash||u.href.length>1600)return false;
 if(u.hostname==='www.gutenberg.org'){
  if(u.pathname==='/ebooks/search.opds/'){return params(u,['query','start_index'])&&(u.searchParams.get('query')||'').length<=160&&(!u.searchParams.has('start_index')||/^\d{1,5}$/.test(u.searchParams.get('start_index')));}
  if(u.search)return false;
  return /^\/ebooks\/[1-9]\d{0,6}\.(?:opds|epub\.(?:images|noimages)|epub3\.images|txt\.utf-8)$/.test(u.pathname)||/^\/cache\/epub\/[1-9]\d{0,6}\/(?:pg[1-9]\d{0,6}[a-zA-Z0-9._-]*\.(?:epub|txt)|pg[1-9]\d{0,6}\.cover\.(?:small|medium)\.jpg)$/.test(u.pathname)||/^\/files\/[1-9]\d{0,6}\/[a-zA-Z0-9._-]+\.(?:epub|txt)$/.test(u.pathname);}
 if(u.hostname==='librivox.org'){const m=value.match(/^https:\/\/librivox\.org\/api\/feed\/audiobooks\/\?title=([A-Za-z0-9!~*'()._-]|%[0-9A-F]{2})+&format=json&limit=20&fields=%7Bid%2Ctitle%2Cauthors%2Clanguage%2Curl_librivox%7D$/);if(!m||/\s/.test(value))return false;const q=u.searchParams.get('title');return !!q&&q.length<=160&&!/[\x00-\x1f\x7f\uFFFD]/.test(q)&&q[0]!==' '&&q.at(-1)!==' ';}
 if(u.hostname==='gutendex.com'){return u.pathname==='/books'&&params(u,['search','copyright','page'])&&u.searchParams.get('copyright')==='false'&&(u.searchParams.get('search')||'').length<=160&&(!u.searchParams.has('page')||/^[1-9]\d{0,3}$/.test(u.searchParams.get('page')));}
 if(u.hostname==='standardebooks.org'){
  if(u.pathname==='/feeds/atom/new-releases')return !u.search;
  return /^\/ebooks\/[a-z0-9-]+\/[a-z0-9-]+(?:\/[a-z0-9-]+)?\/downloads\/[a-z0-9_-]+\.epub$/.test(u.pathname)&&u.search==='?source=download';}
 if(u.hostname==='openlibrary.org'){
  if(u.pathname==='/search.json')return params(u,['q','page','limit','fields'])&&(u.searchParams.get('q')||'').length<=160&&(!u.searchParams.has('page')||/^[1-9]\d{0,3}$/.test(u.searchParams.get('page')))&&(!u.searchParams.has('limit')||/^(?:[1-9]|1\d|20)$/.test(u.searchParams.get('limit')))&&(!u.searchParams.has('fields')||u.searchParams.get('fields')==='key,title,author_name,cover_i,ia,ebook_access,language,first_publish_year,subject,availability');
  // Trending shelf: read-only JSON, small page, no query beyond limit.
  if(/^\/trending\/(?:daily|weekly)\.json$/.test(u.pathname))return params(u,['limit'])&&(!u.searchParams.has('limit')||/^(?:[1-9]|1\d|20)$/.test(u.searchParams.get('limit')));
  return false;}
 if(u.hostname==='covers.openlibrary.org'){return !u.search&&/^\/b\/id\/[1-9]\d{0,12}-M\.jpg$/.test(u.pathname);}
 if(u.hostname==='openstax.org')return (u.pathname==='/apps/cms/api/books/'&&u.search==='?format=json')||(u.pathname==='/apps/cms/api/v2/pages/30/'&&!u.search);
 if(u.hostname==='assets.openstax.org')return !u.search&&/^\/oscms-prodcms\/media\/documents\/[A-Za-z0-9][A-Za-z0-9._-]*\.pdf$/.test(u.pathname);
 if(u.hostname==='archive.org'){const m=u.pathname.match(/^\/download\/([A-Za-z0-9][A-Za-z0-9._-]{0,100})\/([A-Za-z0-9][A-Za-z0-9._-]{0,100})_djvu\.txt$/);return !u.search&&!!m&&m[1]===m[2];}
 return false;
 }catch{return false;}
}

// User-added RSS/Atom feed: https, public host only. Private, loopback,
// link-local, CGNAT and multicast/reserved IP literals, localhost and
// local-only suffixes, ports and credentials are refused, so the proxy
// cannot be pointed at the home network. Redirects are revalidated.
function allowedFeed(value){
 try{const u=new URL(value);if(u.protocol!=='https:'||u.port||u.username||u.password||u.hash||u.href.length>1600)return false;
 const host=u.hostname.toLowerCase();
 if(/(?:^|\.)librivox\.org\.?$/.test(host)&&decodeURIComponent(u.pathname).toLowerCase().startsWith('/api/'))return false;
 if(host==='localhost'||/\.(local|internal|home|lan)$/.test(host)||!host.includes('.')||host.includes(':'))return false;
 if(!/^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(host))return false;
 if(!/(feed|rss|atom)(\.|\/|$)/i.test(u.pathname)&&!/\.xml$/i.test(u.pathname))return false;
 if(host.split('.').every(l=>/^\d+$/.test(l)||/^0x[0-9a-f]+$/i.test(l))&&!/^\d+\.\d+\.\d+\.\d+$/.test(host))return false;
 const ip=host.match(/^(\d+)\.(\d+)\.(\d+)\.(\d+)$/);
 if(ip){const a=Number(ip[1]),b=Number(ip[2]);
  if(a===0||a===10||a===127||a>=224||(a===169&&b===254)||(a===172&&b>=16&&b<=31)||(a===192&&b===168)||(a===100&&b>=64&&b<=127))return false;}
 return true;
 }catch{return false;}
}
function allowedAny(value){return allowed(value)||allowedFeed(value);}
function privateAddress(address){
 const v4=(a,b)=>a===0||a===10||a===127||a>=224||(a===169&&b===254)||(a===172&&b>=16&&b<=31)||
  (a===192&&b===168)||(a===100&&b>=64&&b<=127)||(a===192&&b===0)||(a===198&&b>=18&&b<=19);
 if(address.includes(':')){const a=address.toLowerCase();
  if(a==='::1'||a==='::')return true;
  const mapped=a.match(/^::ffff:(.+)$/);
  if(mapped){const tail=mapped[1];
   const dotted=tail.match(/^(\d+)\.(\d+)\.\d+\.\d+$/);
   if(dotted)return v4(Number(dotted[1]),Number(dotted[2]));
   const hex=tail.match(/^([0-9a-f]{1,4}):([0-9a-f]{1,4})$/);
   if(hex){const hi=parseInt(hex[1],16);return v4(hi>>8,hi&255);}
   return true;}
  const first=parseInt((a.split(':')[0]||'0'),16);
  return (first&0xffc0)===0xfe80||(first&0xfe00)===0xfc00||(first&0xff00)===0xff00||(first&0xffc0)===0xfec0;}
 const parts=address.split('.').map(Number);if(parts.length!==4)return true;
 return v4(parts[0],parts[1]);
}
// Resolve-and-reject before each feed hop. Residual TOCTOU: the fetcher
// resolves again, so a rebinding answer could differ; pinning is out of
// scope for the Electron/Java transports, noted honestly here.
async function feedHostResolvesPublic(url,lookup){
 const host=new URL(url).hostname;
 if(/^\d+\.\d+\.\d+\.\d+$/.test(host))return !privateAddress(host);
 const resolve=lookup||((h)=>require('node:dns').promises.lookup(h,{all:true,verbatim:true}));
 const answers=await resolve(host);
 return answers.length>0&&answers.every(a=>!privateAddress(a.address));
}
function kind(value){const u=new URL(value);if(!allowed(value))return 'feed';if(u.pathname.includes('.opds')||u.pathname.startsWith('/feeds/atom/'))return 'feed';if(u.hostname==='librivox.org'||u.hostname==='gutendex.com'||u.hostname==='openlibrary.org'||u.hostname==='openstax.org')return 'json';if(u.pathname.endsWith('.jpg'))return 'image';return 'file';}
async function handle(request,fetcher,lookup){
 const headers={'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'};
 try{const outer=new URL(request.url);if(request.method!=='GET'||outer.searchParams.size!==1||!outer.searchParams.has('url'))return new Response('Blocked',{status:403,headers});
 let url=outer.searchParams.get('url');if(!allowedAny(url))return new Response('Blocked',{status:403,headers});const feedMode=!allowed(url),librivox=url.startsWith('https://librivox.org/api/feed/audiobooks/?');
 const controller=new AbortController(),abort=()=>controller.abort();request.signal?.addEventListener('abort',abort,{once:true});const timer=setTimeout(abort,45000);
 try{for(let hop=0;hop<5;hop++){
  if(feedMode&&!(await feedHostResolvesPublic(url,lookup)))throw Error('Blocked feed host');
  const response=await fetcher(url,{method:'GET',redirect:'manual',credentials:'omit',cache:'no-store',signal:controller.signal,headers:{'Accept':'application/rss+xml, application/atom+xml, application/xml, text/xml, application/json, application/epub+zip, text/plain, image/jpeg, application/pdf','User-Agent':'ThingsBook/1.18.5 (user-initiated free catalog reader; contact alwaysnforeverapps@gmail.com)'}});
  if([301,302,303,307,308].includes(response.status)){const location=response.headers.get('location');await response.body?.cancel();if(librivox)throw Error('Blocked metadata redirect');url=new URL(location,url).href;if(url.startsWith('https://librivox.org/api/feed/audiobooks/?')||(feedMode?!allowedAny(url):!allowed(url)))throw Error('Blocked redirect');continue;}
  if(!response.ok){await response.body?.cancel();return new Response('The catalog is unavailable. Try again later.',{status:librivox&&response.status===429?429:502,headers});}
  const k=feedMode?'feed':kind(url),limit=feedMode?2*1024*1024:(k==='feed'||k==='json')?2*1024*1024:k==='image'?2*1024*1024:32*1024*1024;
  if(Number(response.headers.get('content-length'))>limit){await response.body?.cancel();throw Error('Too large');}
  const reader=response.body.getReader();let count=0;const parts=[];try{while(true){const {done,value}=await reader.read();if(done)break;count+=value.byteLength;if(count>limit){value.fill(0);throw Error('Too large');}parts.push(value);}const bytes=new Uint8Array(count);let offset=0;for(const part of parts){bytes.set(part,offset);offset+=part.length;}return new Response(bytes,{headers:{...headers,'Content-Type':k==='feed'?'application/atom+xml':k==='json'?'application/json':k==='image'?'image/jpeg':'application/octet-stream'}});}finally{for(const part of parts)part.fill(0);await reader.cancel().catch(()=>{});}
 }throw Error('Too many redirects');}finally{clearTimeout(timer);request.signal?.removeEventListener('abort',abort);}
 }catch{return new Response('Download failed, timed out or exceeded the 32 MB catalog limit. Your library was not changed.',{status:502,headers});}
}

// User-approved link audio: the player streams a direct-audio link the
// user explicitly consented to (rights + exact origin, stored sealed in
// the app) through this same-origin route, so the page policy never
// widens beyond media-src 'self'. Every hop is revalidated: https
// only, no credentials/ports, public host resolving to public
// addresses, audio-file path, audio content type, no cookies. Range
// requests pass through so seeking works without downloading first.
const MEDIA_TYPES={mp3:'audio/mpeg',m4a:'audio/mp4',m4b:'audio/mp4',ogg:'audio/ogg',oga:'audio/ogg',opus:'audio/opus',wav:'audio/wav',flac:'audio/flac',aac:'audio/aac'};
function allowedMedia(value){
 try{const u=new URL(value);if(u.protocol!=='https:'||u.port||u.username||u.password||u.hash||u.href.length>1600)return false;
  const host=u.hostname.toLowerCase();
  if(host==='localhost'||/\.(local|internal|home|lan)$/.test(host)||!host.includes('.')||host.includes(':'))return false;
  if(!/^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(host))return false;
  if(host.split('.').every(l=>/^\d+$/.test(l)||/^0x[0-9a-f]+$/i.test(l))&&!/^\d+\.\d+\.\d+\.\d+$/.test(host))return false;
  const ip=host.match(/^(\d+)\.(\d+)\.(\d+)\.(\d+)$/);
  if(ip){const a=Number(ip[1]),b=Number(ip[2]);
   if(a===0||a===10||a===127||a>=224||(a===169&&b===254)||(a===172&&b>=16&&b<=31)||(a===192&&b===168)||(a===100&&b>=64&&b<=127)||(a===192&&b===0)||(a===198&&b>=18&&b<=19))return false;}
  const ext=(u.pathname.match(/\.([a-z0-9]+)$/i)||[])[1];
  return !!ext&&Object.prototype.hasOwnProperty.call(MEDIA_TYPES,ext.toLowerCase());
 }catch{return false;}
}
async function handleMedia(request,fetcher,lookup){
 const headers={'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Accept-Ranges':'bytes'};
 try{const outer=new URL(request.url);if(request.method!=='GET'||outer.searchParams.size!==1||!outer.searchParams.has('url'))return new Response('Blocked',{status:403,headers});
  let url=outer.searchParams.get('url');if(!allowedMedia(url))return new Response('Blocked',{status:403,headers});
  const range=request.headers.get('range');
  if(range&&!/^bytes=\d*-\d*$/.test(range))return new Response('Blocked',{status:403,headers});
  const controller=new AbortController(),abort=()=>controller.abort();request.signal?.addEventListener('abort',abort,{once:true});
  // Deadline covers connecting and first response only; a long
  // audiobook stream must not be cut off mid-chapter.
  let timer=setTimeout(abort,45000);
  try{for(let hop=0;hop<5;hop++){
   if(!allowedMedia(url))throw Error('Blocked media hop');
   if(!(await feedHostResolvesPublic(url,lookup)))throw Error('Blocked media host');
   const send={'Accept':'audio/*','User-Agent':'ThingsBook/1.20.0 (user-approved link audio; contact alwaysnforeverapps@gmail.com)'};
   if(range)send.Range=range;
   const response=await fetcher(url,{method:'GET',redirect:'manual',credentials:'omit',cache:'no-store',signal:controller.signal,headers:send,maxBytes:2*1024*1024*1024});
   if([301,302,303,307,308].includes(response.status)){const location=response.headers.get('location');await response.body?.cancel();if(!location)throw Error('Blocked redirect');url=new URL(location,url).href;continue;}
   clearTimeout(timer);timer=null;
   if(![200,206,416].includes(response.status)){await response.body?.cancel();return new Response('The approved audio host did not answer. Try again later, or open it at the source.',{status:502,headers});}
   const declared=Number(response.headers.get('content-length'));
   if(declared>2*1024*1024*1024){await response.body?.cancel();throw Error('Too large');}
   const upstreamType=(response.headers.get('content-type')||'').split(';')[0].trim().toLowerCase();
   if(response.status!==416&&upstreamType&&!upstreamType.startsWith('audio/')&&upstreamType!=='application/octet-stream'&&upstreamType!=='binary/octet-stream'){await response.body?.cancel();return new Response('That link did not return audio. Nothing was played.',{status:502,headers});}
   const ext=(new URL(url).pathname.match(/\.([a-z0-9]+)$/i)||[])[1].toLowerCase();
   const out={...headers,'Content-Type':MEDIA_TYPES[ext]};
   for(const name of ['content-length','content-range']){const v=response.headers.get(name);if(v)out[name==='content-length'?'Content-Length':'Content-Range']=v;}
   return new Response(response.body,{status:response.status,headers:out});
  }throw Error('Too many redirects');}finally{if(timer)clearTimeout(timer);request.signal?.removeEventListener('abort',abort);}
 }catch{return new Response('The approved audio could not be streamed. Your library was not changed.',{status:502,headers});}
}
function electronFetch(url,options){const maxBytes=options.maxBytes||32*1024*1024;return new Promise((resolve,reject)=>{
 const {net,session}=require('electron');const req=net.request({url,method:options.method||'GET',session:session.fromPartition('public-book-catalog'),redirect:'manual',credentials:'omit',useSessionCookies:false,cache:'no-store',referrerPolicy:'no-referrer',headers:options.headers});let settled=false,streamController=null,ended=false;
 const abort=()=>{req.abort();if(!settled)reject(Error('Cancelled'));else if(streamController&&!ended){ended=true;streamController.error(Error('Cancelled'));}};
 options.signal?.addEventListener('abort',abort,{once:true});req.on('close',()=>options.signal?.removeEventListener('abort',abort));req.on('error',e=>{if(!settled)reject(e);else if(streamController&&!ended){ended=true;streamController.error(e);}});
 req.on('redirect',(status,method,target)=>{settled=true;resolve(new Response(null,{status,headers:{location:target}}));req.abort();});
 req.on('response',incoming=>{settled=true;let bytes=0;const stream=new ReadableStream({start(c){streamController=c;incoming.on('data',chunk=>{if(ended)return;bytes+=chunk.length;if(bytes>maxBytes){ended=true;c.error(Error('Too large'));req.abort();return;}c.enqueue(new Uint8Array(chunk));});incoming.on('end',()=>{if(!ended){ended=true;c.close();}});incoming.on('error',e=>{if(!ended){ended=true;c.error(e);}});},cancel(){ended=true;req.abort();}});const headers={};for(const [name,value]of Object.entries(incoming.headers))headers[name]=Array.isArray(value)?value.join(', '):String(value);resolve(new Response(stream,{status:incoming.statusCode,headers}));});
 if(options.signal?.aborted)abort();else req.end();
 });}
// Free Shelf dead-link checker: exact catalogue URLs only, HEAD first
// (GET with the body discarded when a server refuses HEAD), redirects
// revalidated as plain https on public hosts, no cookies, no body kept.
// The verdict is honest: reachable only on a real upstream 2xx/3xx-final
// answer; 404/410 and network failures are unreachable; anything else
// (403 bot walls, 405, 5xx) is unknown, never a fake green.
const {FREE_SHELF_URLS}=require('./external-links.cjs');
async function handleCheck(request,fetcher,lookup){
 const headers={'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Content-Type':'application/json'};
 const reply=(result,httpStatus)=>new Response(JSON.stringify({result,httpStatus:httpStatus||0}),{headers});
 try{const outer=new URL(request.url);
  if(request.method!=='GET'||outer.searchParams.size!==1||!outer.searchParams.has('url'))return reply('unknown');
  let url=outer.searchParams.get('url');
  if(!FREE_SHELF_URLS.includes(url))return reply('unknown');
  const controller=new AbortController(),abort=()=>controller.abort();
  request.signal?.addEventListener('abort',abort,{once:true});
  const timer=setTimeout(abort,20000);
  try{for(let hop=0;hop<6;hop++){
   let response=await fetcher(url,{method:'HEAD',redirect:'manual',credentials:'omit',cache:'no-store',signal:controller.signal,headers:{'User-Agent':'ThingsBook/1.20.0 (user-initiated free-shelf link check; contact alwaysnforeverapps@gmail.com)'}});
   if([405,501].includes(response.status)){await response.body?.cancel();
    response=await fetcher(url,{method:'GET',redirect:'manual',credentials:'omit',cache:'no-store',signal:controller.signal,headers:{'Range':'bytes=0-0','User-Agent':'ThingsBook/1.20.0 (user-initiated free-shelf link check; contact alwaysnforeverapps@gmail.com)'}});}
   const status=response.status;await response.body?.cancel();
   if([301,302,303,307,308].includes(status)){
    const location=response.headers.get('location');if(!location)return reply('unknown',status);
    const next=new URL(location,url);
    if(next.protocol!=='https:'||next.port||next.username||next.password)return reply('unknown',status);
    if(!(await feedHostResolvesPublic(next.href,lookup)))return reply('unknown',status);
    url=next.href;continue;}
   if(status>=200&&status<400)return reply('reachable',status);
   if(status===404||status===410)return reply('unreachable',status);
   return reply('unknown',status);
  }return reply('unknown');
  }catch{return reply('unreachable');}
  finally{clearTimeout(timer);request.signal?.removeEventListener('abort',abort);}
 }catch{return reply('unknown');}
}
module.exports={allowed,allowedFeed,allowedAny,allowedMedia,privateAddress,feedHostResolvesPublic,handle,handleMedia,handleCheck,electronFetch};
