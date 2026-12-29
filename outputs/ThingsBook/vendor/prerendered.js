'use strict';
/* Pre-rendered audiobooks: rendered on the user's own computer, played offline; no engine ships. Truth rule: narrator named only when receipt matches exact imported bytes (size+SHA-256), else "Unknown narrator" — never a pack name on trust; distinct from pack preview/device voices. Sealed with library key; not in encrypted backup yet. docs/prerendered-voices.md */
const ThingsPrerenderedCore = (() => {
  const SCHEMA = 'anf-prerender-receipt/1';
  const MAX_BYTES = 500 * 1024 * 1024;
  const MAX_CHAPTERS = 2000;
  const text = (value, cap) => typeof value === 'string' ? value.replace(/\s+/g, ' ').trim().slice(0, cap) : '';

  // What the bytes actually are, by magic, not by file name. M4B/M4A are
  function sniff(head) {
    const b = head instanceof Uint8Array ? head : new Uint8Array(head || []);
    const at = (i, s) => [...s].every((c, n) => b[i + n] === c.charCodeAt(0));
    if (b.length >= 12 && at(4, 'ftyp')) {
      const brand = String.fromCharCode(...b.subarray(8, 12));
      if (brand === 'M4P ') return 'drm';
      if (['M4A ', 'M4B ', 'isom', 'iso2', 'mp41', 'mp42', 'dash'].includes(brand)) return 'm4b';
      return null;
    }
    if (at(0, 'ID3') || (b[0] === 0xff && (b[1] & 0xe0) === 0xe0 && (b[1] & 0x06) !== 0)) return 'mp3';
    if (at(0, 'OggS')) return 'ogg';
    if (at(0, 'RIFF') && at(8, 'WAVE')) return 'wav';
    if (at(0, 'fLaC')) return 'flac';
    return null;
  }

  // MP4 boxes in bytes[start, end): [{type, start, size, body}] where body
  function boxes(bytes, start = 0, end = bytes.length) {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength), found = [];
    let at = start;
    while (at + 8 <= end && found.length < 10000) {
      let size = view.getUint32(at), body = at + 8;
      const type = String.fromCharCode(...bytes.subarray(at + 4, at + 8));
      if (size === 1) { if (at + 16 > end) break; size = Number(view.getBigUint64(at + 8)); body = at + 16; }
      else if (size === 0) size = end - at;
      if (!Number.isSafeInteger(size) || size < body - at || at + size > end) break;
      found.push({type, start: at, size, body});
      at += size;
    }
    return found;
  }

  // Nero chpl chapters, the marks ffmpeg writes into an M4B (moov/udta/chpl):
  function chaptersFromMoov(bytes) {
    const moov = boxes(bytes).find(b => b.type === 'moov') || (String.fromCharCode(...bytes.subarray(4, 8)) === 'moov' ? boxes(bytes)[0] : null);
    if (!moov) return [];
    const udta = boxes(bytes, moov.body, moov.start + moov.size).find(b => b.type === 'udta');
    const chpl = udta && boxes(bytes, udta.body, udta.start + udta.size).find(b => b.type === 'chpl');
    if (!chpl) return [];
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const end = chpl.start + chpl.size;
    if (chpl.body + 9 > end) return [];
    const count = Math.min(view.getUint32(chpl.body + 5), MAX_CHAPTERS);
    const chapters = []; let at = chpl.body + 9;
    for (let i = 0; i < count; i++) {
      if (at + 9 > end) break;
      const start = Number(view.getBigUint64(at)) / 1e7, length = bytes[at + 8];
      if (at + 9 + length > end) break;
      chapters.push({start, title: new TextDecoder().decode(bytes.subarray(at + 9, at + 9 + length))});
      at += 9 + length;
    }
    return cleanChapters(chapters);
  }

  function cleanChapters(list) {
    const seen = new Set(), clean = [];
    for (const chapter of Array.isArray(list) ? list : []) {
      const start = Number(chapter?.start);
      if (!Number.isFinite(start) || start < 0 || start > 60 * 60 * 200) continue;
      const rounded = Math.round(start * 1000) / 1000;
      if (seen.has(rounded)) continue;
      seen.add(rounded);
      clean.push({start: rounded, title: text(chapter.title, 200) || `Chapter ${clean.length + 1}`});
      if (clean.length >= MAX_CHAPTERS) break;
    }
    return clean.sort((a, b) => a.start - b.start);
  }

  // A receipt earns the narrator's name only by matching the exact audio:
  function verifyReceipt(receipt, audio) {
    if (!receipt || typeof receipt !== 'object') return {ok: false, reason: 'no-receipt'};
    if (receipt.schema !== SCHEMA) return {ok: false, reason: 'unknown-receipt'};
    const narrator = text(receipt.narrator?.label, 80), engine = text(receipt.engine?.name, 80);
    const sha = String(receipt.audio?.sha256 || '').toLowerCase();
    if (!narrator || !engine || !/^[0-9a-f]{64}$/.test(sha) || !Number.isSafeInteger(receipt.audio?.bytes)) return {ok: false, reason: 'incomplete-receipt'};
    if (receipt.audio.bytes !== audio?.bytes || sha !== String(audio?.sha256 || '').toLowerCase()) return {ok: false, reason: 'receipt-mismatch'};
    return {ok: true, narrator, narratorId: text(receipt.narrator?.id, 80) || null, engine,
      engineDetail: text(receipt.engine?.detail, 160) || null, title: text(receipt.title, 200) || null,
      renderedAt: text(receipt.renderedAt, 40) || null, chapters: cleanChapters(receipt.chapters)};
  }

  // The one place a narrator line is written, so the shelf, the player and
  function truthLabel(meta) {
    if (meta?.receipt?.verified && meta.receipt.narrator) {
      return {verified: true, narrator: `${meta.receipt.narrator} (pre-rendered · ${meta.receipt.engine})`,
        detail: 'Render receipt verified against this exact file. Rendered ahead of time on a computer; no voice engine is running now.'};
    }
    if (meta?.receipt?.reason === 'receipt-mismatch') {
      return {verified: false, narrator: 'Unknown narrator (imported audio)',
        detail: 'A render receipt came with this file but did not match it, so no narrator name is claimed.'};
    }
    return {verified: false, narrator: 'Unknown narrator (imported audio)',
      detail: 'No verified render receipt, so who is reading is not known here.'};
  }

  const chapterAt = (chapters, seconds) => {
    let index = -1;
    (chapters || []).forEach((c, i) => { if (seconds >= c.start) index = i; });
    return index;
  };
  // Resume; a place at the end starts over.
  function resumeAt(saved, duration) {
    const at = Number(saved) || 0;
    if (at <= 0) return 0;
    if (Number.isFinite(duration) && duration > 0 && at >= duration - 2) return 0;
    return Number.isFinite(duration) && duration > 0 ? Math.min(at, duration) : at;
  }
  const formatTime = seconds => {
    const total = Math.max(0, Math.floor(Number(seconds) || 0)), h = Math.floor(total / 3600), m = Math.floor(total % 3600 / 60), s = total % 60;
    return (h ? `${h}:${String(m).padStart(2, '0')}` : `${m}`) + `:${String(s).padStart(2, '0')}`;
  };

  /* Narration jobs: queue -> exported package -> rendering/rendered (tool status only) -> ready (verified file here). States never guess. */
  const JOB_SCHEMA = 'anf-narration-job/1', STATUS_SCHEMA = 'anf-narration-status/1';
  // Measured Dec 20, 2026, VM VoxCPM2 CPU; laptop pace UNVERIFIED.
  const SECONDS_PER_WORD = 11.15;
  const wordsOf = value => (String(value || '').match(/\S+/g) || []).length;
  const shortName = name => String(name || '').split(' (')[0].trim();
  function estimate(words) {
    const seconds = Math.max(0, Number(words) || 0) * SECONDS_PER_WORD, hours = seconds / 3600;
    const label = hours < 1 ? `about ${Math.max(1, Math.round(seconds / 60))} minutes`
      : hours < 48 ? `about ${hours.toFixed(hours < 10 ? 1 : 0)} hours`
      : `about ${(hours / 24).toFixed(1)} days of non-stop`;
    return {seconds, label: `${label} of computer time at the measured VM pace (${SECONDS_PER_WORD}s a word, VoxCPM2 on CPU); a laptop's pace is unverified`};
  }
  const languageNote = accent => String(accent || '').startsWith('es')
    ? 'Español reference — best for Spanish books; another language may keep Spanish pronunciation'
    : accent === 'en-GB' ? 'British English reference' : accent ? 'English reference' : '';
  // Plain text: its own # headings when it has them, else parts of roughly
  function textChapters(value) {
    const source = String(value || '').replace(/\r\n?/g, '\n'), headed = [];
    let title = null, lines = [];
    const flush = () => { const body = lines.join('\n').trim(); if (body) headed.push({title: title || 'Beginning', text: body}); };
    for (const line of source.split('\n')) {
      const heading = /^#{1,2}\s+(.*\S)\s*$/.exec(line);
      if (heading) { flush(); title = heading[1].slice(0, 160); lines = []; } else lines.push(line);
    }
    flush();
    if (title !== null && headed.length) return headed;
    const parts = []; let current = [], count = 0;
    for (const paragraph of source.split(/\n\s*\n/).map(p => p.trim()).filter(Boolean)) {
      if (current.length && count + wordsOf(paragraph) > 2500) { parts.push(current); current = []; count = 0; }
      current.push(paragraph); count += wordsOf(paragraph);
    }
    if (current.length) parts.push(current);
    return parts.map((part, i) => ({title: parts.length > 1 ? `Part ${i + 1}` : 'The book', text: part.join('\n\n')}));
  }
  const RANK = {queued: 0, exported: 1, rendering: 2, rendered: 3, ready: 4};
  const stateLabel = state => ({queued: 'Queued here', exported: 'Package exported — waiting for your computer',
    rendering: 'Rendering on your computer (from its status file)', rendered: 'Rendered on your computer — bring the chapter file here',
    ready: 'Ready to play'})[state] || 'Queued here';
  // The render tool's status file may move a chapter forward, never back,
  function applyStatus(job, status) {
    if (!job || status?.schema !== STATUS_SCHEMA || status.jobId !== job.id) return 0;
    let changed = 0;
    for (const entry of Array.isArray(status.chapters) ? status.chapters : []) {
      const chapter = job.chapters[entry?.index];
      if (!chapter || chapter.index !== entry.index || !['rendering', 'rendered'].includes(entry.state)) continue;
      if (RANK[entry.state] > (RANK[chapter.state] ?? 0)) { chapter.state = entry.state; changed++; }
    }
    return changed;
  }
  /* Listen-first: can-start, unbroken ready buffer (gap breaks it), render order, stall/progress. 150wpm + measured pace, labelled estimates. */
  const LISTEN_WPM = 150;
  function listenFirst(chapters, currentIndex = 0) {
    const list = (Array.isArray(chapters) ? chapters : [])
      .map((c, i) => ({index: Number.isInteger(c?.index) ? c.index : i,
        state: c?.state || 'queued', words: Math.max(0, Number(c?.words) || 0)}))
      .sort((a, b) => a.index - b.index);
    const at = Math.min(Math.max(0, Math.floor(Number(currentIndex) || 0)), Math.max(0, list.length - 1));
    let run = 0, bufferWords = 0;
    for (let i = at; i < list.length && list[i].state === 'ready'; i++) { run++; bufferWords += list[i].words; }
    const pending = list.filter(c => c.state !== 'ready');
    const renderOrder = pending.slice()
      .sort((a, b) => ((a.index - at + list.length) % Math.max(1, list.length)) -
        ((b.index - at + list.length) % Math.max(1, list.length)))
      .map(c => c.index);
    const next = pending.find(c => c.index === renderOrder[0]) || null;
    const bufferMinutes = bufferWords / LISTEN_WPM;
    const nextRenderSeconds = next ? next.words * SECONDS_PER_WORD : 0;
    const canStart = run > 0, allReady = list.length > 0 && !pending.length;
    const keepsUp = canStart && !!next && nextRenderSeconds <= bufferMinutes * 60;
    const gapReady = pending.length && list.some((c, i) => i > at + run && c.state === 'ready');
    const mins = m => m < 1 ? 'under a minute' : `about ${Math.round(m)} minute${Math.round(m) === 1 ? '' : 's'}`;
    let verdict;
    if (!list.length) verdict = 'No chapters in this job yet.';
    else if (allReady) verdict = 'Whole book ready — listen start to finish, no rendering left.';
    else if (!canStart) verdict = `Not startable yet: chapter ${at + 1} is not ready. Render chapter ${renderOrder[0] + 1} first (${estimate(next.words).label}); once verified back, start while the rest renders.`;
    else if (keepsUp) verdict = `Start now: ${run} chapter${run === 1 ? '' : 's'} ready in a row (${mins(bufferMinutes)} of listening, estimate at ${LISTEN_WPM} words a minute). Chapter ${next.index + 1} should finish rendering before you reach it at the measured pace — an estimate; a laptop's pace is unverified.`;
    else verdict = `Start now, but expect a wait: ${run} chapter${run === 1 ? '' : 's'} ready in a row (${mins(bufferMinutes)} of listening, estimate at ${LISTEN_WPM} words a minute), and chapter ${next.index + 1} takes ${estimate(next.words).label}. Rendering is slower than listening, so it will not keep up live — render ahead (e.g. overnight).`;
    if (gapReady && !allReady) verdict += ' Chapters already ready beyond the gap do not extend this buffer.';
    const totalWords = list.reduce((n, c) => n + c.words, 0);
    const readyWords = list.filter(c => c.state === 'ready').reduce((n, c) => n + c.words, 0);
    const stall = canStart && !allReady ? list[at + run] : null;
    return {canStart, allReady, readyRun: run, bufferWords, bufferMinutes,
      nextIndex: next ? next.index : null, nextRenderSeconds, keepsUp, renderOrder, verdict,
      totalChapters: list.length, readyCount: list.length - pending.length,
      totalWords, readyWords, percentReady: totalWords ? Math.round(readyWords / totalWords * 100) : 0,
      remainingRenderSeconds: pending.reduce((n, c) => n + c.words, 0) * SECONDS_PER_WORD,
      stallChapter: stall ? stall.index : null, stallAfterMinutes: stall ? bufferMinutes : null};
  }
  return Object.freeze({SCHEMA, JOB_SCHEMA, STATUS_SCHEMA, SECONDS_PER_WORD, LISTEN_WPM, MAX_BYTES, sniff, boxes, chaptersFromMoov, cleanChapters, verifyReceipt, truthLabel, chapterAt, resumeAt, formatTime, wordsOf, shortName, estimate, languageNote, textChapters, stateLabel, applyStatus, listenFirst});
})();
if (typeof module !== 'undefined') module.exports = ThingsPrerenderedCore;

