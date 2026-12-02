const assert = require('node:assert/strict');
const { whatWasIReading, timeLeftEstimate, nightModeHint, isWhatWasIReading } = require('../library-voice-style.cjs');

// Real book shape: the page count lives top-level as `pages` (set at import
// in outputs/ThingsBook/app.js), not under `progress`.
const books = [
  { id: '1', title: 'Dune', author: 'Herbert', status: 'reading', pages: 500, progress: { percent: 40 }, lastRead: 100 },
  { id: '2', title: 'Other', status: 'finished', progress: { percent: 90 }, lastRead: 200 },
  { id: '3', title: 'Fresh', status: 'reading', pages: 200, progress: { percent: 0 }, lastRead: 50 },
];

assert(whatWasIReading(books).includes('Dune'));
assert(!whatWasIReading(books).includes('Other'));
// A finished book with progress below 100 is never reported as in progress,
// and a newly opened book with zero progress still counts.
assert(whatWasIReading([{ id: '3', title: 'Fresh', status: 'reading', pages: 200, progress: { percent: 0 }, lastRead: 50 }]).includes('Fresh'));
// 500 pages at 40% read: 300 pages left, not the old 300-page fallback's 180.
assert.strictEqual(timeLeftEstimate(books[0]), 'About 300 pages left in Dune, roughly 10.0 hours at your usual pace, sir.');
// A nearly finished book is never reported as 100 percent.
const almost = [{ id: '4', title: 'Almost', status: 'reading', pages: 100, progress: { percent: 99.6 }, lastRead: 10 }];
assert(whatWasIReading(almost).includes('99 percent'));
assert(!whatWasIReading(almost).includes('100 percent'));
assert(nightModeHint().includes('Night mode'));
assert(nightModeHint().includes('Text size'));
assert(!nightModeHint().includes('Say "larger text"'));
assert(isWhatWasIReading('what was i reading'));
assert(!isWhatWasIReading('hello'));

console.log('library-voice-style tests passed');
