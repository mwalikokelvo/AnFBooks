'use strict';
/* Pre-rendered player extras, loaded on first play so startup stays lean:
 * audio bookmarks, sleep by chapters or minutes with a fade and an undo,
 * a per-audiobook volume / keep-pitch preset, a persistent chapter queue,
 * and a waveform seek decoded locally from the file already on this
 * device. Patterns only (named queues, sleep-by-tracks, per-item presets
 * from the Dec 23 Namida study); every line here is original, no copied
 * code or look, and nothing is uploaded. Bookmarks, queue and preset live
 * in the audiobook's sealed meta beside its position, so they restore
 * after closing and blank on lock with the rest of the player.
 *
 * Pitch honesty: an <audio> element cannot shift pitch on its own. The
 * preset is the real control that exists — keep pitch natural while the
 * speed changes (preservesPitch), or let pitch follow speed — labelled
 * as exactly that, never as a pitch shifter. */
const ThingsPrerenderedPlayerCore = (() => {
  const MAX_BOOKMARKS = 100, MAX_QUEUE = 200, WAVEFORM_MAX_BYTES = 80 * 1024 * 1024;
  const text = (value, cap) => typeof value === 'string' ? value.replace(/\s+/g, ' ').trim().slice(0, cap) : '';
  const seconds = value => {
    const at = Number(value);
    return Number.isFinite(at) && at >= 0 && at <= 60 * 60 * 200 ? Math.round(at * 10) / 10 : null;
  };

  function cleanBookmarks(list) {
    const seen = new Set(), clean = [];
    for (const mark of Array.isArray(list) ? list : []) {
      const at = seconds(mark?.at);
      if (at === null || seen.has(at)) continue;
      seen.add(at);
      clean.push({at, chapter: text(mark.chapter, 200), label: text(mark.label, 120)});
      if (clean.length >= MAX_BOOKMARKS) break;
    }
    return clean.sort((a, b) => a.at - b.at);
  }
  // Adding where a mark already sits (same tenth of a second) is a no-op
  // that says so, never a silent duplicate.
  function addBookmark(list, at, chapter) {
    const clean = cleanBookmarks(list), place = seconds(at);
    if (place === null) return {bookmarks: clean, added: false, reason: 'no-place'};
    if (clean.some(mark => mark.at === place)) return {bookmarks: clean, added: false, reason: 'already-there'};
    if (clean.length >= MAX_BOOKMARKS) return {bookmarks: clean, added: false, reason: 'full'};
    return {bookmarks: cleanBookmarks([...clean, {at: place, chapter: text(chapter, 200), label: ''}]), added: true};
  }

  function cleanQueue(list, chapterCount) {
    const count = Number.isSafeInteger(chapterCount) && chapterCount > 0 ? chapterCount : 0, clean = [];
    for (const entry of Array.isArray(list) ? list : []) {
      const index = entry;
      if (!Number.isSafeInteger(index) || index < 0 || index >= count) continue;
      clean.push(index);
      if (clean.length >= MAX_QUEUE) break;
    }
    return clean;
  }
  // A chapter just finished. Sleep wins over the queue: when the sleep
  // count is spent the player stops and the queue is left untouched for
  // tomorrow. Otherwise the queue head is what plays next — including
  // when it happens to be the chapter playback was already entering.
  function chapterFinished({queue, chaptersLeft} = {}) {
    const clean = Array.isArray(queue) ? queue.slice() : [];
    if (Number.isSafeInteger(chaptersLeft) && chaptersLeft > 0) {
      const left = chaptersLeft - 1;
      return left === 0
        ? {action: 'sleep', chaptersLeft: 0, queue: clean}
        : {action: clean.length ? 'queue' : 'continue', chaptersLeft: left, queue: clean.slice(1), next: clean[0] ?? null};
    }
    return clean.length
      ? {action: 'queue', chaptersLeft: null, queue: clean.slice(1), next: clean[0]}
      : {action: 'continue', chaptersLeft: null, queue: clean, next: null};
  }

  // 'off', 'chapters:N' (1..3 from the UI) or 'minutes:N'. Anything else
  // is off, never a guessed timer.
  function sleepPlan(value) {
    const match = /^(chapters|minutes):(\d{1,3})$/.exec(String(value || ''));
    if (!match) return null;
    const amount = Number(match[2]);
    if (match[1] === 'chapters') return amount >= 1 && amount <= 12 ? {kind: 'chapters', amount} : null;
    return amount >= 1 && amount <= 480 ? {kind: 'minutes', amount} : null;
  }
  // Fade the last stretch instead of cutting mid-word: full volume until
  // the fade window, then a straight line to silence at the stop.
  function fadeGain(secondsLeft, fadeSeconds, base) {
    const level = Math.min(1, Math.max(0, Number(base) || 0));
    if (!(fadeSeconds > 0) || secondsLeft >= fadeSeconds) return level;
    if (secondsLeft <= 0) return 0;
    return level * (secondsLeft / fadeSeconds);
  }
  function cleanPreset(item) {
    const volume = Number(item?.volume);
    return {volume: Number.isFinite(volume) ? Math.min(1, Math.max(0, volume)) : 1,
      keepPitch: item?.keepPitch !== false};
  }
  // Peak per bucket from decoded samples, normalised so the loudest
  // bucket is 1. Silence stays flat instead of dividing by zero.
  function peaks(samples, buckets) {
    const count = Math.max(1, Math.min(600, Math.floor(Number(buckets) || 0))), found = new Array(count).fill(0);
    const data = samples && samples.length ? samples : [];
    for (let i = 0; i < data.length; i++) {
      const bucket = Math.min(count - 1, Math.floor(i / data.length * count));
      const value = Math.abs(Number(data[i]) || 0);
      if (value > found[bucket]) found[bucket] = value;
    }
    const loudest = Math.max(...found, 0);
    return loudest > 0 ? found.map(value => Math.round(value / loudest * 1000) / 1000) : found;
  }
  // Decoded PCM, not the compressed file, is the memory risk: a long
  // audiobook at a low bitrate is small on disk and huge decoded.
  // Estimate worst case (48 kHz stereo float32) and refuse past a
  // conservative budget; unknown duration is refused, never guessed.
  const WAVEFORM_MAX_DECODED = 256 * 1024 * 1024;
  function waveformPlan({bytes, duration} = {}) {
    if (!(Number(bytes) > 0) || bytes > WAVEFORM_MAX_BYTES) return {ok: false, reason: 'too-large-file'};
    if (!Number.isFinite(duration) || duration <= 0) return {ok: false, reason: 'unknown-duration'};
    const decodedBytes = Math.ceil(duration * 48000 * 4 * 2);
    return decodedBytes > WAVEFORM_MAX_DECODED
      ? {ok: false, reason: 'too-long-to-decode', decodedBytes}
      : {ok: true, decodedBytes};
  }
  return Object.freeze({MAX_BOOKMARKS, MAX_QUEUE, WAVEFORM_MAX_BYTES, WAVEFORM_MAX_DECODED,
    cleanBookmarks, addBookmark, cleanQueue, chapterFinished, sleepPlan, fadeGain, cleanPreset, peaks, waveformPlan});
})();
if (typeof module !== 'undefined') module.exports = ThingsPrerenderedPlayerCore;

