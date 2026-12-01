/**
 * Tests for library voice style features.
 * Run with: node work/tests/library-voice-style.test.cjs
 */
const assert = require('assert');

// Simulate window and library
global.window = {
  __anfBooksLibrary: [
    { title: 'Dune', author: 'Herbert', progressPercent: 42, shelf: 'Sci-Fi', lastOpened: Date.now() - 3600000, finished: false },
    { title: 'Pride and Prejudice', author: 'Austen', progressPercent: 100, shelf: 'Classics', finishedAt: Date.now() - 86400000, finished: true },
  ],
};

// Load the feature (in real app it would be included)
require('../../outputs/ThingsBook/library-voice-style.js');

assert(window.whatWasIReadingDetailed().includes('Dune'));
assert(window.readingStatsThisWeek().includes('finished'));
assert(window.suggestShelfMove('Dune').includes('Sci-Fi'));

console.log('All library voice style tests passed.');
