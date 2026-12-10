'use strict';
// Free read-aloud pipeline, round 2: word highlighting.
//
// Piper gives no word timestamps, so the word being spoken is estimated from
// playback time: a word's share of the chunk's audio is proportional to its
// length (letters plus the space after it), so a long word holds the
// highlight longer than "a". The current sentence is exact — it is the chunk
// playing — and the word inside it is an estimate. That is fine for a
// highlight: it only ever moves a translucent box, never the text, the
// reading position, or the audio.
//
// Loaded by outputs/ThingsBook/index.html; required by work/tests/readaloud-highlight.cjs.
const ThingsReadAloudHighlight = (() => {
  // The words of a chunk, with their start/end offsets in the chunk's text.
  function wordsOf(text) {
    const words = [];
    for (const m of String(text ?? '').matchAll(/\S+/g)) words.push({text: m[0], start: m.index, end: m.index + m[0].length});
    return words;
  }
  // Which word is being spoken at timeMs into a chunk lasting durationMs.
  // -1 when there are no words; 0 when the duration is unknown (the voice
  // has not reported one yet), so the highlight starts on the first word.
  function wordAtTime(words, durationMs, timeMs) {
    if (!Array.isArray(words) || !words.length) return -1;
    const duration = Number(durationMs);
    if (!Number.isFinite(duration) || duration <= 0) return 0;
    const time = Math.max(0, Math.min(Number(timeMs) || 0, duration));
    const weights = words.map(w => (w.end - w.start) + 1);
    const total = weights.reduce((n, w) => n + w, 0);
    let elapsed = 0;
    for (let i = 0; i < words.length; i++) {
      elapsed += (weights[i] / total) * duration;
      if (time < elapsed || i === words.length - 1) return i;
    }
    return words.length - 1;
  }
  return Object.freeze({wordsOf, wordAtTime});
})();
if (typeof module !== 'undefined') module.exports = ThingsReadAloudHighlight;
