/**
 * "What was I reading?" — resume last open book or show recent activity.
 * Style feature for book library.
 */

export function getLastReading(books = [], sessions = []) {
  // Prefer session with highest progress or most recent timestamp
  const recent = sessions.sort((a, b) => (b.at || 0) - (a.at || 0))[0];
  if (recent && recent.bookId) {
    const book = books.find(b => b.id === recent.bookId);
    if (book) return { book, progress: recent.progress || 0, at: recent.at };
  }
  // Fallback: most recently opened
  const opened = books.filter(b => b.lastOpened).sort((a, b) => b.lastOpened - a.lastOpened)[0];
  return opened ? { book: opened, progress: opened.progress || 0 } : null;
}

export function formatWhatWasIReading(info) {
  if (!info) return 'You have not started any books yet.';
  const pct = Math.round((info.progress || 0) * 100);
  return `You were reading "${info.book.title}" by ${info.book.author || 'unknown author'}, at about ${pct} percent.`;
}
