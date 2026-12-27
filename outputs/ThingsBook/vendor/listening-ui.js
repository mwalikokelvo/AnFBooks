'use strict';
window.ThingsListening=(()=>{
  const bar=document.querySelector('.narrator-bar');
  const volume=el('input');volume.type='range';volume.id='narrator-volume';volume.min=0;volume.max=1;volume.step=.05;volume.value=1;volume.setAttribute('aria-label','Narration volume');
  const label=el('label','','Voice volume');label.append(volume);bar.append(label);volume.oninput=()=>ThingsReader.volumeChanged();
  const fade=el('input');fade.type='checkbox';fade.id='narrator-fade';fade.checked=true;const fadeLabel=el('label','','Fade at bedtime ');fadeLabel.append(fade);bar.append(fadeLabel);fade.onchange=()=>ThingsReader.remember();
  const controls=[];for(const [text,seconds]of[['Back 15s',-15],['Forward 15s',15]]){const button=el('button','secondary',text);button.type='button';button.onclick=()=>ThingsReader.seekSeconds(seconds);button.title='Seek within generated audio. Device voices use the passage controls.';bar.append(button);controls.push(button);}
  let stateChanged=function(){for(const button of controls)button.disabled=!ThingsReader.canSeek();if(navigator.mediaSession){try{navigator.mediaSession.playbackState=ThingsReader.isSpeaking()?'playing':ThingsReader.active()?'paused':'none';if(!ThingsReader.active())navigator.mediaSession.metadata=null;}catch{}}};
  if(navigator.mediaSession){for(const [action,handler]of[['play',()=>{if(!ThingsReader.isSpeaking())ThingsReader.togglePlayback();}],['pause',()=>{if(ThingsReader.isSpeaking())ThingsReader.togglePlayback();}],['stop',()=>ThingsReader.stop()],['seekbackward',()=>ThingsReader.seekSeconds(-15)],['seekforward',()=>ThingsReader.seekSeconds(15)]]){try{navigator.mediaSession.setActionHandler(action,handler);}catch{}}}

  const pitch=el('select');pitch.id='narrator-pitch';pitch.setAttribute('aria-label','Voice pitch (device voices)');
  for(const v of [0.8,0.9,1,1.1,1.2]){const o=el('option','','Pitch '+v+'×');o.value=String(v);pitch.append(o);}
  pitch.value='1';const pitchLabel=el('label','','Pitch ');pitchLabel.append(pitch);bar.append(pitchLabel);
  pitch.onchange=()=>ThingsReader.remember();
  const wave=el('canvas');wave.id='narrator-waveform';wave.width=480;wave.height=56;wave.setAttribute('role','slider');
  wave.setAttribute('aria-label','Passage waveform — tap to seek within generated audio');wave.tabIndex=0;wave.setAttribute('aria-valuemin','0');wave.setAttribute('aria-valuemax','100');wave.onkeydown=e=>{if(e.key==='ArrowRight'){ThingsReader.seekSeconds(15);e.preventDefault();}if(e.key==='ArrowLeft'){ThingsReader.seekSeconds(-15);e.preventDefault();}};wave.title='Tap to seek within this passage of generated audio';
  wave.style.cssText='width:min(480px,100%);height:56px;min-height:48px;cursor:pointer;touch-action:manipulation';
  bar.append(wave);
  let peaksCache={src:'',peaks:null};
  async function drawWave(){
    const state=ThingsReader.audioState?.();const ctx=wave.getContext('2d');if(!ctx)return;
    ctx.clearRect(0,0,wave.width,wave.height);
    const frac=state&&state.duration?Math.max(0,Math.min(1,state.currentTime/state.duration)):0;
    if(state&&state.src&&state.src!==peaksCache.src&&/^(blob:|data:)/.test(state.src)){
      peaksCache={src:state.src,peaks:null};
      const forSrc=state.src;let ac=null;
      try{const buf=await (await fetch(forSrc)).arrayBuffer();const AC=window.AudioContext||window.webkitAudioContext;
        if(AC){ac=new AC();const decoded=await ac.decodeAudioData(buf);if(peaksCache.src===forSrc)peaksCache.peaks=window.ListeningCore.peaks(decoded.getChannelData(0),64);}}catch{}finally{ac?.close?.();}
    }
    const peaks=peaksCache.peaks||new Array(64).fill(0.25);const bw=wave.width/peaks.length;
    peaks.forEach((peak,i)=>{const h=Math.max(3,peak*wave.height);ctx.fillStyle=(i/peaks.length)<=frac?'#c9a227':'#8a9a92';ctx.fillRect(i*bw+1,(wave.height-h)/2,Math.max(2,bw-2),h);});
    wave.setAttribute('aria-valuenow',String(Math.round(frac*100)));
  }
  wave.onclick=event=>{const rect=wave.getBoundingClientRect();const fraction=(event.clientX-rect.left)/Math.max(1,rect.width);if(ThingsReader.seekFraction?.(fraction))drawWave();else ThingsReader.seekSeconds(0);};
  const queueBtn=el('button','secondary','Queue chapter');queueBtn.type='button';
  const queueLabel=el('span','fine','');queueLabel.id='narrator-queue-status';
  const clearBtn=el('button','secondary','Clear queue');clearBtn.type='button';
  function renderQueue(){const q=ThingsReader.chapterQueue?.()||[];queueLabel.textContent=q.length?'Queued chapters: '+q.map(n=>n+1).join(', '):'Chapter queue empty';}
  queueBtn.onclick=()=>{ThingsReader.queueChapter?.();renderQueue();};
  clearBtn.onclick=()=>{ThingsReader.clearQueue?.();renderQueue();};
  bar.append(queueBtn,clearBtn,queueLabel);renderQueue();
  const baseState=stateChanged;stateChanged=function(){baseState();drawWave();renderQueue();};
  stateChanged();return {stateChanged};
})();

 // Passage timeline replay loads on first reader open, not on every start
 // (eager-JS budget): core first, then its panel.
 (()=>{let loading=false;const load=()=>{if(loading||window.PassageTimeline)return;loading=true;
  const core=document.createElement('script');core.src='vendor/passage-timeline.js';
  core.onload=()=>{const ui=document.createElement('script');ui.src='vendor/passage-timeline-ui.js';document.head.append(ui);};
  document.head.append(core);};
  const dialog=document.getElementById('reader-dialog');
  if(dialog)new MutationObserver(()=>{if(dialog.open)load();}).observe(dialog,{attributes:true,attributeFilter:['open']});})();
 // Desktop keep-awake: Windows narration only, load on reader open.
 (()=>{let d=false;const g=document.getElementById('reader-dialog');if(g)new MutationObserver(()=>{if(g.open&&!d){d=true;const sc=document.createElement('script');sc.src='vendor/desktop-awake.js';document.head.append(sc);}}).observe(g,{attributes:true,attributeFilter:['open']});})();
 // Note & source integrity loads the same way, on first reader open.
 (()=>{let loading=false;const load=()=>{if(loading||window.NoteIntegrity)return;loading=true;
  const core=document.createElement('script');core.src='vendor/note-integrity.js';
  core.onload=()=>{const ui=document.createElement('script');ui.src='vendor/note-integrity-ui.js';document.head.append(ui);};
  document.head.append(core);};
  const dialog=document.getElementById('reader-dialog');
  if(dialog)new MutationObserver(()=>{if(dialog.open)load();}).observe(dialog,{attributes:true,attributeFilter:['open']});})();