if (typeof document !== 'undefined') window.ThingsPrerenderedPlayer = (() => {
  const core = ThingsPrerenderedPlayerCore;
  let ctx = null, item = null, sleep = null, sleepTimer = null, lastChapter = -1, lastTime = 0, seeking = false,
    stoppedAt = null, wave = null, waveItemId = null, drawnSecond = -1;
  let box, sleepSelect, sleepNote, resumeButton, bookmarkList, queueList, volume, keepPitch, canvas, waveNote;
  let visit = 0, receiptEpoch = 0;
  const owner = () => item && ctx && {playing: item, context: ctx, visit, generation: ctx.generation()};
  const live = current => !!current && current.visit === visit && current.playing === item && current.context === ctx &&
    current.generation === ctx.generation() && ctx.active();
  // A kept claim belongs only to the current attachment and latest edit,
  // and only after the sealed transaction has actually completed.
  const save = async (what, current = owner(), kept) => {
    if (!live(current)) return;
    const receipt = ++receiptEpoch;
    let saved = false;
    try { saved = await current.context.save() === true; } catch {}
    if (!live(current) || receipt !== receiptEpoch) return;
    if (saved) kept?.();
    else current.context.say(`Could not keep ${what} on this device. It is shown for now but may not survive closing.`);
  };

  function build() {
    box = el('div'); box.id = 'audiobook-extras';
    const row = el('div', 'audiobook-controls');
    const mark = el('button', 'secondary', '🔖 Bookmark here'); mark.type = 'button'; mark.id = 'audiobook-bookmark-add';
    mark.onclick = async () => {
      const current = owner(); if (!live(current)) return;
      const at = ctx.audio.currentTime, chapter = item.chapters[ctx.core.chapterAt(item.chapters, at)]?.title || '';
      const result = core.addBookmark(item.bookmarks, at, chapter);
      item.bookmarks = result.bookmarks; renderBookmarks();
      if (!result.added) {
        ctx.say(result.reason === 'full' ? `This audiobook already holds ${core.MAX_BOOKMARKS} bookmarks; delete one first.`
          : 'A bookmark already sits at this exact place.');
        return;
      }
      await save('that bookmark', current, () =>
        ctx.say(`Bookmarked at ${ctx.core.formatTime(at)}${chapter ? ` in ${chapter}` : ''}, kept on this device.`));
    };
    sleepSelect = el('select'); sleepSelect.id = 'audiobook-sleep'; sleepSelect.setAttribute('aria-label', 'Sleep timer');
    for (const [value, label] of [['off', 'Off'], ['chapters:1', 'End of this chapter'], ['chapters:2', 'After 2 chapters'],
      ['chapters:3', 'After 3 chapters'], ['minutes:5', '5 minutes'], ['minutes:15', '15 minutes'],
      ['minutes:30', '30 minutes'], ['minutes:45', '45 minutes'], ['minutes:60', '60 minutes']]) {
      const option = el('option', '', label); option.value = value; sleepSelect.append(option);
    }
    sleepSelect.onchange = () => setSleep(sleepSelect.value);
    const sleepLabel = el('label', '', 'Sleep timer'); sleepLabel.append(sleepSelect);
    volume = el('input'); volume.type = 'range'; volume.id = 'audiobook-volume';
    volume.min = '0'; volume.max = '1'; volume.step = '0.05'; volume.setAttribute('aria-label', 'Volume for this audiobook');
    volume.oninput = () => { if (live(owner())) { receiptEpoch++; item.volume = Number(volume.value); ctx.audio.volume = item.volume; } };
    volume.onchange = () => save('the volume preset');
    const volumeLabel = el('label', '', 'Volume (this book)'); volumeLabel.append(volume);
    keepPitch = el('input'); keepPitch.type = 'checkbox'; keepPitch.id = 'audiobook-keep-pitch';
    keepPitch.onchange = () => { if (live(owner())) { item.keepPitch = keepPitch.checked; applyPreset(); return save('the pitch preset'); } };
    const pitchLabel = el('label', '', 'Keep pitch natural at speed'); pitchLabel.append(keepPitch);
    pitchLabel.title = 'On: voices keep their natural pitch when the speed changes. Off: pitch follows speed, like a record. This player cannot shift pitch on its own, so no pitch shifter is claimed.';
    const queueAdd = el('button', 'secondary', 'Queue selected chapter'); queueAdd.type = 'button'; queueAdd.id = 'audiobook-queue-add';
    queueAdd.onclick = async () => {
      const current = owner(); if (!live(current)) return;
      if (!item.chapters.length) { ctx.say('This file has no chapter marks to queue.'); return; }
      const index = Number(ctx.chapterSelect.value);
      if (!Number.isSafeInteger(index) || !item.chapters[index]) { ctx.say('Pick a chapter first, then queue it.'); return; }
      const previous = core.cleanQueue(item.queue, item.chapters.length);
      if (previous.length >= core.MAX_QUEUE) { ctx.say('The chapter queue is full; remove one first.'); return; }
      const title = item.chapters[index].title;
      item.queue = [...previous, index]; renderQueue();
      await save('the chapter queue', current, () =>
        ctx.say(`Queued: ${title}. It plays when the current chapter ends, and the queue is kept if you close the app.`));
    };
    row.append(mark, sleepLabel, volumeLabel, pitchLabel, queueAdd);
    sleepNote = el('p', 'fine'); sleepNote.id = 'audiobook-sleep-note'; sleepNote.setAttribute('role', 'status');
    resumeButton = el('button', 'secondary', '▶ Resume where sleep stopped'); resumeButton.type = 'button';
    resumeButton.id = 'audiobook-sleep-resume'; resumeButton.hidden = true;
    resumeButton.onclick = () => {
      if (!live(owner()) || stoppedAt === null) return;
      ctx.audio.currentTime = stoppedAt; stoppedAt = null; resumeButton.hidden = true;
      applyPreset(); ctx.audio.play().catch(() => {});
    };
    bookmarkList = el('div'); bookmarkList.id = 'audiobook-bookmarks';
    queueList = el('div'); queueList.id = 'audiobook-queue';
    const waveButton = el('button', 'secondary', 'Show waveform'); waveButton.type = 'button'; waveButton.id = 'audiobook-waveform-show';
    waveButton.onclick = () => {
      const current = owner(); if (!live(current)) return;
      return showWaveform(current).catch(() => { if (live(current)) waveNote.textContent = 'Could not decode this waveform.'; });
    };
    canvas = document.createElement('canvas'); canvas.id = 'audiobook-waveform'; canvas.hidden = true;
    canvas.height = 72; canvas.setAttribute('role', 'slider'); canvas.setAttribute('aria-label', 'Waveform seek');
    canvas.onclick = event => {
      if (!live(owner()) || !wave || !ctx.audio.duration) return;
      const rect = canvas.getBoundingClientRect();
      ctx.audio.currentTime = Math.min(ctx.audio.duration, Math.max(0, (event.clientX - rect.left) / rect.width * ctx.audio.duration));
      drawWave(true);
    };
    waveNote = el('p', 'fine'); waveNote.id = 'audiobook-waveform-note';
    box.append(row, sleepNote, resumeButton, bookmarkList, queueList, waveButton, canvas, waveNote);
    ctx.playerBox.append(box);
  }

  function applyPreset() {
    if (!item) return;
    const preset = core.cleanPreset(item);
    item.volume = preset.volume; item.keepPitch = preset.keepPitch;
    ctx.audio.volume = preset.volume;
    ctx.audio.preservesPitch = preset.keepPitch;
    if ('mozPreservesPitch' in ctx.audio) ctx.audio.mozPreservesPitch = preset.keepPitch;
    if ('webkitPreservesPitch' in ctx.audio) ctx.audio.webkitPreservesPitch = preset.keepPitch;
    volume.value = String(preset.volume); keepPitch.checked = preset.keepPitch;
  }

  function renderBookmarks() {
    bookmarkList.replaceChildren();
    const marks = core.cleanBookmarks(item?.bookmarks);
    if (item) item.bookmarks = marks;
    if (!marks.length) return;
    const current = owner();
    bookmarkList.append(el('p', 'fine', 'Bookmarks'));
    for (const mark of marks) {
      const row = el('div', 'audiobook-row');
      const about = el('div');
      about.append(el('strong', '', ctx.core.formatTime(mark.at)),
        el('p', 'fine', mark.label || mark.chapter || 'Audiobook bookmark'));
      const jump = el('button', 'secondary', '▶ Jump'); jump.type = 'button';
      jump.onclick = () => { if (live(current) && bookmarkList.contains(row)) { ctx.audio.currentTime = mark.at; ctx.audio.play().catch(() => {}); } };
      const remove = el('button', 'secondary', 'Delete'); remove.type = 'button';
      remove.onclick = () => { if (live(current) && bookmarkList.contains(row)) { item.bookmarks = marks.filter(other => other.at !== mark.at); renderBookmarks(); return save('the bookmark change', current); } };
      row.append(about, jump, remove); bookmarkList.append(row);
    }
  }

  function renderQueue() {
    queueList.replaceChildren();
    if (!item) return;
    item.queue = core.cleanQueue(item.queue, item.chapters.length);
    if (!item.queue.length) return;
    const current = owner();
    queueList.append(el('p', 'fine', 'Chapter queue — plays in this order'));
    item.queue.forEach((index, place) => {
      const row = el('div', 'audiobook-row');
      const about = el('div');
      about.append(el('strong', '', `${place + 1}. ${item.chapters[index].title}`),
        el('p', 'fine', `starts ${ctx.core.formatTime(item.chapters[index].start)}`));
      const remove = el('button', 'secondary', 'Remove'); remove.type = 'button';
      remove.onclick = () => { if (live(current) && queueList.contains(row)) { item.queue = item.queue.filter((_, at) => at !== place); renderQueue(); return save('the chapter queue', current); } };
      row.append(about, remove); queueList.append(row);
    });
    const clear = el('button', 'secondary', 'Clear queue'); clear.type = 'button';
    clear.onclick = () => { if (live(current) && queueList.contains(clear)) { item.queue = []; renderQueue(); return save('the chapter queue', current); } };
    queueList.append(clear);
  }

  function setSleep(value) {
    const current = owner(); if (!live(current)) return;
    clearTimeout(sleepTimer); sleepTimer = null; sleep = core.sleepPlan(value);
    stoppedAt = null; resumeButton.hidden = true; applyPreset();
    if (!sleep) { sleepNote.textContent = ''; return; }
    if (sleep.kind === 'minutes') {
      const stopAt = Date.now() + sleep.amount * 60 * 1000;
      sleep = {...sleep, stopAt};
      const planned = sleep;
      sleepTimer = setTimeout(() => { if (live(current) && sleep === planned) stopForSleep(); }, sleep.amount * 60 * 1000);
      sleepNote.textContent = `Sleep in ${sleep.amount} minutes: the volume fades in the last 15 seconds, then playback pauses and tries to save your place.`;
    } else {
      sleepNote.textContent = sleep.amount === 1
        ? 'Sleep at the end of this chapter: the volume fades in its last 15 seconds, then playback pauses and tries to save your place.'
        : `Sleep after ${sleep.amount} chapters: the volume fades in the last chapter's final 15 seconds, then playback pauses and tries to save your place.`;
    }
  }
  function stopForSleep() {
    const current = owner(); if (!live(current)) return;
    clearTimeout(sleepTimer); sleepTimer = null; sleep = null; sleepSelect.value = 'off';
    stoppedAt = Math.max(0, ctx.audio.currentTime || 0);
    ctx.audio.pause(); applyPreset(); resumeButton.hidden = false;
    // At the very end the saved place would reset to zero as "finished";
    // step a breath back so sleep keeps the place it stopped at.
    if (ctx.audio.ended) ctx.audio.currentTime = Math.max(0, stoppedAt - 0.05);
    const stoppedNote = `Sleep stopped playback at ${ctx.core.formatTime(stoppedAt)}.`;
    sleepNote.textContent = stoppedNote;
    save('your place', current, () => { if (sleepNote.textContent === stoppedNote) sleepNote.textContent += ' Your place and chapter queue are kept.'; });
  }

  // Playback events only, no polling: chapter crossings drive the queue
  // and sleep-by-chapters; the fade follows timeupdate inside its window.
  function onTime() {
    if (!live(owner()) || ctx.switching()) return;
    const audio = ctx.audio, index = ctx.core.chapterAt(item.chapters, audio.currentTime);
    if (sleep?.kind === 'minutes') {
      const left = (sleep.stopAt - Date.now()) / 1000;
      if (left <= 15) audio.volume = core.fadeGain(left, 15, core.cleanPreset(item).volume);
    } else if (sleep?.kind === 'chapters' && sleep.amount === 1 && index >= 0) {
      const next = item.chapters[index + 1], end = next ? next.start : audio.duration;
      if (Number.isFinite(end)) audio.volume = core.fadeGain(end - audio.currentTime, 15, core.cleanPreset(item).volume);
    }
    // A seek across a chapter is not finishing it, however small: the
    // seek lifecycle (seeking/seeked) suppresses the crossing, and only
    // a played-through crossing counts for queue and sleep.
    const playedThrough = !seeking && audio.currentTime - lastTime >= 0 && audio.currentTime - lastTime <= 5;
    lastTime = audio.currentTime;
    if (playedThrough && index > lastChapter && lastChapter >= 0) {
      const result = core.chapterFinished({queue: item.queue, chaptersLeft: sleep?.kind === 'chapters' ? sleep.amount : null});
      if (result.action === 'sleep') { lastChapter = index; stopForSleep(); return; }
      if (sleep?.kind === 'chapters') sleep = {...sleep, amount: result.chaptersLeft};
      if (result.action === 'queue' && result.next !== null && result.next !== index) {
        item.queue = result.queue; renderQueue(); save('the chapter queue');
        audio.currentTime = item.chapters[result.next].start;
        lastChapter = result.next; lastTime = audio.currentTime;
        ctx.say(`Chapter queue: now playing ${item.chapters[result.next].title}.`);
        return;
      }
      if (result.action === 'queue') { item.queue = result.queue; renderQueue(); save('the chapter queue'); }
    }
    if (index >= 0) lastChapter = index;
    drawWave(false);
  }

  async function showWaveform(current) {
    if (!live(current)) return;
    const plan = core.waveformPlan({bytes: item.bytes, duration: ctx.audio.duration});
    if (!plan.ok) {
      waveNote.textContent = plan.reason === 'unknown-duration'
        ? 'This player does not know the audiobook length yet, so it will not guess a waveform decode. Play it a moment, then try again; chapter and bookmark jumps seek exactly either way.'
        : `No waveform for this one: decoding ${ctx.core.formatTime(ctx.audio.duration || 0)} of audio would need about ${ctx.size(plan.decodedBytes || item.bytes)} of memory, past the safe budget here, however small the file is on disk. Chapter and bookmark jumps above still seek exactly.`;
      return;
    }
    const blob = ctx.blob();
    if (!blob) { waveNote.textContent = 'Play the audiobook first, then show its waveform.'; return; }
    waveNote.textContent = 'Decoding the waveform on this device…';
    // Tied to the playback generation, not just the item: a lock/reopen
    // of the same book must not receive a stale waveform.
    const mine = item.id, bytes = await blob.arrayBuffer();
    if (!live(current)) return;
    const context = new (window.AudioContext || window.webkitAudioContext)();
    try {
      const decoded = await context.decodeAudioData(bytes);
      if (!live(current)) return;
      wave = core.peaks(decoded.getChannelData(0), 240); waveItemId = mine;
      canvas.hidden = false; drawWave(true);
      waveNote.textContent = 'Waveform decoded locally from this file. Tap it to seek; ticks are chapters and bookmarks.';
    } finally { context.close().catch(() => {}); }
  }
  function drawWave(force) {
    if (!live(owner()) || !wave || waveItemId !== item?.id || canvas.hidden) return;
    const second = Math.floor(ctx.audio.currentTime || 0);
    if (!force && second === drawnSecond) return;
    drawnSecond = second;
    const width = canvas.width = Math.max(280, canvas.clientWidth || 560), height = canvas.height;
    const paint = canvas.getContext('2d'), duration = ctx.audio.duration || 0;
    paint.clearRect(0, 0, width, height);
    const bar = width / wave.length;
    wave.forEach((peak, index) => {
      const played = duration && (index / wave.length * duration) <= ctx.audio.currentTime;
      paint.fillStyle = played ? '#c9a227' : 'rgba(128,128,128,.55)';
      const tall = Math.max(2, peak * (height - 8));
      paint.fillRect(index * bar, (height - tall) / 2, Math.max(1, bar - 1), tall);
    });
    if (duration) {
      paint.fillStyle = 'rgba(90,160,255,.9)';
      for (const chapter of item.chapters) paint.fillRect(chapter.start / duration * width, 0, 1, 10);
      paint.fillStyle = 'rgba(255,110,110,.95)';
      for (const mark of core.cleanBookmarks(item.bookmarks)) paint.fillRect(mark.at / duration * width, height - 10, 2, 10);
    }
  }

  // The final chapter ends without a crossing: run the same finish
  // logic there, so a queued chapter still plays and sleep still stops.
  function onEnded() {
    if (!live(owner()) || ctx.switching()) return;
    const result = core.chapterFinished({queue: item.queue, chaptersLeft: sleep?.kind === 'chapters' ? sleep.amount : null});
    if (result.action === 'sleep') { stopForSleep(); return; }
    if (sleep?.kind === 'chapters') {
      // The book ended inside the sleep count: with no queue to play,
      // sleep is spent here; with a queue, the count carries over.
      if (result.action !== 'queue') { stopForSleep(); return; }
      sleep = {...sleep, amount: result.chaptersLeft};
      sleepNote.textContent = `Sleep after ${sleep.amount} more chapter${sleep.amount === 1 ? '' : 's'}: the volume fades in the last chapter's final 15 seconds, then playback pauses and tries to save your place.`;
    }
    if (result.action === 'queue' && result.next !== null) {
      item.queue = result.queue; renderQueue();
      ctx.audio.currentTime = item.chapters[result.next].start;
      lastChapter = result.next; lastTime = ctx.audio.currentTime;
      save('the chapter queue');
      ctx.say(`Chapter queue: now playing ${item.chapters[result.next].title}.`);
      ctx.audio.play().catch(() => {});
    }
  }

  function attach(context, playing) {
    visit++; receiptEpoch++; ctx = context; item = playing;
    if (!box) {
      build();
      ctx.audio.addEventListener('timeupdate', onTime);
      ctx.audio.addEventListener('ended', onEnded);
      ctx.audio.addEventListener('seeking', () => { seeking = true; });
      ctx.audio.addEventListener('seeked', () => {
        seeking = false;
        if (item) { lastChapter = ctx.core.chapterAt(item.chapters, ctx.audio.currentTime); lastTime = ctx.audio.currentTime || 0; }
      });
    }
    seeking = false;
    if (!box.isConnected) ctx.playerBox.append(box);
    clearTimeout(sleepTimer); sleepTimer = null; sleep = null; sleepSelect.value = 'off';
    sleepNote.textContent = ''; stoppedAt = null; resumeButton.hidden = true;
    wave = null; waveItemId = null; canvas.hidden = true; waveNote.textContent = '';
    lastChapter = ctx.core.chapterAt(item.chapters, ctx.audio.currentTime);
    lastTime = ctx.audio.currentTime || 0;
    item.bookmarks = core.cleanBookmarks(item.bookmarks);
    item.queue = core.cleanQueue(item.queue, item.chapters.length);
    applyPreset(); renderBookmarks(); renderQueue();
  }
  function clear() {
    visit++; receiptEpoch++; clearTimeout(sleepTimer); sleepTimer = null; sleep = null; stoppedAt = null; item = null; wave = null; waveItemId = null;
    if (box) { bookmarkList.replaceChildren(); queueList.replaceChildren(); sleepNote.textContent = ''; waveNote.textContent = ''; canvas.hidden = true; resumeButton.hidden = true; box.remove(); }
  }
  return {attach, clear};
})();
