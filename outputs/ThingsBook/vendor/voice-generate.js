'use strict';
/* Voice Studio: type -> pick a voice -> generate -> waveform -> download.
   Local first, honest always:
   - Piper / Pocket read-aloud stays in the reader (not duplicated here).
   - The 18 pack samples are preview-only originals (ears FAILED, #107/#108);
     nothing here clones, substitutes, or labels a clone as a pack voice.
   - Cloud speech is BYOK OpenRouter: the key lives in a closure variable for
     this visit only. It is never stored, logged, or sent anywhere except the
     Authorization header to the exact host openrouter.ai, after an explicit
     tap that shows the estimated cost and that the text leaves the device.
   - The demo voice is a synthetic tone, labelled as not speech.
   Catalogue checked 2026-12-28 (Fish Audio pricing docs; OpenRouter model
   pages for StepAudio 3 TTS and Eleven v4). Prices go stale: re-check after
   2027-02-11 (45 days) before trusting a number here. */
(function (global) {
  const CHECKED = '2026-12-28';
  const STALE_AFTER = '2027-02-11';
  const MAX_CHARS = 5000;          // hard cap per generation
  const CHAPTER_WARN_CHARS = 1000; // past this, warn like a chapter send
  const CREDIT_FEE = 0.055;        // OpenRouter credit-purchase fee
  const CHARS_PER_MINUTE = 900;    // ~150 wpm narration estimate
  const ENDPOINT = 'https://openrouter.ai/api/v1/audio/speech';

  const MODELS = [
    {id: 'demo-tone', kind: 'demo', label: 'Demo tone (synthetic, not speech)',
     pricePerMillion: 0, unit: 'chars',
     truth: 'Free. Generates a labelled synthetic tone on this device so you can test waveform, seek and download. It is not speech and never pretends to be.'},
    {id: 'fish-audio/s3-pro', kind: 'cloud', label: 'Fish Audio S3 Pro — $15 / M UTF-8 bytes',
     pricePerMillion: 15, unit: 'bytes',
     truth: 'Paid. Billed per UTF-8 byte, so accented and non-Latin text costs more per character. Needs your OpenRouter key and balance.'},
    {id: 'fish-audio/s3-pro-free', kind: 'cloud', label: 'Fish Audio S3 Pro Free — $0, fair-use testing',
     pricePerMillion: 0, unit: 'bytes',
     truth: 'Free model, not a free pass: still needs an OpenRouter account and key, runs under fair-use limits for testing/prototyping, output is for non-commercial testing use, and Fish listed it as available through 2026-12-31 — it may be gone or limited when you tap Generate. Live availability of this exact OpenRouter model ID is UNVERIFIED; a failure message will say so plainly.'},
    {id: 'stepfun/stepaudio-3-tts', kind: 'cloud', label: 'StepAudio 3 TTS — $14 / M characters',
     pricePerMillion: 14, unit: 'chars',
     truth: 'Paid. $14.00/M characters on OpenRouter (checked 2026-12-28). Needs your OpenRouter key and balance.'},
    {id: 'elevenlabs/eleven-v4', kind: 'cloud', label: 'Eleven v4 — $80 / M characters',
     pricePerMillion: 80, unit: 'chars',
     truth: 'Paid. $80.00/M characters on OpenRouter (checked 2026-12-28). Needs your OpenRouter key and balance.'},
  ];
  const LOCAL_NOTES = [
    'Piper and Pocket voices: local, free, in the reader read-aloud controls — this studio does not duplicate or replace them.',
    'Voice pack (18 samples): preview-only original recordings, byte-identical. Live pack narration failed the ears test (#107/#108), so no clone or substitute is offered under a pack name here.',
    'Install Books over the existing install; never uninstall to update.',
  ];
  // ElevenLabs Creator comparison (checked 2026-12-28): $22/mo, 121k credits.
  const CREATOR = {monthly: 22, credits: 121000};

  const utf8Bytes = text => new TextEncoder().encode(String(text)).length;
  const charCount = text => [...String(text)].length;
  const modelById = id => MODELS.find(m => m.id === id) || null;

  function estimate(text, modelId) {
    const model = modelById(modelId);
    if (!model) throw new Error('unknown model: ' + modelId);
    const chars = charCount(text), bytes = utf8Bytes(text);
    const units = model.unit === 'bytes' ? bytes : chars;
    const cost = units / 1e6 * model.pricePerMillion;
    return {model: model.id, chars, bytes, units, unit: model.unit,
      minutes: chars / CHARS_PER_MINUTE, cost,
      costWithCreditFee: cost * (1 + CREDIT_FEE),
      overCap: chars > MAX_CHARS, chapterSized: chars > CHAPTER_WARN_CHARS};
  }
  function creatorComparison() {
    const perMillionChars = CREATOR.monthly / CREATOR.credits * 1e6;
    return {...CREATOR, perMillionChars,
      // How much text $22 buys on each route, for break-even reading.
      fishBytesFor22: CREATOR.monthly / 15 * 1e6,
      elevenV4CharsFor22: CREATOR.monthly / 80 * 1e6,
      note: 'Creator math assumes 1 credit ≈ 1 character and full use of all 121k credits; unused credits expire, so real cost per character is higher. At full use Creator is ~$' +
        perMillionChars.toFixed(0) + '/M chars vs Eleven v4 API $80/M and Fish S3 Pro $15/M bytes — pay-as-you-go is cheaper per character; a subscription only wins on included features, not unit price.'};
  }
  function assertEndpoint(url) {
    const u = new URL(url);
    if (u.protocol !== 'https:' || u.hostname !== 'openrouter.ai' || u.pathname !== '/api/v1/audio/speech')
      throw new Error('refusing non-OpenRouter speech endpoint: ' + u.hostname);
    return u.href;
  }
  // Real peaks from real samples: max absolute value per bucket, 0..1.
  function waveformPeaks(samples, buckets) {
    const n = Math.max(1, buckets | 0), out = new Array(n).fill(0);
    if (!samples || !samples.length) return out;
    const per = samples.length / n;
    for (let i = 0; i < n; i++) {
      let peak = 0;
      const from = Math.floor(i * per), to = Math.max(from + 1, Math.floor((i + 1) * per));
      for (let j = from; j < to && j < samples.length; j++)
        peak = Math.max(peak, Math.abs(samples[j]));
      out[i] = Math.min(1, peak);
    }
    return out;
  }
  // Demo tone WAV (16-bit PCM mono). A gentle chirp; labelled synthetic.
  function demoToneWav(seconds) {
    const rate = 22050, total = Math.floor(rate * (seconds || 2));
    const buf = new ArrayBuffer(44 + total * 2), v = new DataView(buf);
    const writeStr = (off, s) => { for (let i = 0; i < s.length; i++) v.setUint8(off + i, s.charCodeAt(i)); };
    writeStr(0, 'RIFF'); v.setUint32(4, 36 + total * 2, true); writeStr(8, 'WAVEfmt ');
    v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
    v.setUint32(24, rate, true); v.setUint32(28, rate * 2, true);
    v.setUint16(32, 2, true); v.setUint16(34, 16, true);
    writeStr(36, 'data'); v.setUint32(40, total * 2, true);
    for (let i = 0; i < total; i++) {
      const t = i / rate, freq = 330 + 220 * (i / total);
      const env = Math.min(1, i / (rate * 0.05), (total - i) / (rate * 0.05));
      v.setInt16(44 + i * 2, Math.round(0.35 * env * Math.sin(2 * Math.PI * freq * t) * 32767), true);
    }
    return new Uint8Array(buf);
  }
  // Real peaks straight from 16-bit PCM WAV bytes (no AudioContext needed,
  // which headless/suspended contexts may never resolve).
  function wavPeaks(bytes, buckets) {
    if (!bytes || bytes.length < 44) return null;
    const tag = (o, n) => String.fromCharCode(...bytes.slice(o, o + n));
    if (tag(0, 4) !== 'RIFF' || tag(8, 4) !== 'WAVE') return null;
    const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    let off = 12, channels = 1, bits = 16;
    while (off + 8 <= bytes.length) {
      const id = tag(off, 4), size = v.getUint32(off + 4, true);
      if (id === 'fmt ') { channels = v.getUint16(off + 10, true); bits = v.getUint16(off + 22, true); }
      if (id === 'data') {
        if (bits !== 16) return null;
        const frames = Math.floor(size / (2 * channels)), samples = new Float32Array(frames);
        for (let i = 0; i < frames; i++) samples[i] = v.getInt16(off + 8 + i * 2 * channels, true) / 32768;
        return waveformPeaks(samples, buckets);
      }
      off += 8 + size + (size % 2);
    }
    return null;
  }
  // Store-only ZIP (no compression) so the PWA pack downloads in one tap.
  const CRC_TABLE = (() => { const t = []; for (let n = 0; n < 256; n++) { let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
  function crc32(bytes) { let c = 0xFFFFFFFF;
    for (const b of bytes) c = CRC_TABLE[(c ^ b) & 0xFF] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }
  function zipStore(files) { // [{name, data:Uint8Array}]
    const enc = new TextEncoder(), chunks = [], central = []; let offset = 0;
    for (const f of files) {
      const name = enc.encode(f.name), crc = crc32(f.data);
      const local = new DataView(new ArrayBuffer(30));
      local.setUint32(0, 0x04034b50, true); local.setUint16(4, 20, true);
      local.setUint32(14, crc, true); local.setUint32(18, f.data.length, true);
      local.setUint32(22, f.data.length, true); local.setUint16(26, name.length, true);
      chunks.push(new Uint8Array(local.buffer), name, f.data);
      const cen = new DataView(new ArrayBuffer(46));
      cen.setUint32(0, 0x02014b50, true); cen.setUint16(4, 20, true); cen.setUint16(6, 20, true);
      cen.setUint32(16, crc, true); cen.setUint32(20, f.data.length, true);
      cen.setUint32(24, f.data.length, true); cen.setUint16(28, name.length, true);
      cen.setUint32(42, offset, true);
      central.push(new Uint8Array(cen.buffer), name);
      offset += 30 + name.length + f.data.length;
    }
    const centralSize = central.reduce((a, c) => a + c.length, 0);
    const end = new DataView(new ArrayBuffer(22));
    end.setUint32(0, 0x06054b50, true); end.setUint16(8, files.length, true);
    end.setUint16(10, files.length, true); end.setUint32(12, centralSize, true);
    end.setUint32(16, offset, true);
    const all = [...chunks, ...central, new Uint8Array(end.buffer)];
    const out = new Uint8Array(all.reduce((a, c) => a + c.length, 0));
    let at = 0; for (const c of all) { out.set(c, at); at += c.length; }
    return out;
  }
  function pwaPackFiles() {
    const enc = new TextEncoder();
    const rows = MODELS.map(m => '<li><strong>' + m.label + '</strong> — ' + m.truth + '</li>').join('');
    const index = '<!doctype html><html lang="en"><head><meta charset="utf-8">' +
      '<meta name="viewport" content="width=device-width,initial-scale=1">' +
      '<title>AnF Books voice catalogue + cost calculator pack</title>' +
      '<link rel="manifest" href="manifest.webmanifest"><meta name="theme-color" content="#31594a">' +
      '<style>body{font-family:Georgia,serif;background:#f7f5ef;color:#243b33;margin:2rem auto;max-width:44rem;padding:0 1rem;line-height:1.6}h1{font-weight:400}textarea{width:100%;min-height:128px}</style></head><body>' +
      '<h1>Voice catalogue + cost calculator</h1><p>Static catalogue and cost calculator pack exported from AnF Books. ' +
      'This pack cannot generate speech and is not a working Voice Studio; generation stays in AnF Books. ' +
      'No account, no tracker, nothing deployed for you. ' +
      'Catalogue checked ' + CHECKED + '; re-check prices after ' + STALE_AFTER + '.</p><ul>' + rows + '</ul>' +
      '<p>No generation happens in this pack, so no key is asked for and no text leaves this device. ' +
      'Use it to compare catalogue prices and estimate cost before generating in AnF Books. Cap there: ' + MAX_CHARS + ' characters per generation.</p>' +
      '<label>Text<textarea id="t" maxlength="' + MAX_CHARS + '"></textarea></label><p id="c" role="status"></p>' +
      '<script>const t=document.getElementById("t"),c=document.getElementById("c");' +
      't.oninput=()=>{const chars=[...t.value].length,bytes=new TextEncoder().encode(t.value).length;' +
      'c.textContent=chars+" chars · "+bytes+" UTF-8 bytes · ~"+(chars/900).toFixed(1)+" min · Fish S3 Pro $"+(bytes/1e6*15).toFixed(4)+" · Eleven v4 $"+(chars/1e6*80).toFixed(4)+" (plus 5.5% if buying OpenRouter credits)"};' +
      'if("serviceWorker" in navigator)navigator.serviceWorker.register("sw.js");</script></body></html>';
    const manifest = JSON.stringify({name: 'AnF Books Voice Catalogue + Calculator', short_name: 'Voice Calculator',
      start_url: '.', display: 'standalone', background_color: '#f7f5ef', theme_color: '#31594a',
      icons: [{src: 'icon.svg', sizes: 'any', type: 'image/svg+xml'}]}, null, 2);
    const sw = "'use strict';const C='voice-catalogue-calculator-v1',F=['.','index.html','manifest.webmanifest','icon.svg'];\n" +
      "self.addEventListener('install',e=>e.waitUntil(caches.open(C).then(c=>c.addAll(F))));\n" +
      "self.addEventListener('fetch',e=>{if(new URL(e.request.url).hostname==='openrouter.ai')return;" +
      "e.respondWith(caches.match(e.request).then(r=>r||caches.match('index.html')))});\n";
    const readme = '# AnF Books voice catalogue + cost calculator pack\n\n' +
      'This pack is a catalogue and cost calculator only: it cannot generate speech and is not a working Voice Studio. Generation stays in AnF Books.\n\n' +
      'Static files only. Nothing was deployed and no account was created for you.\n\n' +
      '## Put it on Cloudflare Pages (your tap, your account)\n' +
      '1. Unzip this pack.\n2. In Cloudflare dashboard: Workers & Pages -> Create -> Pages -> Upload assets.\n' +
      '3. Drag the unzipped files in and deploy. Or serve the folder with any static host.\n\n' +
      '## Honesty labels\n- Catalogue checked ' + CHECKED + '; stale after ' + STALE_AFTER + ' — re-check prices.\n' +
      '- s3-pro-free is fair-use testing only, still needs an account/key, non-commercial output.\n' +
      '- No generation happens in this pack, so no key is asked for and no text leaves the device.\n' +
      '- Pack voices stay preview-only in AnF Books; this pack contains no pack samples and no clones.\n';
    const icon = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect width="100" height="100" rx="18" fill="#31594a"/><path d="M25 62V38M40 72V28M55 66V34M70 58V42" stroke="#f7f5ef" stroke-width="7" stroke-linecap="round"/></svg>';
    return [{name: 'index.html', data: enc.encode(index)},
      {name: 'manifest.webmanifest', data: enc.encode(manifest)},
      {name: 'sw.js', data: enc.encode(sw)},
      {name: 'README.md', data: enc.encode(readme)},
      {name: 'icon.svg', data: enc.encode(icon)}];
  }

  const core = {CHECKED, STALE_AFTER, MAX_CHARS, CHAPTER_WARN_CHARS, CREDIT_FEE,
    ENDPOINT, MODELS, LOCAL_NOTES, CREATOR, utf8Bytes, charCount, estimate,
    creatorComparison, assertEndpoint, waveformPeaks, wavPeaks, demoToneWav, crc32, zipStore, pwaPackFiles};
  if (typeof module !== 'undefined' && module.exports) { module.exports = core; return; }
  global.ThingsVoiceGenerate = core;
  let resetMounted = null; // set by mount(); lock() calls core.reset()

  // ---- UI (browser only) ----
  function mount() {
    const host = document.getElementById('voice-generate');
    if (!host || host.dataset.mounted) return;
    host.dataset.mounted = '1';
    let apiKey = ''; // memory only, this visit; cleared on demand, never persisted
    let audioUrl = '', audioBlob = null, peaks = [], audioName = '';
    // Lock/reset bumps generation so a late fetch or decode cannot
    // repopulate text, key, audio or status after the library locks.
    let generation = 0, pendingConfirm = null;
    // Installed shells filter network requests to the app origin, so the
    // cloud fetch can never succeed there; say so instead of blaming the key.
    const shellBlocksCloud = !!(global.ThingsBookAndroid || global.ThingsBookDesktop);
    const el = (tag, cls, text) => { const n = document.createElement(tag);
      if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };
    const money = n => '$' + n.toFixed(n < 0.01 && n > 0 ? 4 : 2);

    host.append(el('p', 'eyebrow', 'VOICE STUDIO'));
    host.append(el('h2', '', 'Type it. Hear it. Keep the file.'));
    host.append(el('p', 'fine', 'Local voices stay local. Cloud voices are bring-your-own-key OpenRouter: ' +
      'your key is held in memory for this visit only — never stored or logged — and text is sent only when you ' +
      'confirm, to openrouter.ai only. Catalogue checked ' + CHECKED + '; re-check prices after ' + STALE_AFTER + '.' +
      (shellBlocksCloud ? ' Cloud generation is not available in this installed app: its network filter blocks openrouter.ai, so no key or text is sent from here. The demo tone and local reader voices still work; open AnF Books in a browser for cloud voices.' : '')));
    for (const note of LOCAL_NOTES) host.append(el('p', 'fine vs-note', note));

    const textLabel = el('label', '', 'Text to speak (cap ' + MAX_CHARS + ' characters)');
    const text = el('textarea', 'vs-text'); text.maxLength = MAX_CHARS; text.rows = 5;
    text.placeholder = 'Type a line, a paragraph, or paste a short passage you have rights to share…';
    textLabel.append(text); host.append(textLabel);

    const modelLabel = el('label', '', 'Voice / model');
    const picker = el('select', 'vs-picker');
    for (const m of MODELS) { const o = el('option', '', m.label +
      (shellBlocksCloud && m.kind === 'cloud' ? ' (not available in this installed app)' : ''));
      o.value = m.id; o.disabled = shellBlocksCloud && m.kind === 'cloud'; picker.append(o); }
    modelLabel.append(picker); host.append(modelLabel);
    const truth = el('p', 'fine vs-truth', ''); host.append(truth);

    const voiceLabel = el('label', '', 'Voice ID (cloud models: copy the exact ID from the model page on OpenRouter)');
    const voice = el('input', 'vs-voice'); voice.autocomplete = 'off';
    voiceLabel.append(voice); host.append(voiceLabel);

    const keyLabel = el('label', '', 'OpenRouter API key (memory only — never stored)');
    const key = el('input', 'vs-key'); key.type = 'password'; key.autocomplete = 'off';
    key.placeholder = 'sk-or-… (this visit only)';
    key.addEventListener('input', () => { apiKey = key.value.trim(); });
    const clearKey = el('button', 'secondary', 'Forget key now'); clearKey.type = 'button';
    clearKey.onclick = () => { apiKey = ''; key.value = ''; pendingConfirm = null;
      confirmBox.hidden = true; confirmText.textContent = '';
      status.textContent = 'Key forgotten. It was never stored.'; };
    keyLabel.append(key); host.append(keyLabel, clearKey);

    const calc = el('p', 'vs-calc', ''); calc.setAttribute('role', 'status'); host.append(calc);
    const warn = el('p', 'error vs-warn', ''); warn.setAttribute('role', 'alert'); host.append(warn);
    const cmp = creatorComparison();
    host.append(el('p', 'fine', 'ElevenLabs Creator comparison: $22/mo for 121k credits ≈ ' +
      money(cmp.perMillionChars) + '/M chars at full use (1 credit ≈ 1 char; unused credits expire). ' +
      'The same $22 buys ~' + Math.round(cmp.fishBytesFor22 / 1000) + 'k Fish S3 Pro bytes or ~' +
      Math.round(cmp.elevenV4CharsFor22 / 1000) + 'k Eleven v4 chars pay-as-you-go. ' + cmp.note));

    const generate = el('button', 'primary', 'Generate'); generate.type = 'button';
    const confirmBox = el('div', 'vs-confirm'); confirmBox.hidden = true;
    const confirmText = el('p', 'fine', '');
    const confirmBtn = el('button', 'primary', 'Yes — send text and generate'); confirmBtn.type = 'button';
    const cancelBtn = el('button', 'secondary', 'Cancel'); cancelBtn.type = 'button';
    cancelBtn.onclick = () => { pendingConfirm = null; confirmBox.hidden = true; };
    confirmBox.append(confirmText, confirmBtn, cancelBtn);
    const status = el('p', 'fine', ''); status.setAttribute('role', 'status');
    host.append(generate, confirmBox, status);

    const canvas = el('canvas', 'vs-wave'); canvas.width = 720; canvas.height = 96;
    canvas.setAttribute('aria-label', 'Waveform. Activate to seek.');
    const audio = el('audio', 'vs-audio'); audio.controls = true; audio.preload = 'metadata';
    const playBtn = el('button', 'secondary', 'Play / pause'); playBtn.type = 'button';
    playBtn.onclick = () => { if (audio.paused) audio.play(); else audio.pause(); };
    const download = el('button', 'secondary', 'Download audio in-app'); download.type = 'button';
    download.disabled = true;
    // Saves go through the app download path when present: on Android that
    // is the user-picker export awaited to actual completion, so "Saved"
    // is only said after the shell confirms the write. The blob anchor is
    // the browser fallback, worded as a started download, not a proven save.
    async function saveFile(blob, name, doneLabel) {
      const gen = generation; // a reset during the save owns the status
      // Force a picker-accepted type by filename: a cloud blob type may be
      // empty or unexpected, and the user cannot fix that spelling.
      const forced = /\.wav$/i.test(name) ? 'audio/wav' : /\.mp3$/i.test(name) ? 'audio/mpeg'
        : /\.zip$/i.test(name) ? 'application/zip' : '';
      if (forced && blob.type !== forced) blob = new Blob([blob], {type: forced});
      try {
        if (global.ThingsDownloadBlob) {
          await global.ThingsDownloadBlob(blob, name);
          if (gen !== generation) return;
          status.textContent = global.ThingsBookAndroid
            ? 'Saved ' + name + ' to your chosen location. ' + doneLabel
            : 'Download started in-app. No other site was opened. ' + doneLabel;
        } else {
          const url = URL.createObjectURL(blob);
          const a = el('a'); a.href = url; a.download = name;
          document.body.append(a); a.click(); a.remove();
          setTimeout(() => URL.revokeObjectURL(url), 4000);
          if (gen !== generation) return;
          status.textContent = 'Download started in-app. No other site was opened. ' + doneLabel;
        }
      } catch (err) {
        if (gen !== generation) return;
        status.textContent = 'Not saved: ' + (err && err.message || err);
      }
    }
    download.onclick = () => { if (!audioBlob) return;
      saveFile(audioBlob, audioName || 'voice-studio-audio.mp3', ''); };
    const packBtn = el('button', 'secondary', 'Download voice catalogue + cost calculator pack (.zip)'); packBtn.type = 'button';
    packBtn.onclick = () => {
      const zip = zipStore(pwaPackFiles());
      saveFile(new Blob([zip], {type: 'application/zip'}),
        'anfbooks-voice-catalogue-calculator.zip',
        'Catalogue + calculator pack only: it cannot generate speech. Nothing was deployed; no account was created.');
    };
    host.append(canvas, audio, playBtn, download, packBtn);

    function drawWave() {
      const ctx = canvas.getContext('2d'); if (!ctx) return;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.fillStyle = '#31594a';
      const w = canvas.width / Math.max(1, peaks.length);
      peaks.forEach((p, i) => { const h = Math.max(2, p * canvas.height);
        ctx.fillRect(i * w, (canvas.height - h) / 2, Math.max(1, w - 1), h); });
      if (audio.duration) { ctx.fillStyle = '#b49a65';
        ctx.fillRect(canvas.width * (audio.currentTime / audio.duration), 0, 2, canvas.height); }
    }
    canvas.addEventListener('click', e => {
      if (!audio.duration) return;
      const r = canvas.getBoundingClientRect();
      audio.currentTime = audio.duration * Math.min(1, Math.max(0, (e.clientX - r.left) / r.width));
      drawWave();
    });
    audio.addEventListener('timeupdate', drawWave);

    async function setAudio(blob, label, gen, name) {
      if (gen !== generation) return; // locked/reset while generating
      if (audioUrl) URL.revokeObjectURL(audioUrl);
      audioBlob = blob; audioUrl = URL.createObjectURL(blob);
      audioName = name || 'voice-studio-audio.mp3';
      audio.src = audioUrl; download.disabled = false;
      let found = [];
      try {
        const bytes = new Uint8Array(await blob.arrayBuffer());
        if (gen !== generation) return;
        found = wavPeaks(bytes, 120) || [];
        if (!found.length) {
          const ctx = new (window.AudioContext || window.webkitAudioContext)();
          const decoded = await Promise.race([ctx.decodeAudioData(bytes.buffer.slice(0)),
            new Promise((_, rej) => setTimeout(() => rej(new Error('decode timeout')), 4000))]);
          if (gen !== generation) { ctx.close(); return; }
          found = waveformPeaks(decoded.getChannelData(0), 120);
          ctx.close();
        }
      } catch (_) { found = []; }
      if (gen !== generation) return;
      peaks = found;
      drawWave();
      status.textContent = label + (peaks.length ? ' Waveform shows real peaks from the audio; tap it to seek.' :
        ' Waveform unavailable for this file in this browser; playback and download still work.');
    }
    // Lock/reset: nothing typed, keyed or generated survives. Pending
    // generation and any shown confirmation are invalidated first.
    function reset() {
      generation++; pendingConfirm = null;
      confirmBox.hidden = true; confirmText.textContent = '';
      apiKey = ''; key.value = ''; text.value = ''; voice.value = '';
      try { audio.pause(); } catch (_) { /* already stopped */ }
      audio.removeAttribute('src');
      try { audio.load(); } catch (_) { /* no source to load */ }
      if (audioUrl) URL.revokeObjectURL(audioUrl);
      audioUrl = ''; audioBlob = null; audioName = ''; peaks = [];
      picker.value = 'demo-tone';
      download.disabled = true;
      drawWave(); refresh();
      status.textContent = '';
    }
    resetMounted = reset;
    function refresh() {
      const m = modelById(picker.value), est = estimate(text.value, picker.value);
      truth.textContent = m.truth;
      voiceLabel.hidden = keyLabel.hidden = clearKey.hidden = m.kind !== 'cloud';
      calc.textContent = est.chars + ' chars · ' + est.bytes + ' UTF-8 bytes · ~' +
        est.minutes.toFixed(1) + ' min of speech · estimated ' + money(est.cost) +
        (est.cost > 0 ? ' (' + money(est.costWithCreditFee) + ' if you buy credits, incl. 5.5% OpenRouter credit fee)' : '') +
        ' on ' + m.label.split(' — ')[0] + '.';
      warn.textContent = est.overCap ? 'Over the ' + MAX_CHARS + '-character cap — shorten the text.' :
        est.chapterSized ? 'Chapter-sized text: sending it to a cloud voice shares that passage outside this device. ' +
          'Only send text you have rights to share; never a whole book you do not own.' : '';
      generate.disabled = !text.value.trim() || est.overCap || (shellBlocksCloud && m.kind === 'cloud');
    }
    text.addEventListener('input', refresh);
    picker.addEventListener('change', refresh);

    generate.onclick = () => {
      const m = modelById(picker.value), est = estimate(text.value, picker.value);
      if (m.kind === 'demo') { pendingConfirm = null; confirmBox.hidden = true;
        setAudio(new Blob([demoToneWav(2)], {type: 'audio/wav'}),
          'Demo tone generated on-device. Synthetic tone — not speech.',
          generation, 'voice-studio-demo-tone.wav'); return; }
      if (shellBlocksCloud) { status.textContent = 'Cloud generation is not available in this installed app: ' +
        'its network filter blocks openrouter.ai, so nothing was sent and your key was not used. ' +
        'Use the demo tone here, local reader voices, or open AnF Books in a browser for cloud voices.'; return; }
      if (!apiKey) { status.textContent = 'Paste your OpenRouter key first. It stays in memory for this visit only.'; return; }
      if (!voice.value.trim()) { status.textContent = 'Enter the exact voice ID from the model page on OpenRouter first.'; return; }
      // Snapshot exactly what the confirmation discloses. Edits after this
      // point cannot change what confirm sends; tap Generate again to
      // disclose a changed text, model, voice or cost.
      pendingConfirm = {text: text.value, modelId: m.id, modelLabel: m.label,
        voiceId: voice.value.trim(), apiKey, est};
      confirmText.textContent = 'This sends ' + est.chars + ' characters (' + est.bytes + ' UTF-8 bytes) off this device ' +
        'to openrouter.ai for ' + m.label + '. Estimated cost ' + money(est.cost) +
        (est.cost > 0 ? ' (' + money(est.costWithCreditFee) + ' incl. 5.5% credit-purchase fee)' : ' — free fair-use testing, non-commercial output') +
        '. Your key goes only in the Authorization header and is never stored. ' +
        (est.chapterSized ? 'This is chapter-sized: make sure you have rights to share this text. ' : '') +
        'Nothing is sent until you tap confirm.';
      confirmBox.hidden = false;
    };
    confirmBtn.onclick = async () => {
      const snap = pendingConfirm; pendingConfirm = null;
      confirmBox.hidden = true;
      if (!snap) return; // reset/lock or cancel already dropped it
      const gen = generation;
      status.textContent = 'Generating on ' + snap.modelLabel.split(' — ')[0] + '…';
      try {
        assertEndpoint(ENDPOINT); const res = await fetch('https://openrouter.ai/api/v1/audio/speech', {method: 'POST',
          headers: {'Content-Type': 'application/json', Authorization: 'Bearer ' + snap.apiKey},
          body: JSON.stringify({model: snap.modelId, input: snap.text, voice: snap.voiceId,
            response_format: 'mp3'})});
        if (gen !== generation) return; // locked while generating: stay cleared
        if (!res.ok) { const detail = (await res.text()).slice(0, 300);
          throw new Error('OpenRouter said ' + res.status + ': ' + detail); }
        const blob = await res.blob();
        if (gen !== generation) return;
        if (!blob.size) throw new Error('OpenRouter returned empty audio.');
        await setAudio(blob, 'Generated with ' + snap.modelLabel + '.', gen,
          'voice-studio-' + snap.modelId.replace(/[^a-z0-9]+/gi, '-') +
          (blob.type && blob.type.includes('wav') ? '.wav' : '.mp3'));
      } catch (err) {
        if (gen !== generation) return;
        status.textContent = 'Generation failed: ' + err.message +
          ' Your key was not stored; check balance, voice ID and model availability, then try again.';
      }
    };
    refresh();
  }
  core.mount = mount;
  core.reset = () => { if (resetMounted) resetMounted(); };
})(typeof window !== 'undefined' ? window : globalThis);
