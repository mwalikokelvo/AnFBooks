/**
 * Library voice helpers for AnF Books.
 * Used by voice/script commands. Local only.
 */
export function readingStatsThisMonth(books) {
  const now = new Date();
  const month = now.getMonth();
  const year = now.getFullYear();
  const finished = books.filter(b => b.status === 'finished' && b.finishedAt && new Date(b.finishedAt).getMonth() === month && new Date(b.finishedAt).getFullYear() === year);
  return `You finished ${finished.length} book${finished.length === 1 ? '' : 's'} this month.`;
}

export function recommendNext(books) {
  const unfinished = books.filter(b => b.status === 'reading' || (b.progress && b.progress < 100 && b.status !== 'finished'));
  if (unfinished.length === 0) return 'You have no unfinished books. Time to start a new one.';
  const next = unfinished.sort((a, b) => (b.progress || 0) - (a.progress || 0))[0];
  return `You were reading ${next.title} by ${next.author || 'unknown'}, about ${Math.round(next.progress || 0)} percent done. Continue that?`;
}

export function isReadingStatsRequest(lower) {
  return /\b(how many|reading stats|books (this|this) month|finished this month)\b/.test(lower);
}

export function isRecommendRequest(lower) {
  return /\b(what should i read|recommend|what next|continue reading)\b/.test(lower);
}
