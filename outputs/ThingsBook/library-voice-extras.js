/**
 * Extra voice/library helpers for AnF Books (ThingsBook).
 * Pure functions over the books array. No network, no proprietary code.
 * Fits the existing assistant helpers (whatWasIReading, recommendBookFromLibrary, etc.).
 */

function isFinished(book) {
  return book && (book.status === 'finished' || book.progress?.percent === 100);
}

function isUnfinished(book) {
  return book && !isFinished(book) && book.status !== 'unread';
}

/**
 * Reading stats: finished in window, unfinished count, simple streak.
 * windowDays: look-back for finished books (default 7).
 */
export function readingStats(books, windowDays = 7) {
  const now = Date.now();
  const windowMs = Math.max(1, windowDays) * 24 * 60 * 60 * 1000;
  const finishedInWindow = (books || []).filter(
    (b) => isFinished(b) && b.lastRead && now - b.lastRead <= windowMs
  ).length;
  const unfinished = (books || []).filter(isUnfinished).length;
  // Simple streak: consecutive days with a lastRead (rough)
  const days = new Set(
    (books || [])
      .filter((b) => b.lastRead)
      .map((b) => new Date(b.lastRead).toISOString().slice(0, 10))
  );
  let streak = 0;
  for (let i = 0; i < 30; i++) {
    const d = new Date(Date.now() - i * 86400000).toISOString().slice(0, 10);
    if (days.has(d)) streak++;
    else if (i > 0) break;
  }
  return { finishedInWindow, unfinished, streak, total: (books || []).length };
}

export function formatReadingStatsSpeech(stats) {
  return `You finished ${stats.finishedInWindow} book${stats.finishedInWindow === 1 ? '' : 's'} recently, have ${stats.unfinished} unfinished, and a ${stats.streak}-day reading streak.`;
}

/**
 * Recommend a short unfinished or new book under maxPages (or estimated minutes).
 */
export function recommendShortBook(books, maxPages = 150) {
  const candidates = (books || [])
    .filter((b) => !isFinished(b))
    .map((b) => {
      const pages = b.pages || b.pageCount || 0;
      const minutes = pages ? Math.round(pages * 1.5) : 0;
      return { ...b, pages, minutes };
    })
    .filter((b) => !maxPages || b.pages === 0 || b.pages <= maxPages)
    .sort((a, b) => (a.pages || 9999) - (b.pages || 9999) || (b.rating || 0) - (a.rating || 0));
  return candidates[0] || null;
}

export function formatShortRecommendSpeech(book, maxPages) {
  if (!book) return `I could not find an unfinished book under ${maxPages} pages, sir.`;
  const pages = book.pages ? ` about ${book.pages} pages` : '';
  return `How about ${book.title} by ${book.author || 'unknown author'}${pages}?`;
}

/**
 * Voice bookmark helper: returns a note object ready to store at current progress.
 */
export function makeProgressBookmark(book, noteText = '') {
  if (!book) return null;
  const percent = book.progress?.percent || 0;
  const page = book.progress?.page || 0;
  const text = (noteText || `Bookmark at ${percent}%`).trim();
  return {
    bookId: book.id,
    title: book.title,
    percent,
    page,
    note: text,
    created: Date.now(),
  };
}

export function formatBookmarkSpeech(bm) {
  if (!bm) return 'I need an open book to bookmark, sir.';
  return `Bookmarked ${bm.title} at ${bm.percent} percent.`;
}
