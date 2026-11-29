const assert = require('assert');
const {
  searchLibraryByVoice,
  formatSearchReply,
  readingStats,
  formatStatsReply,
  recommendNext,
} = require('../outputs/ThingsBook/library-voice-helpers');

const sampleBooks = [
  { title: 'Dune', author: 'Frank Herbert', progress: 45, pages: 500, genre: 'sci-fi' },
  { title: 'Foundation', author: 'Isaac Asimov', progress: 100, pages: 300, genre: 'sci-fi' },
  { title: 'Pride and Prejudice', author: 'Jane Austen', progress: 0, pages: 400, genre: 'classic' },
];

describe('Library voice helpers', () => {
  it('searches by title or author', () => {
    const results = searchLibraryByVoice('dune', sampleBooks);
    assert.equal(results.length, 1);
    assert.equal(results[0].title, 'Dune');
  });

  it('formats search reply', () => {
    const reply = formatSearchReply([{ title: 'Dune', author: 'Frank Herbert' }]);
    assert.match(reply, /Dune by Frank Herbert/);
  });

  it('computes reading stats', () => {
    const stats = readingStats(sampleBooks);
    assert.equal(stats.total, 3);
    assert.equal(stats.finished, 1);
    assert.equal(stats.inProgress, 1);
  });

  it('formats stats', () => {
    const reply = formatStatsReply(readingStats(sampleBooks));
    assert.match(reply, /3 books/);
  });

  it('recommends next unfinished', () => {
    const reply = recommendNext(sampleBooks);
    assert.match(reply, /Continue with Dune/);
  });
});
