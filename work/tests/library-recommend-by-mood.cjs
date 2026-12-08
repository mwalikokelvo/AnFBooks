// Tests for window.recommendByMood: recommend an unfinished book by mood
// or style, from the tags the books actually carry (books store tags,
// not moods). Node only.
'use strict';
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const assert = require('node:assert/strict');

const source = fs.readFileSync(path.join(__dirname, '../../outputs/ThingsBook/app.js'), 'utf8').replace(/\r\n/g, '\n');
assert(source.includes('window.recommendByMood = recommendByMood;'), 'recommendByMood is exported to window');

const start = source.indexOf('\nconst MOOD_TAG_KEYWORDS = {');
const end = source.indexOf('\nwindow.recommendByMood = recommendByMood;');
assert(start > 0 && end > start, 'recommendByMood is in app.js');
const lines = source.split('\n');
const spokenByLine = lines.find(l => l.startsWith('const spokenBy = '));
assert(spokenByLine, 'spokenBy helper is in app.js');
const code = spokenByLine + '\n' + source.slice(start, end);

const ask = (books, mood) => {
  const context = { books, window: {} };
  vm.createContext(context);
  vm.runInContext(code, context);
  return vm.runInContext(`recommendByMood(${JSON.stringify(mood)})`, context);
};

const book = (title, tags, extra = {}) => ({ title, author: 'Author', status: 'reading', progress: { percent: 0 }, tags, ...extra });

// A direct tag match wins, and the reply says which tag matched.
assert.equal(
  ask([book('Walden', ['calm', 'nature']), book('Dune', ['adventure', 'sci-fi'], { rating: 5 })], 'calm'),
  'For something calm, try Walden by Author — tagged calm.'
);

// A synonym matches: "uplifting" finds a book tagged "inspiring".
assert.equal(
  ask([book('Hope', ['inspiring'], { rating: 4 })], 'uplifting'),
  'For something uplifting, try Hope by Author — tagged inspiring, rated 4 stars.'
);

// Among matches the best rated wins, then the most recently added.
assert.equal(
  ask([
    book('Plain', ['light'], { rating: 2, added: 300 }),
    book('Loved', ['light'], { rating: 5, added: 100 }),
    book('Newer', ['funny'], { rating: 5, added: 400 }),
  ], 'light'),
  'For something light, try Newer by Author — tagged funny, rated 5 stars.'
);

// "Adventure" is a mood word, not just a tag: it also matches the
// adventure tag directly.
assert.equal(
  ask([book('Foundation', ['adventure', 'sci-fi'])], 'adventure'),
  'For something adventure, try Foundation by Author — tagged adventure.'
);

// Finished books are never picked, even when tagged for the mood.
assert.equal(
  ask([
    book('Done', ['calm'], { status: 'finished', progress: { percent: 100 }, rating: 5 }),
    book('To Read', ['calm']),
  ], 'calm'),
  'For something calm, try To Read by Author — tagged calm.'
);

// No book is tagged for the mood: an honest no-match, not a guess.
assert.equal(
  ask([book('Dune', ['sci-fi'])], 'calm'),
  'I could not find an unfinished book tagged for "calm" in your library.'
);

// No mood given, and an empty library.
assert.equal(ask([book('Dune', ['sci-fi'])], ''), 'Tell me a mood or style, for example calm or adventure.');
assert.equal(ask([], 'calm'), 'Your library is empty.');

console.log('library-recommend-by-mood test passed');
