/**
 * Library Voice Helpers for AnF Books / ThingsBook
 * Style features: voice search of the library, reading stats, "what to read next".
 * Inspired by Alexa reading skills, Siri book queries, and open library practices.
 * Implemented from scratch; no proprietary code copied.
 */
export function searchLibraryByVoice(query, books) {
  if (!query || !books) return [];
  const q = query.toLowerCase();
  return books.filter(b =>
    (b.title && b.title.toLowerCase().includes(q)) ||
    (b.author && b.author.toLowerCase().includes(q)) ||
    (b.genre && b.genre.toLowerCase().includes(q))
  ).slice(0, 5);
}

export function formatSearchReply(results) {
  if (!results.length) return 'I could not find any books matching that in your library.';
  return 'Found: ' + results.map(b => `${b.title} by ${b.author || 'unknown'}`).join(', ') + '.';
}

export function readingStats(books) {
  const total = books.length;
  const finished = books.filter(b => (b.progress || 0) >= 100).length;
  const inProgress = books.filter(b => (b.progress || 0) > 0 && (b.progress || 0) < 100).length;
  const pagesRead = books.reduce((sum, b) => sum + Math.round((b.pages || 0) * (b.progress || 0) / 100), 0);
  return { total, finished, inProgress, pagesRead };
}

export function formatStatsReply(stats) {
  return `You have ${stats.total} books. ${stats.finished} finished, ${stats.inProgress} in progress. Approximately ${stats.pagesRead} pages read.`;
}

export function recommendNext(books) {
  const unfinished = books.filter(b => (b.progress || 0) < 100 && (b.progress || 0) > 0);
  if (unfinished.length) {
    const next = unfinished.sort((a, b) => (b.progress || 0) - (a.progress || 0))[0];
    return `Continue with ${next.title}, you are ${next.progress}% through.`;
  }
  const unread = books.filter(b => !(b.progress || 0));
  if (unread.length) return `Try starting ${unread[0].title} by ${unread[0].author || 'unknown'}.`;
  return 'All books finished. Time for a new one!';
}
