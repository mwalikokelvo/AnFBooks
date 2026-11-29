const {
  readingStats,
  formatReadingStatsSpeech,
  recommendShortBook,
  makeProgressBookmark,
} = require('./library-voice-extras.js');

const books = [
  { id: '1', title: 'Short', author: 'A', pages: 80, status: 'reading', progress: { percent: 40 }, lastRead: Date.now() - 86400000, rating: 5 },
  { id: '2', title: 'Long', author: 'B', pages: 400, status: 'reading', progress: { percent: 10 }, lastRead: Date.now() - 2 * 86400000 },
  { id: '3', title: 'Done', author: 'C', pages: 120, status: 'finished', progress: { percent: 100 }, lastRead: Date.now() - 86400000 * 2 },
];

function assert(cond, msg) { if (!cond) throw new Error(msg || 'assert failed'); }

const stats = readingStats(books, 7);
assert(stats.finishedInWindow >= 1, 'should count recent finished');
assert(stats.unfinished >= 1, 'should count unfinished');
console.log('stats ok:', formatReadingStatsSpeech(stats));

const short = recommendShortBook(books, 150);
assert(short && short.title === 'Short', 'should prefer short unfinished');
console.log('short recommend ok');

const bm = makeProgressBookmark(books[0], 'remember this scene');
assert(bm && bm.percent === 40 && bm.note.includes('remember'), 'bookmark fields');
console.log('bookmark ok');

console.log('All library-voice-extras tests passed');
