const assert = require('node:assert/strict');
const { whatWasIReading, timeLeftEstimate, nightModeHint, isWhatWasIReading } = require('../library-voice-style.cjs');

const books = [
  { id: '1', title: 'Dune', author: 'Herbert', status: 'reading', progress: { percent: 40, pages: 500 }, lastRead: 100 },
  { id: '2', title: 'Other', status: 'finished', progress: { percent: 100 } },
];

assert(whatWasIReading(books).includes('Dune'));
assert(timeLeftEstimate(books[0]).includes('pages left'));
assert(nightModeHint().includes('Night mode'));
assert(isWhatWasIReading('what was i reading'));
assert(!isWhatWasIReading('hello'));

console.log('library-voice-style tests passed');
