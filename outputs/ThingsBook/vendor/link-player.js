'use strict';
/* Add-by-link audiobook player (Dec 27, 2026 study, built originally).
   Paste a link, keep it on your shelf, listen here when the source
   allows it, and read along / re-voice text you supply yourself.

   Rights + contact boundary, by design:
   - Pasting or typing a link contacts nothing. Classification is
     local string work only; no probe, no fetch, no media load.
   - Direct audio plays here only after the user ticks one explicit
     consent naming both halves: the recording is theirs / public
     domain / licensed, AND this app may contact that exact origin to
     stream it. The approved origin is stored sealed with the entry
     and re-checked against the link on every load and every play;
     stored classification/rights strings are never trusted.
   - Streaming goes through the app's own same-origin /link-media
     route (desktop + Android shells), never a direct cross-origin
     media load, so the page policy stays media-src 'self' blob:.
     The shells re-validate every hop: https only, no credentials or
     ports, public host resolving to public addresses, audio file
     shape, audio content type, no cookies. A host may redirect to
     its file servers; only hops passing the same checks are followed.
     In a plain web build the route does not exist and the player
     says so plainly, offering Open at source instead.
   - YouTube links are listen-at-the-source entries only. Nothing is
     downloaded, transcribed or re-voiced from YouTube.
   - Re-voicing reads text the user pastes or owns, with a voice that
     runs on this device only (localService / offline native voice).
     A network voice is never used for supplied text.
   Entries persist sealed with the library key through
   window.ThingsLinkAudioStore (app.js), fenced to the unlocked
   owner; lock/owner switch stops playback and blanks this module. */
