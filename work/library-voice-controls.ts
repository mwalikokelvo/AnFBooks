/**
 * Voice style helpers for AnF Books library.
 * Three positive capabilities:
 * 1. Reading speed voice control hint / adjustment note.
 * 2. Series progress summary ("how far in the Dune series?").
 * 3. Voice bookmark creation helper.
 *
 * Fits a private book library. No proprietary code copied.
 */

export type BookLike = {
  id: string;
  title: string;
  author?: string;
  series?: string;
  progress?: number; // 0-100
  pages?: number;
  status?: string;
};

/** Hint for voice-controlled reading speed. */
export function readingSpeedHint(currentSpeed = 1.0): string {
  const speed = Math.max(0.5, Math.min(2.0, currentSpeed));
  return `Reading speed is currently ${speed.toFixed(1)}x. Say "faster" or "slower" to adjust, or open the reader appearance controls.`;
}

/** Summarize progress across a series. */
export function seriesProgress(books: BookLike[], seriesName: string): string {
  const name = seriesName.trim().toLowerCase();
  if (!name) return 'Which series would you like progress for?';
  const inSeries = books.filter((b) => (b.series || '').toLowerCase().includes(name) || (b.title || '').toLowerCase().includes(name));
  if (!inSeries.length) return `I could not find any books in the "${seriesName}" series in your library.`;
  const finished = inSeries.filter((b) => (b.progress || 0) >= 99 || b.status === 'finished').length;
  const total = inSeries.length;
  const avg = Math.round(inSeries.reduce((s, b) => s + (b.progress || 0), 0) / total);
  return `In the ${seriesName} series you have ${total} ${total === 1 ? 'book' : 'books'}: ${finished} finished, average progress ${avg} percent.`;
}

/** Create a spoken confirmation for a voice bookmark. */
export function bookmarkPage(bookTitle: string, page: number, note = 'important'): string {
  const title = bookTitle.trim() || 'the current book';
  const p = Math.max(1, Math.round(page));
  return `Bookmarked page ${p} in ${title} as "${note}". You can find it in the highlights later.`;
}
