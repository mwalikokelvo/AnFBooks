'use strict';
// Free read-aloud pipeline, round 3: smart imports.
//
// ElevenReader's Ultra "smart imports" strip headers, footers and page
// numbers when a book is imported; here it is free, and it runs on the
// plain-text import path, where the app itself turns raw text into passages
// (TXT books when they open, Markdown when it is converted to EPUB). It is
// the same cleaner the narration pipeline uses
// (vendor/readaloud-cleaner.js), so a line the import drops is a line the
// voice would never have read anyway.
//
// The original file is never rewritten: EPUBs, PDFs and converted books keep
// their stored bytes exactly, and the narration-time cleaner still strips
// the same shapes when those books are read aloud. What this module adds is
// the stored text itself being clean, so the reader never shows a page
// number as a passage — and a record of what was skipped, so the import can
// say so instead of silently changing the text.
const ThingsReadAloudSmartImport = (() => {
  function cleanerOf(cleaner) {
    const found = cleaner || (typeof ThingsReadAloudCleaner !== 'undefined' ? ThingsReadAloudCleaner : null);
    if (!found || typeof found.cleanText !== 'function') throw new Error('Smart import needs the read-aloud cleaner.');
    return found;
  }

  // One plain line for the import to show, e.g. "Smart import skipped 2 page
  // numbers, 1 running header." Empty when nothing was stripped.
  function summarizeSmartImport(stripped) {
    if (!stripped || !stripped.length) return '';
    const labels = {'page-number': ['page number', 'page numbers'], 'running-header': ['running header', 'running headers'], 'web-address': ['web address', 'web addresses'], citation: ['citation', 'citations'], image: ['image note', 'image notes']};
    const totals = new Map();
    for (const item of stripped) totals.set(item.type, (totals.get(item.type) || 0) + item.count);
    const parts = [...totals.entries()].map(([type, total]) => {
      const [one, many] = labels[type] || [type, type + 's'];
      return `${total} ${total === 1 ? one : many}`;
    });
    return 'Smart import skipped ' + parts.join(', ') + '.';
  }

  // Clean extracted text for import: {text, stripped, dropped, kept,
  // summary}. The caller decides what to do with the cleaned text; an empty
  // result means the file had no readable prose, and the caller should keep
  // the original rather than store nothing.
  function smartImport(text, cleaner) {
    const found = cleanerOf(cleaner);
    const result = found.cleanText(text);
    return {text: result.text, stripped: result.stripped, dropped: result.dropped, kept: result.kept, summary: summarizeSmartImport(result.stripped)};
  }

  return Object.freeze({smartImport, summarizeSmartImport});
})();
if (typeof module !== 'undefined') module.exports = ThingsReadAloudSmartImport;
