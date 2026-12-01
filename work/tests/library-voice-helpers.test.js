/**
 * Tests for new ThingsBook library voice helpers.
 */

const assert = require('node:assert/strict');
const { computeReadingStats, findSimilarBooks, setProgress, formatReadingStats } = require('../outputs/ThingsBook/library-voice-helpers');

const sampleBooks = [
  { id: '1', title: 'Book A', author: 'Author X', status: 'finished', progress: 100, finishedAt: Date.now() - 2 * 24 * 60 * 60 * 1000, tags: ['sci-fi'] },
  { id: '2', title: 'Book B', author: 'Author X', status: 'reading', progress: 40, tags: ['sci-fi', 'adventure'] },
  { id: '3', title: 'Book C', author: 'Author Y', status: 'unread', tags: ['history'] },
  { id: '4', title: 'Book D', author: 'Author Z', status: 'finished', progress: 100, finishedAt: Date.now() - 40 * 24 * 60 * 60 * 1000 },
];

describe('reading stats', () => {
  it('counts finished and currently reading', () => {
    const stats = computeReadingStats(sampleBooks);
    assert.equal(stats.totalFinished, 2);
    assert.equal(stats.currentlyReading, 1);
    assert.ok(stats.finishedThisWeek >= 1);
    assert.match(formatReadingStats(stats), /finished/);
  });
});

describe('similar books', () => {
  it('finds same author and shared tags first', () => {
    const target = sampleBooks[0];
    const similar = findSimilarBooks(target, sampleBooks);
    assert.ok(similar.length >= 1);
    assert.equal(similar[0].title, 'Book B'); // same author + tag
  });
});

describe('set progress', () => {
  it('updates progress and status', () => {
    const book = { id: 'x', title: 'Test', author: 'A', status: 'unread', pages: 200 };
    const updated = setProgress(book, 100); // page 100 of 200 = 50%
    assert.equal(updated.progress, 50);
    assert.equal(updated.status, 'reading');
    const finished = setProgress(book, 200);
    assert.equal(finished.progress, 100);
    assert.equal(finished.status, 'finished');
  });
});