(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else {
    root.ThingsLinkAudio = api;
    if (typeof document !== 'undefined') Object.assign(api, api.mount());
  }
})(typeof window !== 'undefined' ? window : globalThis, function () {
  const clean = (v, n) => String(v == null ? '' : v).replace(/\s+/g, ' ').trim().slice(0, n || 300);
  const AUDIO_EXT = /\.(mp3|m4a|m4b|ogg|oga|opus|wav|flac|aac)$/i;
  const SPEEDS = [0.75, 1, 1.25, 1.5, 1.75, 2];
  const SLEEP_MINUTES = [0, 5, 15, 30, 45, 60, 90];
  const MAX_URL = 1600;

  /* Private / local-only hosts are refused outright: a pasted link
     must never point this app at the home network. Mirrors the
     shells' /link-media checks so the UI verdict matches the route. */
  function isPublicHost(host) {
    host = String(host || '').toLowerCase();
    if (!host || host === 'localhost' || /\.(local|internal|home|lan)$/.test(host)) return false;
    if (!host.includes('.') || host.includes(':')) return false;
    if (!/^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(host)) return false;
    const labels = host.split('.');
    if (labels.every(l => /^\d+$/.test(l) || /^0x[0-9a-f]+$/i.test(l)) &&
        !/^\d+\.\d+\.\d+\.\d+$/.test(host)) return false;
    const ip = host.match(/^(\d+)\.(\d+)\.(\d+)\.(\d+)$/);
    if (ip) {
      const a = Number(ip[1]), b = Number(ip[2]);
      if (a === 0 || a === 10 || a === 127 || a >= 224 || (a === 169 && b === 254) ||
          (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) ||
          (a === 100 && b >= 64 && b <= 127) || (a === 192 && b === 0) ||
          (a === 198 && b >= 18 && b <= 19)) return false;
    }
    return true;
  }
  /* Strict link parsing: https only (a bare host is read as https),
     no credentials inside the link, no non-standard port, public
     host only. Returns null for anything else. */
  function parseUrl(raw) {
    const text = clean(raw, MAX_URL + 1);
    if (!text || text.length > MAX_URL) return null;
    let u;
    try { u = new URL(/^[a-z][a-z0-9+.-]*:/i.test(text) ? text : 'https://' + text); }
    catch { return null; }
    if (u.protocol !== 'https:' || u.username || u.password || u.port) return null;
    if (!isPublicHost(u.hostname)) return null;
    u.hash = '';
    return u;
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
    let seg = '';
    try { seg = decodeURIComponent(u.pathname.split('/').filter(Boolean).pop() || ''); } catch { seg = ''; }
    seg = seg.replace(AUDIO_EXT, '').replace(/[-_]+/g, ' ').trim();
    return clean(seg.replace(/\b\w/g, c => c.toUpperCase()), 160);
  }
  /* kind: youtube | librivox | archive | gutenberg | direct-audio | web
     playHere: the /link-media route may stream it after consent.
     officialOnly: playback must stay at the source. Local only:
     classifying a link never contacts the host. */
  function classifyLink(raw) {
    const u = parseUrl(raw);
    if (!u) return { kind: 'invalid', ok: false, playHere: false, officialOnly: false, source: '', origin: '', title: '',
      note: 'That link cannot be used here. Paste a full https:// address on a public site, with no password or port inside it.' };
    const host = u.hostname.replace(/^(www\.|m\.)/, '').toLowerCase();
    const audio = AUDIO_EXT.test(u.pathname);
    const base = { ok: true, origin: u.origin, title: titleFromUrl(u) };
    const yt = youtubeId(u);
    if (yt) return { ...base, kind: 'youtube', playHere: false, officialOnly: true, source: 'YouTube', id: yt,
      url: 'https://www.youtube.com/watch?v=' + yt, title: '',
      note: 'Saved as a listen-at-the-source entry. YouTube playback stays on YouTube; nothing is downloaded or re-voiced from it. Paste text you own below if you want this device to read it in another voice.' };
    if (host === 'librivox.org' || host.endsWith('.librivox.org'))
      return { ...base, kind: 'librivox', playHere: audio, officialOnly: !audio, source: 'LibriVox', url: u.href,
        note: 'LibriVox recordings are public domain. A direct audio link plays here after your consent below; a catalogue page opens at LibriVox so you can pick a chapter file. Nothing is contacted until you save and then press play, seek, or jump to a clip.' };
    if (host === 'archive.org' || host.endsWith('.archive.org'))
      return { ...base, kind: 'archive', playHere: audio, officialOnly: !audio, source: 'Internet Archive', url: u.href,
        note: 'Check the item page licence first. A direct audio link plays here once you confirm below that you may keep it. Nothing is contacted until you save and then press play, seek, or jump to a clip.' };
    if (host === 'gutenberg.org' || host.endsWith('.gutenberg.org'))
      return { ...base, kind: 'gutenberg', playHere: audio, officialOnly: !audio, source: 'Project Gutenberg', url: u.href,
        note: 'Project Gutenberg texts are public domain in the US. Add the book file for reading, or a direct audio link to listen here after your consent below. Nothing is contacted until you save and then press play, seek, or jump to a clip.' };
    if (audio)
      return { ...base, kind: 'direct-audio', playHere: true, officialOnly: false, source: host, url: u.href,
        note: 'Direct audio file. It streams here through this app after you consent below and press play, seek, or jump to a clip; nothing is contacted while you paste or type.' };
    return { ...base, kind: 'web', playHere: false, officialOnly: true, source: host, url: u.href,
      note: 'A web page, not an audio file. It is saved as an open-at-the-source entry; paste text you own below to have this device read it aloud.' };
  }
  function validateEntry(input) {
    const c = classifyLink(input && input.url);
    if (!c.ok) return { ok: false, error: c.note };
    const title = clean(input.title, 200) || c.title;
    if (!title) return { ok: false, error: 'Give it a title so you can find it on your shelf.' };
    if (c.playHere && (!input.rightsConfirmed || input.approvedOrigin !== c.origin))
      return { ok: false, error: 'Tick the consent first: this recording is yours, public domain, or licensed to you, and this app may contact ' + c.origin + ' to stream it.' };
    return { ok: true, entry: {
      id: 'link-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8),
      kind: c.kind, source: c.source, url: c.url, title,
      author: clean(input.author, 160), playHere: c.playHere, officialOnly: c.officialOnly,
      rights: c.playHere ? 'confirmed-by-user' : 'at-source',
      approvedOrigin: c.playHere ? c.origin : '',
      text: String(input.text || '').slice(0, 400000),
      positionSec: 0, partIndex: 0, speed: 1, clips: [], addedAt: Date.now(), lastPlayedAt: 0 } };
  }
  /* Stored entries are re-classified from their link every load.
     Stored kind/playHere/rights are claims, not facts: playback is
     allowed only when the fresh classification plays here AND the
     stored consent still names this exact origin. Anything else is
     kept on the shelf but must be re-confirmed before it plays. */
  function sanitizeEntries(list) {
    if (!Array.isArray(list)) return [];
    const out = [];
    for (const e of list.slice(0, 200)) {
      if (!e || typeof e !== 'object') continue;
      const c = classifyLink(e.url);
      if (!c.ok) continue;
      const consented = c.playHere && e.rights === 'confirmed-by-user' && e.approvedOrigin === c.origin;
      out.push({
        id: clean(e.id, 60) || 'link-restored', kind: c.kind, source: c.source,
        url: c.url, title: clean(e.title, 200) || c.title || 'Untitled', author: clean(e.author, 160),
        playHere: c.playHere, officialOnly: c.officialOnly,
        rights: consented ? 'confirmed-by-user' : (c.playHere ? 'needs-consent' : 'at-source'),
        approvedOrigin: consented ? c.origin : '',
        text: String(e.text || '').slice(0, 400000),
        positionSec: Math.max(0, Number(e.positionSec) || 0), partIndex: Math.max(0, Number(e.partIndex) | 0),
        speed: SPEEDS.includes(Number(e.speed)) ? Number(e.speed) : 1,
        clips: (Array.isArray(e.clips) ? e.clips : []).slice(0, 100).map(cl => ({
          atSec: Math.max(0, Number(cl && cl.atSec) || 0), partIndex: Math.max(0, Number(cl && cl.partIndex) | 0),
          note: clean(cl && cl.note, 200), madeAt: Number(cl && cl.madeAt) || 0 })),
        addedAt: Number(e.addedAt) || 0, lastPlayedAt: Number(e.lastPlayedAt) || 0 });
    }
    return out;
  }
  const canPlayHere = entry => !!(entry && entry.playHere && entry.rights === 'confirmed-by-user' &&
    entry.approvedOrigin && entry.approvedOrigin === classifyLink(entry.url).origin);
  /* The only address the player ever loads audio from: this app's
     own route, with the consented link as its one parameter. */
  function mediaRoute(entry) {
    return canPlayHere(entry) ? '/link-media?url=' + encodeURIComponent(entry.url) : '';
  }
  /* Split supplied text into listenable parts: chapter/part headings
     when present, otherwise paragraph chunks of roughly 1,600 chars so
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
  /* Fetching-state wording: honest about what was actually checked.
     'contacting' only ever shows after consent + an explicit open. */
  function fetchStateLabel(state, classified) {
    if (state === 'contacting') return 'Contacting the approved origin through this app…';
    if (state === 'probed') return 'Ready — the audio answered and can play here.';
    if (state === 'probe-failed') return 'The audio did not answer here. In the desktop/Android app it streams through this app; in a plain web build use Open at source. Some hosts also refuse streaming.';
    if (state === 'needs-consent') return 'Saved, but not confirmed for playback here yet. Confirm the rights and origin in the player before it plays.';
    if (state === 'ready') return classified && classified.officialOnly
      ? 'Ready — this one listens at the source.' : 'Ready to add to your shelf. Nothing has been contacted.';
    return '';
  }
  /* Read & Listen voice gate: a voice that runs on this device only.
     Prefer the default local voice in the user's language, then any
     local voice in that language, then any local voice. A network
     voice is never returned, so supplied text never leaves here. */
  function pickLocalVoice(voices, language) {
    const local = (Array.isArray(voices) ? voices : []).filter(v => v && v.localService);
    if (!local.length) return null;
    const lang = String(language || '').toLowerCase().split('-')[0];
    const sameLang = v => lang && String(v.lang || '').toLowerCase().split('-')[0] === lang;
    return local.find(v => v.default && sameLang(v)) || local.find(sameLang) ||
      local.find(v => v.default) || local[0];
  }

  /* ---------------- browser UI (not run under Node tests) ---------------- */
  function mount() {
    const $ = id => document.getElementById(id);
    const el = (tag, cls, text) => {
      const node = document.createElement(tag);
      if (cls) node.className = cls;
      if (text != null) node.textContent = text;
      return node;
    };
    let entries = [], loaded = false, loadFailed = false, owner = null, current = null, parts = [], mode = 'listen';
    let formVisit = 0, formRevision = 0, pendingAdd = null, pendingWrite = null;
    const pendingConsent = new Set();
    let consentedOrigin = ''; // origin named when the consent box was ticked
    let generation = 0, speechRun = 0, speaking = false, speechPaused = false, sleepTimer = null;
    const audio = new Audio(); audio.preload = 'none';
    let audioEntryId = '';

    function ensureDom() {
      if ($('link-audio-section')) return true;
      const addBtn = $('add-book'), toolbar = document.querySelector('.library-toolbar');
      if (!addBtn || !toolbar) return false;
      const btn = el('button', 'secondary', 'Add by link');
      btn.id = 'add-by-link'; btn.type = 'button';
      addBtn.after(btn);
      const section = el('section', 'link-audio'); section.id = 'link-audio-section'; section.hidden = true;
      const head = el('div', 'link-audio-head');
      const note = el('span', 'fine'); note.id = 'link-audio-store-note';
      head.append(el('h2', '', 'Link audiobooks'), note);
      const cards = el('div', 'link-audio-cards'); cards.id = 'link-audio-cards';
      section.append(head, cards);
      toolbar.before(section);

      const dlg = el('dialog', 'link-audio-dialog'); dlg.id = 'link-audio-dialog';
      const form = el('form'); form.id = 'link-audio-form'; form.method = 'dialog';
      const heading = el('div', 'dialog-heading');
      const headingText = el('div');
      headingText.append(el('p', 'eyebrow', 'ADD BY LINK'), el('h2', '', 'Keep it on your shelf.'));
      const closeBtn = el('button', 'close', '×');
      closeBtn.type = 'button'; closeBtn.setAttribute('aria-label', 'Close');
      heading.append(headingText, closeBtn);
      const urlLabel = el('label', '', 'Link to the audiobook'); urlLabel.htmlFor = 'link-audio-url';
      const urlInput = el('input'); urlInput.id = 'link-audio-url'; urlInput.type = 'url';
      urlInput.inputMode = 'url';
      urlInput.placeholder = 'Paste a LibriVox, direct-audio, or YouTube link';
      const state = el('p', 'fine'); state.id = 'link-audio-state'; state.setAttribute('role', 'status');
      const noteP = el('p', 'fine'); noteP.id = 'link-audio-note';
      const row = el('div', 'form-row');
      const titleWrap = el('div');
      const titleLabel = el('label', '', 'Title'); titleLabel.htmlFor = 'link-audio-title';
      const titleInput = el('input'); titleInput.id = 'link-audio-title'; titleInput.maxLength = 200;
      titleWrap.append(titleLabel, titleInput);
      const authorWrap = el('div');
      const authorLabel = el('label', '', 'Author'); authorLabel.htmlFor = 'link-audio-author';
      const authorInput = el('input'); authorInput.id = 'link-audio-author'; authorInput.maxLength = 160;
      authorWrap.append(authorLabel, authorInput);
      row.append(titleWrap, authorWrap);
      const rightsRow = el('label', 'import-copies fine'); rightsRow.id = 'link-audio-rights-row';
      const rightsBox = el('input'); rightsBox.type = 'checkbox'; rightsBox.id = 'link-audio-rights';
      const rightsText = el('span', '', 'This recording is mine, public domain, or licensed to me');
      rightsText.id = 'link-audio-rights-text';
      rightsRow.append(rightsBox, document.createTextNode(' '), rightsText);
      const textLabel = el('label', '', 'Text you own (optional — read along, or hear it in this device’s voice instead of the narrator)');
      textLabel.htmlFor = 'link-audio-text';
      const textInput = el('textarea'); textInput.id = 'link-audio-text'; textInput.rows = 4;
      textInput.placeholder = 'Paste your own copy of the text. Nothing is fetched from a video site.';
      const error = el('p', 'error'); error.id = 'link-audio-error'; error.setAttribute('role', 'alert');
      const save = el('button', 'primary wide', 'Add to my shelf →');
      save.type = 'button'; save.id = 'link-audio-save';
      form.append(heading, urlLabel, urlInput, state, noteP, row, rightsRow,
        textLabel, textInput, error, save);
      dlg.append(form);
      document.body.append(dlg);

      const player = el('dialog', 'link-audio-player'); player.id = 'link-audio-player';
      const box = el('div', 'la-player');
      const top = el('div', 'la-top');
      const closePlayer = el('button', 'secondary', '⌄');
      closePlayer.type = 'button'; closePlayer.id = 'la-close';
      closePlayer.setAttribute('aria-label', 'Close player');
      const modeBox = el('div', 'la-mode'); modeBox.setAttribute('role', 'tablist');
      const modeListen = el('button', 'selected', 'Listen');
      modeListen.type = 'button'; modeListen.id = 'la-mode-listen';
      const modeRead = el('button', '', 'Read & Listen');
      modeRead.type = 'button'; modeRead.id = 'la-mode-read';
      modeBox.append(modeListen, modeRead);
      const car = el('button', 'secondary', 'Car');
      car.type = 'button'; car.id = 'la-car'; car.setAttribute('aria-pressed', 'false');
      top.append(closePlayer, modeBox, car);
      const cover = el('div', 'la-cover', '♪'); cover.id = 'la-cover';
      cover.setAttribute('aria-hidden', 'true');
      const title = el('h2'); title.id = 'la-title';
      const meta = el('p', 'fine'); meta.id = 'la-meta';
      const read = el('div', 'la-read'); read.id = 'la-read'; read.hidden = true;
      const part = el('p', 'fine'); part.id = 'la-part';
      const seek = el('input'); seek.id = 'la-seek'; seek.type = 'range';
      seek.min = '0'; seek.max = '1000'; seek.value = '0';
      seek.setAttribute('aria-label', 'Seek');
      const times = el('div', 'la-times fine');
      const pos = el('span', '', '0:00'); pos.id = 'la-pos';
      const left = el('span'); left.id = 'la-left';
      const dur = el('span'); dur.id = 'la-dur';
      times.append(pos, left, dur);
      const controls = el('div', 'la-controls');
      const mkControl = (id, label, text, cls) => {
        const b = el('button', cls || '', text);
        b.type = 'button'; b.id = id; b.setAttribute('aria-label', label);
        return b;
      };
      controls.append(
        mkControl('la-prev', 'Previous part', '⏮'),
        mkControl('la-back', 'Back 15 seconds', '↺15'),
        mkControl('la-play', 'Play or pause', '▶', 'primary'),
        mkControl('la-fwd', 'Forward 15 seconds', '15↻'),
        mkControl('la-next', 'Next part', '⏭'),
        mkControl('la-stop', 'Stop', '⏹'));
      const tools = el('div', 'la-tools');
      const speed = el('button', 'secondary', '1× Speed');
      speed.type = 'button'; speed.id = 'la-speed';
      const sleepLabel = el('label', 'fine', 'Timer ');
      const sleep = el('select'); sleep.id = 'la-sleep';
      for (const m of SLEEP_MINUTES) {
        const opt = el('option', '', m ? m + ' min' : 'Off');
        opt.value = String(m); sleep.append(opt);
      }
      sleepLabel.append(sleep);
      const clip = el('button', 'secondary', '＋ Clip');
      clip.type = 'button'; clip.id = 'la-clip';
      const source = el('a', 'secondary la-source', 'Open at source');
      source.id = 'la-source'; source.target = '_blank'; source.rel = 'noopener noreferrer';
      tools.append(speed, sleepLabel, clip, source);
      const consentRow = el('div', 'la-consent'); consentRow.id = 'la-consent-row'; consentRow.hidden = true;
      const consentBtn = el('button', 'primary', 'Confirm rights & origin');
      consentBtn.type = 'button'; consentBtn.id = 'la-consent';
      const consentText = el('p', 'fine'); consentText.id = 'la-consent-text';
      consentRow.append(consentText, consentBtn);
      const clips = el('div', 'la-clips'); clips.id = 'la-clips';
      const msg = el('p', 'fine'); msg.id = 'la-msg'; msg.setAttribute('role', 'status');
      box.append(top, cover, title, meta, read, part, seek, times, controls, tools, consentRow, clips, msg);
      player.append(box);
      document.body.append(player);

      const mini = el('div', 'link-audio-mini'); mini.id = 'link-audio-mini'; mini.hidden = true;
      const miniOpen = el('button', 'la-mini-open'); miniOpen.type = 'button'; miniOpen.id = 'la-mini-open';
      const miniTitle = el('b'); miniTitle.id = 'la-mini-title';
      const miniLeft = el('span', 'fine'); miniLeft.id = 'la-mini-left';
      miniOpen.append(miniTitle, miniLeft);
      const miniPlay = el('button', 'primary', '▶');
      miniPlay.type = 'button'; miniPlay.id = 'la-mini-play';
      miniPlay.setAttribute('aria-label', 'Play or pause');
      const miniStop = el('button', 'secondary', '⏹');
      miniStop.type = 'button'; miniStop.id = 'la-mini-stop';
      miniStop.setAttribute('aria-label', 'Stop');
      mini.append(miniOpen, miniPlay, miniStop);
      document.body.append(mini);
      wire(btn, dlg, player, closeBtn);
      return true;
    }
    const store = () => window.ThingsLinkAudioStore;
    /* Fail closed: until a load has succeeded for this owner, nothing
       may add, remove or persist — a corrupt or transient sealed read
       must never be overwritten by the in-memory list. The failure is
       surfaced, and Add by link retries the load. */
    async function load() {
      const s = store();
      if (!s) return false;
      const gen = generation, who = s.owner();
      if (!who) return false;
      try {
        const list = await s.load(who);
        if (gen !== generation || s.owner() !== who) return false; // locked/switched mid-load
        entries = sanitizeEntries(list);
        owner = who; loaded = true; loadFailed = false;
        const note = $('link-audio-store-note'); if (note) note.textContent = '';
        render();
        return true;
      } catch {
        if (gen !== generation || s.owner() !== who) return false; // locked/switched: stay blank
        loaded = false; loadFailed = true; owner = who;
        const section = $('link-audio-section'), note = $('link-audio-store-note');
        if (section) section.hidden = false;
        if (note) note.textContent = 'Your saved link shelf could not be opened just now. Nothing was changed; adding is paused until it opens. Tap “Add by link” to try again.';
        return false;
      }
    }
    async function persist(change = null) {
      const consent = change?.consent, added = change?.added;
      const s = store(), note = $('link-audio-store-note');
      const gen = generation, who = owner;
      const valid = () => gen === generation && who && owner === who && s && s.owner() === who;
      if (!valid()) return false;
      if (!loaded) {
        if (note) note.textContent = 'Your saved link shelf could not be opened just now. Nothing was changed; adding is paused until it opens. Tap “Add by link” to try again.';
        return false;
      }
      // Sequence whole-shelf writes. Stage a consent in its own snapshot;
      // other saves cannot copy it until this receipt actually succeeds.
      const write = async () => {
        if (!valid() || !loaded || (consent && !entries.includes(consent.entry))) return false;
        const snapshot = (added ? [added, ...entries] : entries).map(entry => entry === consent?.entry
          ? { ...entry, rights: 'confirmed-by-user', approvedOrigin: consent.origin }
          : { ...entry });
        try {
          await s.save(snapshot, who);
          if (!valid()) return false;
          if (added) entries.unshift(added);
          if (consent && entries.includes(consent.entry)) {
            consent.entry.rights = 'confirmed-by-user';
            consent.entry.approvedOrigin = consent.origin;
          }
          if (note) note.textContent = 'Kept sealed with your library on this device.';
          return true;
        } catch {
          if (valid() && note)
            note.textContent = 'Could not save to your library just now. Your shelf here is unchanged on disk.';
          return false;
        }
      };
      const job = pendingWrite ? pendingWrite.then(write) : write();
      pendingWrite = job;
      try { return await job; }
      finally { if (pendingWrite === job) pendingWrite = null; }
    }
    function render() {
      const section = $('link-audio-section'); if (!section) return;
      section.hidden = !entries.length;
      const cards = $('link-audio-cards');
      cards.replaceChildren();
      entries.forEach((entry, i) => {
        const card = el('article', 'la-card');
        const cover = el('div', 'la-card-cover', (entry.title || '♪').slice(0, 1));
        cover.setAttribute('aria-hidden', 'true');
        const meta = el('p', 'fine', [entry.author, entry.source].filter(Boolean).join(' · '));
        const status = el('p', 'fine',
          (entry.officialOnly ? 'Listens at the source' : canPlayHere(entry) ? 'Plays here' : 'Needs consent to play here') +
          (entry.positionSec ? ' · at ' + formatClock(entry.positionSec) : '') +
          (entry.clips.length ? ' · ' + entry.clips.length + ' clip' + (entry.clips.length > 1 ? 's' : '') : ''));
        const actions = el('div', 'la-card-actions');
        const open = el('button', 'primary', entry.officialOnly && !entry.text ? 'Open' : 'Listen');
        open.type = 'button';
        open.onclick = () => openPlayer(entries[i]);
        const remove = el('button', 'secondary', 'Remove');
        remove.type = 'button';
        remove.onclick = async () => {
          if (!loaded) return; // never persist over a shelf that failed to open
          const gone = entries[i];
          entries.splice(i, 1);
          if (current && gone && current.id === gone.id) stopAll(true, false);
          await persist(); render();
        };
        actions.append(open, remove);
        card.append(cover, el('h3', '', entry.title), meta, status, actions);
        cards.append(card);
      });
    }
    function setMode(next) {
      mode = next;
      $('la-mode-listen').classList.toggle('selected', mode === 'listen');
      $('la-mode-read').classList.toggle('selected', mode === 'read');
      $('la-read').hidden = mode !== 'read';
      $('la-cover').hidden = mode === 'read';
      if (mode === 'listen') stopSpeech();
      if (mode === 'read') renderRead();
    }
    function renderRead() {
      const box = $('la-read'); if (!box || !current) return;
      box.replaceChildren();
      if (!parts.length) {
        box.append(el('p', 'fine', 'No text supplied for this one yet. Remove and re-add it with text you own to read along or hear this device’s voice.'));
        return;
      }
      for (const p of parts) {
        const para = el('p', p.index === current.partIndex ? 'la-current' : '');
        para.dataset.part = String(p.index);
        para.append(el('b', '', p.label), document.createElement('br'),
          document.createTextNode(p.body));
        box.append(para);
      }
      const cur = box.querySelector('.la-current');
      if (cur) cur.scrollIntoView({ block: 'center' });
    }
    function setPlayGlyphs(glyph) {
      const play = $('la-play'); if (play) play.textContent = glyph;
      const mini = $('la-mini-play'); if (mini) mini.textContent = glyph;
    }
    /* Speech: one run at a time, fenced by run + entry + generation.
       A late onend/onerror from a stopped or replaced run is inert. */
    function stopSpeech() {
      speechRun++;
      speaking = false; speechPaused = false;
      if ('speechSynthesis' in window) speechSynthesis.cancel();
      if (window.ThingsBookAndroid && window.ThingsBookAndroid.stopSpeech)
        window.ThingsBookAndroid.stopSpeech();
      if (window.__linkPlayerSpeechEnded === nativeEnded) {
        window.nativeSpeechEnded = window.__linkPlayerPrevEnded;
        window.__linkPlayerSpeechEnded = null;
      }
    }
    function nativeEnded(id) {
      if (id !== 'link-player-' + speechRun) {
        const prev = window.__linkPlayerPrevEnded;
        if (prev) prev(id);
        return;
      }
      speechAdvanced(speechRun);
    }
    function speechAdvanced(run) {
      if (run !== speechRun || !current) return;
      if (current.partIndex < parts.length - 1) {
        current.partIndex++;
        $('la-part').textContent = parts[current.partIndex].label;
        renderRead(); persist();
        speakPart();
      } else {
        speaking = false; speechPaused = false;
        setPlayGlyphs('▶');
      }
    }
    function speakPart() {
      if (!current || !parts.length) {
        $('la-msg').textContent = 'No supplied text to read for this one.';
        return;
      }
      const gen = generation, entryId = current.id;
      const part = parts[Math.min(current.partIndex, parts.length - 1)];
      audio.pause();
      const android = window.ThingsBookAndroid;
      let nativeVoice = null;
      if (android && android.getSpeechVoices && android.speak) {
        try {
          const voices = JSON.parse(android.getSpeechVoices() || '[]');
          nativeVoice = voices.find(v => v && v.id) || null; // bridge lists offline voices only
        } catch { nativeVoice = null; }
      }
      const voice = nativeVoice ? null : pickLocalVoice(
        'speechSynthesis' in window ? speechSynthesis.getVoices() : [],
        navigator.language);
      if (!nativeVoice && !voice) {
        $('la-msg').textContent = 'This device has no offline voice installed, so your text stays here unread rather than going to a network voice. Install an offline voice in speech settings.';
        return;
      }
      stopSpeech();
      const run = ++speechRun;
      speaking = true; speechPaused = false;
      if (nativeVoice) {
        window.__linkPlayerPrevEnded = window.nativeSpeechEnded;
        window.__linkPlayerSpeechEnded = nativeEnded;
        window.nativeSpeechEnded = nativeEnded;
        const ok = android.speak(part.body.slice(0, 3900), nativeVoice.id,
          current.speed, 'link-player-' + run, 1);
        if (!ok) {
          speaking = false;
          $('la-msg').textContent = 'The offline Android voice would not start. Check speech settings.';
          return;
        }
      } else {
        const utter = new SpeechSynthesisUtterance(part.body);
        utter.voice = voice;
        utter.lang = voice.lang || navigator.language;
        utter.rate = current.speed;
        utter.onend = () => {
          if (gen === generation && current && current.id === entryId) speechAdvanced(run);
        };
        utter.onerror = () => {
          if (run === speechRun && gen === generation) {
            speaking = false; speechPaused = false; setPlayGlyphs('▶');
          }
        };
        speechSynthesis.speak(utter);
      }
      setPlayGlyphs('⏸');
      $('la-msg').textContent = 'Reading your supplied text in this device’s offline voice.';
    }
    function stopAll(hideMini, savePosition = true) {
      // Persist the place before current is dropped: the async pause
      // event arrives too late to save it once current is null.
      if (current && audioEntryId === current.id) current.positionSec = audio.currentTime;
      stopSpeech();
      audio.pause();
      audio.removeAttribute('src');
      audio.load();
      audioEntryId = '';
      if (sleepTimer) { clearTimeout(sleepTimer); sleepTimer = null; }
      setPlayGlyphs('▶');
      if (savePosition && current) persist();
      if (hideMini) {
        const mini = $('link-audio-mini'); if (mini) mini.hidden = true;
        current = null; parts = [];
      }
    }
    function ensureAudioSrc() {
      if (!current) return false;
      const route = mediaRoute(current);
      if (!route) return false;
      if (audioEntryId !== current.id) {
        audioEntryId = current.id;
        audio.src = route;
        audio.playbackRate = current.speed;
        const entryId = current.id, gen = generation, resumeAt = current.positionSec || 0;
        const seekTo = () => {
          if (gen !== generation || !current || current.id !== entryId) return;
          try { audio.currentTime = resumeAt; } catch { /* metadata not ready */ }
          $('la-msg').textContent = fetchStateLabel('probed', current);
        };
        if (audio.readyState >= 1) seekTo();
        else audio.addEventListener('loadedmetadata', seekTo, { once: true });
        $('la-msg').textContent = fetchStateLabel('contacting', current);
      }
      return true;
    }
    function togglePlay() {
      if (!current) return;
      if (mode === 'listen' && current.playHere) {
        if (!canPlayHere(current)) {
          $('la-msg').textContent = fetchStateLabel('needs-consent', current);
          return;
        }
        stopSpeech();
        if (!audio.paused && audioEntryId === current.id) { audio.pause(); return; }
        if (ensureAudioSrc())
          audio.play().catch(() => {
            $('la-msg').textContent = fetchStateLabel('probe-failed', current);
          });
      } else if (parts.length) {
        if (speaking && !speechPaused && 'speechSynthesis' in window && speechSynthesis.speaking) {
          speechSynthesis.pause(); speechPaused = true; setPlayGlyphs('▶');
        } else if (speaking && speechPaused && 'speechSynthesis' in window && speechSynthesis.paused) {
          speechSynthesis.resume(); speechPaused = false; setPlayGlyphs('⏸');
        } else speakPart();
      } else {
        $('la-msg').textContent = 'This one listens at the source — use “Open at source”.';
      }
    }
    function openPlayer(entry) {
      if (!entry || !loaded) return;
      stopSpeech();
      if (current && current.id !== entry.id) { audio.pause(); audio.removeAttribute('src'); audio.load(); audioEntryId = ''; }
      current = entry; parts = splitParts(entry.text);
      entry.lastPlayedAt = Date.now();
      $('la-title').textContent = entry.title;
      $('la-meta').textContent = [entry.author, entry.source,
        entry.officialOnly ? 'listens at the source' : 'plays here'].filter(Boolean).join(' · ');
      $('la-cover').textContent = (entry.title || '♪').slice(0, 1);
      $('la-source').href = entry.url;
      $('la-speed').textContent = entry.speed + '× Speed';
      $('la-part').textContent = parts.length
        ? (parts[Math.min(entry.partIndex, parts.length - 1)] || {}).label || '' : '';
      $('la-pos').textContent = formatClock(entry.positionSec || 0);
      const needsConsent = entry.playHere && !canPlayHere(entry);
      $('la-consent-row').hidden = !needsConsent;
      if (needsConsent) {
        const origin = classifyLink(entry.url).origin;
        $('la-consent-text').textContent = 'Before this plays here, confirm: this recording is yours, public domain, or licensed to you, and this app may contact ' + origin + ' to stream it. Nothing has been contacted yet.';
        $('la-consent').onclick = async () => {
          const gen = generation, who = owner;
          if (!who || store()?.owner() !== who || current !== entry || pendingConsent.has(entry)) return;
          pendingConsent.add(entry);
          const saved = await persist({ consent: { entry, origin } });
          pendingConsent.delete(entry);
          if (gen !== generation || store()?.owner() !== who || !entries.includes(entry)) return;
          render();
          if (current !== entry) return;
          $('la-consent-row').hidden = saved;
          $('la-msg').textContent = saved ? 'Confirmed for ' + origin + '. Press play when ready.'
            : 'Could not save consent. Try again.';
        };
      }
      $('la-msg').textContent = needsConsent ? fetchStateLabel('needs-consent', entry)
        : entry.officialOnly && !parts.length
          ? 'Playback stays at the source for this link. Add text you own to hear this device read it.' : '';
      renderClips();
      setMode(entry.playHere ? 'listen' : (parts.length ? 'read' : 'listen'));
      setPlayGlyphs('▶');
      $('la-mini-title').textContent = entry.title;
      $('la-mini-left').textContent = '';
      $('link-audio-mini').hidden = false;
      const dlg = $('link-audio-player');
      if (!dlg.open) dlg.showModal();
      persist();
    }
    function renderClips() {
      const box = $('la-clips'); if (!box || !current) return;
      box.replaceChildren();
      if (!current.clips.length) return;
      box.append(el('h3', '', 'Clips'));
      current.clips.forEach((clip, i) => {
        const b = el('button', 'secondary',
          formatClock(clip.atSec) +
          (parts[clip.partIndex] ? ' · ' + parts[clip.partIndex].label : '') +
          (clip.note ? ' — ' + clip.note : ''));
        b.type = 'button';
        b.onclick = () => {
          if (!current) return;
          const c = current.clips[i]; if (!c) return;
          current.partIndex = c.partIndex;
          if (canPlayHere(current) && ensureAudioSrc()) {
            try { audio.currentTime = c.atSec; } catch { /* not ready */ }
          }
          if (parts.length) {
            $('la-part').textContent = (parts[c.partIndex] || {}).label || '';
            renderRead();
          }
          persist();
        };
        box.append(b);
      });
    }
    function wire(addBtn, dlg, player, closeBtn) {
      addBtn.onclick = async () => {
        const gen = generation, who = store()?.owner();
        if (!loaded) await load(); // retry: a transient failure may clear
        if (gen !== generation || !who || store()?.owner() !== who || owner !== who) return;
        if (!loaded) return; // fail closed: load() already surfaced why
        if (!dlg.open) { formVisit++; dlg.showModal(); }
        $('link-audio-url').focus();
      };
      closeBtn.onclick = () => dlg.close();
      for (const id of ['link-audio-url', 'link-audio-title', 'link-audio-author', 'link-audio-text', 'link-audio-rights']) {
        $(id).addEventListener('input', () => formRevision++);
        $(id).addEventListener('change', () => formRevision++);
      }
      /* Typing/pasting classifies locally only. No Audio element, no
         fetch, no request of any kind leaves this handler. */
      /* Consent is for one recording on one exact origin: editing the
         link after ticking unticks the box, so a tick can never
         transfer to a different origin (or a different recording). */
      $('link-audio-rights').addEventListener('change', ev => {
        const classified = classifyLink($('link-audio-url').value);
        consentedOrigin = ev.target.checked && classified.playHere ? classified.origin : '';
      });
      $('link-audio-url').addEventListener('input', ev => {
        const raw = ev.target.value;
        const classified = classifyLink(raw);
        if (consentedOrigin || $('link-audio-rights').checked) {
          $('link-audio-rights').checked = false;
          consentedOrigin = '';
        }
        $('link-audio-note').textContent = raw.trim() ? classified.note : '';
        $('link-audio-rights-row').hidden = !classified.playHere;
        if (classified.playHere) {
          $('link-audio-rights-text').textContent =
            'This recording is mine, public domain, or licensed to me, and this app may contact ' +
            classified.origin + ' to stream it';
        }
        if (classified.title && !$('link-audio-title').value)
          $('link-audio-title').value = classified.title;
        $('link-audio-state').textContent =
          raw.trim() && classified.ok ? fetchStateLabel('ready', classified) : '';
      });
      $('link-audio-save').onclick = async () => {
        if (!loaded) {
          $('link-audio-error').textContent = 'Your saved link shelf could not be opened just now, so nothing was added. Close this, then tap “Add by link” to try again.';
          return;
        }
        const who = owner, gen = generation, visit = formVisit, revision = formRevision;
        if (!dlg.open || !who || store()?.owner() !== who || pendingAdd) return;
        const classified = classifyLink($('link-audio-url').value);
        const ticked = $('link-audio-rights').checked && consentedOrigin === classified.origin;
        const result = validateEntry({
          url: $('link-audio-url').value, title: $('link-audio-title').value,
          author: $('link-audio-author').value,
          rightsConfirmed: ticked,
          approvedOrigin: ticked ? consentedOrigin : '',
          text: $('link-audio-text').value });
        if (!result.ok) { $('link-audio-error').textContent = result.error; return; }
        $('link-audio-error').textContent = '';
        const request = {};
        pendingAdd = request;
        const saved = await persist({ added: result.entry });
        if (pendingAdd !== request || gen !== generation || owner !== who || store()?.owner() !== who) return;
        pendingAdd = null;
        render();
        if (!dlg.open || formVisit !== visit || formRevision !== revision) return;
        if (!saved) {
          $('link-audio-error').textContent = 'Could not save your link just now. Try again.';
          return;
        }
        dlg.close();
        $('link-audio-form').reset(); consentedOrigin = '';
        $('link-audio-state').textContent = ''; $('link-audio-note').textContent = '';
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
      $('la-stop').onclick = () => { stopAll(true); player.close(); };
      $('la-mini-stop').onclick = () => stopAll(true);
      $('la-mini-open').onclick = () => { if (current && !player.open) player.showModal(); };
      $('la-back').onclick = () => {
        if (current && canPlayHere(current) && ensureAudioSrc())
          audio.currentTime = Math.max(0, audio.currentTime - 15);
      };
      $('la-fwd').onclick = () => {
        if (current && canPlayHere(current) && ensureAudioSrc())
          audio.currentTime = Math.min(audio.duration || 0, audio.currentTime + 15);
      };
      const stepPart = d => {
        if (!current) return;
        if (parts.length) {
          current.partIndex = Math.min(parts.length - 1, Math.max(0, current.partIndex + d));
          $('la-part').textContent = parts[current.partIndex].label;
          renderRead(); persist();
          if (speaking) speakPart();
        } else if (canPlayHere(current) && ensureAudioSrc()) {
          audio.currentTime = Math.max(0, Math.min(audio.duration || 0, audio.currentTime + d * 300));
        }
      };
      $('la-prev').onclick = () => stepPart(-1);
      $('la-next').onclick = () => stepPart(1);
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
          const gen = generation;
          sleepTimer = setTimeout(() => { if (gen === generation) stopAll(false); }, mins * 60000);
          $('la-msg').textContent = 'Sleep timer: stops in ' + mins + ' minutes.';
        } else $('la-msg').textContent = 'Sleep timer off.';
      };
      $('la-clip').onclick = () => {
        if (!current) return;
        current.clips.unshift(makeClip(current,
          audioEntryId === current.id ? audio.currentTime : current.positionSec,
          current.partIndex, ''));
        current.clips = current.clips.slice(0, 100);
        renderClips(); persist(); render();
        $('la-msg').textContent = 'Clip saved at ' + formatClock(current.clips[0].atSec) + '.';
      };
      $('la-seek').addEventListener('input', ev => {
        if (current && canPlayHere(current) && ensureAudioSrc() && audio.duration)
          audio.currentTime = (Number(ev.target.value) / 1000) * audio.duration;
      });
      audio.addEventListener('timeupdate', () => {
        if (!current || audioEntryId !== current.id) return;
        current.positionSec = audio.currentTime;
        $('la-pos').textContent = formatClock(audio.currentTime);
        $('la-dur').textContent = audio.duration ? '-' + formatClock(audio.duration - audio.currentTime) : '';
        $('la-left').textContent = timeLeftLabel(audio.duration, audio.currentTime, current.speed);
        $('la-mini-left').textContent = timeLeftLabel(audio.duration, audio.currentTime, current.speed);
        if (audio.duration) $('la-seek').value = String(Math.round((audio.currentTime / audio.duration) * 1000));
      });
      audio.addEventListener('play', () => setPlayGlyphs('⏸'));
      audio.addEventListener('pause', () => {
        setPlayGlyphs('▶');
        if (current && audioEntryId === current.id) {
          current.positionSec = audio.currentTime; persist(); render();
        }
      });
      audio.addEventListener('ended', () => {
        if (current && audioEntryId === current.id) {
          current.positionSec = 0; persist(); render();
        }
      });
      audio.addEventListener('error', () => {
        if (current && audioEntryId === current.id && audio.getAttribute('src'))
          $('la-msg').textContent = fetchStateLabel('probe-failed', current);
      });
      /* Closing the player stops speech and pauses audio; the
         mini-player stays as the resume bar. Stop ends it fully. */
      player.addEventListener('close', () => {
        stopSpeech();
        if (!audio.paused) audio.pause();
        setPlayGlyphs('▶');
        if (current) persist();
      });
    }
    function refresh() {
      if (!ensureDom()) return;
      const s = store();
      const who = s ? s.owner() : null;
      if (!who) return;
      if (!loaded || owner !== who) {
        if (owner && owner !== who) reset();
        load();
      } else render();
    }
    function reset() {
      generation++; pendingAdd = null; pendingWrite = null; pendingConsent.clear();
      stopAll(true, false); // lock writes nothing; owner is dropped below
      entries = []; loaded = false; loadFailed = false; owner = null; mode = 'listen';
      consentedOrigin = '';
      const section = $('link-audio-section');
      if (section) { section.hidden = true; $('link-audio-cards').replaceChildren(); }
      for (const id of ['link-audio-dialog', 'link-audio-player']) {
        const dlg = $(id);
        if (dlg && dlg.open) dlg.close(); // close handler persists nothing: owner is gone
      }
      const form = $('link-audio-form'); if (form) form.reset();
      const read = $('la-read'); if (read) read.replaceChildren();
      const clips = $('la-clips'); if (clips) clips.replaceChildren();
      // Blank every player/mini/add node that can carry a title, text
      // or source link, so lock leaves nothing in hidden DOM.
      for (const id of ['link-audio-store-note', 'link-audio-state', 'link-audio-note',
        'link-audio-error', 'la-title', 'la-meta', 'la-cover', 'la-part', 'la-msg',
        'la-left', 'la-dur', 'la-consent-text', 'la-mini-title', 'la-mini-left'])
        { const node = $(id); if (node) node.textContent = ''; }
      const source = $('la-source'); if (source) source.removeAttribute('href');
      const pos = $('la-pos'); if (pos) pos.textContent = '0:00';
      const seek = $('la-seek'); if (seek) seek.value = '0';
      const speed = $('la-speed'); if (speed) speed.textContent = '1× Speed';
      const consentRow = $('la-consent-row'); if (consentRow) consentRow.hidden = true;
      const player = $('link-audio-player');
      if (player) player.classList.remove('la-car-mode');
      const car = $('la-car'); if (car) car.setAttribute('aria-pressed', 'false');
      setPlayGlyphs('▶');
    }
    if (document.readyState === 'loading')
      document.addEventListener('DOMContentLoaded', () => ensureDom());
    else ensureDom();
    return { refresh, reset, _test: () => ({ entries, loaded, loadFailed, current }) };
  }

  return { classifyLink, validateEntry, sanitizeEntries, splitParts, formatClock,
    timeLeftLabel, nextSpeed, makeClip, fetchStateLabel, pickLocalVoice,
    canPlayHere, mediaRoute, isPublicHost, SPEEDS, SLEEP_MINUTES, mount };
});
