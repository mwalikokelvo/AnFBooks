/**
 * ThingsBook / AnF Books library voice style features.
 * Three new helpers that fit a private book library:
 * 1. recommendNextBook — suggest an unread book based on authors of finished books.
 * 2. booksFinishedThisMonth — count and list books finished in the current month.
 * 3. shelvesWithBooks — spoken list of shelves and how many books are on each.
 *
 * Pure functions operating on the same book/shelf shape used by existing voice answers.
 * No network. Inspired by "what should I read next" and library organization patterns.
 */

export interface Book {
  id?: string;
  title: string;
  author?: string;
  status?: string;
  progress?: { percent?: number };
  lastRead?: number;
  added?: number;
  shelfId?: string;
  finishedAt?: number;
}

export interface Shelf {
  id: string;
  name: string;
}

export function recommendNextBook(books: Book[]): string {
  const finished = books.filter(b => b.status === 'finished' || (b.progress?.percent ?? 0) >= 100);
  const unread = books.filter(b => (b.progress?.percent ?? 0) === 0 && b.status !== 'finished');
  if (unread.length === 0) return 'You have no unread books left. Time to find new ones or re-read.';
  if (finished.length === 0) {
    return `You could start ${unread[0].title} by ${unread[0].author || 'an unknown author'}.`;
  }
  const authors = new Set(finished.map(b => (b.author || '').toLowerCase()).filter(Boolean));
  const match = unread.find(b => authors.has((b.author || '').toLowerCase()));
  if (match) {
    return `Based on authors you finished, try ${match.title} by ${match.author}.`;
  }
  return `Try ${unread[0].title} by ${unread[0].author || 'an unknown author'} next.`;
}

export function booksFinishedThisMonth(books: Book[], now = new Date()): string {
  const month = now.getMonth();
  const year = now.getFullYear();
  const finished = books.filter(b => {
    const t = b.finishedAt || b.lastRead;
    if (!t) return false;
    const d = new Date(t);
    return d.getMonth() === month && d.getFullYear() === year && (b.status === 'finished' || (b.progress?.percent ?? 0) >= 100);
  });
  if (finished.length === 0) return 'You have not finished any books this month yet.';
  const titles = finished.slice(0, 3).map(b => b.title).join(', ');
  const more = finished.length > 3 ? ` and ${finished.length - 3} more` : '';
  return `You finished ${finished.length} book${finished.length !== 1 ? 's' : ''} this month: ${titles}${more}.`;
}

export function shelvesWithBooks(books: Book[], shelves: Shelf[]): string {
  if (shelves.length === 0) return 'You have no shelves yet.';
  const counts = shelves.map(s => {
    const n = books.filter(b => b.shelfId === s.id).length;
    return `${s.name} (${n})`;
  });
  return `Your shelves: ${counts.join(', ')}.`;
}
