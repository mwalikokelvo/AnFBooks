'use strict';
/* Cut by words — AnF Books.
   Paste a transcript, keep word ranges (for example 212-240), and the
   captions are re-timed onto a timeline derived fresh from the kept
   words on every build. Positions are never stored: the transcript and
   the ranges are the only inputs, so nothing can drift out of sync.
   Original code; pattern studied, nothing copied.
   Exports SRT captions and a JSON receipt with kept/dropped counts. */
const CutByWords = (() => {
  const ESTIMATED_WORD_SECONDS = 0.4;
  const MAX_CUE_WORDS = 7;
  const MAX_CUE_CHARS = 42;
  const round3 = n => Math.round(n * 1000) / 1000;
  const isTime = token => /^\d+(\.\d+)?$/.test(token);

  /* Transcript formats, freely mixed line by line:
       plain words, space separated or one per line
       word start end        e.g.  hello 0.00 0.40
       start word            e.g.  0.00 hello
       start end word        e.g.  0.00 0.40 hello
     Times are seconds. Words without times get an estimated duration
     and the receipt says so. */
  function parseTranscript(text) {
    const words = [];
    const lines = String(text || '').split(/\r?\n/);
    lines.forEach((line, lineIndex) => {
      const tokens = line.trim().split(/\s+/).filter(Boolean);
      if (!tokens.length) return;
      const times = tokens.filter(isTime);
      if (!times.length) {
        for (const token of tokens) words.push({ word: token, start: null, end: null });
        return;
      }
      const spoken = tokens.filter(token => !isTime(token));
      if (spoken.length !== 1 || times.length > 2) {
        throw new Error(`Line ${lineIndex + 1}: use one word with its times, like "hello 0.00 0.40", or plain words with no times.`);
      }
      const start = Number(times[0]);
      const end = times.length === 2 ? Number(times[1]) : null;
      if (end !== null && end <= start) {
        throw new Error(`Line ${lineIndex + 1}: the end time must be after the start time.`);
      }
      words.push({ word: spoken[0], start, end });
    });
    if (!words.length) throw new Error('Paste some transcript words first.');
    return words.map((entry, index) => ({ n: index + 1, ...entry }));
  }

  /* Fill missing times without mutating the parsed words: a word with
     only a start ends where the next timed word begins (or after an
     estimated beat); a word with no time follows the previous word. */
  function withDurations(words) {
    let estimated = false;
    let cursor = 0;
    return words.map((entry, index) => {
      let { start, end } = entry;
      if (start === null) { start = cursor; estimated = true; }
      if (end === null) {
        const next = words.slice(index + 1).find(other => other.start !== null);
        end = next && next.start > start ? next.start : start + ESTIMATED_WORD_SECONDS;
        if (!next || next.start <= start) estimated = true;
      }
      cursor = Math.max(cursor, end);
      return { n: entry.n, word: entry.word, start: round3(start), end: round3(end), duration: round3(end - start) };
    }).map(entry => ({ ...entry, estimated }));
  }

  /* "212-240, 260 300-310" — commas, spaces or new lines separate
     ranges; a single number keeps one word. Overlapping or touching
     ranges merge, and the receipt reports that they did. */
  function parseRanges(text, total) {
    const parts = String(text || '').split(/[\s,;]+/).filter(Boolean);
    if (!parts.length) throw new Error('Type the word ranges to keep, like 212-240.');
    const ranges = parts.map(part => {
      const match = /^(\d+)(?:[-–—](\d+))?$/.exec(part);
      if (!match) throw new Error(`"${part}" is not a word range. Use numbers like 212-240 or a single word number.`);
      const start = Number(match[1]);
      const end = match[2] === undefined ? start : Number(match[2]);
      if (start < 1 || end > total) throw new Error(`Range ${part} is outside the transcript (words 1-${total}).`);
      if (end < start) throw new Error(`Range ${part} ends before it starts.`);
      return { start, end };
    }).sort((a, b) => a.start - b.start || a.end - b.end);
    const merged = [];
    let overlapsMerged = 0;
    for (const range of ranges) {
      const last = merged[merged.length - 1];
      if (last && range.start <= last.end + 1) {
        if (range.start <= last.end) overlapsMerged += 1;
        last.end = Math.max(last.end, range.end);
      } else merged.push({ ...range });
    }
    return { ranges: merged, overlapsMerged };
  }

  /* The derived timeline: kept words play back to back from zero, each
     keeping its own duration; dropped words and the gaps between
     ranges take no time. Recomputed from the inputs on every call. */
  function buildCut(words, ranges) {
    const timed = withDurations(words);
    const kept = [];
    let cursor = 0;
    for (const range of ranges) {
      for (let n = range.start; n <= range.end; n += 1) {
        const source = timed[n - 1];
        kept.push({
          n: source.n, word: source.word,
          originalStart: source.start, originalEnd: source.end,
          newStart: round3(cursor), newEnd: round3(cursor + source.duration),
          rangeStart: range.start,
        });
        cursor += source.duration;
      }
    }
    const cues = [];
    for (const entry of kept) {
      const cue = cues[cues.length - 1];
      const text = cue ? `${cue.text} ${entry.word}` : entry.word;
      const breaks = !cue || entry.rangeStart !== cue.rangeStart
        || cue.words >= MAX_CUE_WORDS || text.length > MAX_CUE_CHARS
        || /[.!?…]["'”’)]*$/.test(cue.text);
      if (breaks) cues.push({ start: entry.newStart, end: entry.newEnd, text: entry.word, words: 1, rangeStart: entry.rangeStart });
      else { cue.end = entry.newEnd; cue.text = text; cue.words += 1; }
    }
    return {
      kept,
      cues: cues.map(({ start, end, text }) => ({ start, end, text })),
      durationSeconds: round3(cursor),
      estimatedTimes: timed.some(entry => entry.estimated),
    };
  }

  function srtTime(seconds) {
    const ms = Math.round(seconds * 1000);
    const pad = (value, width) => String(value).padStart(width, '0');
    return `${pad(Math.floor(ms / 3600000), 2)}:${pad(Math.floor(ms / 60000) % 60, 2)}:${pad(Math.floor(ms / 1000) % 60, 2)},${pad(ms % 1000, 3)}`;
  }

  const toSrt = cues => cues.map((cue, index) =>
    `${index + 1}\n${srtTime(cue.start)} --> ${srtTime(cue.end)}\n${cue.text}`).join('\n\n') + '\n';

  function cut(transcriptText, rangesText) {
    const words = parseTranscript(transcriptText);
    const { ranges, overlapsMerged } = parseRanges(rangesText, words.length);
    const built = buildCut(words, ranges);
    const receipt = {
      tool: 'AnF Books — Cut by words',
      totalWords: words.length,
      keptWords: built.kept.length,
      droppedWords: words.length - built.kept.length,
      keepRanges: ranges.map(range => `${range.start}-${range.end}`),
      overlapsMerged,
      derivedDurationSeconds: built.durationSeconds,
      estimatedTimes: built.estimatedTimes,
      captionCues: built.cues.length,
      words: built.kept,
    };
    return { words, ranges, overlapsMerged, ...built, srt: toSrt(built.cues), receipt };
  }

  // Via the app save path: Android picker awaited to a real save (a blob
  // anchor saves nothing there); browser keeps its anchor download.
  async function download(filename, text, type, status) {
    try {
      await window.ThingsDownloadBlob(new Blob([text], { type }), filename);
      status.textContent = window.ThingsBookAndroid
        ? `Saved ${filename} to your chosen location.` : `Download started: ${filename}.`;
    } catch (error) { status.textContent = 'Not saved: ' + (error.message || error); }
  }

  function wire() {
    const root = document.getElementById('cut-by-words');
    if (!root || root.dataset.wired) return;
    root.dataset.wired = '1';
    const transcript = document.getElementById('cut-words-transcript');
    const ranges = document.getElementById('cut-words-ranges');
    const status = document.getElementById('cut-words-status');
    const preview = document.getElementById('cut-words-preview');
    let last = null;
    const build = () => {
      try {
        last = cut(transcript.value, ranges.value);
        status.textContent = `Kept ${last.receipt.keptWords} of ${last.receipt.totalWords} words `
          + `(${last.receipt.droppedWords} dropped), ${last.receipt.captionCues} captions, `
          + `${last.durationSeconds}s on the new timeline`
          + `${last.overlapsMerged ? `; ${last.overlapsMerged} overlapping range(s) merged` : ''}`
          + `${last.estimatedTimes ? '; some word times were estimated' : ''}.`;
        preview.textContent = last.srt;
        return last;
      } catch (error) {
        last = null;
        status.textContent = error.message;
        preview.textContent = '';
        return null;
      }
    };
    document.getElementById('cut-words-build').addEventListener('click', build);
    document.getElementById('cut-words-srt').addEventListener('click', () => {
      const result = build();
      if (result) download('cut-by-words.srt', result.srt, 'text/plain', status);
    });
    document.getElementById('cut-words-receipt').addEventListener('click', () => {
      const result = build();
      if (result) download('cut-by-words-receipt.json', JSON.stringify(result.receipt, null, 2) + '\n', 'application/json', status);
    });
  }

  if (typeof document !== 'undefined') {
    wire();
    if (!document.getElementById('cut-by-words') && document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', wire);
    }
  }

  return Object.freeze({ parseTranscript, parseRanges, buildCut, toSrt, srtTime, cut });
})();
if (typeof window !== 'undefined') window.CutByWords = CutByWords;
if (typeof module !== 'undefined') module.exports = CutByWords;
