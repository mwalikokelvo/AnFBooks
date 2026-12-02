const { readingStatsThisMonth, recommendNext, isReadingStatsRequest, isRecommendRequest } = require('../../outputs/ThingsBook/library-voice-helpers.js');

describe('Library voice helpers', () => {
  const books = [
    { title: 'Book A', status: 'finished', finishedAt: Date.now(), progress: 100 },
    { title: 'Book B', status: 'reading', progress: 40, author: 'Author' },
  ];

  test('stats', () => {
    expect(readingStatsThisMonth(books)).toContain('1 book');
  });

  test('recommend', () => {
    expect(recommendNext(books)).toContain('Book B');
  });

  test('request detection', () => {
    expect(isReadingStatsRequest('how many books this month')).toBe(true);
    expect(isRecommendRequest('what should i read next')).toBe(true);
  });
});
