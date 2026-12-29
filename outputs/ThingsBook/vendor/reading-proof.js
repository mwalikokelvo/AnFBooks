/* Local, opt-in proof. Engine acceptance is not proof of audible speech. */
(function(root){
  'use strict';
  const unknown='UNVERIFIED';
  const pick=(v,options)=>options.includes(v)?v:unknown;
  function receipt(meta,report,engine){
    const valid=pick(engine,['windows','personal','piper','piper-narrator-fallback','android','device','pack-unavailable']);
    return {schema:1,app:'anfbooks',version:typeof meta.version==='string'&&/^\d{1,6}\.\d{1,6}\.\d{1,6}$/.test(meta.version)?meta.version:unknown,
      platform:pick(meta.platform,['desktop','android','web']),learner_report:{source:'self-reported',reading:pick(report.reading,['read','partly-read','not-tried']),ears:pick(report.ears,['heard','not-heard','not-tried'])},
      narration:{engine:valid,source:valid===unknown?unknown:valid==='pack-unavailable'?'pack-refused-no-play':valid==='android'?'native-queue-accepted':valid==='device'?'device-onstart':'media-play-accepted',pack_played:unknown},
      self_test:unknown,crash_status:unknown};
  }
  let dialog,revision=0;
  function reset(){revision++;if(dialog){const old=dialog;dialog=null;if(old.open)old.close();old.remove();}}
  function open(active,evidence){
    reset();if(!active())return;
    const doc=root.document,ownerRevision=revision,valid=()=>revision===ownerRevision&&active();
    const node=dialog=doc.createElement('dialog');node.setAttribute('aria-label','Reading proof');
    function element(tag,text){const n=doc.createElement(tag);if(text)n.textContent=text;node.append(n);return n;}
    element('h2','Reading proof');
    element('p','Request a local receipt with your chosen verdict and the last narration acceptance or pack refusal in this open reader. No title, text, voice name or raw log. Audible voice identity is not verified.');
    function select(label,options){const l=element('label',label),s=doc.createElement('select');l.append(s);for(const [value,text] of [[unknown,'Not verified'],...options]){const o=doc.createElement('option');o.value=value;o.textContent=text;s.append(o);}return s;}
    const reading=select('Reading',[['read','Read'],['partly-read','Partly read'],['not-tried','Not tried']]);
    const ears=select('Did you hear narration?',[['heard','Heard'],['not-heard','Not heard'],['not-tried','Not tried']]);
    const status=element('p','');status.setAttribute('role','status');
    const exportButton=element('button','Request local proof file');exportButton.className='primary';
    const close=element('button','Close');close.className='secondary';close.onclick=reset;
    node.addEventListener('close',()=>{if(dialog===node)reset();});
    exportButton.onclick=async()=>{
      if(!valid()){reset();return;}
      let url;
      try{
        const meta={version:doc.querySelector('meta[name="app-version"]')?.content,platform:root.ThingsBookAndroid?'android':root.ThingsBookDesktop?'desktop':'web'};
        const data=receipt(meta,{reading:reading.value,ears:ears.value},evidence());
        if(!valid()){reset();return;}
        const blob=new root.Blob([JSON.stringify(data,null,2)+'\n'],{type:'application/json'});
        if(!valid()){reset();return;}
        // App save path: Android routes through the native SAF transfer
        // (blob-anchor downloads have no WebView handler there); the
        // valid() fence cancels staging if lock/close intervenes.
        if(typeof root.downloadBlob==='function'){
          await root.downloadBlob(blob,'anfbooks-reading-proof.json',valid);
        }else{
          url=root.URL.createObjectURL(blob);
          const a=doc.createElement('a');a.href=url;a.download='anfbooks-reading-proof.json';
          if(!valid()){reset();return;}
          doc.body.append(a);try{if(valid())a.click();}finally{a.remove();}
        }
        if(valid())status.textContent='Local download requested; file saving is up to this device.';
      }catch{if(valid())status.textContent='Could not request a local file.';}
      finally{if(url)root.setTimeout(()=>root.URL.revokeObjectURL(url),1000);}
    };
    doc.body.append(node);if(valid())node.showModal();else reset();
  }
  root.ReadingProof=Object.freeze({open,reset});
  if(typeof module!=='undefined')module.exports={receipt};
})(typeof window!=='undefined'?window:globalThis);
