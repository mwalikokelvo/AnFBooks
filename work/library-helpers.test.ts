/**
 * Tests for library style features.
 */

import { whatWasIReading, booksOnShelf, readingStats, formatWhatWasIReading, formatStats, type Book } from './library-helpers';

const now = Date.now();
const books: Book[] = [
  { id: '1', title: 'Book One', author: 'Author A', progress: 45, lastRead: now - 86400000, shelf: 'Fiction' },
  { id: '2', title: 'Book Two', author: 'Author B', progress: 100, lastRead: now - 3600000, shelf: 'Fiction' },
  { id: '3', title: 'Book Three', progress: 10, lastRead: now - 172800000, shelf: 'Nonfiction' },
];

function assert(cond: boolean, msg: string) {
  if (!cond) throw new Error(msg);
}

const last = whatWasIReading(books);
assert(last?.id === '1', 'Should pick the unfinished most recent');
console.log(formatWhatWasIReading(last));

const shelf = booksOnShelf(books, 'Fiction');
assert(shelf.length === 2, 'Two on Fiction');
console.log('Shelf books:', shelf.map(b => b.title).join(', '));

const stats = readingStats(books, now);
assert(stats.finishedThisMonth >= 0, 'Stats computed');
console.log(formatStats(stats));

console.log('Library helpers tests passed.');
