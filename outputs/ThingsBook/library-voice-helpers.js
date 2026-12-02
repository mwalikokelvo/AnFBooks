/**
 * Library Voice Helpers for AnF Books (formerly ThingsBook).
 *
 * Three positive style features that fit a private book library:
 * 1. Resume last open book by voice / command ("what was I reading")
 * 2. Reading statistics summary (books finished, time spent, pages)
 * 3. Recent reading recall ("what did I read last night" / last 24h)
 *
 * Inspired by Apple Books, KOReader, Readwise and ElevenReader public behaviours,
 * reverse-engineered from observable interaction models (no proprietary code).
 * All data stays local; no network calls.
 */

export function findLastReadBook(books) {
  if (!Array.isArray(books) || !books.length) return null;
  return books
    .filter(b => b && (b.lastOpened || b.progress > 0))
    .sort((a, b) => (b.lastOpened || 0) - (a.lastOpened || 0))[0] || null;
}

export function formatResumeSpeech(book) {
  if (!book) return 'You have no open books. Import one to start reading.';
  const title = book.title || 'Untitled';
  const progress = Math.round((book.progress || 0) * 100);
  return `Resuming ${title}. You were at ${progress} percent.`;
}

export function computeReadingStats(books) {
  const list = Array.isArray(books) ? books : [];
  const finished = list.filter(b => (b.progress || 0) >= 0.99).length;
  const inProgress = list.filter(b => (b.progress || 0) > 0 && (b.progress || 0) < 0.99).length;
  const totalPages = list.reduce((sum, b) => sum + (b.pages || 0), 0);
  const avgProgress = list.length
    ? Math.round((list.reduce((sum, b) => sum + (b.progress || 0), 0) / list.length) * 100)
    : 0;
  return {
    totalBooks: list.length,
    finished,
    inProgress,
    totalPages,
    avgProgress,
  };
}

export function formatStatsSpeech(stats) {
  return `You have ${stats.totalBooks} books. ${stats.finished} finished, ${stats.inProgress} in progress. Average progress is ${stats.avgProgress} percent across ${stats.totalPages} pages.`;
}

export function booksReadInLastHours(books, hours = 24) {
  const cutoff = Date.now() - hours * 60 * 60 * 1000;
  return (Array.isArray(books) ? books : [])
    .filter(b => b && b.lastOpened && b.lastOpened >= cutoff)
    .sort((a, b) => b.lastOpened - a.lastOpened);
}

export function formatRecentSpeech(recent) {
  if (!recent.length) return 'You have not opened any books in the last day.';
  const titles = recent.slice(0, 3).map(b => b.title || 'a book').join(', ');
  return `In the last day you opened ${recent.length} book${recent.length === 1 ? '' : 's'}: ${titles}.`;
}
