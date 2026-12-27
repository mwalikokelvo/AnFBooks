'use strict';
/* Add-by-link audiobooks (Dec 27, 2026 study, built originally).
   Paste a link, keep it on your shelf, listen here when the source
   allows it, and read along / re-voice text you supply yourself.

   Rights boundary, by design:
   - YouTube links are saved as "listen at the source" entries only.
     Nothing is downloaded, transcribed or re-voiced from YouTube;
     playback stays with YouTube's own player/page.
   - Direct audio files and LibriVox / Internet Archive / Gutenberg
     audio play here only after the user confirms the recording is
     theirs, public domain, or licensed to them.
   - Re-voicing reads text the user pastes or owns, with the device
     voice. It never fetches a transcript from a video site.
   Entries persist sealed with the library key through
   window.ThingsLinkAudioStore (app.js); while locked they live only
   in this module's memory and the UI says so plainly. */
(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else { root.ThingsLinkAudio = api; if (typeof document !== 'undefined') api.mount(); }
})(typeof window !== 'undefined' ? window : globalThis, function () {
  const clean = (v, n) => String(v == null ? '' : v).replace(/\s+/g, ' ').trim().slice(0, n || 300);
  const AUDIO_EXT = /\.(mp3|m4a|m4b|ogg|oga|opus|wav|flac|aac)(\?|#|$)/i;
  const SPEEDS = [0.75, 1, 1.25, 1.5, 1.75, 2];
  const SLEEP_MINUTES = [0, 5, 15, 30, 45, 60, 90];

  function parseUrl(raw) {
    const text = clean(raw, 2000);
    if (!text) return null;
    try {
      const u = new URL(/^https?:\/\//i.test(text) ? text : 'https://' + text);
      if (!/^https?:$/.test(u.protocol) || !u.hostname.includes('.')) return null;
      return u;
    } catch { return null; }
  }
  function youtubeId(u) {
    const host = u.hostname.replace(/^(www\.|m\.)/, '');
    if (host === 'youtu.be') return (u.pathname.slice(1).match(/^[\w-]{6,20}/) || [''])[0];
    if (host === 'youtube.com' || host === 'music.youtube.com') {
      if (u.pathname === '/watch') return clean(u.searchParams.get('v'), 20);
      const m = u.pathname.match(/^\/(shorts|live|embed)\/([\w-]{6,20})/);
      if (m) return m[2];
    }
    return '';
  }
  function titleFromUrl(u) {
    const seg = decodeURIComponent(u.pathname.split('/').filter(Boolean).pop() || '')
      .replace(AUDIO_EXT, '').replace(/[-_]+/g, ' ').trim();
    return clean(seg.replace(/\b\w/g, c => c.toUpperCase()), 160);
  }
  /* kind: youtube | librivox | archive | gutenberg | direct-audio | web
     playHere: audio element may stream it after the rights check.
     officialOnly: playback must stay at the source. */
  function classifyLink(raw) {
    const u = parseUrl(raw);
    if (!u) return { kind: 'invalid', ok: false, playHere: false, officialOnly: false, source: '', title: '', note: 'That does not look like a link. Paste the full address, starting with https://' };
    const host = u.hostname.replace(/^(www\.|m\.)/, '').toLowerCase();
    const yt = youtubeId(u);
    if (yt) return { kind: 'youtube', ok: true, playHere: false, officialOnly: true, source: 'YouTube', id: yt,
      url: 'https://www.youtube.com/watch?v=' + yt, title: '',
      note: 'Saved as a listen-at-the-source entry. YouTube playback stays on YouTube; nothing is downloaded or re-voiced from it. Paste text you own below if you want this device to read it in another voice.' };
    if (host === 'librivox.org' || host.endsWith('.librivox.org'))
      return { kind: 'librivox', ok: true, playHere: AUDIO_EXT.test(u.pathname), officialOnly: !AUDIO_EXT.test(u.pathname),
        source: 'LibriVox', url: u.href, title: titleFromUrl(u),
        note: 'LibriVox recordings are public domain. A direct audio link plays here; a catalogue page opens at LibriVox so you can pick a chapter file.' };
    if (host === 'archive.org' || host.endsWith('.archive.org'))
      return { kind: 'archive', ok: true, playHere: AUDIO_EXT.test(u.pathname), officialOnly: !AUDIO_EXT.test(u.pathname),
        source: 'Internet Archive', url: u.href, title: titleFromUrl(u),
        note: 'Check the item page licence first. A direct audio link plays here once you confirm you may keep it.' };
    if (host === 'gutenberg.org' || host.endsWith('.gutenberg.org'))
      return { kind: 'gutenberg', ok: true, playHere: AUDIO_EXT.test(u.pathname), officialOnly: !AUDIO_EXT.test(u.pathname),
        source: 'Project Gutenberg', url: u.href, title: titleFromUrl(u),
        note: 'Project Gutenberg texts are public domain in the US. Add the book file for reading, or a direct audio link to listen here.' };
    if (AUDIO_EXT.test(u.pathname))
      return { kind: 'direct-audio', ok: true, playHere: true, officialOnly: false, source: host, url: u.href,
        title: titleFromUrl(u), note: 'Direct audio file. It streams here and stays on your shelf; confirm below that it is yours, public domain, or licensed to you.' };
    return { kind: 'web', ok: true, playHere: false, officialOnly: true, source: host, url: u.href, title: titleFromUrl(u),
      note: 'A web page, not an audio file. It is saved as an open-at-the-source entry; paste text you own below to have this device read it aloud.' };
  }
  function validateEntry(input) {
    const c = classifyLink(input && input.url);
    if (!c.ok) return { ok: false, error: c.note };
    const title = clean(input.title, 200) || c.title;
    if (!title) return { ok: false, error: 'Give it a title so you can find it on your shelf.' };
    if (c.playHere && !input.rightsConfirmed)
      return { ok: false, error: 'Confirm this recording is yours, public domain, or licensed to you before it plays here.' };
    return { ok: true, entry: {
      id: 'link-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8),
      kind: c.kind, source: c.source, url: c.url, title,
      author: clean(input.author, 160), playHere: c.playHere, officialOnly: c.officialOnly,
      rights: c.playHere ? 'confirmed-by-user' : 'at-source',
      text: String(input.text || '').slice(0, 400000),
      positionSec: 0, partIndex: 0, speed: 1, clips: [], addedAt: Date.now(), lastPlayedAt: 0 } };
  }
  function sanitizeEntries(list) {
    if (!Array.isArray(list)) return [];
    return list.filter(e => e && typeof e === 'object' && parseUrl(e.url)).slice(0, 200).map(e => ({
      id: clean(e.id, 60) || 'link-restored', kind: clean(e.kind, 30), source: clean(e.source, 80),
      url: parseUrl(e.url).href, title: clean(e.title, 200) || 'Untitled', author: clean(e.author, 160),
      playHere: !!e.playHere && e.kind !== 'youtube', officialOnly: !!e.officialOnly || e.kind === 'youtube',
      rights: clean(e.rights, 40), text: String(e.text || '').slice(0, 400000),
      positionSec: Math.max(0, Number(e.positionSec) || 0), partIndex: Math.max(0, Number(e.partIndex) | 0),
      speed: SPEEDS.includes(Number(e.speed)) ? Number(e.speed) : 1,
      clips: (Array.isArray(e.clips) ? e.clips : []).slice(0, 100).map(cl => ({
        atSec: Math.max(0, Number(cl && cl.atSec) || 0), partIndex: Math.max(0, Number(cl && cl.partIndex) | 0),
        note: clean(cl && cl.note, 200), madeAt: Number(cl && cl.madeAt) || 0 })),
      addedAt: Number(e.addedAt) || 0, lastPlayedAt: Number(e.lastPlayedAt) || 0 }));
  }
  /* Split supplied text into listenable parts: chapter/part headings
     when present, otherwise paragraph chunks of roughly 1,200 chars so
     one device-voice utterance never runs away. */
  function splitParts(text) {
    const raw = String(text || '').replace(/\r\n/g, '\n').trim();
    if (!raw) return [];
    const headed = raw.split(/\n(?=(?:chapter|part|book|section)\s+[\divxlc]+\b)/i).map(s => s.trim()).filter(Boolean);
    const blocks = headed.length > 1 ? headed : raw.split(/\n{2,}/).map(s => s.trim()).filter(Boolean);
    const parts = [];
    for (const block of blocks) {
      if (block.length <= 1600) { parts.push(block); continue; }
      let rest = block;
      while (rest.length > 1600) {
        let cut = rest.lastIndexOf('. ', 1600);
        if (cut < 600) cut = rest.lastIndexOf(' ', 1600);
        if (cut < 600) cut = 1600;
        parts.push(rest.slice(0, cut + 1).trim()); rest = rest.slice(cut + 1).trim();
      }
      if (rest) parts.push(rest);
    }
    return parts.slice(0, 2000).map((body, i) => {
      const first = body.split('\n')[0].trim();
      const heading = /^(chapter|part|book|section)\s+[\divxlc]+\b/i.test(first) && first.length < 90 ? first : '';
      const shown = heading ? body.slice(body.indexOf('\n') + 1).trim() || body : body;
      return { index: i, label: heading || 'Part ' + (i + 1), body: shown };
    });
  }
  const formatClock = sec => {
    sec = Math.max(0, Math.round(Number(sec) || 0));
    const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
    return (h ? h + ':' + String(m).padStart(2, '0') : String(m)) + ':' + String(s).padStart(2, '0');
  };
  function timeLeftLabel(durationSec, positionSec, speed) {
    const d = Number(durationSec) || 0, p = Number(positionSec) || 0, r = Number(speed) || 1;
    if (!d || d <= p) return d ? 'Finished' : '';
    const left = (d - p) / r;
    return left >= 3600 ? Math.floor(left / 3600) + 'h ' + Math.round((left % 3600) / 60) + 'm left'
      : Math.max(1, Math.round(left / 60)) + 'm left';
  }
  const nextSpeed = cur => SPEEDS[(SPEEDS.indexOf(Number(cur)) + 1) % SPEEDS.length] || 1;
  function makeClip(entry, atSec, partIndex, note) {
    return { atSec: Math.max(0, Number(atSec) || 0), partIndex: Math.max(0, Number(partIndex) | 0),
      note: clean(note, 200), madeAt: Date.now(), title: clean(entry && entry.title, 200) };
  }
  /* Fetching-state wording: honest about what was actually checked. */
  function fetchStateLabel(state, classified) {
    if (state === 'checking') return 'Fetching details from the link…';
    if (state === 'probed') return 'Ready — the audio answered and can play here.';
    if (state === 'probe-failed') return 'The audio did not answer a check here. You can still save it and try play; some hosts block checks.';
    if (state === 'ready') return classified && classified.officialOnly
      ? 'Ready — this one listens at the source.' : 'Ready to add to your shelf.';
    return '';
  }

  /* ---------------- browser UI (not run under Node tests) ---------------- */
  function mount() {
    const $ = id => document.getElementById(id);
    let entries = [], loaded = false, current = null, parts = [], mode = 'listen';
    let sleepTimer = null;
    const audio = new Audio(); audio.preload = 'metadata';
    const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

    function ensureDom() {
      if ($('link-audio-section')) return true;
      const addBtn = $('add-book'), toolbar = document.querySelector('.library-toolbar');
      if (!addBtn || !toolbar) return false;
      const btn = document.createElement('button');
      btn.id = 'add-by-link'; btn.className = 'secondary'; btn.textContent = 'Add by link';
      addBtn.after(btn);
      const section = document.createElement('section');
      section.id = 'link-audio-section'; section.className = 'link-audio'; section.hidden = true;
      section.innerHTML = '<div class="link-audio-head"><h2>Link audiobooks</h2><span id="link-audio-store-note" class="fine"></span></div><div id="link-audio-cards" class="link-audio-cards"></div>';
      toolbar.before(section);
      const dlg = document.createElement('dialog');
      dlg.id = 'link-audio-dialog'; dlg.className = 'link-audio-dialog';
      dlg.innerHTML = '<form method="dialog" id="link-audio-form">' +
        '<div class="dialog-heading"><div><p class="eyebrow">ADD BY LINK</p><h2>Keep it on your shelf.</h2></div>' +
        '<button type="button" class="close" data-close-link aria-label="Close">×</button></div>' +
        '<label for="link-audio-url">Link to the audiobook</label>' +
        '<input id="link-audio-url" type="url" inputmode="url" placeholder="Paste a LibriVox, direct-audio, or YouTube link">' +
        '<p id="link-audio-state" class="fine" role="status"></p><p id="link-audio-note" class="fine"></p>' +
        '<div class="form-row"><div><label for="link-audio-title">Title</label><input id="link-audio-title" maxlength="200"></div>' +
        '<div><label for="link-audio-author">Author</label><input id="link-audio-author" maxlength="160"></div></div>' +
        '<label class="import-copies fine" id="link-audio-rights-row"><input type="checkbox" id="link-audio-rights"> ' +
        'This recording is mine, public domain, or licensed to me</label>' +
        '<label for="link-audio-text">Text you own (optional — read along, or hear it in this device’s voice instead of the narrator)</label>' +
        '<textarea id="link-audio-text" rows="4" placeholder="Paste your own copy of the text. Nothing is fetched from a video site."></textarea>' +
        '<p id="link-audio-error" class="error" role="alert"></p>' +
        '<button type="button" id="link-audio-save" class="primary wide">Add to my shelf →</button></form>';
      document.body.append(dlg);
      const player = document.createElement('dialog');
      player.id = 'link-audio-player'; player.className = 'link-audio-player';
      player.innerHTML = '<div class="la-player">' +
        '<div class="la-top"><button type="button" id="la-close" class="secondary" aria-label="Close player">⌄</button>' +
        '<div class="la-mode" role="tablist"><button type="button" id="la-mode-listen" class="selected">Listen</button>' +
        '<button type="button" id="la-mode-read">Read &amp; Listen</button></div>' +
        '<button type="button" id="la-car" class="secondary" aria-pressed="false">Car</button></div>' +
        '<div class="la-cover" id="la-cover" aria-hidden="true">♪</div>' +
        '<h2 id="la-title"></h2><p id="la-meta" class="fine"></p>' +
        '<div id="la-read" class="la-read" hidden></div>' +
        '<p id="la-part" class="fine"></p>' +
        '<input id="la-seek" type="range" min="0" max="1000" value="0" aria-label="Seek">' +
        '<div class="la-times fine"><span id="la-pos">0:00</span><span id="la-left"></span><span id="la-dur"></span></div>' +
        '<div class="la-controls"><button type="button" id="la-prev" aria-label="Previous part">⏮</button>' +
        '<button type="button" id="la-back" aria-label="Back 15 seconds">↺15</button>' +
        '<button type="button" id="la-play" class="primary" aria-label="Play or pause">▶</button>' +
        '<button type="button" id="la-fwd" aria-label="Forward 15 seconds">15↻</button>' +
        '<button type="button" id="la-next" aria-label="Next part">⏭</button></div>' +
        '<div class="la-tools"><button type="button" id="la-speed" class="secondary">1× Speed</button>' +
        '<label class="fine">Timer <select id="la-sleep">' + SLEEP_MINUTES.map(m => '<option value="' + m + '">' + (m ? m + ' min' : 'Off') + '</option>').join('') + '</select></label>' +
        '<button type="button" id="la-clip" class="secondary">＋ Clip</button>' +
        '<a id="la-source" class="secondary la-source" target="_blank" rel="noopener noreferrer">Open at source</a></div>' +
        '<div id="la-clips" class="la-clips"></div><p id="la-msg" class="fine" role="status"></p></div>';
      document.body.append(player);
      const mini = document.createElement('div');
      mini.id = 'link-audio-mini'; mini.className = 'link-audio-mini'; mini.hidden = true;
      mini.innerHTML = '<button type="button" id="la-mini-open" class="la-mini-open"><b id="la-mini-title"></b><span id="la-mini-left" class="fine"></span></button>' +
        '<button type="button" id="la-mini-play" class="primary" aria-label="Play or pause">▶</button>';
      document.body.append(mini);
      wire(btn, dlg, player);
      return true;
    }
    async function load() {
      if (loaded) return;
      try {
        const store = window.ThingsLinkAudioStore;
        if (store) { entries = sanitizeEntries(await store.load()); loaded = true; }
      } catch { /* locked or unavailable: memory only, labelled below */ }
      render();
    }
    async function persist() {
      const note = $('link-audio-store-note');
      try {
        const store = window.ThingsLinkAudioStore;
        if (!store) throw new Error('no store');
        await store.save(entries); loaded = true;
        if (note) note.textContent = 'Kept sealed with your library on this device.';
      } catch {
        if (note) note.textContent = 'Open your library to keep these after closing the app.';
      }
    }
    function render() {
      const section = $('link-audio-section'); if (!section) return;
      section.hidden = !entries.length;
      $('link-audio-cards').innerHTML = entries.map((e, i) =>
        '<article class="la-card"><div class="la-card-cover" aria-hidden="true">' + esc((e.title || '♪').slice(0, 1)) + '</div>' +
        '<h3>' + esc(e.title) + '</h3><p class="fine">' + esc([e.author, e.source].filter(Boolean).join(' · ')) + '</p>' +
        '<p class="fine">' + (e.officialOnly ? 'Listens at the source' : 'Plays here') +
        (e.positionSec ? ' · at ' + formatClock(e.positionSec) : '') + (e.clips.length ? ' · ' + e.clips.length + ' clip' + (e.clips.length > 1 ? 's' : '') : '') + '</p>' +
        '<div class="la-card-actions"><button type="button" class="primary" data-la-open="' + i + '">' + (e.officialOnly && !e.text ? 'Open' : 'Listen') + '</button>' +
        '<button type="button" class="secondary" data-la-remove="' + i + '">Remove</button></div></article>').join('');
      section.querySelectorAll('[data-la-open]').forEach(b => b.onclick = () => openPlayer(entries[Number(b.dataset.laOpen)]));
      section.querySelectorAll('[data-la-remove]').forEach(b => b.onclick = async () => {
        entries.splice(Number(b.dataset.laRemove), 1); await persist(); render();
      });
    }
    function setMode(next) {
      mode = next;
      $('la-mode-listen').classList.toggle('selected', mode === 'listen');
      $('la-mode-read').classList.toggle('selected', mode === 'read');
      $('la-read').hidden = mode !== 'read';
      $('la-cover').hidden = mode === 'read';
      if (mode === 'read') renderRead();
    }
    function renderRead() {
      const box = $('la-read'); if (!box || !current) return;
      box.innerHTML = parts.length
        ? parts.map(p => '<p data-part="' + p.index + '" class="' + (p.index === current.partIndex ? 'la-current' : '') + '"><b>' + esc(p.label) + '</b><br>' + esc(p.body) + '</p>').join('')
        : '<p class="fine">No text supplied for this one yet. Remove and re-add it with text you own to read along or hear this device’s voice.</p>';
      const cur = box.querySelector('.la-current');
      if (cur) cur.scrollIntoView({ block: 'center' });
    }
    function speakPart() {
      if (!current || !parts.length || !('speechSynthesis' in window)) {
        $('la-msg').textContent = 'This device has no built-in voice to re-read with.'; return;
      }
      speechSynthesis.cancel();
      const part = parts[Math.min(current.partIndex, parts.length - 1)];
      const utter = new SpeechSynthesisUtterance(part.body);
      utter.rate = current.speed;
      utter.onend = () => {
        if (current && current.partIndex < parts.length - 1) {
          current.partIndex++; $('la-part').textContent = parts[current.partIndex].label;
          renderRead(); persist(); speakPart();
        } else { $('la-play').textContent = '▶'; $('la-mini-play').textContent = '▶'; }
      };
      speechSynthesis.speak(utter);
      $('la-play').textContent = '⏸'; $('la-mini-play').textContent = '⏸';
      $('la-msg').textContent = 'Reading your supplied text in this device’s voice.';
    }
    function stopAll() {
      audio.pause();
      if ('speechSynthesis' in window) speechSynthesis.cancel();
      $('la-play').textContent = '▶'; const m = $('la-mini-play'); if (m) m.textContent = '▶';
    }
    function togglePlay() {
      if (!current) return;
      if (current.playHere && mode === 'listen') {
        if (audio.paused) { audio.play().catch(() => { $('la-msg').textContent = 'That audio would not start here. Open it at the source instead.'; }); }
        else audio.pause();
      } else if (parts.length) {
        if ('speechSynthesis' in window && speechSynthesis.speaking && !speechSynthesis.paused) {
          speechSynthesis.pause(); $('la-play').textContent = '▶'; $('la-mini-play').textContent = '▶';
        } else if ('speechSynthesis' in window && speechSynthesis.paused) {
          speechSynthesis.resume(); $('la-play').textContent = '⏸'; $('la-mini-play').textContent = '⏸';
        } else speakPart();
      } else {
        $('la-msg').textContent = 'This one listens at the source — use “Open at source”.';
      }
    }
    function openPlayer(entry) {
      if (!entry) return;
      current = entry; parts = splitParts(entry.text);
      entry.lastPlayedAt = Date.now();
      $('la-title').textContent = entry.title;
      $('la-meta').textContent = [entry.author, entry.source, entry.officialOnly ? 'listens at the source' : 'plays here'].filter(Boolean).join(' · ');
      $('la-cover').textContent = (entry.title || '♪').slice(0, 1);
      $('la-source').href = entry.url;
      $('la-speed').textContent = entry.speed + '× Speed';
      $('la-part').textContent = parts.length ? (parts[Math.min(entry.partIndex, parts.length - 1)] || {}).label || '' : '';
      $('la-msg').textContent = entry.officialOnly && !parts.length
        ? 'Playback stays at the source for this link. Add text you own to hear this device read it.' : '';
      renderClips(); setMode(entry.playHere ? 'listen' : (parts.length ? 'read' : 'listen'));
      if (entry.playHere) {
        if (audio.src !== entry.url) { audio.src = entry.url; }
        audio.playbackRate = entry.speed;
        const seekTo = () => { try { audio.currentTime = entry.positionSec || 0; } catch { /* metadata not ready */ } };
        if (audio.readyState >= 1) seekTo(); else audio.addEventListener('loadedmetadata', seekTo, { once: true });
      }
      $('la-mini-title').textContent = entry.title;
      $('link-audio-mini').hidden = false;
      const dlg = $('link-audio-player');
      if (!dlg.open) dlg.showModal();
      persist();
    }
    function renderClips() {
      const box = $('la-clips'); if (!box || !current) return;
      box.innerHTML = current.clips.length
        ? '<h3>Clips</h3>' + current.clips.map((c, i) =>
          '<button type="button" class="secondary" data-la-clip="' + i + '">' + formatClock(c.atSec) +
          (parts[c.partIndex] ? ' · ' + esc(parts[c.partIndex].label) : '') + (c.note ? ' — ' + esc(c.note) : '') + '</button>').join(' ')
        : '';
      box.querySelectorAll('[data-la-clip]').forEach(b => b.onclick = () => {
        const c = current.clips[Number(b.dataset.laClip)]; if (!c) return;
        current.partIndex = c.partIndex;
        if (current.playHere) { try { audio.currentTime = c.atSec; } catch { /* not ready */ } }
        renderRead(); persist();
      });
    }
    function wire(addBtn, dlg, player) {
      addBtn.onclick = async () => { await load(); dlg.showModal(); $('link-audio-url').focus(); };
      dlg.querySelector('[data-close-link]').onclick = () => dlg.close();
      let classified = null, probeToken = 0;
      $('link-audio-url').addEventListener('input', ev => {
        const raw = ev.target.value;
        classified = classifyLink(raw);
        $('link-audio-note').textContent = raw.trim() ? classified.note : '';
        $('link-audio-rights-row').hidden = !classified.playHere;
        if (classified.title && !$('link-audio-title').value) $('link-audio-title').value = classified.title;
        const state = $('link-audio-state');
        if (!raw.trim() || !classified.ok) { state.textContent = ''; return; }
        state.textContent = fetchStateLabel('checking', classified);
        const token = ++probeToken;
        if (classified.playHere) {
          const probe = new Audio(); probe.preload = 'metadata';
          let settled = false;
          const done = ok => { if (settled) return; settled = true; if (token === probeToken) state.textContent = fetchStateLabel(ok ? 'probed' : 'probe-failed', classified); probe.removeAttribute('src'); };
          probe.onloadedmetadata = () => done(true);
          probe.onerror = () => done(false);
          setTimeout(() => done(false), 8000);
          probe.src = classified.url;
        } else {
          state.textContent = fetchStateLabel('ready', classified);
        }
      });
      $('link-audio-save').onclick = async () => {
        const result = validateEntry({
          url: $('link-audio-url').value, title: $('link-audio-title').value,
          author: $('link-audio-author').value, rightsConfirmed: $('link-audio-rights').checked,
          text: $('link-audio-text').value });
        if (!result.ok) { $('link-audio-error').textContent = result.error; return; }
        $('link-audio-error').textContent = '';
        entries.unshift(result.entry);
        await persist(); render(); dlg.close();
        $('link-audio-form').reset(); $('link-audio-state').textContent = ''; $('link-audio-note').textContent = '';
        openPlayer(result.entry);
      };
      $('la-close').onclick = () => player.close();
      $('la-mode-listen').onclick = () => setMode('listen');
      $('la-mode-read').onclick = () => setMode('read');
      $('la-car').onclick = ev => {
        const on = player.classList.toggle('la-car-mode');
        ev.currentTarget.setAttribute('aria-pressed', String(on));
      };
      $('la-play').onclick = togglePlay;
      $('la-mini-play').onclick = togglePlay;
      $('la-mini-open').onclick = () => { if (current && !player.open) player.showModal(); };
      $('la-back').onclick = () => { if (current && current.playHere) audio.currentTime = Math.max(0, audio.currentTime - 15); };
      $('la-fwd').onclick = () => { if (current && current.playHere) audio.currentTime = Math.min(audio.duration || 0, audio.currentTime + 15); };
      $('la-prev').onclick = () => stepPart(-1);
      $('la-next').onclick = () => stepPart(1);
      function stepPart(d) {
        if (!current) return;
        if (parts.length) {
          current.partIndex = Math.min(parts.length - 1, Math.max(0, current.partIndex + d));
          $('la-part').textContent = parts[current.partIndex].label; renderRead(); persist();
          if ('speechSynthesis' in window && speechSynthesis.speaking) speakPart();
        } else if (current.playHere) {
          audio.currentTime = Math.max(0, Math.min(audio.duration || 0, audio.currentTime + d * 300));
        }
      }
      $('la-speed').onclick = () => {
        if (!current) return;
        current.speed = nextSpeed(current.speed);
        audio.playbackRate = current.speed;
        $('la-speed').textContent = current.speed + '× Speed';
        persist();
      };
      $('la-sleep').onchange = ev => {
        if (sleepTimer) clearTimeout(sleepTimer);
        const mins = Number(ev.target.value) || 0;
        if (mins) {
          sleepTimer = setTimeout(stopAll, mins * 60000);
          $('la-msg').textContent = 'Sleep timer: stops in ' + mins + ' minutes.';
        } else $('la-msg').textContent = 'Sleep timer off.';
      };
      $('la-clip').onclick = () => {
        if (!current) return;
        current.clips.unshift(makeClip(current, current.playHere ? audio.currentTime : current.positionSec, current.partIndex, ''));
        current.clips = current.clips.slice(0, 100);
        renderClips(); persist(); render();
        $('la-msg').textContent = 'Clip saved at ' + formatClock(current.clips[0].atSec) + '.';
      };
      $('la-seek').addEventListener('input', ev => {
        if (current && current.playHere && audio.duration) audio.currentTime = (Number(ev.target.value) / 1000) * audio.duration;
      });
      audio.addEventListener('timeupdate', () => {
        if (!current || !current.playHere) return;
        current.positionSec = audio.currentTime;
        $('la-pos').textContent = formatClock(audio.currentTime);
        $('la-dur').textContent = audio.duration ? '-' + formatClock(audio.duration - audio.currentTime) : '';
        $('la-left').textContent = timeLeftLabel(audio.duration, audio.currentTime, current.speed);
        $('la-mini-left').textContent = timeLeftLabel(audio.duration, audio.currentTime, current.speed);
        if (audio.duration) $('la-seek').value = String(Math.round((audio.currentTime / audio.duration) * 1000));
      });
      audio.addEventListener('play', () => { $('la-play').textContent = '⏸'; $('la-mini-play').textContent = '⏸'; });
      audio.addEventListener('pause', () => {
        $('la-play').textContent = '▶'; $('la-mini-play').textContent = '▶';
        if (current) { current.positionSec = audio.currentTime; persist(); render(); }
      });
      audio.addEventListener('ended', () => { if (current) { current.positionSec = 0; persist(); render(); } });
      player.addEventListener('close', () => { if (current) persist(); });
    }
    const boot = () => { if (ensureDom()) load(); };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
    else boot();
    /* The library unlocks after first paint; retry the sealed load on
       the first real interaction instead of polling. */
    document.addEventListener('click', () => { if (!loaded && ensureDom()) load(); }, { once: false });
  }

  return { classifyLink, validateEntry, sanitizeEntries, splitParts, formatClock,
    timeLeftLabel, nextSpeed, makeClip, fetchStateLabel, SPEEDS, SLEEP_MINUTES, mount };
});
