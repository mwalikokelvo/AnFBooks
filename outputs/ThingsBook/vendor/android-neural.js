'use strict';
// Android personal + Kevo pack voices bridge. Pack voices read in their real
// voices through the selected engine: Auto is Pocket (private pack/model) first
// when installed, else the downloadable Chatterbox Nano model (about 496 MB,
// once, checksum-pinned in the native code), else a clearly labelled device
// fallback. The download starts only from the button below, after an honest
// warning, and can be cancelled and resumed.
window.ThingsAndroidNeural = (() => {
  const native = window.ThingsBookAndroid;
  if (!native?.personalRequest) return null;
  const pending = new Map();
  // First use verifies and loads a 496 MB model and prepares the voice, and
  // each passage is synthesised on the phone, so allow minutes, not seconds.
  const CALL_TIMEOUT_MS = 300000;
  function call(action, timeoutMs = CALL_TIMEOUT_MS, download = false) {
    return new Promise((resolve, reject) => {
      const id = crypto.randomUUID();
      const timer = timeoutMs > 0 ? setTimeout(() => {
        pending.delete(id);
        stopSpeech(false);
        reject(Error('Personal voice preparation timed out. Try a shorter passage or an offline device voice.'));
      }, timeoutMs) : null;
      pending.set(id, {resolve, reject, timer, download});
      native.personalRequest(id, JSON.stringify(action));
    });
  }
  function receive(id, text) {
    const entry = pending.get(id);
    if (!entry) return;
    pending.delete(id);
    if (entry.timer) clearTimeout(entry.timer);
    try {
      const r = JSON.parse(text);
      r.error ? entry.reject(Error(r.error)) : entry.resolve(r.value);
    } catch {
      entry.reject(Error('Personal voice response could not be read.'));
    }
  }
  function stopSpeech(release = false) {
    native.cancelPersonal(!!release);
    for (const [id, entry] of pending) {
      // A model download is not narration: stopping speech never cancels it.
      if (entry.download) continue;
      pending.delete(id);
      if (entry.timer) clearTimeout(entry.timer);
      entry.reject(Error('Personal narration cancelled.'));
    }
  }
  const status = () => {
    try { return JSON.parse(native.personalStatus()); } catch { return {}; }
  };
  const customVoices = async () => status().voices || [];
  const streamCustom = async (text, voice, kind = 'prose', engine) => {
    const r = await call({action: 'synthesize', text, voice, kind, engine: engine || 'auto'});
    if (!/^[a-f0-9-]{36}$/.test(r.ticket || '')) throw Error('Invalid local audio segment.');
    return '/personal-audio?ticket=' + r.ticket;
  };
  const api = {
    receive,
    customVoices,
    streamCustom,
    warmCustom: (voice, engine) => call({action: 'warm', voice: voice || '', engine: engine || 'auto'}),
    stopSpeech,
    releaseCustomStream: url => {
      try {
        const u = new URL(url, location.href);
        if (u.pathname === '/personal-audio') native.releasePersonal(u.searchParams.get('ticket') || '');
      } catch {}
    },
    synthesizeCustom: async (text, voice, kind, engine) => {
      const url = await streamCustom(text, voice, kind, engine);
      try {
        return new Uint8Array(await (await fetch(url, {credentials: 'omit', cache: 'no-store'})).arrayBuffer());
      } finally {
        api.releaseCustomStream(url);
      }
    },
    chatterboxStatus: () => status().chatterbox || null,
    // Both pack engines' installed states, for the selector labels and Auto routing.
    packEngineStatus: () => { const s = status(); return {pocket: s.pocket || {installed: false}, chatterbox: s.chatterbox || {installed: false}}; },
    chatterboxProgress(done, total) {
      downloadDone = done;
      downloadTotal = total || downloadTotal;
      renderDownloadButton();
    },
  };

  // --- Real pack voices download button (narrator bar) ---
  let downloadDone = 0;
  let downloadTotal = 0;
  let downloading = false;
  const downloadButton = document.createElement('button');
  downloadButton.type = 'button';
  downloadButton.className = 'secondary';
  function renderDownloadButton() {
    const model = api.chatterboxStatus();
    if (!model) { downloadButton.hidden = true; return; }
    downloadButton.hidden = false;
    if (model.installed && !downloading) {
      downloadButton.textContent = 'Real pack voices installed (Chatterbox)';
      downloadButton.disabled = true;
    } else if (downloading || model.downloading) {
      const total = downloadTotal || model.total || 0;
      const done = downloadDone || model.done || 0;
      const percent = total ? Math.min(100, Math.floor(done * 100 / total)) : 0;
      downloadButton.textContent = 'Downloading real pack voices… ' + percent + '% (tap to cancel)';
      downloadButton.disabled = false;
    } else {
      downloadButton.textContent = 'Download real pack voices (496 MB)';
      downloadButton.disabled = false;
    }
  }
  downloadButton.onclick = async () => {
    const model = api.chatterboxStatus();
    if (downloading || model?.downloading) {
      call({action: 'cancelChatterboxDownload'}, 0).catch(() => {});
      window.nativeNotice?.('Download cancelled. Tap download again to resume where it stopped.');
      return;
    }
    if (model?.installed) return;
    const warning = 'Download the real Kevo pack voices?\n\n' +
      'This downloads the Chatterbox Nano voice model (about 496 MB, once) so Cart, Grandpa, ' +
      'Dav, Burt and the other pack voices read in their real voices, cloned from their samples ' +
      'on this phone. Nothing is uploaded.\n\n' +
      'Use Wi-Fi and check you have the free space. Narration is prepared on the phone, so there ' +
      'may be pauses between passages while the next one is made, especially the first time. ' +
      'Until the download finishes, pack voices keep using the labelled device-voice fallback.';
    if (!window.confirm(warning)) return;
    downloading = true;
    downloadDone = model?.done || 0;
    downloadTotal = model?.total || 0;
    renderDownloadButton();
    try {
      // download=true marks the pending entry so stopSpeech() leaves it alone.
      await call({action: 'downloadChatterbox'}, 0, true);
      window.nativeNotice?.('Real pack voices installed. Choose a Kevo pack voice and press Read aloud.');
      window.nativeSpeechReady?.();
    } catch (error) {
      window.nativeNotice?.(error.message || 'The real pack voice download did not finish. Tap download again to resume it.');
    } finally {
      downloading = false;
      renderDownloadButton();
    }
  };
  const bar = document.querySelector('.narrator-bar');
  bar.append(downloadButton);
  renderDownloadButton();

  const settings = document.createElement('button');
  settings.type = 'button';
  settings.className = 'secondary';
  settings.textContent = 'Install private Android voices';
  settings.onclick = () => { ThingsReader.stop(); native.choosePersonalPack(); };
  bar.append(settings);
  window.nativePersonalPackResult = message => {
    window.nativeNotice?.(message);
    renderDownloadButton();
    window.nativeSpeechReady?.();
  };
  // A private build may carry its voice pack; the app installs it once when no voices are installed.
  setTimeout(() => { try { native.installBundledVoices?.(); } catch {} }, 1500);
  return api;
})();
