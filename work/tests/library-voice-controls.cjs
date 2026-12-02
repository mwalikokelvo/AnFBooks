const { readingSpeedHint, seriesProgress, bookmarkPage } = require('./library-voice-controls.ts');

// Simple Node-compatible tests (run with node --experimental-strip-types or plain if compiled)

const books = [
  { id: '1', title: 'Dune', series: 'Dune', progress: 100, status: 'finished' },
  { id: '2', title: 'Dune Messiah', series: 'Dune', progress: 40 },
  { id: '3', title: 'Children of Dune', series: 'Dune', progress: 0 },
];

console.log(readingSpeedHint(1.25));
console.log(seriesProgress(books, 'Dune'));
console.log(bookmarkPage('Dune', 187, 'key scene'));

if (!seriesProgress(books, 'Dune').includes('3 books')) {
  process.exit(1);
}
console.log('library-voice-controls tests passed');
