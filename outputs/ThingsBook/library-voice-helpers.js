/**
 * Library voice helpers for AnF Books (ThingsBook).
 * Three new style features fitting a private book library:
 * 1. Reading stats (finished this period, total progress)
 * 2. Similar books by author or tags
 * 3. Set reading progress by voice ("I'm on page 42")
 *
 * These can be called from voice intents or the existing library answer helpers.
 */

export interface Book {
  id: string;
  title: string;
  author: string;
  status: 'unread' | 'reading' | 'finished';
  progress?: number; // 0-100 or page
  pages?: number;
  tags?: string[];
  finishedAt?: number;
  lastOpened?: number;
  shelfId?: string;
}

export interface ReadingStats {
  finishedThisMonth: number;
  finishedThisWeek: number;
  currentlyReading: number;
  totalFinished: number;
  averageProgress: number;
}

export function computeReadingStats(books: Book[], now = Date.now()): ReadingStats {
  const weekAgo = now - 7 * 24 * 60 * 60 * 1000;
  const monthAgo = now - 30 * 24 * 60 * 60 * 1000;
  let finishedThisMonth = 0;
  let finishedThisWeek = 0;
  let currentlyReading = 0;
  let totalFinished = 0;
  let progressSum = 0;
  let progressCount = 0;
  for (const b of books) {
    if (b.status === 'finished') {
      totalFinished++;
      if (b.finishedAt && b.finishedAt >= monthAgo) finishedThisMonth++;
      if (b.finishedAt && b.finishedAt >= weekAgo) finishedThisWeek++;
    } else if (b.status === 'reading') {
      currentlyReading++;
    }
    if (typeof b.progress === 'number') {
      progressSum += b.progress;
      progressCount++;
    }
  }
  return {
    finishedThisMonth,
    finishedThisWeek,
    currentlyReading,
    totalFinished,
    averageProgress: progressCount ? Math.round(progressSum / progressCount) : 0,
  };
}

export function formatReadingStats(stats: ReadingStats): string {
  return `You have finished ${stats.totalFinished} books in total, ${stats.finishedThisMonth} this month and ${stats.finishedThisWeek} this week. ${stats.currentlyReading} books are currently reading. Average progress across tracked books is ${stats.averageProgress} percent.`;
}

export function findSimilarBooks(target: Book, all: Book[], limit = 5): Book[] {
  return all
    .filter((b) => b.id !== target.id)
    .map((b) => {
      let score = 0;
      if (b.author && target.author && b.author.toLowerCase() === target.author.toLowerCase()) score += 10;
      const tags = new Set((target.tags || []).map((t) => t.toLowerCase()));
      for (const t of b.tags || []) if (tags.has(t.toLowerCase())) score += 3;
      if (b.shelfId && b.shelfId === target.shelfId) score += 1;
      return { b, score };
    })
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((x) => x.b);
}

export function formatSimilar(targetTitle: string, similar: Book[]): string {
  if (!similar.length) return `I couldn't find books similar to ${targetTitle} in your library.`;
  const list = similar.map((b) => `${b.title} by ${b.author}`).join('; ');
  return `Books similar to ${targetTitle}: ${list}.`;
}

export function setProgress(book: Book, pageOrPercent: number, totalPages?: number): Book {
  const pages = totalPages ?? book.pages;
  let progress = pageOrPercent;
  if (pages && pageOrPercent <= pages) {
    progress = Math.round((pageOrPercent / pages) * 100);
  }
  progress = Math.max(0, Math.min(100, progress));
  const status = progress >= 100 ? 'finished' : progress > 0 ? 'reading' : book.status;
  return {
    ...book,
    progress,
    status,
    finishedAt: status === 'finished' ? Date.now() : book.finishedAt,
    lastOpened: Date.now(),
  };
}

export function formatProgressUpdate(book: Book): string {
  return `Updated ${book.title} to ${book.progress}% (${book.status}).`;
}
