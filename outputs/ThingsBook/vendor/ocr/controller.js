'use strict';
const ThingsOCR = (() => {
  let task = null, scriptPromise;
  const root = new URL('.', new URL('vendor/ocr/controller.js', document.baseURI)).href;
  const language = document.getElementById('ocr-language');
  const pack = document.getElementById('ocr-pack');
  const packLabel = document.getElementById('ocr-pack-label');
  function changeLanguage() {
    cancel();
    pack.value = '';
    packLabel.hidden = language.value === 'eng';
    document.getElementById('ocr-pack-name').textContent = 'Choose ' + language.value + '.traineddata';
  }
  language.addEventListener('change', changeLanguage);
  pack.addEventListener('change', cancel);
  function reset() {
    language.value = 'eng';
    changeLanguage();
  }

  async function modelBytes(code) {
    const name = code + '.traineddata';
    const file = pack.files[0];
    if (!file || file.name.toLowerCase() !== name)
      throw new Error('Choose the local ' + name + ' file for this language.');
    if (!file.size || file.size > 64 * 1024 * 1024)
      throw new Error('Choose a compatible uncompressed ' + name + ' file (up to 64 MB).');
    try { return new Uint8Array(await file.arrayBuffer()); }
    catch { throw new Error('Could not read ' + name + '. Choose the file again.'); }
  }
  function engine() {
    if (window.Tesseract) return Promise.resolve(window.Tesseract);
    if (!scriptPromise) scriptPromise = new Promise((resolve,reject) => {
      const script=document.createElement('script');script.src=root+'tesseract.min.js';
      script.onload=()=>resolve(window.Tesseract);script.onerror=()=>{scriptPromise=null;script.remove();reject(new Error('The bundled text recognition engine could not load.'));};document.head.append(script);
    });
    return scriptPromise;
  }
  function cancel() { if(task) task.abort(); }
  async function recognize(canvas, onProgress=()=>{}) {
    cancel();const controller=new AbortController();task=controller;
    let worker, initialization, timeout, rejectAbort;
    const aborted=new Promise((_,reject)=>{rejectAbort=reject;});
    controller.signal.addEventListener('abort',()=>rejectAbort(new Error(controller.signal.reason==='timeout'?'Text recognition took too long. Try again with a clearer scan.':'Text recognition cancelled.')),{once:true});
    timeout=setTimeout(()=>controller.abort('timeout'),90000);
    try {
      const code = window.ThingsBookDesktop?.localOcrLanguages ? language.value : 'eng';
      const bytes = code === 'eng' ? null : await Promise.race([modelBytes(code), aborted]);
      const languageName = {eng:'English', spa:'Spanish', swa:'Kiswahili'}[code];
      onProgress('Preparing offline ' + languageName + ' text recognition…');
      const api=await Promise.race([engine(),aborted]);
      initialization=api.createWorker('eng',1,{workerPath:root+'worker.min.js',corePath:root,langPath:root.replace(/\/$/,''),cacheMethod:'none',gzip:true,workerBlobURL:true,errorHandler:()=>{},logger:message=>{if(!controller.signal.aborted&&message.status==='recognizing text')onProgress('Recognizing this page on your device… '+Math.round(message.progress*100)+'%');}});
      worker=await Promise.race([initialization,aborted]);
      if (bytes) {
        // Reuse the loaded filename in this worker's private WASM filesystem.
        // Asking v7 to reinitialize a new code would trigger a language fetch.
        try {
          await Promise.race([worker.FS('writeFile', ['eng.traineddata', bytes]), aborted]);
          await Promise.race([worker.reinitialize('eng', 1), aborted]);
        } catch (error) {
          if (controller.signal.aborted) throw error;
          throw new Error('Could not initialize ' + code + '.traineddata. Choose a compatible Tesseract LSTM language file.');
        }
      }
      await Promise.race([worker.setParameters({tessedit_pageseg_mode:'3',user_defined_dpi:'150'}),aborted]);
      const result=await Promise.race([worker.recognize(canvas),aborted]);
      return {languageName,text:String(result.data.text||'').trim(),confidence:Number(result.data.confidence)||0};
    } finally {
      clearTimeout(timeout);if(task===controller)task=null;
      if(worker)await worker.terminate();
      else if(initialization)initialization.then(value=>value.terminate(),()=>{});
    }
  }
  return {recognize,cancel,reset};
})();

window.ThingsOCR = ThingsOCR;
