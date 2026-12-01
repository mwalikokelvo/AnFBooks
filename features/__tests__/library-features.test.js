const { parseLibrarySearch, searchLibrary } = require('../voice-search');
const { getLastReading, formatWhatWasIReading } = require('../what-was-i-reading');
const { computeStreak, formatStreak } = require('../reading-streaks');

describe('ThingsBook style features', () => {
  it('parses voice search', () => {
    expect(parseLibrarySearch('search my library for austen')).toBe('austen');
    expect(parseLibrarySearch('books about history')).toBe('history');
  });

  it('searches library', () => {
    const books = [
      { title: 'Pride and Prejudice', author: 'Jane Austen' },
      { title: 'A History of the World' },
    ];
    expect(searchLibrary('austen', books).length).toBe(1);
    expect(searchLibrary('history', books).length).toBe(1);
  });

  it('what was I reading', () => {
    const books = [{ id: '1', title: 'Test Book', author: 'Author', progress: 0.3 }];
    const sessions = [{ bookId: '1', progress: 0.3, at: Date.now() }];
    const info = getLastReading(books, sessions);
    expect(info.book.title).toBe('Test Book');
    expect(formatWhatWasIReading(info)).toContain('Test Book');
  });

  it('reading streak', () => {
    const now = Date.now();
    const sessions = [
      { at: now },
      { at: now - 86400000 },
      { at: now - 2 * 86400000 },
    ];
    expect(computeStreak(sessions)).toBeGreaterThanOrEqual(1);
    expect(formatStreak(3)).toContain('3-day');
  });
});
