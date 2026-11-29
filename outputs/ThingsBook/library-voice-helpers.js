/** Voice library helpers for AnF Books (ThingsBook). */

export function lastReadBook(books) {
  return books
    .filter(b => b.lastOpened)
    .sort((a, b) => b.lastOpened - a.lastOpened)[0] || null;
}

export function booksMatchingQuery(books, query) {
  const q = query.toLowerCase();
  return books.filter(b =>
    (b.title || '').toLowerCase().includes(q) ||
    (b.author || '').toLowerCase().includes(q) ||
    (b.shelf || '').toLowerCase().includes(q)
  );
}

export function readingProgressSummary(book) {
  if (!book) return 'You have no open books.';
  const pct = book.progress || 0;
  return `${book.title} by ${book.author || 'unknown'}, ${pct}% done.`;
}
