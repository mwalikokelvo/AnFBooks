/**
 * Library voice and style helpers for AnF Books.
 * Three new capabilities for a book library.
 */

export interface Book {
  id: string;
  title: string;
  author?: string;
  progress?: number; // 0-100
  lastRead?: number; // timestamp
  shelf?: string;
  pages?: number;
}

/** What was I reading? Returns the most recently progressed unfinished book. */
export function whatWasIReading(books: Book[]): Book | null {
  const unfinished = books.filter(b => (b.progress ?? 0) < 100 && b.lastRead);
  if (!unfinished.length) return null;
  return unfinished.reduce((a, b) => (a.lastRead! > b.lastRead! ? a : b));
}

/** Books on a shelf, sorted by last read. */
export function booksOnShelf(books: Book[], shelf: string): Book[] {
  return books
    .filter(b => b.shelf === shelf)
    .sort((a, b) => (b.lastRead ?? 0) - (a.lastRead ?? 0));
}

/** Simple reading stats: books finished this month, average progress. */
export function readingStats(books: Book[], now = Date.now()): { finishedThisMonth: number; avgProgress: number } {
  const monthStart = new Date(now);
  monthStart.setDate(1);
  monthStart.setHours(0, 0, 0, 0);
  const finished = books.filter(b => (b.progress ?? 0) >= 100 && (b.lastRead ?? 0) >= monthStart.getTime()).length;
  const withProg = books.filter(b => b.progress != null);
  const avg = withProg.length ? withProg.reduce((s, b) => s + (b.progress ?? 0), 0) / withProg.length : 0;
  return { finishedThisMonth: finished, avgProgress: Math.round(avg) };
}

export function formatWhatWasIReading(book: Book | null): string {
  if (!book) return 'You have no unfinished books with a recent reading position.';
  return `You were last reading "${book.title}"${book.author ? ` by ${book.author}` : ''}, at ${book.progress ?? 0}% progress.`;
}

export function formatStats(stats: { finishedThisMonth: number; avgProgress: number }): string {
  return `This month you finished ${stats.finishedThisMonth} book(s). Average progress across the library is ${stats.avgProgress}%.`;
}
