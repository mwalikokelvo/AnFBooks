'use strict';
// Passage timeline replay: one aligned axis (character position in the
// passage) with separate tracks for text, highlights, audio and reader
// state. Scrubbing to a position answers "latest-at": for each track, the
// most recent event that starts at or before that position. Original code,
// no third-party timeline library or dependency.
//
// Voice truth is preserved here, not just in the picker: a pack voice is a
// sample preview only and never narrates a passage, so its audio track is
// labelled preview-only and replay refuses instead of substituting another
// voice under the pack name. Device voices are named as device voices.
// Pre-rendered audio is named only with a verified receipt; without one the
// narrator stays unknown.
//
// Layout ("blueprint") presets are separate data from the passage: a preset
// only chooses which tracks show and in what order. Applying one never
// mutates the timeline, the book, or any highlight.
window.PassageTimeline = (() => {
  const TRACKS = ['text', 'highlight', 'audio', 'state'];
  const PRESETS = Object.freeze({
    study: Object.freeze({ label: 'Study — text, highlights, state', tracks: Object.freeze(['text', 'highlight', 'state']) }),
    listening: Object.freeze({ label: 'Listening — audio, text, highlights', tracks: Object.freeze(['audio', 'text', 'highlight']) }),
    compact: Object.freeze({ label: 'Compact — text and audio', tracks: Object.freeze(['text', 'audio']) }),
    all: Object.freeze({ label: 'All tracks', tracks: Object.freeze([...TRACKS]) }),
  });
  const clampPos = (pos, length) => Math.max(0, Math.min(length, Math.floor(Number(pos) || 0)));

  // Sentence-ish chunks with their start offsets in the passage. Short
  // fragments merge into the previous chunk so the text track stays readable.
  function textChunks(text) {
    const source = String(text || '');
    const chunks = [];
    const pattern = /[^.!?…]+[.!?…]+["'”’)]*\s*|[^.!?…]+$/g;
    let match;
    while ((match = pattern.exec(source)) !== null) {
      const raw = match[0];
      const trimmed = raw.trim();
      if (!trimmed) continue;
      const start = match.index + (raw.length - raw.trimStart().length);
      const last = chunks[chunks.length - 1];
      if (last && trimmed.length < 24) { last.text += ' ' + trimmed; last.end = start + trimmed.length; }
      else chunks.push({ start, end: start + trimmed.length, text: trimmed });
    }
    if (!chunks.length && source.trim()) chunks.push({ start: 0, end: source.trim().length, text: source.trim() });
    return chunks;
  }

  // Honest audio-track label for a voice choice. `kind` is 'pack-preview',
  // 'device', 'prerendered' or 'none'; a pre-rendered narrator is named only
  // when `receipt` is true.
  function audioTruth(kind, label, receipt) {
    const name = String(label || '').trim();
    if (kind === 'pack-preview') return {
      kind, canNarrate: false,
      label: (name ? name + ' — ' : '') + 'pack sample preview only; it does not narrate this passage, and no substitute voice will speak under that name. Pre-render on your computer to hear it narrate.',
    };
    if (kind === 'device') return {
      kind, canNarrate: true,
      label: 'Device voice' + (name ? ': ' + name : '') + ' (not a pack voice).',
    };
    if (kind === 'prerendered') return receipt && name
      ? { kind, canNarrate: true, label: 'Pre-rendered narration by ' + name + ' (receipt verified).' }
      : { kind, canNarrate: true, label: 'Pre-rendered audio; narrator unknown (no verified receipt).' };
    return { kind: 'none', canNarrate: false, label: 'No narration audio for this passage yet.' };
  }

  // Build the aligned timeline for one passage. Highlights are placed by
  // finding their text in the passage; ones that cannot be located are
  // counted in `unplacedHighlights`, never guessed onto the axis. Audio
  // segments mirror the text chunks; their seconds are an estimate from
  // character count unless a real `durationSeconds` is supplied, and the
  // estimate is labelled as one.
  function build(input) {
    const text = String(input?.text || '');
    const chunks = textChunks(text);
    const length = text.length;
    const truth = audioTruth(input?.audio?.kind, input?.audio?.label, input?.audio?.receipt);
    const duration = Number(input?.audio?.durationSeconds);
    const estimated = !(Number.isFinite(duration) && duration > 0);
    const totalSeconds = estimated ? Math.max(1, Math.round(length / 15)) : duration;
    const audio = chunks.map((chunk, i) => ({
      start: chunk.start, end: chunk.end, index: i,
      seconds: length ? Math.round((chunk.start / length) * totalSeconds * 10) / 10 : 0,
      estimated,
    }));
    let unplacedHighlights = 0;
    const highlights = [];
    for (const h of Array.isArray(input?.highlights) ? input.highlights : []) {
      const passage = String(h?.text || '').trim();
      if (!passage) continue;
      // Prefer the saved offsets (validated like the reader validates them)
      // so repeated words place at the occurrence actually highlighted.
      const saved = Number.isInteger(h?.start) && Number.isInteger(h?.end)
        && h.start >= 0 && h.end > h.start && h.end <= text.length
        && text.slice(h.start, h.end) === String(h.text) ? h.start : -1;
      const at = saved >= 0 ? saved : text.indexOf(passage);
      if (at < 0) { unplacedHighlights++; continue; }
      highlights.push({ start: at, end: at + passage.length, text: passage, note: String(h?.note || '') });
    }
    highlights.sort((a, b) => a.start - b.start);
    const state = [{ start: 0, label: 'Passage start' }];
    // The caller translates the saved narration checkpoint into a character
    // offset on this axis (narration chunks are not sentence chunks, so a
    // raw chunk index must never be read against the text track).
    const saved = input?.savedPosition;
    if (saved && Number.isFinite(saved.offset)) {
      state.push({ start: clampPos(saved.offset, length), label: 'Saved listening place' });
    }
    state.sort((a, b) => a.start - b.start);
    return Object.freeze({
      length, totalSeconds, estimated, truth, unplacedHighlights,
      tracks: Object.freeze({
        text: Object.freeze(chunks.map((c, i) => Object.freeze({ ...c, index: i }))),
        highlight: Object.freeze(highlights.map(h => Object.freeze(h))),
        audio: Object.freeze(audio.map(a => Object.freeze(a))),
        state: Object.freeze(state.map(s => Object.freeze(s))),
      }),
    });
  }

  // Latest event on a track starting at or before `pos`, or null when the
  // position is before the track's first event.
  function latestAt(events, pos) {
    let lo = 0, hi = events.length - 1, found = null;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      if (events[mid].start <= pos) { found = events[mid]; lo = mid + 1; } else hi = mid - 1;
    }
    return found;
  }

  // Aligned snapshot at a scrub position: every track answers latest-at the
  // same character position, so text, highlight, audio and state never
  // disagree about where the reader is.
  function snapshotAt(timeline, pos) {
    const at = clampPos(pos, timeline.length);
    return {
      position: at,
      fraction: timeline.length ? at / timeline.length : 0,
      text: latestAt(timeline.tracks.text, at),
      highlight: latestAt(timeline.tracks.highlight, at),
      audio: latestAt(timeline.tracks.audio, at),
      state: latestAt(timeline.tracks.state, at),
      truth: timeline.truth,
    };
  }

  // Blueprint presets: layout only, kept apart from passage data. Unknown or
  // malformed presets fall back to 'all'; track lists are de-duplicated and
  // restricted to real tracks. The returned view never mutates the timeline.
  function sanitizeBlueprint(raw) {
    const name = raw && typeof raw === 'object' ? String(raw.preset || '') : String(raw || '');
    if (PRESETS[name]) return { preset: name, tracks: [...PRESETS[name].tracks] };
    const tracks = [...new Set((Array.isArray(raw?.tracks) ? raw.tracks : []).filter(t => TRACKS.includes(t)))];
    return tracks.length ? { preset: 'custom', tracks } : { preset: 'all', tracks: [...TRACKS] };
  }
  function applyBlueprint(timeline, blueprint) {
    const view = sanitizeBlueprint(blueprint);
    return { preset: view.preset, tracks: view.tracks.map(name => ({ name, events: timeline.tracks[name] })) };
  }

  // Exact displayed chunks only; unlike saved-marker estimates, a seek
  // cannot guess missing characters or skip into another audio chunk.
  function existingAudioTime(active, offset, player) {
    let from=0, range;
    for(let i=0;i<=active.chunk;i++){
      const chunk=active.chunks[i],at=active.text.indexOf(chunk,from);
      if(!chunk||at<from||active.text.slice(from,at).trim())return null;
      if(i===active.chunk)range={start:at+active.character,end:at+chunk.length};
      from=at+chunk.length;
    }
    if(!range||active.character<0||offset<range.start||offset>=range.end||!Number.isFinite(player.duration)||player.duration<=0)return null;
    const at=(offset-range.start)/(range.end-range.start)*player.duration;
    // Duration alone does not prove that a prepared stream is seekable.
    for(let i=0;i<(player.seekable?.length||0);i++)if(at>=player.seekable.start(i)&&at<player.seekable.end(i))return at;
    return null;
  }

  return Object.freeze({ TRACKS, PRESETS, textChunks, audioTruth, build, latestAt, snapshotAt, sanitizeBlueprint, applyBlueprint, existingAudioTime });
})();
