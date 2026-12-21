'use strict';
/* Pre-rendered audiobooks: chaptered audio rendered ahead of time on the
 * user's own computer (see docs/prerendered-voices.md and work/prerender/),
 * imported here and played offline. No speech engine runs in this file and
 * no model ever ships with the app: the phone only plays a file.
 *
 * Truth rule, learned the hard way (1.18.3/1.18.4): an imported file is
 * NEVER labelled with a pack narrator's name on trust. The render tool
 * writes a receipt beside the audio naming the narrator and engine and
 * pinning the audio by size and SHA-256. Only when that receipt matches
 * the exact bytes imported does the app say "Burt (pre-rendered · …)".
 * Without a receipt, or with one that does not match, the narrator is
 * "Unknown narrator" — plainly, every time, including while it plays.
 * That is a different thing from a pack sample preview ("Hear this
 * voice", the original recording) and from the labelled device-voice
 * fallback in the reader, and the UI keeps the three apart.
 *
 * Storage: the audio is sealed with the library key in the same chunked
 * form as books (ThingsChunks), in its own stores. Audiobooks are not in
 * the encrypted backup yet; the dialog says so instead of implying it.
 */
const ThingsPrerenderedCore = (() => {
  const SCHEMA = 'anf-prerender-receipt/1';
  const MAX_BYTES = 500 * 1024 * 1024;
  const MAX_CHAPTERS = 2000;
  const text = (value, cap) => typeof value === 'string' ? value.replace(/\s+/g, ' ').trim().slice(0, cap) : '';

  // What the bytes actually are, by magic, not by file name. M4B/M4A are
  // MP4 containers; MP3 is accepted plain (no chapter marks are read).
  function sniff(head) {
    const b = head instanceof Uint8Array ? head : new Uint8Array(head || []);
    const at = (i, s) => [...s].every((c, n) => b[i + n] === c.charCodeAt(0));
    if (b.length >= 12 && at(4, 'ftyp')) {
      const brand = String.fromCharCode(...b.subarray(8, 12));
      if (['M4A ', 'M4B ', 'M4P ', 'isom', 'iso2', 'mp41', 'mp42', 'dash'].includes(brand)) return 'm4b';
      return null;
    }
    if (at(0, 'ID3') || (b[0] === 0xff && (b[1] & 0xe0) === 0xe0)) return 'mp3';
    return null;
  }

  // MP4 boxes in bytes[start, end): [{type, start, size, body}] where body
  // is the first content byte. 64-bit sizes and size-0 (to the end) are
  // handled; anything malformed simply stops the walk.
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
  // version/flags, a reserved byte, a count, then per chapter a start in
  // 100 ns units and a length-prefixed UTF-8 title. Verified against real
  // ffmpeg output in work/tests/prerendered-audiobooks.cjs.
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
  // right schema, a named narrator and engine, and the size and SHA-256
  // of the bytes actually imported. Anything else is a reason, not a name.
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
  // the voice signal can never tell different stories.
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
  // Resume where listening stopped; a place at (or past) the end starts over.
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
  return Object.freeze({SCHEMA, MAX_BYTES, sniff, boxes, chaptersFromMoov, cleanChapters, verifyReceipt, truthLabel, chapterAt, resumeAt, formatTime});
})();
if (typeof module !== 'undefined') module.exports = ThingsPrerenderedCore;

