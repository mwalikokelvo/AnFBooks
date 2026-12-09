'use strict';
// Free read-aloud pipeline, round 1: clean the text before synthesis.
//
// A narrator must never read page numbers, running headers, web addresses,
// bracketed citations or image placeholders aloud — that is where read-aloud
// accuracy is won or lost. cleanText() strips those and reports exactly what
// it stripped, so the reader can show it ("Skipped 2 page numbers, 1 web
// address") instead of silently changing the text. The page text, highlights
// and saved places always keep the original text; only the audio changes.
//
// Rules are deliberately narrow so ordinary prose is never mangled:
// a line is dropped only when it matches a known non-prose shape. Cleaning is
// idempotent: cleaning cleaned text changes nothing.
const ThingsReadAloudCleaner = (() => {
  // A line that is only a page number: "12", "Page 12", "12 / 34", "— 12 —".
  // The "of" form only counts with the word Page ("Page 3 of 5"): a bare
  // "3 of 5" is a score or a count, not a page number. A bare four-digit
  // year (1900–2099) is a date line, not a page number — "Page 2024" still
  // counts, because the word Page makes it one.
  const PAGE_NUMBER = /^(?:page\s+)?\d{1,4}(?:\s*\/\s*\d{1,4})?$/i;
  const PAGE_OF_TOTAL = /^page\s+\d{1,4}\s+of\s+\d{1,4}$/i;
  const BARE_YEAR = /^(?:19|20)\d{2}$/;
  const DASHED_NUMBER = /^[—–-]\s*\d{1,4}\s*[—–-]$/;
  // A bare web address, whole line or inline.
  const URL_TOKEN = /(?:https?:\/\/|www\.)[^\s<>"']+/gi;
  // Bracketed numeric citations: [1], [12], [1, 2], [1-3].
  const CITATION = /\[\s*\d+(?:\s*[,–-]\s*\d+)*\s*\]/g;
  // Image / illustration placeholders left by text extraction.
  const IMAGE_PLACEHOLDER = /^\[(?:image|illustration|figure|photo|diagram)(?:\s+\d+)?\]$/i;
  // A running header/footer repeats on every page: short, in capitals or
  // title case, and identical at least three times. A refrain in sentence
  // case is not a header and is kept. A single title-case word is a scene
  // break, not a header ("Meanwhile" between paragraphs); the title-case
  // branch needs at least two words. A repeated chapter title ("Chapter
  // One" on every page of the chapter) is a running header by shape — a
  // chapter heading itself appears once — so it is still stripped.
  const HEADER_LIKE = line => line.length <= 60 && (/^[A-Z0-9][A-Z0-9\s'’.,:&-]{2,}$/.test(line) || (/^[A-Z][a-z]+(?:\s+[A-Z][a-z]+){1,5}$/.test(line) && !/[.!?]$/.test(line)));

  function cleanText(input) {
    const original = String(input ?? '');
    const stripped = [];
    const note = (type, text) => {
      const found = stripped.find(item => item.type === type && item.text === text);
      if (found) found.count++;
      else stripped.push({type, text, count: 1});
    };
    // Work line by line so a dropped line never eats its neighbours.
    const lines = original.replace(/\r\n?/g, '\n').split('\n');
    // Count identical lines first: a running header is only visible in repetition.
    const counts = new Map();
    for (const line of lines) { const key = line.trim(); if (key) counts.set(key, (counts.get(key) || 0) + 1); }
    const kept = [];
    let dropped = 0;
    for (const raw of lines) {
      const line = raw.trim();
      if (!line) continue;
      if ((PAGE_NUMBER.test(line) && !BARE_YEAR.test(line)) || PAGE_OF_TOTAL.test(line) || DASHED_NUMBER.test(line)) { note('page-number', line); dropped++; continue; }
      if (IMAGE_PLACEHOLDER.test(line)) { note('image', line); dropped++; continue; }
      if (counts.get(line) >= 3 && HEADER_LIKE(line)) { note('running-header', line); dropped++; continue; }
      // Inline tokens are removed from the line; the rest of the sentence stays.
      let cleaned = line;
      const urls = cleaned.match(URL_TOKEN);
      if (urls) { for (const url of urls) note('web-address', url); cleaned = cleaned.replace(URL_TOKEN, '').replace(/\s{2,}/g, ' ').trim(); }
      const citations = cleaned.match(CITATION);
      if (citations) { for (const cite of citations) note('citation', cite); cleaned = cleaned.replace(CITATION, '').replace(/\s{2,}/g, ' ').trim(); }
      if (!cleaned) { dropped++; continue; }
      kept.push(cleaned);
    }
    const text = kept.join('\n');
    return {text, stripped, dropped, kept: kept.length};
  }

  // One plain line for the reader to show, e.g. "Skipped 2 page numbers, 1 web address".
  function summarizeStripped(stripped) {
    if (!stripped || !stripped.length) return '';
    const labels = {'page-number': ['page number', 'page numbers'], 'running-header': ['running header', 'running headers'], 'web-address': ['web address', 'web addresses'], citation: ['citation', 'citations'], image: ['image note', 'image notes']};
    const totals = new Map();
    for (const item of stripped) totals.set(item.type, (totals.get(item.type) || 0) + item.count);
    const parts = [...totals.entries()].map(([type, total]) => {
      const [one, many] = labels[type] || [type, type + 's'];
      return `${total} ${total === 1 ? one : many}`;
    });
    return 'Skipped ' + parts.join(', ') + ' while reading aloud.';
  }

  return Object.freeze({cleanText, summarizeStripped});
})();
if (typeof module !== 'undefined') module.exports = ThingsReadAloudCleaner;
