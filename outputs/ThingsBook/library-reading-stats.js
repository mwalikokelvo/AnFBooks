/**
 * Reading stats and "what was I reading" helpers.
 * Fits book library style: progress, time left estimate, last opened.
 */
export function whatWasIReading(books) {
  const recent = books
    .filter(b => b.progress > 0 && b.progress < 100 && b.lastOpened)
    .sort((a, b) => (b.lastOpened || 0) - (a.lastOpened || 0))[0];
  if (!recent) return null;
  return {
    title: recent.title,
    author: recent.author,
    progress: Math.round(recent.progress),
    pagesLeft: recent.pages ? Math.round(recent.pages * (1 - recent.progress / 100)) : null,
  };
}

export function formatWhatWasIReading(info) {
  if (!info) return 'You have no unfinished books open recently.';
  const left = info.pagesLeft != null ? `, about ${info.pagesLeft} pages left` : '';
  return `You were reading ${info.title} by ${info.author || 'unknown'}, ${info.progress}% done${left}.`;
}

export function libraryStats(books) {
  const total = books.length;
  const finished = books.filter(b => b.progress >= 100 || b.finished).length;
  const inProgress = books.filter(b => b.progress > 0 && b.progress < 100).length;
  const avgProgress = total ? Math.round(books.reduce((s, b) => s + (b.progress || 0), 0) / total) : 0;
  return { total, finished, inProgress, avgProgress };
}

export function formatLibraryStats(s) {
  return `Library: ${s.total} books, ${s.finished} finished, ${s.inProgress} in progress, average progress ${s.avgProgress}%.`;
}