if (typeof document !== 'undefined') window.ThingsPrerendered = (() => {
  const core = ThingsPrerenderedCore;
  let items = [], current = null, objectUrl = null, savedAt = 0, busyImport = false;
  // A lock invalidates every load/play still decrypting, so nothing private
  // can render over the locked screen. `switching` suppresses position
  // saves while a new source loads, whose timeupdate/pause at 0 would
  // otherwise overwrite the destination book's saved place.
  let generation = 0, switching = false;

  const dialog = el('dialog'); dialog.id = 'audiobook-dialog'; dialog.setAttribute('aria-labelledby', 'audiobook-title');
  const heading = el('div', 'dialog-heading');
  const titles = el('div'); titles.append(el('p', 'eyebrow', 'RENDERED AHEAD, PLAYED OFFLINE'));
  const h2 = el('h2', '', 'Audiobooks.'); h2.id = 'audiobook-title'; titles.append(h2);
  const close = el('button', 'close', '×'); close.type = 'button'; close.setAttribute('aria-label', 'Close audiobooks');
  close.onclick = () => dialog.close();
  heading.append(titles, close);
  const intro = el('p', 'fine', 'Chaptered audio rendered on your own computer (for example a pack voice through VoxCPM2), then brought here. This device only plays the file — no voice model runs or ships in the app. A narrator is named only when the render receipt matches the exact file; otherwise the narrator stays unknown. That is separate from a pack sample preview (the original recording) and from the reader\u2019s labelled device-voice fallback. Audiobooks are encrypted with your library, but are not in the encrypted backup yet — keep the rendered file itself.');
  const file = el('input'); file.type = 'file'; file.id = 'audiobook-files'; file.multiple = true;
  file.accept = '.m4b,.m4a,.mp3,.json,audio/mp4,audio/mpeg,application/json';
  const fileLabel = el('label', '', 'Add a rendered audiobook — the .m4b, plus its .anf-receipt.json if you have it');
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
  playerBox.append(nowTitle, nowTruth, audio, controls);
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
  // Signal export: what is truly playing, for anything in the app that
  // wants to show or log it. Never a hoped-for narrator.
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
      about.append(el('strong', '', item.title), el('p', 'fine', `${truth.narrator} · ${item.chapters.length ? `${item.chapters.length} chapters` : 'no chapter marks'} · ${size(item.bytes)}${item.position ? ` · at ${core.formatTime(item.position)}` : ''}`));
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

  // Chapter marks without reading a whole book into memory: walk the
  // top-level boxes by slice, then read only moov (capped).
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
        return core.chaptersFromMoov(new Uint8Array(await source.slice(at, at + boxSize).arrayBuffer()));
      }
      at += boxSize;
    }
    return [];
  }
  const sha256 = async source => [...new Uint8Array(await crypto.subtle.digest('SHA-256', await source.arrayBuffer()))].map(b => b.toString(16).padStart(2, '0')).join('');

  async function importFiles(files) {
    if (!key) throw new Error('Open your library first.');
    if (busyImport) throw new Error('An audiobook is already being added.');
    const chosen = [...files];
    const audioFile = chosen.find(f => !/\.json$/i.test(f.name));
    const receiptFile = chosen.find(f => /\.json$/i.test(f.name));
    if (chosen.filter(f => !/\.json$/i.test(f.name)).length > 1) throw new Error('Add one audiobook at a time, so its receipt can only match its own file.');
    if (!audioFile) throw new Error('Choose the audio file itself (.m4b, .m4a or .mp3), with its receipt if you have one.');
    if (audioFile.size > core.MAX_BYTES) throw new Error(`That audiobook is ${size(audioFile.size)}; the limit here is 500 MB. Render it in parts or at a lower bitrate.`);
    const kind = core.sniff(new Uint8Array(await audioFile.slice(0, 16).arrayBuffer()));
    if (!kind) throw new Error('That file is not M4B/M4A or MP3 audio by its contents, whatever its name says. Nothing was added.');
    busyImport = true;
    const vaultKey = key, id = crypto.randomUUID();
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
      const marked = kind === 'm4b' ? await fileChapters(audioFile) : [];
      const chapters = marked.length ? marked : receiptChapters;
      say('Encrypting the audiobook on this device…');
      const chunks = await ThingsChunks.write(audioFile, vaultKey, id,
        part => transaction(['audiochunks'], tx => tx.objectStore('audiochunks').put(part)));
      if (key !== vaultKey) throw new Error('The library closed while adding; nothing was kept.');
      const meta = {id, title: receiptTitle || audioFile.name.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ').trim().slice(0, 200) || 'Audiobook',
        kind, bytes: audioFile.size, chapters, receipt, position: 0, speed: 1, added: Date.now(), lastPlayed: 0};
      const sealed = await ThingsVault.sealJSON(meta, vaultKey);
      if (key !== vaultKey) throw new Error('The library closed while adding; nothing was kept.');
      await transaction(['audiobooks'], tx => tx.objectStore('audiobooks').put({id, meta: sealed, chunks}));
      return meta;
    } catch (error) {
      await transaction(['audiobooks', 'audiochunks'], tx => { tx.objectStore('audiobooks').delete(id); tx.objectStore('audiochunks').delete(chunkRange(id)); }).catch(() => {});
      throw error;
    } finally { busyImport = false; }
  }

  async function savePosition() {
    if (!current || !key || switching) return;
    const vaultKey = key, item = current;
    item.position = audio.ended ? 0 : Math.max(0, audio.currentTime || 0);
    item.speed = Number(speed.value) || 1; item.lastPlayed = Date.now(); savedAt = item.position;
    const {chunks, ...meta} = item;
    const sealed = await ThingsVault.sealJSON(meta, vaultKey);
    if (key !== vaultKey) return;
    await transaction(['audiobooks'], tx => tx.objectStore('audiobooks').put({id: item.id, meta: sealed, chunks}));
  }

  async function playItem(id) {
    if (!key) throw new Error('Open your library first.');
    if (typeof ThingsReader !== 'undefined') ThingsReader.stop();
    if (current?.id === id && objectUrl) { await audio.play(); return; }
    const item = items.find(x => x.id === id);
    if (!item) throw new Error('That audiobook is no longer here.');
    await savePosition().catch(() => {});
    say('Decrypting on this device…');
    const vaultKey = key, mine = generation, resume = item.position || 0, mime = item.kind === 'mp3' ? 'audio/mpeg' : 'audio/mp4';
    let blob = new Blob([], {type: mime});
    for (let index = 0; index < item.chunks.count; index++) {
      blob = new Blob([blob, await ThingsChunks.piece({id: item.id, chunks: item.chunks}, vaultKey,
        i => request(db.transaction('audiochunks').objectStore('audiochunks').get([item.id, i])), index)], {type: mime});
      if (key !== vaultKey || mine !== generation) return;
    }
    switching = true;
    if (objectUrl) URL.revokeObjectURL(objectUrl);
    objectUrl = URL.createObjectURL(blob); current = item; savedAt = item.position || 0;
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
    audio.src = objectUrl; audio.playbackRate = Number(speed.value) || 1;
    try {
      await new Promise((resolve, reject) => {
        audio.onloadedmetadata = resolve;
        audio.onerror = () => reject(new Error('This device could not play that audio file. An AAC .m4b from the render tool is the safe form; nothing was relabelled or substituted.'));
      });
    } catch (error) { switching = false; throw error; }
    if (key !== vaultKey || mine !== generation) { switching = false; return; }
    audio.currentTime = core.resumeAt(resume, audio.duration);
    switching = false;
    syncChapter();
    await audio.play();
    say('Playing offline. Closing this dialog keeps it playing; Audiobooks brings the controls back.');
    render(); announce();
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
  // Position is kept from playback events, never a polling loop: every few
  // seconds of listening, and whenever listening pauses or ends.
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

  async function stop() {
    generation++;
    await savePosition().catch(() => {});
    switching = false; audio.pause(); audio.removeAttribute('src'); audio.load();
    if (objectUrl) URL.revokeObjectURL(objectUrl);
    objectUrl = null; current = null; items = []; playerBox.hidden = true;
    list.replaceChildren(); say(''); if (dialog.open) dialog.close();
  }
  async function open() {
    if (!key) { toast('Open your library first.'); return; }
    const vaultKey = key, mine = generation;
    await load();
    if (key !== vaultKey || mine !== generation) return;
    render(); if (!dialog.open) dialog.showModal();
  }
  return {open, clear: stop, isPlaying: () => !!current && !audio.paused && !audio.ended, signal, importFiles, play: playItem, load};
})();
