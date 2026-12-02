/**
 * AnF Books / ThingsBook library voice helpers.
 * Style features that fit a book library: last reading, time left estimate, night-mode hint.
 * Complements existing read-aloud and library answers.
 */

export interface Book {
  id: string;
  title: string;
  author?: string;
  status?: string;
  pages?: number;
  progress?: { percent?: number; pages?: number };
  lastRead?: number;
}

// An unfinished book's progress as spoken: rounded, but never "100 percent"
// for a book not yet finished (mirrors unfinishedPercent in outputs/ThingsBook/app.js).
const unfinishedPercent = (b: Book): number => Math.min(99, Math.round(b.progress?.percent ?? 0));

// The book the Continue reading card offers: last opened, not finished.
// Mirrors lastBookInProgress() in outputs/ThingsBook/app.js: requires lastRead,
// excludes status === 'finished' and 100% progress, so a finished book with
// progress below 100 is never reported, and a newly opened book with zero
// progress still counts.
function lastBookInProgress(books: Book[]): Book | undefined {
  return [...books]
    .filter(b => b.lastRead && b.status !== 'finished' && b.progress?.percent !== 100)
    .sort((a, b) => (b.lastRead ?? 0) - (a.lastRead ?? 0))[0];
}

export function whatWasIReading(books: Book[]): string {
  const top = lastBookInProgress(books);
  if (!top) return 'You have no books in progress, sir.';
  const pct = unfinishedPercent(top);
  return `You were last reading ${top.title}${top.author ? ` by ${top.author}` : ''}, about ${pct} percent complete, sir.`;
}

export function timeLeftEstimate(book: Book, pagesPerHour = 30): string {
  const pct = book.progress?.percent ?? 0;
  // Real books store the page count top-level as book.pages (set at import
  // in outputs/ThingsBook/app.js); book.progress.pages is only a legacy
  // shape. Fall back to 300 only when no page count is known at all.
  const totalPages = book.pages ?? book.progress?.pages ?? 300;
  const left = Math.max(0, Math.round(totalPages * (1 - pct / 100)));
  const hours = (left / pagesPerHour).toFixed(1);
  return `About ${left} pages left in ${book.title}, roughly ${hours} hours at your usual pace, sir.`;
}

export function nightModeHint(): string {
  return 'Night mode is available in the reader settings. Use the Theme control to pick Dark slate and the Text size control to make the text larger for evening reading, sir.';
}

export function isWhatWasIReading(lower: string): boolean {
  return /\b(what was i reading|last book|resume reading|where did i leave|continue reading)\b/.test(lower);
}
