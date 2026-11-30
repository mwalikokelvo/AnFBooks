/**
 * ThingsBook / AnF Books style library features for voice and scripts.
 * These are pure helpers that operate on a local books array (no network).
 * Integrate by calling them from the existing voice command dispatcher.
 */
export interface Book {
  id: string;
  title: string;
  author?: string;
  status?: 'unread' | 'reading' | 'finished';
  progress?: number; // 0-100
  lastOpened?: number; // timestamp
  notes?: string;
  highlights?: string[];
  tags?: string[];
  addedAt?: number;
}

/** 1. What was I reading — richer spoken version. */
export function whatWasIReading(books: Book[]): string {
  const reading = books
    .filter((b) => b.status === 'reading' && (b.progress ?? 0) < 100)
    .sort((a, b) => (b.lastOpened ?? 0) - (a.lastOpened ?? 0));
  if (!reading.length) return 'You have no books currently in progress.';
  const top = reading[0];
  const pct = Math.round(top.progress ?? 0);
  return `You were last reading "${top.title}" by ${top.author || 'unknown author'}, at ${pct} percent.`;
}

/** 2. Voice library search — finds books by title, author, tag or note fragment. */
export function voiceSearchLibrary(books: Book[], query: string): Book[] {
  const q = query.toLowerCase().trim();
  if (!q) return [];
  return books.filter((b) =>
    [b.title, b.author, b.notes, ...(b.tags || [])]
      .filter(Boolean)
      .some((field) => field!.toLowerCase().includes(q))
  );
}

export function formatSearchResults(results: Book[]): string {
  if (!results.length) return 'No books matched that search.';
  const top = results.slice(0, 3);
  return `I found ${results.length} book${results.length > 1 ? 's' : ''}. Top matches: ${top
    .map((b) => `"${b.title}"`)
    .join(', ')}.`;
}

/** 3. Reading streak / recent activity stats. */
export function readingStreak(books: Book[]): { days: number; message: string } {
  const opened = books
    .map((b) => b.lastOpened)
    .filter((t): t is number => typeof t === 'number')
    .sort((a, b) => b - a);
  if (!opened.length) return { days: 0, message: 'No reading activity recorded yet.' };

  const oneDay = 24 * 60 * 60 * 1000;
  let streak = 1;
  let prev = new Date(opened[0]);
  prev.setHours(0, 0, 0, 0);
  for (let i = 1; i < opened.length; i++) {
    const d = new Date(opened[i]);
    d.setHours(0, 0, 0, 0);
    const diff = (prev.getTime() - d.getTime()) / oneDay;
    if (diff === 1) {
      streak++;
      prev = d;
    } else if (diff > 1) break;
  }
  const message =
    streak === 1
      ? 'You read today. Keep it going!'
      : `You have a ${streak}-day reading streak. Well done.`;
  return { days: streak, message };
}

/** Bonus style: spoken progress + estimated time left. */
export function spokenProgress(book: Book): string {
  const pct = Math.round(book.progress ?? 0);
  let extra = '';
  if (pct > 0 && pct < 100) {
    extra = ` About ${Math.round((100 - pct) / 10)} hours left at a steady pace.`;
  }
  return `"${book.title}" is ${pct} percent complete.${extra}`;
}
