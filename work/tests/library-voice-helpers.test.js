/**
 * Tests for library voice helpers.
 * Run via: node work/run-tests.cjs or directly with node --test
 */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const {
  findLastReadBook,
  formatResumeSpeech,
  computeReadingStats,
  formatStatsSpeech,
  booksReadInLastHours,
  formatRecentSpeech,
} = require('../../outputs/ThingsBook/library-voice-helpers.js');

test('findLastReadBook returns most recently opened', () => {
  const books = [
    { title: 'Old', lastOpened: 1000, progress: 0.5 },
    { title: 'New', lastOpened: 2000, progress: 0.2 },
  ];
  const last = findLastReadBook(books);
  assert.equal(last.title, 'New');
});

test('formatResumeSpeech handles missing book', () => {
  const speech = formatResumeSpeech(null);
  assert.match(speech, /no open books/i);
});

test('computeReadingStats counts finished and in-progress correctly', () => {
  const books = [
    { progress: 1, pages: 200 },
    { progress: 0.5, pages: 100 },
    { progress: 0, pages: 50 },
  ];
  const stats = computeReadingStats(books);
  assert.equal(stats.totalBooks, 3);
  assert.equal(stats.finished, 1);
  assert.equal(stats.inProgress, 1);
  assert.equal(stats.totalPages, 350);
});

test('formatStatsSpeech produces readable summary', () => {
  const stats = { totalBooks: 10, finished: 3, inProgress: 4, totalPages: 2000, avgProgress: 42 };
  const speech = formatStatsSpeech(stats);
  assert.match(speech, /10 books/);
  assert.match(speech, /3 finished/);
});

test('booksReadInLastHours filters by time window', () => {
  const now = Date.now();
  const books = [
    { title: 'Recent', lastOpened: now - 1000 },
    { title: 'Old', lastOpened: now - 48 * 60 * 60 * 1000 },
  ];
  const recent = booksReadInLastHours(books, 24);
  assert.equal(recent.length, 1);
  assert.equal(recent[0].title, 'Recent');
});

test('formatRecentSpeech handles empty list', () => {
  const speech = formatRecentSpeech([]);
  assert.match(speech, /not opened any books/i);
});
