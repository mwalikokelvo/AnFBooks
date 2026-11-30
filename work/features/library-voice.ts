/**
 * ThingsBook library voice helpers (pure, no side effects).
 * Three capabilities for a book library:
 * 1. Voice search of the library
 * 2. "What was I reading" (last session summary)
 * 3. Unfinished books / suggest next
 */

export interface Book {
  id: string;
  title: string;
  author?: string;
  shelf?: string;
  progress?: number; // 0-100
  lastOpened?: number; // timestamp
  pages?: number;
  timeLeftMinutes?: number;
}

export function searchLibrary(query: string, books: Book[]): Book[] {
  if (!query?.trim() || !books?.length) return [];
  const q = query.toLowerCase().trim();
  return books.filter(b =>
    (b.title && b.title.toLowerCase().includes(q)) ||
    (b.author && b.author.toLowerCase().includes(q)) ||
    (b.shelf && b.shelf.toLowerCase().includes(q))
  );
}

export function whatWasIReading(books: Book[]): { book: Book | null; speech: string } {
  const recent = books
    .filter(b => b.lastOpened)
    .sort((a, b) => (b.lastOpened || 0) - (a.lastOpened || 0))[0];
  if (!recent) return { book: null, speech: "You haven't opened any books recently." };
  const progress = recent.progress != null ? ` You were at ${Math.round(recent.progress)} percent.` : '';
  const left = recent.timeLeftMinutes ? ` About ${recent.timeLeftMinutes} minutes left.` : '';
  return {
    book: recent,
    speech: `You were last reading "${recent.title}" by ${recent.author || 'unknown author'}.${progress}${left}`,
  };
}

export function unfinishedBooks(books: Book[]): Book[] {
  return books.filter(b => (b.progress ?? 0) > 0 && (b.progress ?? 0) < 100);
}

export function suggestNext(books: Book[]): { book: Book | null; speech: string } {
  const unfinished = unfinishedBooks(books);
  if (!unfinished.length) {
    const notStarted = books.filter(b => (b.progress ?? 0) === 0);
    if (notStarted.length) {
      return { book: notStarted[0], speech: `You have no unfinished books. How about starting "${notStarted[0].title}"?` };
    }
    return { book: null, speech: "Your library looks finished or empty. Time to add more books!" };
  }
  // Prefer the one most recently opened among unfinished
  const next = unfinished.sort((a, b) => (b.lastOpened || 0) - (a.lastOpened || 0))[0];
  return { book: next, speech: `You might continue with "${next.title}". You were at ${Math.round(next.progress || 0)} percent.` };
}
