'use strict';
const {app,BrowserWindow,protocol,ipcMain,dialog,Menu,safeStorage,powerSaveBlocker,shell}=require('electron');
const path=require('node:path'),fs=require('node:fs/promises'),fsSync=require('node:fs'),{spawn}=require('node:child_process');
const {pathToFileURL}=require('node:url');
const {randomUUID}=require('node:crypto');
const ORIGIN='thingsbook://library';
const {NativeCore}=require('./native-core.cjs');
const {voiceCatalog}=require('./voice-catalog.cjs');
const kosync=require('./kosync.cjs');
const accountSync=require('./account-sync.cjs');
const {findPiper,findVoiceModel,synthesizeWithPiper}=require('./piper-engine.cjs');
const {isExternalLink}=require('./external-links.cjs');
const {createFileStore}=require('./readaloud-file-store.cjs');
const {metadataHandler,readRelease,readUpdateAsset}=require('./release-metadata.cjs');
const {InAppDownload,extractArchive,piperFiles,PIPER_LICENCE}=require('./inapp-download.cjs');
const coreName=process.platform==='win32'?'thingsbook-core.exe':'thingsbook-core';
const nativeCore=new NativeCore(app.isPackaged?path.join(process.resourcesPath,coreName):path.join(__dirname,'native',coreName));
protocol.registerSchemesAsPrivileged([{scheme:'thingsbook',privileges:{standard:true,secure:true,supportFetchAPI:true,stream:true,corsEnabled:true}}]);
const profile=process.env.THINGSBOOK_TEST_PROFILE || path.join(process.env.LOCALAPPDATA || app.getPath('appData'),'ThingsBookDesktop');
fsSync.mkdirSync(profile,{recursive:true});app.setPath('userData',profile);
let window,speechJob,voiceListJob,customWorker,customBuffer='',customSequence=0,quitting=false,closeAfterSave=false;
const customPending=new Map(),customStreams=new Map(),warmedVoices=new Set(),voicePack=path.join(profile,'VoicePack');
const piperDir=path.join(profile,'Piper'),readAloudCache=createFileStore(path.join(profile,'ReadAloudCache'));
let warming,customGeneration=0;
function wavHeader(size=0xffffffff){const b=Buffer.alloc(44);b.write('RIFF');b.writeUInt32LE(size===0xffffffff?size:size+36,4);b.write('WAVEfmt ',8);b.writeUInt32LE(16,16);b.writeUInt16LE(1,20);b.writeUInt16LE(1,22);b.writeUInt32LE(24000,24);b.writeUInt32LE(48000,28);b.writeUInt16LE(2,32);b.writeUInt16LE(16,34);b.write('data',36);b.writeUInt32LE(size,40);return b;}
const ownUrl=url=>{try{const parsed=new URL(url);return parsed.protocol==='thingsbook:'&&parsed.hostname==='library'&&!parsed.port;}catch{return false;}};
const trusted=event=>event.sender===window?.webContents&&event.senderFrame===window.webContents.mainFrame&&ownUrl(event.senderFrame.url);
const helper=()=>app.isPackaged?path.join(process.resourcesPath,'SpeechBridge.exe'):path.join(__dirname,'native','SpeechBridge.exe');
function dropStreams(){for(const item of customStreams.values()){try{item.controller.error(new Error('Narration released'));}catch{}}customStreams.clear();}
function cancelCustom(){customGeneration++;if(customWorker){customWorker.kill();customWorker=null;}customBuffer='';warmedVoices.clear();warming=null;for(const request of customPending.values()){clearTimeout(request.timer);request.reject(new Error('Narration cancelled'));}customPending.clear();dropStreams();}
// Stopping, pausing or turning a page cancels the passages in progress inside the worker, which keeps
// its loaded model; restarting it cost 10-20 seconds before the next words. Only release (closing a
// book, panic) or a broken worker ends the process.
function softCancel(ids){if(!customWorker)return;try{customWorker.stdin.write(JSON.stringify(ids?{mode:'cancel',ids}:{mode:'cancel',upto:customSequence})+'\n');}catch{cancelCustom();return;}for(const [id,request] of customPending){if(request.mode==='warm'||(ids&&!ids.includes(id)))continue;customPending.delete(id);clearTimeout(request.timer);request.reject(new Error('Narration cancelled'));}}
let awake=null;function keepAwake(on){if(on&&awake===null)awake=powerSaveBlocker.start('prevent-app-suspension');else if(!on&&awake!==null){try{powerSaveBlocker.stop(awake);}catch{}awake=null;}}
function cancelSpeech(release=true){customGeneration++;if(speechJob){speechJob.kill();speechJob=null;}if(release)cancelCustom();else{softCancel();dropStreams();}}
// The AnF voice pack, mirrored from outputs/ThingsBook/vendor/voice-pack.js (a test pins
// the two together). Desktop pack voices read through Pocket (the VoicePack folder) only:
// each pack voice is derived from its shipped sample on first use and reads in the real pack
// voice; the model is never downloaded by the app. An unknown engine choice fails
// plainly instead of silently substituting Pocket, and without Pocket the reader
// uses a clearly labelled device fallback.
const PACK_VOICES=[
 ['pack-owner','Young & Deep','Young & Deep.mp3'],
 ['pack-nath-british-calm','Nath (British & Calm)','Nath - engaging, british and calm.mp3'],
 ['pack-burt-deep-smooth','Burt (Deep, Smooth & Clear)','Burt - deep, smooth and clear.mp3'],
 ['pack-dav-movie-trailer','Dav (Movie Trailer Narrator)','Dav - movie trailer narrator.mp3'],
 ['pack-cart-rugged','Cart (Rich, Smooth & Rugged)','Cart - rich, smooth and rugged.mp3'],
 ['pack-bria-resonant','Bria (Deep, Resonant & Comforting)','Bria - deep, resonant and comforting.mp3'],
 ['pack-jean-audiobook','Jean (Audiobook Narrator)','Jean - audiobook narrator.mp3'],
 ['pack-aust-raspy','Aust (Deep, Raspy & Authentic)','Aust - deep, raspy and authentic.wav'],
 ['pack-bra-gentle','Bra (Gentle & Romantic)','Bra - romantic & gentle.mp3'],
 ['pack-lil-velvety','Lil (Velvety Actress)','Lil - velvety actress.mp3'],
 ['pack-seraf-sensual','Seraf (Melodic & Warm)','Seraf - sensual temptress.mp3'],
 ['pack-husky-bold','Husky (Engaging & Bold)','Husky, engaging and bold.mp3'],
 ['pack-grandpa','Grandpa (Wise & Gentle)','grandpa.mp3'],
 ['pack-thili-espanol','Thili (Español · Cinematic Storyteller)','Thili - Español cinematic storyteller.mp3'],
 ['pack-llive-espanol','Llive (Español · Friendly Southern Narrator)','Llive - Español friendly southern narrator.mp3'],
 ['pack-rosa-espanol','Rosa (Español · Cozy, Soft & Intimate)','Rosa - Español cozy, soft and intimate.mp3'],
 ['pack-yil-espanol','Yil (Español · Storyteller)','Yil - Español storyteller.mp3'],
 ['pack-flo-espanol','Flo (Español · Polished & Confident · short sample)','Flo - Español polished and confident.mp3'],
];
// Packaged: web/vendor/voice-pack beside this file. Development: the tracked app folder.
function packSampleDir(){
 for(const dir of [path.join(__dirname,'web','vendor','voice-pack'),path.join(__dirname,'..','..','outputs','ThingsBook','vendor','voice-pack')])
  if(PACK_VOICES.every(([, ,file])=>fsSync.existsSync(path.join(dir,file))))return dir;
 return null;
}
async function customVoices(){
 const available=[];
 try{
  for(const name of ['runtime/python.exe','models/config.yaml','models/model.safetensors','models/tokenizer.json'])await fs.access(path.join(voicePack,name));
 }catch{return [];}
 try{
  const status=JSON.parse(await fs.readFile(path.join(voicePack,'ready.json'),'utf8'));
  for(const entry of voiceCatalog(status)){try{await fs.access(path.join(voicePack,'voices',entry.id+'.safetensors'));available.push(entry);}catch{}}
 }catch{}
 if(packSampleDir())for(const [id,name] of PACK_VOICES)if(!available.some(entry=>entry.id===id))available.push({id,name});
 return available;
}
// Pocket's installed state for the reader selector: installed when the VoicePack
// model and the shipped samples are present.
async function packEngineStatus(){
 try{
  for(const name of ['runtime/python.exe','models/config.yaml','models/model.safetensors','models/tokenizer.json'])await fs.access(path.join(voicePack,name));
  return {pocket:{installed:!!packSampleDir()}};
 }catch{return {pocket:{installed:false}};}
}
function checkPackEngine(voice,engine){
 if(engine===undefined||engine==='auto'||engine==='pocket')return;
 throw new Error('Unknown pack voice engine. Choose Auto or Pocket, or use the labelled device-voice fallback.');
}
async function customSpeech(text,voice,kind='prose',mode='full',engine){
 checkPackEngine(voice,engine);
 const generation=customGeneration;
 if(!(await customVoices()).some(item=>item.id===voice))throw new Error('Your local recording voice pack is not prepared yet.');
 if(generation!==customGeneration)throw new Error('Narration cancelled');
 if(!customWorker){
  const child=spawn(path.join(voicePack,'runtime/python.exe'),['-u',path.join(__dirname,'custom-voice.py'),voicePack,packSampleDir()||''],{windowsHide:true,stdio:['pipe','pipe','pipe'],env:{...process.env,PYTHONUTF8:'1',PYTHONIOENCODING:'utf-8',HF_HUB_OFFLINE:'1',HF_HUB_DISABLE_TELEMETRY:'1'}});
  customWorker=child;customBuffer='';child.stderr.resume();child.stdin.on('error',()=>{});
  child.on('error',()=>{if(customWorker===child)cancelCustom();});child.on('close',()=>{if(customWorker===child)cancelCustom();});
  child.stdout.on('data',chunk=>{
   if(customWorker!==child)return;customBuffer+=chunk.toString('utf8');if(customBuffer.length>24*1024*1024){cancelCustom();return;}
   let end;while((end=customBuffer.indexOf('\n'))>=0){
    const line=customBuffer.slice(0,end);customBuffer=customBuffer.slice(end+1);
    try{const result=JSON.parse(line),pending=customPending.get(result.id);if(!pending)continue;
     if(pending.mode==='stream'&&result.pcm!==undefined){const bytes=Buffer.from(result.pcm,'base64');if(result.rate!==24000||bytes.length%2||bytes.length>1024*1024||(pending.item.size+=bytes.length)>16*1024*1024)throw new Error('Invalid stream');pending.item.parts.push(bytes);pending.item.controller.enqueue(bytes);continue;}
     customPending.delete(result.id);clearTimeout(pending.timer);
     if(result.error)pending.reject(new Error(result.error));else if(pending.mode==='warm'&&result.ready){warmedVoices.add(pending.voice);pending.resolve(true);}else if(pending.mode==='stream'&&result.done){if(!pending.item.size)throw new Error('Empty stream');pending.item.bytes=Buffer.concat([wavHeader(pending.item.size),...pending.item.parts]);pending.item.parts=[];pending.item.controller.close();warmedVoices.add(pending.voice);}else if(pending.mode==='full'){const bytes=Buffer.from(result.audio,'base64');if(bytes.length>16*1024*1024||bytes.subarray(0,4).toString()!=='RIFF')pending.reject(new Error('Invalid local voice audio'));else{warmedVoices.add(pending.voice);pending.resolve(new Uint8Array(bytes));}}else throw new Error('Invalid voice response');
    }catch{cancelCustom();return;}
   }
  });
 }
 const id=++customSequence;
 if(customPending.size>=3)throw new Error('The local narrator is busy. Stop and try again.');
 const timer=setTimeout(()=>cancelCustom(),240000);
 if(mode==='stream'){
  if(customStreams.size>=3){clearTimeout(timer);throw new Error('Stop the current narration before starting another stream.');}
  const token=randomUUID(),item={parts:[],size:0,bytes:null,started:false,id};
  item.stream=new ReadableStream({start(controller){item.controller=controller;controller.enqueue(wavHeader());}});customStreams.set(token,item);
  customPending.set(id,{mode,voice,timer,item,resolve(){},reject(error){customStreams.delete(token);try{item.controller.error(error);}catch{}}});
  customWorker.stdin.write(JSON.stringify({id,text,voice,kind,mode})+'\n');return ORIGIN+'/speech/audio/'+token;
 }
 return new Promise((resolve,reject)=>{customPending.set(id,{mode,voice,resolve,reject,timer});customWorker.stdin.write(JSON.stringify({id,text,voice,kind,mode})+'\n');});
}
function warmVoice(voice,engine){checkPackEngine(voice,engine);if(warmedVoices.has(voice))return Promise.resolve(true);if(warming)return warming.promise;const promise=customSpeech('',voice,'prose','warm',engine).finally(()=>{if(warming?.promise===promise)warming=null;});warming={voice,promise};return promise;}
function streamResponse(request,token){
 const item=customStreams.get(token);if(!item)return new Response('Narration expired',{status:404});
 const headers={'Content-Type':'audio/wav','Cache-Control':'no-store','Accept-Ranges':'bytes'};
 if(item.bytes){const range=request.headers.get('range');if(range){const match=/^bytes=(\d+)-(\d*)$/.exec(range),start=match?Number(match[1]):NaN,end=match&&match[2]?Math.min(Number(match[2]),item.bytes.length-1):item.bytes.length-1;if(!Number.isSafeInteger(start)||start>end||start>=item.bytes.length)return new Response(null,{status:416});return new Response(item.bytes.subarray(start,end+1),{status:206,headers:{...headers,'Content-Range':`bytes ${start}-${end}/${item.bytes.length}`,'Content-Length':String(end-start+1)}});}return new Response(item.bytes,{headers:{...headers,'Content-Length':String(item.bytes.length)}});}
 if(item.started)return new Response('Narration is still being prepared',{status:409});item.started=true;return new Response(item.stream,{headers});
}
function speechProcess(mode,payload){return new Promise((resolve,reject)=>{
 // System voices (SpeechBridge.exe) are Windows-only. On Linux and macOS
 // the voices list is empty and synthesis says so; the free Piper voice
 // is the way to read aloud there.
 if(process.platform!=='win32')return reject(new Error('System voices are not available on this system. Use the free Piper voice instead.'));
 const child=spawn(helper(),[mode],{windowsHide:true,stdio:['pipe','pipe','pipe']});
 if(mode==='--voices')voiceListJob=child;
 if(mode==='--synthesize'){cancelSpeech();speechJob=child;}
 let chunks=[],bytes=0,done=false;const timeout=setTimeout(()=>{child.kill();finish(new Error('The offline voice took too long. Try another installed voice.'));},90000);
 function finish(error,value){if(done)return;done=true;clearTimeout(timeout);if(speechJob===child)speechJob=null;if(voiceListJob===child)voiceListJob=null;error?reject(error):resolve(value);}
 child.stdout.on('data',chunk=>{bytes+=chunk.length;if(bytes>16*1024*1024){child.kill();finish(new Error('The voice output was too large.'));}else{chunks.push(chunk);if(mode==='--voices'){const result=Buffer.concat(chunks);try{if(Array.isArray(JSON.parse(result.toString('utf8')))){finish(null,result);child.kill();}}catch{}}}});
 child.stderr.resume();child.on('error',()=>finish(new Error('The Windows speech helper could not start.')));
 child.on('close',code=>{if(code!==0)finish(new Error('The Windows voice could not read this passage. Choose another voice.'));else finish(null,Buffer.concat(chunks));});
 child.stdin.on('error',()=>{});child.stdin.end(payload?JSON.stringify(payload)+'\n':'');
});}
let voicesCache;

