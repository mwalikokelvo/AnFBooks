'use strict';
/* Quote provenance from real source fields only. A quote with no source
 * is an orphan labelled unknown, never reattributed by guess.
 * Engine only until wired into the reader; device UNVERIFIED. */

function clean(value) {
  return typeof value === 'string' && value.trim() ? value.trim() : null;
}

function quoteProvenance(quote) {
  if (!quote || typeof quote !== 'object') {
    return { state: 'unknown', label: 'Source unknown', book: null, chapter: null, position: null };
  }
  const bookTitle = clean(quote.bookTitle);
  const bookId = clean(quote.bookId);
  const book = bookTitle || (bookId ? `Book id ${bookId} (title missing)` : null);
  const chapter = clean(quote.chapterTitle);
  const position = Number.isSafeInteger(quote.position) && quote.position >= 0 ? quote.position : null;
  if (!book) {
    return { state: 'orphan', label: 'Source unknown (orphan quote)', book: null, chapter, position };
  }
  const parts = [book];
  if (chapter) parts.push(chapter);
  if (position !== null) parts.push(`position ${position}`);
  return { state: 'sourced', label: parts.join(' · '), book, chapter, position };
}

module.exports = { quoteProvenance };
