// Additional voice library features: whatWasIReading, booksRatedAtLeast, readingStats.
'use strict';
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const assert = require('node:assert/strict');
const source = fs.readFileSync(path.join(__dirname, '../../outputs/ThingsBook/app.js'), 'utf8');

// Extract the new functions plus dependencies
const needed = ['lastBookInProgress', 'whatWasIReading', 'booksRatedAtLeast', 'readingStats'];
for (const name of needed) {
  assert(source.includes(`function ${name}`), `${name} is defined`);
  assert(source.includes(`window.${name}`), `${name} is exported`);
}

const library = [
  {id:'b1', title:'Dune', author:'Frank Herbert', status:'reading', lastRead:9, progress:{percent:62}, rating:5},
  {id:'b2', title:'Neuromancer', author:'William Gibson', status:'unread', progress:{percent:0}, rating:4},
  {id:'b3', title:'Finished Book', author:'Someone', status:'finished', progress:{percent:100}, rating:3},
];

function run(fnCall) {
  const context = { books: library };
  vm.createContext(context);
  const code = source.match(/function lastBookInProgress\(\)\{[\s\S]*?\}/)?.[0] || ''
    + source.match(/function whatWasIReading\(\)\{[\s\S]*?\}/)?.[0] || ''
    + source.match(/function booksRatedAtLeast\(minRating\)\{[\s\S]*?\}/)?.[0] || ''
    + source.match(/function readingStats\(\)\{[\s\S]*?\}/)?.[0] || '';
  vm.runInContext(code, context);
  return vm.runInContext(fnCall, context);
}

assert(run('whatWasIReading()').includes('Dune'));
assert(run('booksRatedAtLeast(4)').includes('Dune'));
assert(run('readingStats()').includes('3 books'));
console.log('library-voice-resume-stats tests passed');
