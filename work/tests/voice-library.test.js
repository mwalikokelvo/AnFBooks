/**
 * Tests for ThingsBook library voice features.
 */
const { getWhatWasIReading, computeReadingStats, formatStats } = require('../outputs/ThingsBook/voice-library');

describe('Library voice features', () => {
  test('what was I reading handles empty', () => {
    expect(getWhatWasIReading([])).toContain('No books');
  });

  test('stats compute correctly', () => {
    const books = [{ progress: 0.5 }, { progress: 1 }];
    const stats = computeReadingStats(books);
    expect(stats.totalBooks).toBe(2);
    expect(stats.finished).toBe(1);
    expect(formatStats(stats)).toContain('2 books');
  });
});
