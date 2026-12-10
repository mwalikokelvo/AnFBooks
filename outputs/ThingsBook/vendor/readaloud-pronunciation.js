'use strict';
// Free read-aloud pipeline, round 3: pronunciation dictionary.
//
// A user-editable word → spoken-form map, so names and unusual words are
// said the way the user wants ("Hermione" → "Her-my-oh-nee",
// "Ngugi" → "Ngoo-gee"). The dictionary itself lives in the app profile
// (the vault settings record, through the ThingsPronunciation bridge in
// app.js); this module only shapes text.
//
// applyPronunciation() replaces whole words, case-insensitively, in one
// pass — a replacement is never re-matched, so a rule can never loop — and
// returns the spoken text plus a map from every spoken character back to
// the character it came from in the input. That map is what keeps the word
// highlight and the reading position pointing at the displayed words when
// a replacement is longer or shorter than the word it replaces.
// toSpokenOffset() inverts the map for the one place that goes the other
// way (a resume offset in displayed text).
const ThingsReadAloudPronunciation = (() => {
  const MAX_ENTRIES = 200;
  const MAX_WORD_LENGTH = 60;
  const MAX_SAY_LENGTH = 200;
  // A word is letters (any alphabet), digits, apostrophes and hyphens,
  // starting with a letter ("O'Brien", "well-known", "Ngugi"). A bare "St"
  // matches "St." in "St. Paul" because the period is not a word character.
  const WORD = /^\p{L}[\p{L}\p{N}'’\-]*$/u;

  function escapeRegExp(text) {
    return String(text).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }

  // "word = say it like this", one per line. Blank lines and lines starting
  // with # are ignored; a line without = is ignored and counted, so the
  // editor can say how many lines did not parse instead of guessing.
  function parseText(input) {
    const entries = [];
    let ignored = 0;
    for (const raw of String(input ?? '').split(/\r\n?|\n/)) {
      const line = raw.trim();
      if (!line || line.startsWith('#')) continue;
      const at = line.indexOf('=');
      if (at < 0) { ignored++; continue; }
      const word = line.slice(0, at).trim();
      const say = line.slice(at + 1).trim();
      if (!word || !say) { ignored++; continue; }
      entries.push({word, say});
    }
    return {entries, ignored};
  }

  // Keep only usable entries: a single word, a non-empty spoken form with
  // no line breaks, first 200, last entry wins when a word repeats.
  function normalizeEntries(entries) {
    const byWord = new Map();
    for (const entry of Array.isArray(entries) ? entries : []) {
      const word = typeof entry?.word === 'string' ? entry.word.trim() : '';
      const say = typeof entry?.say === 'string' ? entry.say.trim() : '';
      if (!WORD.test(word) || word.length > MAX_WORD_LENGTH) continue;
      if (!say || say.length > MAX_SAY_LENGTH || /[\r\n]/.test(say)) continue;
      byWord.set(word.toLowerCase(), {word, say});
      if (byWord.size >= MAX_ENTRIES) break;
    }
    return [...byWord.values()];
  }

  function matcher(entries) {
    const clean = normalizeEntries(entries);
    if (!clean.length) return null;
    const byLower = new Map(clean.map(e => [e.word.toLowerCase(), e.say]));
    // Longest first, so "well-known" wins over "well" at the same spot.
    const pattern = clean.map(e => escapeRegExp(e.word)).sort((a, b) => b.length - a.length).join('|');
    const found = new RegExp(`(?<!${'[\\p{L}\\p{N}_]'})(${pattern})(?!${'[\\p{L}\\p{N}_]'})`, 'giu');
    return {found, byLower};
  }

  // The spoken text plus the map: map[i] is the input offset of spoken
  // character i, and map[spoken.length] is the input length. Every
  // character of a replacement maps to the start of the word it replaces,
  // so a replaced word still highlights at the displayed word.
  function applyPronunciation(input, entries) {
    const text = String(input ?? '');
    const match = matcher(entries);
    if (!match) return {text, map: Array.from({length: text.length + 1}, (_, i) => i)};
    let out = '';
    const map = [];
    let cursor = 0;
    for (const hit of text.matchAll(match.found)) {
      const start = hit.index;
      const end = start + hit[0].length;
      for (let i = cursor; i < start; i++) { out += text[i]; map.push(i); }
      const say = match.byLower.get(hit[0].toLowerCase()) || hit[0];
      for (let i = 0; i < say.length; i++) { out += say[i]; map.push(start); }
      cursor = end;
    }
    for (let i = cursor; i < text.length; i++) { out += text[i]; map.push(i); }
    map.push(text.length);
    return {text: out, map};
  }

  // The spoken offset of a displayed offset: the first spoken character
  // that came from at or before it. A displayed offset inside a replaced
  // word lands at the start of its replacement, and an offset after the
  // word lands exactly. (The map is non-decreasing, so the greatest mapped
  // value at or before the offset is the word the offset belongs to, and
  // its first spoken character is the answer.)
  function toSpokenOffset(map, displayedOffset) {
    if (!Array.isArray(map) || !map.length) return 0;
    const at = Math.max(0, Math.min(Number(displayedOffset) || 0, map[map.length - 1]));
    let value = map[0];
    for (let i = 0; i < map.length; i++) { if (map[i] > at) break; value = map[i]; }
    for (let i = 0; i < map.length; i++) { if (map[i] === value) return i; }
    return map.length - 1;
  }

  // The displayed offset of a spoken offset, clamped to the text.
  function spokenToDisplayed(map, spokenOffset) {
    if (!Array.isArray(map) || !map.length) return 0;
    const at = Math.max(0, Math.min(Number(spokenOffset) || 0, map.length - 1));
    return map[at];
  }

  return Object.freeze({parseText, normalizeEntries, applyPronunciation, toSpokenOffset, spokenToDisplayed, MAX_ENTRIES});
})();
if (typeof module !== 'undefined') module.exports = ThingsReadAloudPronunciation;
