'use strict';
// One-tap in-app Piper voice download (Dec 28), lazy-loaded when the
// narration panel opens: progress/pause/resume/cancel/retry here; native
// code pins size+SHA-256, verifies, extracts and activates the voice.
// No browser, no download page. Licence/size are stated in the panel copy.
window.ThingsPiperDownload = (() => {
  const q = id => document.getElementById(id);
  function mount(refreshVoices) {

  function showPiperDownload(state){
    if(!state||state.kind!=='piper')return;
    const bar=q('piper-progress'),status=q('piper-download-status');
    bar.hidden=false;bar.value=state.percent||0;
    const mb=value=>`${(value/1024/1024).toFixed(0)} MB`;
    status.textContent=state.state==='downloading'?`Downloading Piper voice in the app… ${mb(state.received||0)} of ${mb(state.total||0)} (${bar.value}%).`
      :state.state==='paused'?`Paused at ${mb(state.received||0)} of ${mb(state.total||0)}. Resume continues from there.`
      :state.state==='verifying'?'Download finished. Verifying SHA-256 and activating the voice…'
      :state.state==='done'?'Piper voice installed and verified. Pick “Piper — free offline voice” in Voice and read aloud offline.'
      :state.state==='cancelled'?'Piper download cancelled. Nothing was installed.'
      :state.state==='error'?(state.error||'Piper download failed. Nothing was installed; retry when the connection is back.')
      :'';
    q('piper-download').hidden=['downloading','verifying','done'].includes(state.state);
    q('piper-download').textContent=state.state==='error'?'Retry Piper download in app':'Download free Piper voice in app (about 86 MB)';
    q('piper-pause').hidden=state.state!=='downloading';
    q('piper-resume').hidden=state.state!=='paused';
    q('piper-cancel').hidden=!['downloading','paused'].includes(state.state);
    if(state.state==='done')refreshVoices().catch(()=>{});
  }
  function piperDownloadAction(action){
    Promise.resolve(window.ThingsBookDesktop?.download?.('piper',action))
      .then(state=>showPiperDownload({kind:'piper',...state}))
      .catch(error=>showPiperDownload({kind:'piper',state:'error',error:error?.message}));
  }

    q('piper-download-row').hidden = !window.ThingsBookDesktop;
    window.ThingsBookDesktop?.onDownloadProgress?.(showPiperDownload);
    q('piper-download').onclick = () => piperDownloadAction('start');
    q('piper-pause').onclick = () => piperDownloadAction('pause');
    q('piper-resume').onclick = () => piperDownloadAction('resume');
    q('piper-cancel').onclick = () => piperDownloadAction('cancel');
  }
  return Object.freeze({ mount });
})();
