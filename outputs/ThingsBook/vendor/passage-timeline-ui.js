'use strict';
// Passage timeline replay panel, inside "Bookmarks, highlights & notes".
// Scrub one axis and every track (text, latest-at highlight, audio, reader
// state) answers for the same position. The blueprint preset (which tracks
// show) is stored on its own in localStorage, separate from book data, and
// applying it never edits the book. Replay never synthesizes a substitute
// voice: a pack choice is preview-only and refuses here exactly as Read
// aloud does; otherwise replay only seeks audio that already exists.
(function () {
  const KEY = 'anfbooks.timeline-blueprint';
  const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };
  let timeline = null;
  let owner = null; // session the rendered tracks belong to
  // reader.js declares ThingsReader as a lexical const, not on window.
  const reader = () => (typeof ThingsReader !== 'undefined' ? ThingsReader : null);

  function blueprint() {
    try { return window.PassageTimeline.sanitizeBlueprint(JSON.parse(localStorage.getItem(KEY) || 'null')); }
    catch { return window.PassageTimeline.sanitizeBlueprint(null); }
  }
  function saveBlueprint(name) {
    try { localStorage.setItem(KEY, JSON.stringify({ preset: name })); } catch { /* layout only; losing it loses nothing */ }
  }

  function voiceChoice() {
    const select = document.getElementById('narrator-voice');
    const value = select?.value || '';
    const label = select?.selectedOptions?.[0]?.textContent?.trim() || '';
    if (value.startsWith('pack:')) return { kind: 'pack-preview', label: label.replace(/^Kevo pack sample:\s*/, '').replace(/\s*·.*$/, '') };
    if (value && value !== 'unavailable') return { kind: 'device', label };
    return { kind: 'none', label: '' };
  }

  // Translate between passage character offsets and the reader's narration
  // chunks (ReaderCore.speechChunks at the voice's chunk limit), the same
  // boundaries captureListening/resume use. Sentence chunks are not these.
  function narrationChunks(text, saved) {
    const voice = document.getElementById('narrator-voice')?.value || '';
    const limit = voice.startsWith('custom:') ? 100 : [100, 220].includes(saved?.chunkLimit) ? saved.chunkLimit : 600;
    try { return typeof ReaderCore !== 'undefined' ? ReaderCore.speechChunks(text, limit) : [text]; }
    catch { return [text]; }
  }
  function chunkStarts(text, chunks) {
    const starts = []; let from = 0;
    for (const chunk of chunks) { const at = text.indexOf(chunk.slice(0, 40), from); starts.push(at >= 0 ? at : from); from = (at >= 0 ? at : from) + Math.max(1, chunk.length - 2); }
    return starts;
  }
  function narrationOffset(text, saved) {
    const chunks = narrationChunks(text, saved);
    const starts = chunkStarts(text, chunks);
    const chunk = Math.min(Math.max(0, Math.floor(saved.chunk) || 0), Math.max(0, chunks.length - 1));
    return (starts[chunk] || 0) + Math.max(0, Math.floor(saved.character) || 0);
  }
  function narrationPlace(text, offset) {
    const chunks = narrationChunks(text, reader()?.context?.()?.progress?.listening);
    const starts = chunkStarts(text, chunks);
    let chunk = 0;
    while (chunk + 1 < starts.length && starts[chunk + 1] <= offset) chunk++;
    return { chunk, character: Math.max(0, offset - (starts[chunk] || 0)) };
  }

  function buildFromReader() {
    const session = reader()?.context?.();
    const passages = [...document.querySelectorAll('#reader-content .reader-passage')];
    const node = session ? passages[session.paragraph] : null;
    if (!session || !node) return null;
    const highlights = (session.highlights || []).filter(h => h.location === session.location && (h.paragraph == null || h.paragraph === session.paragraph));
    const saved = session.progress?.listening;
    const savedHere = saved && saved.location === session.location && saved.paragraph === session.paragraph ? saved : null;
    const savedPosition = savedHere ? { offset: narrationOffset(node.textContent || '', savedHere) } : null;
    // No durationSeconds: the current audio duration is only the current
    // narration chunk, not the whole passage, so passage timings stay
    // honestly labelled estimated.
    return window.PassageTimeline.build({
      text: node.textContent || '',
      highlights,
      savedPosition,
      audio: voiceChoice(),
    });
  }

  function mount() {
    const notes = document.querySelector('.reader-notes');
    if (!notes || document.getElementById('passage-timeline') || !window.PassageTimeline) return;
    const panel = el('section', 'passage-timeline'); panel.id = 'passage-timeline';
    panel.append(el('h3', null, 'Passage timeline replay'));
    panel.append(el('p', 'fine', 'Scrub the passage: text, your latest highlight at that point, audio and reader state stay aligned. Layout presets are stored separately from your book.'));
    const row = el('div', 'timeline-row');
    const presetLabel = el('label', null, 'Layout ');
    const preset = el('select'); preset.id = 'timeline-preset'; preset.setAttribute('aria-label', 'Timeline layout preset');
    for (const [name, def] of Object.entries(window.PassageTimeline.PRESETS)) {
      const option = el('option', null, def.label); option.value = name; preset.append(option);
    }
    preset.value = blueprint().preset === 'custom' ? 'all' : blueprint().preset;
    presetLabel.append(preset);
    const refresh = el('button', 'secondary', 'Refresh timeline'); refresh.type = 'button'; refresh.id = 'timeline-refresh';
    row.append(presetLabel, refresh);
    const scrub = el('input'); scrub.type = 'range'; scrub.id = 'timeline-scrub';
    scrub.min = '0'; scrub.max = '1000'; scrub.value = '0';
    scrub.setAttribute('aria-label', 'Scrub passage timeline');
    const tracks = el('div', 'timeline-tracks'); tracks.id = 'timeline-tracks';
    const status = el('p', 'fine'); status.id = 'timeline-status'; status.setAttribute('role', 'status'); status.setAttribute('aria-live', 'polite');
    const replay = el('button', 'secondary', 'Replay audio from here'); replay.type = 'button'; replay.id = 'timeline-replay';
    panel.append(row, scrub, tracks, replay, status);
    notes.append(panel);

    const fmt = seconds => Math.floor(seconds / 60) + ':' + String(Math.round(seconds % 60)).padStart(2, '0');
    function clear() {
      // Privacy lifecycle: cached timeline and rendered tracks hold book
      // text and notes, so they blank on close/lock and owner change —
      // a hidden dialog must not retain the previous book.
      timeline = null; owner = null;
      tracks.replaceChildren(); status.textContent = ''; scrub.value = '0';
    }
    function render() {
      const session = reader()?.context?.();
      if (owner && session !== owner) clear();
      owner = session || null;
      timeline = buildFromReader();
      tracks.replaceChildren();
      if (!timeline || !timeline.length) { status.textContent = 'Open a passage, then refresh the timeline.'; return; }
      const view = window.PassageTimeline.applyBlueprint(timeline, blueprint());
      const snap = window.PassageTimeline.snapshotAt(timeline, (Number(scrub.value) / 1000) * timeline.length);
      for (const track of view.tracks) {
        const line = el('div', 'timeline-track');
        line.dataset.track = track.name;
        let body = '—';
        if (track.name === 'text') body = snap.text ? snap.text.text : 'Before the first sentence.';
        if (track.name === 'highlight') body = snap.highlight ? '“' + snap.highlight.text + '”' + (snap.highlight.note ? ' — ' + snap.highlight.note : '') : 'No highlight at or before here.';
        if (track.name === 'audio') body = snap.audio
          ? 'Segment ' + (snap.audio.index + 1) + ' of ' + timeline.tracks.audio.length + ' · ' + fmt(snap.audio.seconds) + (snap.audio.estimated ? ' (estimated)' : '') + ' · ' + timeline.truth.label
          : timeline.truth.label;
        if (track.name === 'state') body = (snap.state ? snap.state.label : 'Passage start') + ' · ' + Math.round(snap.fraction * 100) + '% through the passage';
        line.append(el('strong', null, track.name[0].toUpperCase() + track.name.slice(1)), el('span', null, body));
        tracks.append(line);
      }
      status.textContent = timeline.unplacedHighlights
        ? timeline.unplacedHighlights + ' highlight(s) in this passage could not be placed on the timeline and were left off, not guessed.'
        : '';
    }
    scrub.addEventListener('input', render);
    preset.addEventListener('change', () => { saveBlueprint(preset.value); render(); });
    refresh.addEventListener('click', render);
    notes.addEventListener('toggle', () => { if (notes.open) render(); });
    // The panel mounts before any book opens; refresh when it first shows.
    if (window.IntersectionObserver) new IntersectionObserver(entries => { if (entries.some(e => e.isIntersecting)) render(); }).observe(panel);
    replay.addEventListener('click', async () => {
      // Re-resolve the current session/voice before acting: never replay
      // against a stale book, passage or voice choice.
      const before = reader()?.context?.();
      render();
      const session = reader()?.context?.();
      if (!timeline || !session || session !== before) { status.textContent = 'Open a passage, then refresh the timeline.'; return; }
      if (!timeline.truth.canNarrate) { status.textContent = timeline.truth.label; return; }
      const fraction = Number(scrub.value) / 1000;
      const node = [...document.querySelectorAll('#reader-content .reader-passage')][session.paragraph];
      const place = narrationPlace(node?.textContent || '', fraction * timeline.length);
      await reader().resumeAt({ location: session.location, paragraph: session.paragraph, chunk: place.chunk, character: place.character });
      status.textContent = 'Playing from ' + Math.round(fraction * 100) + '% of the passage.';
    });
    const dialog = document.getElementById('reader-dialog');
    if (dialog) new MutationObserver(() => { if (!dialog.open) clear(); }).observe(dialog, { attributes: true, attributeFilter: ['open'] });
    // closeReader empties the passage without closing the dialog; lock
    // closes every dialog. Either signal blanks the cached tracks.
    const content = document.getElementById('reader-content');
    if (content) new MutationObserver(() => { if (!content.querySelector('.reader-passage')) clear(); }).observe(content, { childList: true });
    window.addEventListener('pagehide', clear);
    render();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount); else mount();
})();