// One-tap in-app downloads (Dec 28 rule): update and Piper voice download
// inside the app with progress/pause/resume/cancel/retry, pinned size and
// SHA-256, then activation. The user is never sent to GitHub/Hugging Face
// in a browser. Only the final OS installer screen is the system's, and the
// renderer labels it as such.
const downloads={update:null,piper:null};
function sendDownload(kind,snap){if(window&&!window.isDestroyed())window.webContents.send('thingsbook:download-progress',{kind,...snap});}
async function downloadAction(kind,action){
 if(!['update','piper'].includes(kind)||!['start','pause','resume','cancel','install','status'].includes(action))throw new Error('Invalid download request');
 const current=downloads[kind];
 if(action==='status')return current?current.snapshot():{state:'idle',received:0,total:0,percent:0};
 if(action==='pause')return current?current.pause():{state:'idle'};
 if(action==='cancel')return current?current.cancel():{state:'idle'};
 if(action==='install'){
   if(kind!=='update'||!current||current.state!=='done')throw new Error('Download the update in the app first; nothing is ready to install.');
   const failure=await shell.openPath(current.dest);
   if(failure)throw new Error('Your system could not open the verified installer: '+failure);
   return {...current.snapshot(),state:'installer-opened'};
 }
 if(kind==='update'){
   if(current&&(current.state==='downloading'||current.state==='verifying'))return current.snapshot();
   if(!current||action==='start'&&current.state==='done'||current.state==='error'||current.state==='cancelled'){
     const asset=await readUpdateAsset(process.platform);
     if(!asset)throw new Error('No verified installer for this computer was listed for the latest release. Nothing was downloaded; retry later.');
     const newer=asset.version.split('.').map(Number),here=app.getVersion().split('.').map(Number);
     if(!((newer.map((part,i)=>part-(here[i]||0)).find(Boolean)||0)>0))throw new Error('No newer stable version is available. Nothing was downloaded.');
     downloads.update=new InAppDownload({url:asset.url,sha256:asset.sha256,size:asset.size,
       dest:path.join(profile,'Updates',asset.name),label:'AnF Books '+asset.version+' update',
       onProgress:snap=>sendDownload('update',snap)});
   }
   return downloads.update.start();
 }
 // Piper: engine archive + voice model, sequential, each pinned; pause and
 // resume act on the file in flight, finished files are kept and re-verified.
 if(current&&current.state==='downloading')return current.snapshot();
 const files=piperFiles(process.platform),total=files.reduce((sum,file)=>sum+file.size,0);
 const staging=path.join(piperDir,'.staging');
 let index=current?.index||0,before=files.slice(0,index).reduce((sum,file)=>sum+file.size,0);
 const job={state:'downloading',index,received:before,total,percent:0,error:null,label:'Piper free offline voice',
   snapshot(){return {state:this.state,label:this.label,received:this.received,total:this.total,
     percent:Math.min(100,Math.floor(this.received*100/this.total)),error:this.error,licence:PIPER_LICENCE};},
   pause(){this.file?.pause();this.state='paused';sendDownload('piper',this.snapshot());return this.snapshot();},
   cancel(){this.file?.cancel();this.state='cancelled';this.index=0;this.received=0;sendDownload('piper',this.snapshot());return this.snapshot();}};
 downloads.piper=job;
 (async()=>{
   try{
     for(;index<files.length;index++){
       job.index=index;before=files.slice(0,index).reduce((sum,file)=>sum+file.size,0);
       const file=files[index];
       job.file=new InAppDownload({url:file.url,sha256:file.sha256,size:file.size,
         dest:path.join(staging,file.name),label:file.label,
         onProgress:snap=>{job.received=before+snap.received;if(snap.state==='error'){job.state='error';job.error=snap.error;}sendDownload('piper',job.snapshot());}});
       const result=await job.file.start();
       if(result.state!=='done'){job.state=result.state;job.error=result.error;sendDownload('piper',job.snapshot());return;}
     }
     job.state='verifying';sendDownload('piper',job.snapshot());
     const unpacked=path.join(staging,'unpacked');
     await extractArchive(path.join(staging,files[0].name),unpacked);
     const inner=path.join(unpacked,'piper');
     await fs.mkdir(piperDir,{recursive:true});
     for(const name of await fs.readdir(inner))await fs.cp(path.join(inner,name),path.join(piperDir,name),{recursive:true,force:true});
     for(const file of files.slice(1))await fs.cp(path.join(staging,file.name),path.join(piperDir,file.name),{force:true});
     if(process.platform!=='win32')await fs.chmod(path.join(piperDir,'piper'),0o755).catch(()=>{});
     if(!findPiper([piperDir])||!findVoiceModel(piperDir,'en_US-lessac-medium'))
       throw new Error('Piper downloaded and verified, but activation did not finish. Retry to finish installing it in the app.');
     await fs.rm(staging,{recursive:true,force:true});
     job.received=total;job.state='done';sendDownload('piper',job.snapshot());
   }catch(error){job.state='error';job.error=error.message;sendDownload('piper',job.snapshot());}
 })();
 return job.snapshot();
}
function configureIpc(){
 ipcMain.handle('thingsbook:check-release',metadataHandler(trusted,async()=>{const asset=await readUpdateAsset(process.platform);return asset?{version:asset.version,size:asset.size,name:asset.name,notes:asset.notes||''}:readRelease();}));
 // Automatic start/close check: same pinned metadata, no user gesture needed,
 // throttled with a cached result so close never waits on a repeat request.
 let lastAutoCheck=0,lastAutoInfo=null;
 ipcMain.handle('thingsbook:check-release-auto',metadataHandler(trusted,async()=>{
  if(Date.now()-lastAutoCheck<10000)return lastAutoInfo;
  lastAutoCheck=Date.now();
  const asset=await readUpdateAsset(process.platform);
  lastAutoInfo=asset?{version:asset.version,size:asset.size,name:asset.name,notes:asset.notes||''}:await readRelease();
  return lastAutoInfo;
 }));
 ipcMain.handle('thingsbook:download',async(event,value)=>{if(!trusted(event)||!value)throw new Error('Unavailable');return downloadAction(value.kind,value.action);});
 ipcMain.handle('thingsbook:kosync',(event,value)=>{if(!trusted(event)||!value||JSON.stringify(value).length>4000)throw new Error('Invalid sync request');return kosync.request(value);});
 const syncConsentFile=path.join(profile,'account-sync-consent.json');
 const readSyncConsent=()=>{try{const v=JSON.parse(fsSync.readFileSync(syncConsentFile,'utf8'));return new Set(Array.isArray(v)?v:[]);}catch{return new Set();}};
 const writeSyncConsent=set=>{try{fsSync.writeFileSync(syncConsentFile,JSON.stringify([...set]));}catch{}};
 const syncConsent={has:origin=>readSyncConsent().has(origin),prompt:async origin=>{
   const choice=await dialog.showMessageBox(window,{type:'question',buttons:['Connect','Cancel'],defaultId:1,cancelId:1,
     title:'Account sync server',message:'Connect AnF Books to your sync server at '+origin+'?',
     detail:'It will send your account email, a password proof (never the password), and your library metadata encrypted on this device. This app shell approves the server origin (scheme, host and port) and will only contact that origin for account sync; the Account sync panel remembers the exact address you entered. You can forget it later in Account sync.'});
   if(choice.response!==0)return false;
   const set=readSyncConsent();set.add(origin);writeSyncConsent(set);return true;}};
 ipcMain.handle('thingsbook:account-sync',(event,value)=>{if(!trusted(event)||!value||JSON.stringify(value).length>accountSync.LIMIT+8192)throw new Error('Invalid account-sync request');return accountSync.request(value,fetch,syncConsent);});
 ipcMain.handle('thingsbook:account-sync-forget',(event,origin)=>{if(!trusted(event)||typeof origin!=='string'||origin.length>500)throw new Error('Invalid account-sync request');const set=new Set([...readSyncConsent()].filter(e=>String(e).toLowerCase()!==origin.toLowerCase()));writeSyncConsent(set);return true;});
 ipcMain.handle('thingsbook:protect-access',(event,secret)=>{
  if(!trusted(event)||typeof secret!=='string'||!secret.length||secret.length>4096||!safeStorage.isEncryptionAvailable()||process.platform!=='win32')throw new Error('Windows device protection is unavailable');
  return safeStorage.encryptString(secret).toString('base64');
 });
 ipcMain.handle('thingsbook:reveal-access',(event,wrapped)=>{
  if(!trusted(event)||typeof wrapped!=='string'||wrapped.length>16384||!wrapped.length||!/^[A-Za-z0-9+/=]+$/.test(wrapped)||!safeStorage.isEncryptionAvailable()||process.platform!=='win32')throw new Error('Invalid device access');
  return safeStorage.decryptString(Buffer.from(wrapped,'base64'));
 });
 ipcMain.handle('thingsbook:core-status',event=>{if(!trusted(event))throw new Error('Unavailable');return {available:nativeCore.available(),formats:['EPUB','TXT']};});
 ipcMain.handle('thingsbook:core-index',(event,value)=>{if(!trusted(event)||!value||!value.book||!['EPUB','TXT'].includes(value.book.format)||typeof value.book.id!=='string'||value.book.id.length>100||typeof value.book.title!=='string'||value.book.title.length>2000||typeof value.book.author!=='string'||value.book.author.length>2000||!(value.bytes instanceof Uint8Array)||!value.bytes.length||value.bytes.length>100*1024*1024)throw new Error('Invalid indexing request');return nativeCore.index(value.book,Buffer.from(value.bytes));});
 ipcMain.handle('thingsbook:core-search',(event,query)=>{if(!trusted(event)||typeof query!=='string'||!query.trim()||query.length>1024)throw new Error('Invalid search');return nativeCore.search(query);});
 ipcMain.on('thingsbook:core-clear',event=>{if(trusted(event))nativeCore.cancel();});
 ipcMain.on('thingsbook:panic',event=>{if(trusted(event)){cancelSpeech();window.minimize();}});
 ipcMain.handle('thingsbook:custom-voices',event=>{if(!trusted(event))throw new Error('Unavailable');return customVoices();});
 ipcMain.handle('thingsbook:pack-engine-status',event=>{if(!trusted(event))throw new Error('Unavailable');return packEngineStatus();});
 ipcMain.handle('thingsbook:custom-speech',(event,value)=>{if(!trusted(event)||!value||typeof value.text!=='string'||!value.text.trim()||value.text.length>4000||typeof value.voice!=='string'||!/^[a-z][a-z0-9-]{0,63}$/.test(value.voice)||!['prose','heading',undefined].includes(value.kind)||![undefined,'auto','pocket'].includes(value.engine))throw new Error('Invalid narration request');return customSpeech(value.text,value.voice,value.kind,'full',value.engine);});
 ipcMain.handle('thingsbook:custom-stream',(event,value)=>{if(!trusted(event)||!value||typeof value.text!=='string'||!value.text.trim()||value.text.length>4000||typeof value.voice!=='string'||!/^[a-z][a-z0-9-]{0,63}$/.test(value.voice)||!['prose','heading',undefined].includes(value.kind)||![undefined,'auto','pocket'].includes(value.engine))throw new Error('Invalid narration request');return customSpeech(value.text,value.voice,value.kind,'stream',value.engine);});
 ipcMain.handle('thingsbook:warm-voice',(event,value)=>{const voice=typeof value==='string'?value:value?.voice,engine=typeof value==='string'?undefined:value?.engine;if(!trusted(event)||typeof voice!=='string'||!/^[a-z][a-z0-9-]{0,63}$/.test(voice)||![undefined,'auto','pocket'].includes(engine))throw new Error('Invalid voice');return warmVoice(voice,engine);});
 ipcMain.on('thingsbook:release-stream',(event,url)=>{if(!trusted(event)||typeof url!=='string'||!url.startsWith(ORIGIN+'/speech/audio/'))return;const token=url.slice((ORIGIN+'/speech/audio/').length),item=customStreams.get(token);if(!item)return;if(customPending.has(item.id))softCancel([item.id]);customStreams.delete(token);});
 ipcMain.handle('thingsbook:voices',async event=>{if(!trusted(event))throw new Error('Unavailable');if(!voicesCache){voicesCache=speechProcess('--voices').then(bytes=>JSON.parse(bytes.toString('utf8'))).catch(()=>{voicesCache=null;return [];});}return voicesCache;});
 ipcMain.handle('thingsbook:speech',async(event,value)=>{if(!trusted(event)||!value||typeof value.text!=='string'||value.text.length>4000||typeof value.voice!=='string'||value.voice.length>200)throw new Error('Invalid narration request');return new Uint8Array(await speechProcess('--synthesize',{text:value.text,voice:value.voice}));});
 // The free offline voice: Piper is looked up in the app profile (same pattern as
 // VoicePack) and fails visibly with install instructions when it is absent; the
 // narration audio cache lives in its own profile folder. No Piper, model or audio
 // ever leaves this machine.
 ipcMain.handle('thingsbook:piper-speech',async(event,value)=>{if(!trusted(event)||!value||typeof value.text!=='string'||!value.text.trim()||value.text.length>4000||typeof value.voice!=='string'||!/^[A-Za-z0-9_-]+$/.test(value.voice))throw new Error('Invalid narration request');const model=findVoiceModel(piperDir,value.voice);return new Uint8Array(await synthesizeWithPiper({piperPath:findPiper([piperDir]),modelPath:model?model.model:null,text:value.text}));});
 ipcMain.handle('thingsbook:readaloud-cache-get',async(event,key)=>{if(!trusted(event)||typeof key!=='string'||!key||key.length>200)throw new Error('Invalid cache request');const bytes=await readAloudCache.get(key);return bytes?new Uint8Array(bytes):null;});
 ipcMain.handle('thingsbook:readaloud-cache-put',async(event,value)=>{if(!trusted(event)||!value||typeof value.key!=='string'||!value.key||value.key.length>200||!(value.audio instanceof Uint8Array)||value.audio.length>16*1024*1024)throw new Error('Invalid cache request');await readAloudCache.put(value.key,Buffer.from(value.audio));});
 ipcMain.handle('thingsbook:readaloud-cache-delete',async(event,key)=>{if(!trusted(event)||typeof key!=='string'||!key||key.length>200)throw new Error('Invalid cache request');await readAloudCache.delete(key);});
 ipcMain.handle('thingsbook:readaloud-cache-keys',async event=>{if(!trusted(event))throw new Error('Unavailable');return readAloudCache.keys();});
 ipcMain.on('thingsbook:stop-speech',(event,release)=>{if(trusted(event))cancelSpeech(release!==false);});
 // While reading aloud, Windows must not suspend the app when the screen turns off or the PC is idle
 // (silent moments while the next words are prepared do not count as playing audio), and a minimised
 // window keeps full-speed timers. Both end as soon as reading stops or pauses.
 ipcMain.on('thingsbook:narrating',(event,on)=>{if(!trusted(event))return;keepAwake(on===true);try{event.sender.setBackgroundThrottling(on!==true);}catch{}});
 ipcMain.on('thingsbook:closed',event=>{if(trusted(event)){closeAfterSave=true;window.close();}});
}
async function start(){
 const root=path.join(__dirname,'web');
 await protocol.handle('thingsbook',async request=>{
  try{
   if(!ownUrl(request.url)||!['GET','HEAD'].includes(request.method))return new Response('Blocked',{status:403});
   const url=new URL(request.url);let relative=decodeURIComponent(url.pathname).replace(/^\//,'');if(!relative)relative='index.html';
   if(relative==='catalog'){const catalog=require('./catalog.cjs');return catalog.handle(request,catalog.electronFetch);}
   if(relative==='link-media'){const catalog=require('./catalog.cjs');return catalog.handleMedia(request,catalog.electronFetch);}
   if(relative==='free-shelf-check'){const catalog=require('./catalog.cjs');return catalog.handleCheck(request,catalog.electronFetch);}
   if(relative.startsWith('speech/audio/')&&request.method==='GET')return streamResponse(request,relative.slice('speech/audio/'.length));
   if(relative==='speech/status')return new Response('{"ready":false,"voices":[]}',{headers:{'Content-Type':'application/json'}});
   const allow=['index.html','style.css','app.js','reader.js','reader.css','pdf.worker.mjs'];
   if(!allow.includes(relative)&&!['vendor/','cmaps/','standard_fonts/','wasm/'].some(prefix=>relative.startsWith(prefix)))return new Response('Not found',{status:404});
   const target=path.resolve(root,relative);if(!target.startsWith(root+path.sep)||relative.includes('\\'))return new Response('Blocked',{status:403});
   const mime=relative.endsWith('.css')?'text/css':/\.m?js$/.test(relative)?'text/javascript':relative.endsWith('.html')?'text/html':relative.endsWith('.wasm')?'application/wasm':relative.endsWith('.mp3')?'audio/mpeg':relative.endsWith('.wav')?'audio/wav':'application/octet-stream';
   const body=await fs.readFile(target);return new Response(request.method==='HEAD'?null:body,{headers:{'Content-Type':mime+(mime.startsWith('text/')?'; charset=utf-8':''),'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
  }catch{return new Response('Not found',{status:404});}
 });
 configureIpc();
 window=new BrowserWindow({width:1280,height:880,minWidth:760,minHeight:620,show:false,title:'AnF Books',backgroundColor:'#f5f1e9',icon:process.platform==='win32'?path.join(__dirname,'icon.ico'):undefined,webPreferences:{preload:path.join(__dirname,'preload.cjs'),nodeIntegration:false,contextIsolation:true,sandbox:true,webSecurity:true,webviewTag:false,devTools:!!process.env.THINGSBOOK_TEST_PROFILE}});
 // macOS needs an Edit menu or Cmd+C/V/X/A never reach text fields.
 if(process.platform==='darwin')Menu.setApplicationMenu(Menu.buildFromTemplate([{label:app.name,submenu:[{role:'about'},{type:'separator'},{role:'hide'},{role:'hideOthers'},{role:'unhide'},{type:'separator'},{role:'quit'}]},{label:'Edit',submenu:[{role:'undo'},{role:'redo'},{type:'separator'},{role:'cut'},{role:'copy'},{role:'paste'},{role:'selectAll'}]}]));
 else Menu.setApplicationMenu(null);
 const ses=window.webContents.session;
 ses.setPermissionRequestHandler((wc,permission,callback)=>callback(wc===window.webContents&&ownUrl(wc.getURL())&&['persistent-storage','fullscreen'].includes(permission)));
 ses.setPermissionCheckHandler((wc,permission)=>wc===window.webContents&&ownUrl(wc.getURL())&&['persistent-storage','fullscreen'].includes(permission));
 ses.webRequest.onBeforeRequest({urls:['<all_urls>']},(details,callback)=>callback({cancel:!(ownUrl(details.url)||details.url.startsWith('blob:'+ORIGIN+'/')||details.url.startsWith('data:image/'))}));
 window.webContents.setWindowOpenHandler(({url})=>{if(isExternalLink(url))shell.openExternal(url).catch(()=>{});return {action:'deny'};});
 window.webContents.on('will-navigate',(event,url)=>{if(isExternalLink(url)){event.preventDefault();shell.openExternal(url).catch(()=>{});}else if(!ownUrl(url))event.preventDefault();});
 window.webContents.on('will-attach-webview',event=>event.preventDefault());
 ses.on('will-download',(_event,item)=>{const name=path.basename(item.getFilename()).replace(/[<>:"/\\|?*]/g,'_');item.setSaveDialogOptions({defaultPath:path.join(app.getPath('downloads'),name)});});
 window.on('close',event=>{if(!closeAfterSave&&!quitting){event.preventDefault();window.webContents.send('thingsbook:request-close');}});
 window.on('closed',()=>{cancelSpeech();keepAwake(false);window=null;app.quit();});
 window.once('ready-to-show',()=>{if(!process.env.THINGSBOOK_TEST_HIDDEN)window.show();});
 await window.loadURL(ORIGIN+'/');
 // Launch notice check, started by native code only: fixed GitHub metadata
 // endpoint, no polling; the download itself starts only on the user's tap
 // in the prompt and stays in the app. A failure or a current
 // version stays silent; the manual check below the footer remains.
 // Returning focus to a long-running window rechecks at most every 6 hours,
 // so a release published while the app sat open still prompts.
 let lastReleaseCheck=0;
 const releaseNoticeCheck=force=>{
  if(process.env.THINGSBOOK_SMOKE_RESULT)return;
  if(!force&&Date.now()-lastReleaseCheck<6*60*60*1000)return;
  lastReleaseCheck=Date.now();
  readUpdateAsset(process.platform).then(asset=>{
   if(asset&&window&&!window.isDestroyed()&&ownUrl(window.webContents.getURL()))
    window.webContents.send('thingsbook:release-notice',{version:asset.version,size:asset.size,name:asset.name,notes:asset.notes||''});
  }).catch(()=>{});
 };
 releaseNoticeCheck(true);
 window.on('focus',()=>releaseNoticeCheck(false));
 if(!process.env.THINGSBOOK_SMOKE_RESULT)customVoices().then(voices=>voices[0]&&warmVoice(voices[0].id)).catch(()=>{});
 if(process.env.THINGSBOOK_SMOKE_RESULT){
  try{const result=await window.webContents.executeJavaScript(`(async()=>({secure:isSecureContext,storage:!!window.indexedDB,crypto:!!crypto.subtle,desktop:!!window.ThingsBookDesktop,pdf:await ThingsReader.pdfEngine().then(()=>typeof ThingsReaderLib!=='undefined'&&!!ThingsReaderLib.pdfjs).catch(()=>false),epub:typeof ThingsArchiveLib!=='undefined',title:document.title,version:window.ThingsBookDesktop.version}))()`);
   if(process.env.THINGSBOOK_SMOKE_REOPEN==='1')result.reopen=await window.webContents.executeJavaScript(`(async()=>{
    const started=Date.now();while(typeof key==='undefined'||!key||busy){if(Date.now()-started>15000)throw new Error('Password-free process restart timed out');await new Promise(resolve=>setTimeout(resolve,25));}
    if(books.length!==1||books[0].filename!=='Native fixture.txt'||document.getElementById('app').hidden)throw new Error('Library changed across process restart');
    const access=await request(db.transaction('settings').objectStore('settings').get('device-access'));
    // 'browser' is the Linux smoke-test kind (profile-key fallback, no OS helper); 'windows' is DPAPI on Windows.
    if(!['windows','browser'].includes(access.kind))throw new Error('Device protection changed across restart');
    await lock();return {automaticStartup:true,booksPreserved:true,osProtected:true};
   })()`);
   if(process.env.THINGSBOOK_SMOKE_NATIVE==='1')result.native=await window.webContents.executeJavaScript(`(async()=>{
    const check=(value,message)=>{if(!value)throw new Error(message);};
    while(!db)await new Promise(resolve=>setTimeout(resolve,20));
    const state=await window.ThingsBookDesktop.nativeCoreStatus();check(state.available,'Native binary missing');
    await unlock({preventDefault(){}});check(!!key,'Synthetic vault failed');
    const recovery=decoder.decode(await unseal(config.recovery));
    const access=await request(db.transaction('settings').objectStore('settings').get('device-access'));
    check(access.kind==='windows'&&!JSON.stringify(access).includes(recovery),'Device access is not OS protected');
    check(await window.ThingsBookDesktop.revealAccess(access.wrapped)===recovery,'DPAPI round trip failed');
    let invalidRejected=false;try{await window.ThingsBookDesktop.revealAccess('AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA');}catch{invalidRejected=true;}check(invalidRejected,'Invalid device cipher accepted');
    const transfer=new DataTransfer();transfer.items.add(new File(['A private starlight passage with café and 星.'],'Native fixture.txt',{type:'text/plain'}));document.getElementById('book-files').files=transfer.files;fillShelves(document.getElementById('shelf-select'));
    await upload({preventDefault(){}});check(books.length===1,'Synthetic upload failed');
    const open=[...document.querySelectorAll('button')].find(button=>button.textContent==='Search book text');await open.onclick();
    const dialog=document.getElementById('native-search-dialog');await [...dialog.querySelectorAll('button')].find(button=>button.textContent==='Build private search index').onclick();
    dialog.querySelector('input').value='starlight';await [...dialog.querySelectorAll('button')].find(button=>button.textContent==='Search').onclick();
    check(dialog.querySelector('.command-results').textContent.includes('Native fixture'),'Native UI result missing');
    const matches=await window.ThingsBookDesktop.searchLibrary('starlight');check(matches[0].text.includes('café and 星'),'Native Unicode result corrupted');
    await lock();check(!key,'Lock did not complete');check((await window.ThingsBookDesktop.searchLibrary('starlight')).length===0,'Native index survived lock');window.ThingsBookDesktop.clearSearch();
    await unlock({preventDefault(){}});check(!!key&&books.length===1,'Password-free native reopening failed');await lock();
    return {index:true,search:true,unicode:true,lockClearsIndex:true,deviceProtected:true,invalidDeviceCipherRejected:true,passwordFreeReopen:true};
   })()`);
   await fs.writeFile(process.env.THINGSBOOK_SMOKE_RESULT,JSON.stringify(result));}catch(error){await fs.writeFile(process.env.THINGSBOOK_SMOKE_RESULT,JSON.stringify({error:error.message}));}closeAfterSave=true;window.close();
 }
}
if(!app.requestSingleInstanceLock())app.quit();else{
 app.on('second-instance',()=>{if(window){if(window.isMinimized())window.restore();window.show();window.focus();}});
 app.whenReady().then(start).catch(error=>{dialog.showErrorBox('AnF Books could not open',error.message);quitting=true;app.quit();});
 app.on('before-quit',()=>{cancelSpeech();if(voiceListJob){voiceListJob.kill();voiceListJob=null;}nativeCore.cancel();});
 app.on('window-all-closed',()=>app.quit());
}
