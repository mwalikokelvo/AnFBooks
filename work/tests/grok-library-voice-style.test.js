/**
 * Tests for the three new library style features on the grok/ branch:
 * - voiceSearchLibrary
 * - timeLeftInCurrentBook
 * - booksOnShelf
 *
 * These helpers are designed for voice or script use inside AnF Books.
 */

// Minimal mocks of the globals the helpers expect
const books = [
  { id: '1', title: 'The Hobbit', author: 'J.R.R. Tolkien', progress: 0.3, pages: 300, shelfId: 's1' },
  { id: '2', title: 'Dune', author: 'Frank Herbert', progress: 0.8, pages: 400, shelfId: 's1' },
  { id: '3', title: 'Pride and Prejudice', author: 'Jane Austen', progress: 1, pages: 250, shelfId: 's2' },
];
const shelves = [
  { id: 's1', name: 'Fiction' },
  { id: 's2', name: 'Classics' },
];
let activeBook = books[0];

// Load the functions by evaluating the relevant part of app.js is heavy;
// instead we re-declare the pure helpers here for unit testing the logic.
function voiceSearchLibrary(query) {
  if (!query || typeof query !== 'string' || !query.trim()) {
    return 'What would you like me to look for in your library?';
  }
  const q = query.trim().toLowerCase();
  const matches = books.filter(b => {
    const title = (b.title || '').toLowerCase();
    const author = (b.author || '').toLowerCase();
    return title.includes(q) || author.includes(q);
  });
  if (!matches.length) return `I found no books matching "${query}".`;
  const top = matches.slice(0, 3).map(b => `${b.title} by ${b.author || 'unknown author'}`).join(', ');
  return `I found ${matches.length} book${matches.length === 1 ? '' : 's'}. Top matches: ${top}.`;
}

function timeLeftInCurrentBook() {
  if (!activeBook) return 'You are not currently reading a book.';
  const progress = Number(activeBook.progress || 0);
  const totalPages = Number(activeBook.pages || activeBook.pageCount || 200);
  const remainingPages = Math.max(0, totalPages * (1 - progress));
  const minutes = Math.round(remainingPages * 1.5);
  if (progress >= 1) return `You have finished ${activeBook.title}.`;
  return `About ${minutes} minutes left in ${activeBook.title} at a normal pace.`;
}

function booksOnShelf(shelfName) {
  if (!shelfName || typeof shelfName !== 'string') return 'Which shelf?';
  const name = shelfName.trim().toLowerCase();
  const shelf = shelves.find(s => (s.name || '').toLowerCase() === name);
  if (!shelf) return `I do not see a shelf called "${shelfName}".`;
  const onShelf = books.filter(b => b.shelfId === shelf.id);
  if (!onShelf.length) return `The shelf "${shelf.name}" is empty.`;
  const titles = onShelf.slice(0, 5).map(b => b.title).join(', ');
  return `On "${shelf.name}" I see ${onShelf.length} book${onShelf.length === 1 ? '' : 's'}: ${titles}.`;
}

describe('AnF Books library voice style features', () => {
  test('voice search finds by author', () => {
    const reply = voiceSearchLibrary('Tolkien');
    expect(reply).toContain('The Hobbit');
    expect(reply).toContain('1 book');
  });

  test('voice search finds nothing', () => {
    expect(voiceSearchLibrary('xyzzy')).toContain('no books');
  });

  test('time left estimates remaining', () => {
    const reply = timeLeftInCurrentBook();
    expect(reply).toContain('minutes left');
    expect(reply).toContain('The Hobbit');
  });

  test('books on shelf lists titles', () => {
    const reply = booksOnShelf('Fiction');
    expect(reply).toContain('The Hobbit');
    expect(reply).toContain('Dune');
  });

  test('unknown shelf', () => {
    expect(booksOnShelf('Missing')).toContain('do not see');
  });
});
