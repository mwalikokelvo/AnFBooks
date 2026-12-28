'use strict';
// Android personal + Kevo pack voices bridge. Pack voices read in their real
// voices through Pocket (the private pack/model) when installed, else a clearly
// labelled device fallback.
window.ThingsAndroidNeural = (() => {
  const native = window.ThingsBookAndroid;
  if (!native?.personalRequest) return null;
  const pending = new Map();
  // First use verifies and loads the model and prepares the voice, and each
  // passage is synthesised on the phone, so allow minutes, not seconds.
  const CALL_TIMEOUT_MS = 300000;
  function call(action, timeoutMs = CALL_TIMEOUT_MS) {
    return new Promise((resolve, reject) => {
      const id = crypto.randomUUID();
      const timer = timeoutMs > 0 ? setTimeout(() => {
        pending.delete(id);
        stopSpeech(false);
        reject(Error('Personal voice preparation timed out. Try a shorter passage or an offline device voice.'));
      }, timeoutMs) : null;
      pending.set(id, {resolve, reject, timer});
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
    // Pocket's installed state, for the selector labels and Auto routing.
    packEngineStatus: () => { const s = status(); return {pocket: s.pocket || {installed: false}}; },
  };

  const bar = document.querySelector('.narrator-bar');
  const settings = document.createElement('button');
  settings.type = 'button';
  settings.className = 'secondary';
  settings.textContent = 'Install private Android voices (manual: choose your pack file)';
  settings.onclick = () => { ThingsReader.stop(); native.choosePersonalPack(); };
  bar?.append(settings);
  window.nativePersonalPackResult = message => {
    window.nativeNotice?.(message);
    window.nativeSpeechReady?.();
  };
  // A private build may carry its voice pack; the app installs it once when no voices are installed.
  setTimeout(() => { try { native.installBundledVoices?.(); } catch {} }, 1500);
  return api;
})();
