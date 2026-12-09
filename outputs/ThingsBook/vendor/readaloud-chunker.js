'use strict';
// Free read-aloud pipeline, round 1: sentence chunking.
//
// Groups sentences into synthesis chunks. Sentence splitting itself stays in
// ReaderCore (reader.js: speechChunks/sentenceSplit) — this module never
// re-splits text. The reader (or a test) hands it sentences; it groups them
// into chunks of at most maxChars characters and at most maxSentences
// sentences, never splitting a sentence, and records each chunk's exact
// character offset in the passage so the reading position can point back at
// it. A single sentence longer than maxChars goes in a chunk of its own,
// exactly as ReaderCore does for over-long sentences.
//
// Sentences are [{text, offset}] with exact offsets from the passage, or
// plain strings (offsets are then counted by joining with a single space;
// the reader always passes exact offsets). The single-space fallback is
// approximate for a real passage — double spaces or newlines between
// sentences shift the counted offsets — so the wiring step must pass exact
// offsets (e.g. via indexOf from the passage), not plain strings.
//
// No network, no keys, no audio here: this module only shapes text.
const ThingsReadAloudChunker = (() => {
  const DEFAULT_MAX_CHARS = 600; // matches the reader's default speechLimit
  const DEFAULT_MAX_SENTENCES = 3;

  function cleanSentences(sentences) {
    const out = [];
    for (const item of Array.isArray(sentences) ? sentences : []) {
      const text = typeof item === 'string' ? item : (item && item.text);
      if (typeof text !== 'string' || !text.trim()) continue;
      const offset = item && Number.isInteger(item.offset) ? item.offset : null;
      out.push({text: text.trim(), offset});
    }
    // Exact offsets when the caller gave them; otherwise count single spaces.
    let cursor = 0;
    for (const sentence of out) {
      if (sentence.offset === null) sentence.offset = cursor;
      cursor = sentence.offset + sentence.text.length + 1;
    }
    return out;
  }

  // Group sentences into synthesis chunks. Returns chunks in order:
  // [{index, text, charOffset, charLength, sentences}].
  function groupSentences(sentences, options) {
    const maxChars = Math.max(1, (options && Number(options.maxChars)) || DEFAULT_MAX_CHARS);
    const maxSentences = Math.max(1, (options && Number(options.maxSentences)) || DEFAULT_MAX_SENTENCES);
    const clean = cleanSentences(sentences);
    const chunks = [];
    let current = null;
    const flush = () => { if (current) { chunks.push(current); current = null; } };
    for (const sentence of clean) {
      const joined = current ? current.text + ' ' + sentence.text : sentence.text;
      if (current && (joined.length > maxChars || current.sentences >= maxSentences)) flush();
      if (!current) current = {index: chunks.length, text: sentence.text, charOffset: sentence.offset, charLength: sentence.text.length, sentences: 1};
      else { current.text = joined; current.charLength = current.text.length; current.sentences++; }
    }
    flush();
    return chunks;
  }

  // Total characters across chunks (for progress and cache accounting).
  function totalChars(chunks) {
    return (Array.isArray(chunks) ? chunks : []).reduce((n, c) => n + (c.charLength || c.text.length || 0), 0);
  }

  return Object.freeze({groupSentences, totalChars, DEFAULT_MAX_CHARS, DEFAULT_MAX_SENTENCES});
})();
if (typeof module !== 'undefined') module.exports = ThingsReadAloudChunker;