if (typeof document !== 'undefined') window.ThingsPrerendered = (() => {
  const core = ThingsPrerenderedCore;
  let items = [], current = null, objectUrl = null, currentBlob = null, savedAt = 0, busyImport = false, extrasAt = null;
  const extras = item => {
    const vaultKey = key, mine = generation, source = objectUrl;
    const active = () => !!vaultKey && key === vaultKey && generation === mine && current === item && objectUrl === source &&
      findReady === item && !switching && findMediaReady();
    const attach = () => { if (active()) window.ThingsPrerenderedPlayer?.attach({audio, playerBox, chapterSelect, core, say, size,
      save: () => savePosition(item, vaultKey, mine), active, blob: () => currentBlob, switching: () => switching, generation: () => generation}, item); };
    if (window.ThingsPrerenderedPlayer) return attach();
    extrasAt ??= new Promise(done => { const s = el('script');
      s.src = 'vendor/prerendered-player.js'; s.onload = s.onerror = done; document.head.append(s); });
    extrasAt.then(attach);
  };
  // A lock invalidates loads still decrypting; `switching` suppresses
  // position saves while a new source loads at zero.
  let generation = 0, switching = false;

  const dialog = el('dialog'); dialog.id = 'audiobook-dialog'; dialog.setAttribute('aria-labelledby', 'audiobook-title');
  const heading = el('div', 'dialog-heading');
  const titles = el('div'); titles.append(el('p', 'eyebrow', 'RENDERED AHEAD, PLAYED OFFLINE'));
  const h2 = el('h2', '', 'Audiobooks.'); h2.id = 'audiobook-title'; titles.append(h2);
  const close = el('button', 'close', '×'); close.type = 'button'; close.setAttribute('aria-label', 'Close audiobooks');
  close.onclick = () => dialog.close();
  heading.append(titles, close);
  const intro = el('p', 'fine', 'Rendered on your own computer (e.g. pack voice via VoxCPM2), played here — no voice model runs/ships in the app. Narrator named only when the receipt matches the exact file, else unknown; separate from pack-sample preview (original recording); pack voices never narrate live. Encrypted with your library, not in encrypted backup yet — keep the rendered file.');
  const file = el('input'); file.type = 'file'; file.id = 'audiobook-files'; file.multiple = true;
  file.accept = '.m4b,.m4a,.mp3,.ogg,.opus,.wav,.flac,.json,audio/mp4,audio/mpeg,audio/ogg,audio/wav,audio/flac,application/json';
  const fileLabel = el('label', '', 'Add an audiobook — M4B, MP3, M4A, OGG, OPUS, WAV or FLAC, plus its .anf-receipt.json if you have it');
  fileLabel.htmlFor = 'audiobook-files';
  const status = el('p', 'fine'); status.id = 'audiobook-status'; status.setAttribute('role', 'status');
  const list = el('div'); list.id = 'audiobook-list';
  const playerBox = el('section'); playerBox.id = 'audiobook-player'; playerBox.hidden = true;
  const nowTitle = el('h3'); nowTitle.id = 'audiobook-now-title';
  const nowTruth = el('p', 'fine'); nowTruth.id = 'audiobook-now-truth'; nowTruth.setAttribute('role', 'status');
  const audio = document.createElement('audio'); audio.id = 'audiobook-audio'; audio.controls = true; audio.preload = 'metadata';
  const controls = el('div', 'audiobook-controls');
  const chapterSelect = el('select'); chapterSelect.id = 'audiobook-chapter'; chapterSelect.setAttribute('aria-label', 'Chapter');
  const speed = el('select'); speed.id = 'audiobook-speed'; speed.setAttribute('aria-label', 'Playback speed');
  for (const rate of [0.75, 0.9, 1, 1.1, 1.25, 1.5, 1.75, 2]) { const o = el('option', '', `${rate}×`); o.value = rate; if (rate === 1) o.selected = true; speed.append(o); }
  const back = el('button', 'secondary', 'Back 15s'), forward = el('button', 'secondary', 'Forward 30s');
  back.type = forward.type = 'button';
  back.onclick = () => { audio.currentTime = Math.max(0, audio.currentTime - 15); };
  forward.onclick = () => { audio.currentTime = Math.min(audio.duration || Infinity, audio.currentTime + 30); };
  const chapterLabel = el('label', '', 'Chapter'); chapterLabel.append(chapterSelect);
  const speedLabel = el('label', '', 'Speed'); speedLabel.append(speed);
  controls.append(chapterLabel, speedLabel, back, forward);
  const findLineButton = el('button', 'secondary', 'Find a line…'); findLineButton.type = 'button'; findLineButton.id = 'audiobook-find-line-button';
  let findPanel = null, findLoad = null, findEpoch = 0, findMediaVisit = 0, findReady = null, cancelFindMetadata = null;
  const findMediaReady = () => !!objectUrl && audio.currentSrc === objectUrl && audio.readyState >= 1;
  function clearFindLine() { findEpoch++; findPanel?.clear(); findPanel = null; }
  close.onclick = () => { clearFindLine(); dialog.close(); };
  dialog.addEventListener('close', clearFindLine);
  dialog.addEventListener('cancel', clearFindLine);
  findLineButton.onclick = async () => {
    const item = current, vaultKey = key, mine = generation, visit = findEpoch;
    const active = () => !!vaultKey && key === vaultKey && generation === mine && findEpoch === visit &&
      !!item && current === item && findReady === item && dialog.open && !switching && findMediaReady();
    if (!active()) {
      if (item && current === item && key === vaultKey && generation === mine && dialog.open)
        say('This audiobook is not ready yet. Press Play, then try Find a line.');
      return;
    }
    if (!Number.isFinite(audio.duration) || audio.duration <= 0) { say('Open an audiobook with a known duration first.'); return; }
    if (findPanel) return;
    try {
      if (!window.ThingsAudiobookFindLine) {
        findLoad ??= new Promise((resolve, reject) => {
          const s = el('script'); s.src = 'vendor/audiobook-find-line.js';
          s.onload = resolve; s.onerror = () => { s.remove(); reject(new Error('Find a line did not load.')); };
          document.head.append(s);
        });
        await findLoad;
      }
      if (active() && !findPanel) findPanel = window.ThingsAudiobookFindLine.open({host: playerBox, audio, active});
    } catch {
      findLoad = null;
      if (active()) say('Find a line could not open. Try again.');
    }
  };
  playerBox.append(nowTitle, nowTruth, audio, controls, findLineButton);
  dialog.append(heading, intro, fileLabel, file, status, playerBox, list);
  document.body.append(dialog);

  const nav = el('button', 'nav-item'); nav.id = 'audiobooks-nav';
  nav.append(el('span', '', '🎧'), document.createTextNode(' Audiobooks'));
  nav.onclick = () => open();
  $('finished-filter')?.after(nav);
  const barButton = el('button', 'secondary', '🎧 Pre-rendered'); barButton.type = 'button'; barButton.id = 'narrator-prerendered';
  barButton.title = 'Audiobooks rendered ahead of time. Not a live voice: the reader voices above read this book now, these files were rendered earlier.';
  barButton.onclick = () => open();
  document.querySelector('.narrator-bar')?.append(barButton);

  const say = message => { status.textContent = message; };
  // Signal: what is truly playing, never a hoped-for narrator.
  function signal() {
    if (!current) return null;
    const truth = core.truthLabel(current);
    return {kind: 'pre-rendered-audio', title: current.title, narrator: truth.narrator, receiptVerified: truth.verified,
      engine: truth.verified ? current.receipt.engine : null, playing: !audio.paused && !audio.ended,
      chapter: current.chapters[core.chapterAt(current.chapters, audio.currentTime)]?.title || null, seconds: audio.currentTime || 0};
  }
  const announce = () => window.dispatchEvent(new CustomEvent('anf:voice-signal', {detail: signal()}));

  async function load() {
    if (!key || !db?.objectStoreNames.contains('audiobooks')) { items = []; return items; }
    const vaultKey = key, mine = generation, found = [];
    for (const record of await request(db.transaction('audiobooks').objectStore('audiobooks').getAll())) {
      try { const meta = await ThingsVault.readJSON(record.meta, vaultKey); if (meta.id === record.id) found.push({...meta, chunks: record.chunks}); } catch {}
      if (key !== vaultKey || mine !== generation) return items;
    }
    if (key !== vaultKey || mine !== generation) return items;
    return items = found.sort((a, b) => (b.lastPlayed || b.added) - (a.lastPlayed || a.added));
  }

  function render() {
    list.replaceChildren();
    if (!items.length) { list.append(el('p', 'fine', 'No audiobooks yet. Render one on your computer (docs/prerendered-voices.md), then add the .m4b and its receipt here.')); return; }
    for (const item of items) {
      const truth = core.truthLabel(item), row = el('div', 'audiobook-row');
      const about = el('div');
      about.append(el('strong', '', item.title), el('p', 'fine', `${item.author ? `${item.author} · ` : ''}${truth.narrator} · ${item.chapters.length ? `${item.chapters.length} chapters` : 'no chapter marks'} · ${size(item.bytes)}${item.position ? ` · at ${core.formatTime(item.position)}` : ''}`));
      const play = el('button', 'primary', current?.id === item.id && !audio.paused ? 'Playing' : item.position ? '▶ Resume' : '▶ Play');
      play.type = 'button'; play.onclick = () => playItem(item.id).catch(e => say(e.message));
      const remove = el('button', 'secondary', 'Delete'); remove.type = 'button';
      remove.onclick = async () => {
        if (!confirm(`Delete the audiobook \u201C${item.title}\u201D from this device? The rendered file elsewhere is untouched.`)) return;
        if (current?.id === item.id) await stop();
        await transaction(['audiobooks', 'audiochunks'], tx => { tx.objectStore('audiobooks').delete(item.id); tx.objectStore('audiochunks').delete(chunkRange(item.id)); });
        await load(); render(); say('Audiobook deleted from this device.');
      };
      row.append(about, play, remove); list.append(row);
    }
  }

  // Chapter marks by box slice; only moov is read (capped).
  async function fileChapters(source) {
    let at = 0;
    while (at + 8 <= source.size) {
      const head = new Uint8Array(await source.slice(at, Math.min(source.size, at + 16)).arrayBuffer());
      const view = new DataView(head.buffer);
      let boxSize = view.getUint32(0); const type = String.fromCharCode(...head.subarray(4, 8));
      if (boxSize === 1) { if (head.length < 16) return []; boxSize = Number(view.getBigUint64(8)); } else if (boxSize === 0) boxSize = source.size - at;
      if (!Number.isSafeInteger(boxSize) || boxSize < 8 || at + boxSize > source.size) return [];
      if (type === 'moov') {
        if (boxSize > 64 * 1024 * 1024) return [];
        const slice = new Uint8Array(await source.slice(at, at + boxSize).arrayBuffer());
        return {chapters: core.chaptersFromMoov(slice), slice};
      }
      at += boxSize;
    }
    return {chapters: [], slice: null};
  }
  const sha256 = async source => [...new Uint8Array(await crypto.subtle.digest('SHA-256', await source.arrayBuffer()))].map(b => b.toString(16).padStart(2, '0')).join('');

  // fingerprint: the import queue's content fingerprint when it has one;
  // the direct picker route computes it here instead. Either way the
  // duplicate check below is by content, never by size and title.
  async function importFiles(files, attach = null, fingerprint = null) {
    if (!key) throw new Error('Open your library first.');
    if (busyImport) throw new Error('An audiobook is already being added.');
    const chosen = [...files];
    const audioFile = chosen.find(f => !/\.json$/i.test(f.name));
    const receiptFile = chosen.find(f => /\.json$/i.test(f.name));
    if (chosen.filter(f => !/\.json$/i.test(f.name)).length > 1) throw new Error('Add one audiobook at a time, so its receipt can only match its own file.');
    if (!audioFile) throw new Error('Choose the audio file itself (.m4b, .m4a or .mp3), with its receipt if you have one.');
    if (audioFile.size > core.MAX_BYTES) throw new Error(`That audiobook is ${size(audioFile.size)}; the limit here is 500 MB. Render it in parts or at a lower bitrate.`);
    /* Capture owner + busy BEFORE the first await: a lock/reopen during
       the sniff must not let this file land in the next library. */
    busyImport = true;
    const vaultKey = key, id = crypto.randomUUID();
    let kind;
    try {
      kind = core.sniff(new Uint8Array(await audioFile.slice(0, 16).arrayBuffer()));
      if (key !== vaultKey) throw new Error('The library closed while adding; nothing was kept.');
    } catch (error) { busyImport = false; throw error; }
    if (kind === 'drm') { busyImport = false; throw new Error('This audiobook is DRM-protected (M4P). Only DRM-free audio can be imported; nothing was added.'); }
    if (!kind) { busyImport = false; throw new Error('That file is not M4B/M4A, MP3, OGG, OPUS, WAV or FLAC audio by its contents, whatever its name says. Nothing was added.'); }
    try {
      say('Checking the file and its receipt…');
      let receipt = {verified: false, reason: 'no-receipt'}, receiptChapters = [], receiptTitle = null;
      if (receiptFile) {
        let parsed = null;
        try { parsed = JSON.parse(await receiptFile.text()); } catch {}
        const checked = core.verifyReceipt(parsed, {bytes: audioFile.size, sha256: parsed ? await sha256(audioFile) : ''});
        if (checked.ok) {
          receipt = {verified: true, narrator: checked.narrator, narratorId: checked.narratorId, engine: checked.engine, engineDetail: checked.engineDetail, renderedAt: checked.renderedAt};
          receiptChapters = checked.chapters; receiptTitle = checked.title;
        } else receipt = {verified: false, reason: checked.reason};
      }
      const moov = kind === 'm4b' ? await fileChapters(audioFile) : {chapters: [], slice: null};
      // Tags/chapters from the file itself (lazy parser; decoration only).
      let tags = {chapters: []};
      try {
        if (!window.ThingsMoreFormats) await new Promise((resolve, reject) => { const sc = el('script'); sc.src = 'vendor/more-formats.js'; sc.onload = resolve; sc.onerror = reject; document.head.append(sc); });
        const head = new Uint8Array(await audioFile.slice(0, Math.min(audioFile.size, 4 * 1024 * 1024)).arrayBuffer());
        tags = window.ThingsMoreFormats.audioMeta(kind, head, moov.slice);
        if (tags.kind) tags = {...tags, kind: tags.kind};
      } catch {}
      const chapters = moov.chapters.length ? moov.chapters : tags.chapters?.length ? core.cleanChapters(tags.chapters) : receiptChapters;
      const title = receiptTitle || tags.title || audioFile.name.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ').trim().slice(0, 200) || 'Audiobook';
      // Duplicate means same content (SHA-256 fingerprint, piece-wise)
      // with the same receipt claim; a different receipt (or none) is a
      // different copy and imports as before. Size+title alone never
      // refuses: split parts share a title and can share a size. Items
      // stored before fingerprints existed have none and never match,
      // so a legacy copy can be imported once more rather than a new
      // part being silently refused.
      const print = fingerprint || (typeof ThingsFingerprint !== 'undefined'
        ? await ThingsFingerprint.ofFile(audioFile).catch(() => null) : null);
      const existing = print && (await load()).find(item => item.fingerprint === print &&
        !!item.receipt?.verified === !!receipt.verified &&
        (item.receipt?.narrator || '') === (receipt.narrator || ''));
      if (key !== vaultKey) throw new Error('The library closed while adding; nothing was kept.');
      if (existing) return {...existing, duplicate: true};
      say('Encrypting the audiobook on this device…');
      const chunks = await ThingsChunks.write(audioFile, vaultKey, id,
        part => transaction(['audiochunks'], tx => tx.objectStore('audiochunks').put(part)));
      if (key !== vaultKey) throw new Error('The library closed while adding; nothing was kept.');
      const meta = {id, title, author: tags.author || '', album: tags.album || '',
        kind: tags.kind || kind, bytes: audioFile.size, chapters, receipt, position: 0, speed: 1, added: Date.now(), lastPlayed: 0,
        ...(print ? {fingerprint: print} : {}),
        ...(attach && receipt.verified ? {narration: attach} : {})};
      const sealed = await ThingsVault.sealJSON(meta, vaultKey);
      if (key !== vaultKey) throw new Error('The library closed while adding; nothing was kept.');
      await transaction(['audiobooks'], tx => tx.objectStore('audiobooks').put({id, meta: sealed, chunks}));
      return meta;
    } catch (error) {
      await transaction(['audiobooks', 'audiochunks'], tx => { tx.objectStore('audiobooks').delete(id); tx.objectStore('audiochunks').delete(chunkRange(id)); }).catch(() => {});
      throw error;
    } finally { busyImport = false; }
  }

  // Serialized meta writes; no stale overwrite.
  let saveChain = null;
  function savePosition(item = current, vaultKey = key, mine = generation) {
    const owns = () => !!vaultKey && !!item && current === item && key === vaultKey && generation === mine && !switching;
    if (!owns()) return Promise.resolve(false);
    const at = audio.ended ? 0 : Math.max(0, audio.currentTime || 0), rate = Number(speed.value) || 1;
    const run = async () => {
      if (!owns()) return false;
      item.position = at; item.speed = rate; item.lastPlayed = Date.now();
      savedAt = at;
      const {chunks, ...meta} = item, sealed = await ThingsVault.sealJSON(meta, vaultKey);
      if (!owns()) return false;
      await transaction(['audiobooks'], tx => tx.objectStore('audiobooks').put({id: item.id, meta: sealed, chunks}));
      return owns();
    };
    return saveChain = (saveChain || Promise.resolve()).then(run, run);
  }

  async function playItem(id) {
    if (!key) throw new Error('Open your library first.');
    if (typeof ThingsReader !== 'undefined') ThingsReader.stop();
    const vaultKey = key, mine = generation;
    if (current?.id === id && !switching && findReady === current && findMediaReady()) {
      const visit = ++findMediaVisit;
      try { await audio.play(); }
      catch (error) { if (key === vaultKey && mine === generation && visit === findMediaVisit) throw error; }
      return;
    }
    const item = items.find(x => x.id === id);
    if (!item) throw new Error('That audiobook is no longer here.');
    const findVisit = ++findMediaVisit; findReady = null; clearFindLine(); cancelFindMetadata?.();
    const owns = () => key === vaultKey && mine === generation && findMediaVisit === findVisit;
    const resume = item.position || 0, mime = {mp3: 'audio/mpeg', ogg: 'audio/ogg', opus: 'audio/ogg; codecs=opus', wav: 'audio/wav', flac: 'audio/flac'}[item.kind] || 'audio/mp4';
    try {
      await savePosition().catch(() => {});
      if (!owns()) return;
      say('Decrypting on this device…');
      let blob = new Blob([], {type: mime});
      for (let index = 0; index < item.chunks.count; index++) {
        const piece = await ThingsChunks.piece({id: item.id, chunks: item.chunks}, vaultKey,
          i => request(db.transaction('audiochunks').objectStore('audiochunks').get([item.id, i])), index);
        if (!owns()) return;
        blob = new Blob([blob, piece], {type: mime});
      }
      if (!owns()) return;
      switching = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
      window.ThingsPrerenderedPlayer?.clear();
      objectUrl = URL.createObjectURL(blob); currentBlob = blob; current = item; savedAt = item.position || 0;
      const truth = core.truthLabel(item);
      nowTitle.textContent = item.title;
      nowTruth.textContent = `Now playing: ${truth.narrator}. ${truth.detail}`;
      chapterSelect.replaceChildren();
      item.chapters.forEach((chapter, index) => {
        const option = el('option', '', `${core.formatTime(chapter.start)} · ${chapter.title}`);
        option.value = index; chapterSelect.append(option);
      });
      chapterSelect.disabled = !item.chapters.length;
      if (!item.chapters.length) { const option = el('option', '', 'No chapter marks in this file'); option.value = ''; chapterSelect.append(option); }
      speed.value = String(item.speed || 1); if (!speed.value) speed.value = '1';
      playerBox.hidden = false;
      const source = objectUrl;
      await new Promise((resolve, reject) => {
        const finish = error => {
          if (audio.onloadedmetadata === loaded) audio.onloadedmetadata = null;
          if (audio.onerror === failed) audio.onerror = null;
          if (cancelFindMetadata === cancel) cancelFindMetadata = null;
          if (error) reject(error); else resolve();
        };
        const cancel = () => finish();
        const loaded = () => {
          if (owns() && objectUrl === source && findMediaReady()) finish();
        };
        const failed = () => {
          if (owns() && audio.src === source && (!audio.currentSrc || audio.currentSrc === source))
            finish(new Error('This device could not play that audio file. An AAC .m4b from the render tool is the safe form; nothing was relabelled or substituted.'));
        };
        cancelFindMetadata = cancel;
        audio.onloadedmetadata = loaded; audio.onerror = failed;
        audio.src = source; audio.playbackRate = Number(speed.value) || 1;
      });
      if (!owns()) return;
      if (objectUrl !== source || !findMediaReady()) throw new Error('This device could not load that audio file. Try again.');
      audio.currentTime = core.resumeAt(resume, audio.duration);
      findReady = item;
      switching = false;
      syncChapter(); extras(item);
      await audio.play();
      if (!owns()) return;
      say('Playing offline. Closing this dialog keeps it playing; Audiobooks brings the controls back.');
      render(); announce();
    } catch (error) {
      if (!owns()) return;
      // A failed switch must not strand the still-live book: restore
      // its ready state. Metadata failure has readyState < 1 or a
      // currentSrc mismatch, so findMediaReady() is false there and a
      // broken source is never blessed.
      if (current && objectUrl && findMediaReady()) findReady = current;
      switching = false;
      throw error;
    }
  }

  function syncChapter() {
    if (!current?.chapters.length) return;
    const index = core.chapterAt(current.chapters, audio.currentTime);
    if (index >= 0 && chapterSelect.value !== String(index)) chapterSelect.value = String(index);
  }
  chapterSelect.onchange = () => {
    const chapter = current?.chapters[Number(chapterSelect.value)];
    if (chapter) { audio.currentTime = chapter.start; audio.play().catch(() => {}); }
  };
  speed.onchange = () => { audio.playbackRate = Number(speed.value) || 1; savePosition().catch(() => {}); };
  // Position from playback events only, never polling.
  audio.ontimeupdate = () => { syncChapter(); if (current && Math.abs(audio.currentTime - savedAt) >= 5) savePosition().catch(() => {}); };
  audio.onpause = () => { savePosition().catch(() => {}); render(); announce(); };
  audio.onended = () => { savePosition().catch(() => {}); say('Finished. Playing it again starts from the beginning.'); render(); announce(); };
  audio.onplay = () => announce();
  file.onchange = async () => {
    if (!file.files.length) return;
    try {
      const meta = await importFiles(file.files);
      await load(); render();
      const truth = core.truthLabel(meta);
      say(truth.verified ? `Added \u201C${meta.title}\u201D — ${truth.narrator}, receipt verified.`
        : `Added \u201C${meta.title}\u201D as ${truth.narrator}. ${truth.detail}`);
    } catch (error) { say(error.message); }
    file.value = '';
  };

  /* Narration jobs UI: phone never renders; chapters render on user's computer, play as they arrive. Job records sealed; text leaves only in user-exported package. No cloud. */
  let jobs = [], extracted = null, sample = null;
  const jobDialog = el('dialog'); jobDialog.id = 'narration-dialog'; jobDialog.setAttribute('aria-labelledby', 'narration-title');
  const jobHeading = el('div', 'dialog-heading'), jobTitles = el('div');
  jobTitles.append(el('p', 'eyebrow', 'YOUR BOOK, A PACK VOICE, CHAPTER BY CHAPTER'));
  const jobH2 = el('h2', '', 'Narrate with…'); jobH2.id = 'narration-title'; jobTitles.append(jobH2);
  const jobClose = el('button', 'close', '×'); jobClose.type = 'button'; jobClose.setAttribute('aria-label', 'Close narration');
  jobClose.onclick = () => { sample?.pause(); jobDialog.close(); };
  jobHeading.append(jobTitles, jobClose);
  const jobStatus = el('p', 'fine'); jobStatus.id = 'narration-status'; jobStatus.setAttribute('role', 'status');
  const jobBody = el('div'); jobBody.id = 'narration-body';
  jobDialog.append(jobHeading, jobStatus, jobBody);
  document.body.append(jobDialog);
  const jobsButton = el('button', 'secondary', 'Narration jobs'); jobsButton.type = 'button'; jobsButton.id = 'narration-jobs-button';
  jobsButton.title = 'Books you asked a pack voice to narrate: export the package, bring chapters back, play what is ready.';
  jobsButton.onclick = () => { dialog.close(); openJobs().catch(e => toast(e.message)); };
  dialog.insertBefore(jobsButton, status);
  const jobSay = message => { jobStatus.textContent = message; };
  const hashText = async value => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value)))].map(b => b.toString(16).padStart(2, '0')).join('');

  async function loadJobs() {
    jobs = [];
    if (!key) return jobs;
    const vaultKey = key, mine = generation;
    try {
      const record = await request(db.transaction('settings').objectStore('settings').get('narration-jobs'));
      if (key !== vaultKey || mine !== generation) return jobs = [];
      if (record) { const value = await ThingsVault.readJSON(record, vaultKey); if (Array.isArray(value?.jobs)) jobs = value.jobs; }
    } catch { jobs = []; } // sealed under an old key (a restore): no jobs are claimed
    if (key !== vaultKey || mine !== generation) jobs = [];
    return jobs;
  }
  async function saveJobs() {
    const vaultKey = key; if (!vaultKey) return;
    const sealed = await ThingsVault.sealJSON({jobs}, vaultKey);
    if (key === vaultKey) await transaction(['settings'], tx => tx.objectStore('settings').put(sealed, 'narration-jobs'));
  }

  // Chapter text from the stored book itself, with the reader's own parsers:
  async function extractChapters(book) {
    if (extracted?.bookId === book.id) return extracted.chapters;
    const mine = generation;
    let found = [];
    if (book.format === 'PDF') {
      const source = await bookSource(book.id);
      const doc = await ThingsReader.inspectPdf(source ? null : await (await bookBlob(book.id)).arrayBuffer(), undefined, source || undefined);
      try {
        const pages = [];
        for (let n = 1; n <= doc.numPages; n++) {
          jobSay(`Reading page ${n} of ${doc.numPages}…`);
          const page = await doc.getPage(n);
          const value = ReaderCore.pdfText((await page.getTextContent()).items) || (await loadRecognizedPage(book.id, n - 1))?.text || '';
          page.cleanup?.(); pages.push(value.trim());
        }
        for (let at = 0; at < pages.length; at += 10) {
          const value = pages.slice(at, at + 10).filter(Boolean).join('\n\n');
          if (value) found.push({title: pages.length > 10 ? `Pages ${at + 1}–${Math.min(pages.length, at + 10)}` : 'The book', text: value});
        }
      } finally { await doc.destroy?.().catch(() => {}); source?.close?.(); }
    } else if (book.format === 'EPUB') {
      const epub = ReaderCore.epub(await (await bookBlob(book.id)).arrayBuffer());
      for (const chapter of epub.chapters) {
        const urls = [];
        try {
          const host = ReaderCore.safeChapter(chapter, epub.files, urls);
          const pieces = [...host.querySelectorAll('p,h1,h2,h3,h4,li,blockquote,pre')]
            .filter(n => n.textContent.trim() && !n.querySelector('p,li,blockquote,pre'))
            .map(n => n.textContent.replace(/\s+/g, ' ').trim());
          const value = (pieces.length ? pieces.join('\n\n') : host.textContent.replace(/\s+/g, ' ').trim());
          if (core.wordsOf(value) >= 3) found.push({title: chapter.title, text: value});
        } finally { for (const url of urls) URL.revokeObjectURL(url); }
      }
    } else {
      found = core.textChapters(ReaderCore.decodeText(await (await bookBlob(book.id)).arrayBuffer()));
    }
    found = found.filter(c => core.wordsOf(c.text) > 0);
    if (!found.length) throw new Error(book.format === 'PDF'
      ? 'No text was found in this PDF. If it is a scan, recognize its pages in the reader first; nothing was queued.'
      : 'No readable text was found in this book (a comic of pictures has none); nothing was queued.');
    if (found.length > 2000) throw new Error('This book has over 2,000 chapters or parts; that is more than a narration job holds.');
    const chapters = [];
    for (const [index, chapter] of found.entries())
      chapters.push({index, title: String(chapter.title || `Chapter ${index + 1}`).slice(0, 160), text: chapter.text,
        words: core.wordsOf(chapter.text), sha256: await hashText(chapter.text)});
    if (mine !== generation) throw new Error('The library closed while reading this book; nothing was kept.');
    extracted = {bookId: book.id, chapters};
    return chapters;
  }

  async function narrate(id) {
    if (!key) { toast('Open your library first.'); return; }
    const book = books.find(b => b.id === id);
    if (!book) { toast('That book is no longer in your library.'); return; }
    const mine = generation;
    $('detail-dialog')?.close();
    jobBody.replaceChildren(); jobSay(`Reading “${book.title}” on this device…`);
    if (!jobDialog.open) jobDialog.showModal();
    let chapters;
    try { chapters = await extractChapters(book); } catch (error) { if (mine === generation) jobSay(error.message); return; }
    if (mine !== generation) return; // locked while reading: no title or text reappears
    const profiles = window.ThingsVoicePack?.profiles || [];
    const words = chapters.reduce((n, c) => n + c.words, 0);
    jobSay('');
    jobBody.replaceChildren();
    jobBody.append(el('h3', '', book.title), el('p', 'fine',
      `${chapters.length} chapters or parts · about ${words.toLocaleString()} words. Pick any pack voice. ` +
      `VoxCPM2 (~3.57 GB) is too heavy here, so no live reading in that voice: your computer renders chapters in order — ${core.estimate(words).label} whole book — each plays here when brought back. Chapter one first.`));
    if (!profiles.length) {
      jobBody.append(el('p', 'fine', 'No voice pack is in this install, so there is no voice to pick. Nothing was queued, and no substitute is offered.'));
      return;
    }
    let chosen = null;
    const create = el('button', 'primary wide', 'Pick a voice above'); create.type = 'button'; create.id = 'narration-create'; create.disabled = true;
    const listBox = el('div'); listBox.id = 'narration-voices';
    for (const profile of profiles) {
      const row = el('div', 'audiobook-row narration-voice');
      const about = el('div');
      about.append(el('strong', '', profile.name), el('p', 'fine', core.languageNote(profile.accent)));
      const hear = el('button', 'secondary', 'Hear'); hear.type = 'button';
      hear.title = 'The original curated recording — a preview, not narration.';
      hear.onclick = () => {
        if (sample) { sample.pause(); sample = null; return; }
        sample = new Audio(window.ThingsVoicePack.sampleUrl('pack:' + profile.id));
        sample.onended = () => { sample = null; };
        sample.play().catch(() => { sample = null; });
      };
      const pick = el('button', 'secondary', 'Pick'); pick.type = 'button'; pick.dataset.voice = profile.id;
      pick.onclick = () => {
        chosen = profile;
        listBox.querySelectorAll('button[data-voice]').forEach(b => { b.textContent = b === pick ? 'Picked ✓' : 'Pick'; b.setAttribute('aria-pressed', String(b === pick)); });
        create.disabled = false;
        create.textContent = `Narrate with ${core.shortName(profile.name)} →`;
      };
      row.append(about, hear, pick); listBox.append(row);
    }
    create.onclick = async () => {
      if (!chosen) return;
      await loadJobs();
      const job = {id: crypto.randomUUID(), created: Date.now(), bookId: book.id, title: book.title,
        author: book.author || '', language: book.language || '', format: book.format,
        voice: {id: chosen.id, name: chosen.name, accent: chosen.accent, file: chosen.file},
        chapters: chapters.map(({index, title, words: n, sha256}) => ({index, title, words: n, sha256, state: 'queued'}))};
      jobs.unshift(job); await saveJobs();
      await openJobs();
      jobSay(`Queued: ${core.shortName(chosen.name)} will narrate “${book.title}”, chapter one first. Export the job package and carry it to your computer.`);
    };
    jobBody.append(listBox, create);
  }

  async function jobPackage(job) {
    const book = books.find(b => b.id === job.bookId);
    if (!book) throw new Error('The book itself is no longer in this library, so its text cannot be exported. The job record stays.');
    const chapters = await extractChapters(book);
    if (chapters.length !== job.chapters.length || chapters.some((c, i) => c.sha256 !== job.chapters[i].sha256))
      throw new Error('This book\'s text no longer matches the job (it may have been replaced). Make a new job; nothing was exported.');
    const voice = core.shortName(job.voice.name);
    return {schema: core.JOB_SCHEMA, jobId: job.id, createdAt: new Date(job.created).toISOString(),
      warning: 'Full book text, unencrypted. Move it yourself, keep private, delete after render. No voice sample/model inside.',
      book: {id: job.bookId, title: job.title, author: job.author, language: job.language, format: job.format},
      narrator: {id: job.voice.id, label: voice, fullName: job.voice.name, accent: job.voice.accent, referenceFile: job.voice.file},
      engine: {suggested: 'VoxCPM2',
        note: 'Local engine, no shell, {text} {out} {reference}; reference is your local pack sample (hashed, never copied). --max-chapters 1 = chapter one first.',
        command: `python3 work/prerender/prerender.py --job-package <this-file> --engine-name VoxCPM2 --reference <your-local-${job.voice.file}> --engine-cmd '<your engine> --text {text} --out {out} --reference {reference}' --out-dir <folder> --max-chapters 1`},
      listenFirst: {renderOrder: core.listenFirst(job.chapters).renderOrder,
        note: 'Render in this order; chapters beyond a gap do not extend the buffer. Times are estimates, never progress.'},
      chaptersSha256: await hashText(chapters.map(c => c.sha256).join('\n')),
      chapters: chapters.map(({index, title, words, sha256, text}) => ({index, title, words, sha256, text}))};
  }

  async function exportJob(job) {
    if (!confirm(`The job package contains the full text of “${job.title}”, unencrypted, so your computer can render it. No cloud is involved: you move the file yourself. Export it?`)) return;
    const pack = await jobPackage(job);
    const slug = job.title.replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'book';
    await downloadBlob(new Blob([JSON.stringify(pack, null, 2)], {type: 'application/json'}),
      `${slug}-${core.shortName(job.voice.name)}.anf-job.json`);
    for (const chapter of job.chapters) if (chapter.state === 'queued') chapter.state = 'exported';
    await saveJobs(); await openJobs();
    jobSay('Package exported. On your computer, run the command written inside it (work/prerender/prerender.py --job-package …), then bring each finished chapter .m4b and its receipt back here.');
  }

  // Rendered chapters and status files come back through one door and are
  async function importReturned(files) {
    await loadJobs();
    const notes = [], jsons = [], audios = [];
    for (const file of files) {
      if (/\.json$/i.test(file.name)) { try { jsons.push({file, value: JSON.parse(await file.text())}); } catch { notes.push(`${file.name} is not readable JSON.`); } }
      else audios.push(file);
    }
    for (const {value} of jsons.filter(j => j.value?.schema === core.STATUS_SCHEMA)) {
      const job = jobs.find(j => j.id === value.jobId);
      notes.push(job ? `Status read for “${job.title}” (${core.applyStatus(job, value)} chapters moved forward).`
        : 'A status file names a job that is not in this library; it was ignored.');
    }
    const used = new Set();
    for (const {file, value: receipt} of jsons.filter(j => j.value?.schema === core.SCHEMA)) {
      const job = jobs.find(j => j.id === receipt.job?.id), chapter = job?.chapters[receipt.job?.chapterIndex];
      if (!job || !chapter || chapter.index !== receipt.job.chapterIndex) { notes.push('A receipt names a job or chapter that is not here; nothing was attached.'); continue; }
      if (receipt.job.chapterSha256 !== chapter.sha256) { notes.push(`A receipt for “${chapter.title}” was rendered from different text; nothing was attached.`); continue; }
      if (chapter.state === 'ready') { notes.push(`“${chapter.title}” is already ready; it was not overwritten.`); continue; }
      // The named file first, then any other by its bytes: a renamed
      const candidates = audios.filter(f => !used.has(f))
        .sort((a, b) => (b.name === receipt.audio?.file) - (a.name === receipt.audio?.file));
      if (!candidates.length) { notes.push(`The receipt for “${chapter.title}” arrived without its audio file.`); continue; }
      let audioFile = candidates[0], checked = null;
      for (const candidate of candidates) {
        checked = core.verifyReceipt(receipt, {bytes: candidate.size, sha256: await sha256(candidate)});
        if (checked.ok) { audioFile = candidate; break; }
      }
      if (!checked.ok) { notes.push(`The receipt did not match the audio for “${chapter.title}”, so no narrator is claimed and nothing was attached.`); continue; }
      if (checked.narratorId !== job.voice.id || checked.narrator !== core.shortName(job.voice.name)) { notes.push(`“${chapter.title}” was rendered by a different voice than this job picked; nothing was attached.`); continue; }
      used.add(audioFile);
      // One bad chapter never loses the others: earlier chapters in this
      try {
        const meta = await importFiles([audioFile, file], {jobId: job.id, bookId: job.bookId, chapterIndex: chapter.index});
        chapter.state = 'ready'; chapter.audiobookId = meta.id;
        notes.push(`Ready: “${chapter.title}” — ${core.truthLabel(meta).narrator}.`);
      } catch (error) { notes.push(`“${chapter.title}” could not be added: ${error.message}`); }
    }
    if (audios.some(f => !used.has(f))) notes.push('Audio with no matching verified receipt was not attached to any job. Add it under Audiobooks if you want it as Unknown narrator.');
    await saveJobs();
    return notes.join(' ') || 'Nothing in those files belonged to a narration job here.';
  }

  async function openJobs() {
    if (!key) { toast('Open your library first.'); return; }
    const mine = generation;
    await load(); await loadJobs();
    if (mine !== generation) { jobs = []; return; } // locked while loading: nothing private renders or stays
    let repaired = false;
    for (const job of jobs) for (const chapter of job.chapters)
      if (chapter.state === 'ready' && !items.some(i => i.id === chapter.audiobookId)) { chapter.state = 'rendered'; delete chapter.audiobookId; repaired = true; }
    if (repaired) await saveJobs();
    jobSay(''); jobBody.replaceChildren();
    const back = el('input'); back.type = 'file'; back.id = 'narration-files'; back.multiple = true;
    back.accept = '.m4b,.m4a,.mp3,.json,audio/mp4,audio/mpeg,application/json';
    const backLabel = el('label', '', 'Bring back rendered chapters (each .m4b with its receipt) or a status file');
    backLabel.htmlFor = 'narration-files';
    back.onchange = async () => {
      if (!back.files.length) return;
      try { const note = await importReturned([...back.files]); await openJobs(); jobSay(note); }
      catch (error) { jobSay(error.message); }
    };
    jobBody.append(el('p', 'fine', 'Chapters render on your computer, play here as they arrive. Ready = verified file in this app; progress never guessed.'), backLabel, back);
    if (!jobs.length) jobBody.append(el('p', 'fine', 'No narration jobs yet. Open a book\'s details and choose “Narrate with…”.'));
    for (const job of jobs) {
      const ready = job.chapters.filter(c => c.state === 'ready').length;
      const words = job.chapters.filter(c => c.state !== 'ready').reduce((n, c) => n + c.words, 0);
      const section = el('section', 'narration-job'); section.dataset.job = job.id;
      const board = core.listenFirst(job.chapters);
      const boardLine = el('p', 'fine listen-first', `Listen-first: ${board.verdict}` +
        (board.renderOrder.length ? ` Render next, in this order: ${board.renderOrder.slice(0, 5).map(i => `chapter ${i + 1}`).join(', ')}${board.renderOrder.length > 5 ? ', …' : ''}.` : '') +
        ` Progress: ${board.readyCount}/${board.totalChapters} chapters ready (${board.percentReady}% of words, receipt-verified files only)` +
        (board.stallChapter !== null ? `; listening stalls at chapter ${board.stallChapter + 1} after about ${Math.round(board.stallAfterMinutes)} minutes unless it arrives first (estimate).` : '.'));
      boardLine.dataset.canStart = String(board.canStart);
      section.append(el('h3', '', `${job.title} — ${core.shortName(job.voice.name)}`),
        el('p', 'fine', `${job.voice.name} · ${ready} of ${job.chapters.length} chapters ready${words ? ` · the rest is ${core.estimate(words).label}` : ''}`),
        boardLine);
      const actions = el('div', 'audiobook-controls');
      const exportButton = el('button', 'primary', 'Export job package'); exportButton.type = 'button'; exportButton.dataset.action = 'export';
      exportButton.onclick = () => exportJob(job).catch(e => jobSay(e.message));
      actions.append(exportButton);
      if (books.some(b => b.id === job.bookId)) {
        const again = el('button', 'secondary', 'Another voice…'); again.type = 'button';
        again.title = 'A new job beside this one; this job is never overwritten.';
        again.onclick = () => narrate(job.bookId);
        actions.append(again);
      }
      const remove = el('button', 'secondary', 'Cancel / delete job'); remove.type = 'button'; remove.dataset.action = 'delete';
      remove.onclick = async () => {
        if (!confirm(`Delete the ${core.shortName(job.voice.name)} job for “${job.title}”? Chapters already in Audiobooks stay there; rendering on your computer is yours to stop.`)) return;
        jobs = jobs.filter(j => j.id !== job.id); await saveJobs(); await openJobs(); jobSay('Job deleted.');
      };
      actions.append(remove); section.append(actions);
      const chaptersBox = el('div', 'narration-chapters');
      for (const chapter of job.chapters) {
        const row = el('div', 'audiobook-row');
        const about = el('div');
        about.append(el('strong', '', `${chapter.index + 1}. ${chapter.title}`),
          el('p', 'fine', `${core.stateLabel(chapter.state)} · ${chapter.words.toLocaleString()} words`));
        row.append(about);
        if (chapter.state === 'ready') {
          const play = el('button', 'primary', '▶ Play'); play.type = 'button'; play.dataset.play = chapter.index;
          play.onclick = async () => { jobDialog.close(); await open(); playItem(chapter.audiobookId).catch(e => say(e.message)); };
          row.append(play);
        }
        chaptersBox.append(row);
      }
      section.append(chaptersBox); jobBody.append(section);
    }
    if (!jobDialog.open) jobDialog.showModal();
  }

  async function stop() {
    generation++; findMediaVisit++; findReady = null; clearFindLine(); cancelFindMetadata?.();
    window.ThingsPrerenderedPlayer?.clear();
    await savePosition().catch(() => {});
    switching = false; audio.pause(); audio.removeAttribute('src'); audio.load();
    if (objectUrl) URL.revokeObjectURL(objectUrl);
    objectUrl = currentBlob = current = null; items = []; playerBox.hidden = true;
    list.replaceChildren(); say(''); if (dialog.open) dialog.close();
    jobs = []; extracted = null; sample?.pause(); sample = null; jobBody.replaceChildren(); jobSay(''); if (jobDialog.open) jobDialog.close();
  }
  async function open() {
    if (!key) { toast('Open your library first.'); return; }
    const vaultKey = key, mine = generation;
    await load();
    if (key !== vaultKey || mine !== generation) return;
    render(); if (!dialog.open) { clearFindLine(); dialog.showModal(); }
  }
  return {open, narrate, openJobs, jobs: () => jobs, importReturned, clear: stop, isPlaying: () => !!current && !audio.paused && !audio.ended, signal, importFiles, play: playItem, load};
})();
