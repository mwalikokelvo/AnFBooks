// Tests for window.recommendFromTopAuthor: the next unread book by the
// user's most-read author — best rated, then most recently added. The top
// author is the shared topAuthor() ranking mostReadAuthor answers from
// (most finished books; ties: most books total, then most recently
// finished), not a copied computation. Node only.
'use strict';
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const assert = require('node:assert/strict');

const source = fs.readFileSync(path.join(__dirname, '../../outputs/ThingsBook/app.js'), 'utf8').replace(/\r\n/g, '\n');
assert(source.includes('window.recommendFromTopAuthor = recommendFromTopAuthor;'), 'recommendFromTopAuthor is exported to window');
assert(source.includes('function topAuthor()'), 'topAuthor ranking is shared, not copied');
// Slice-extraction only: slice the topAuthor + mostReadAuthor +
// recommendFromTopAuthor block out of app.js (no export-strip regex).
const spokenLine = source.split('\n').find(l => l.startsWith('const spokenBy = '));
const pluralLine = source.split('\n').find(l => l.startsWith('const plural = '));
const start = source.indexOf('\nfunction topAuthor(');
const end = source.indexOf('\nwindow.recommendFromTopAuthor = recommendFromTopAuthor;');
assert(start > 0 && end > start, 'recommendFromTopAuthor block is in app.js');
const code = spokenLine + '\n' + pluralLine + '\n' + source.slice(start, end);

const ask = books => { const context = { books, window: {} }; vm.createContext(context); vm.runInContext(code, context); return vm.runInContext('recommendFromTopAuthor()', context); };

const now = 1732428000000;
const dayMs = 86400000;
const book = (title, author, extra = {}) => ({ title, author, status: 'reading', progress: { percent: 0 }, ...extra });
const finished = (title, author, lastRead) => book(title, author, { status: 'finished', lastRead, progress: { percent: 100 } });
const unread = (title, author, extra = {}) => book(title, author, { status: 'unread', ...extra });

// Best rated, then most recently added, never-started book by the top
// author (Frank Herbert, 3 finished); a started book by the same author
// is not picked, and a higher-rated unread book by another author is not
// picked either — the recommendation comes from the top author only.
assert.equal(
  ask([
    finished('Dune', 'Frank Herbert', now - 10 * dayMs),
    finished('Dune Messiah', 'Frank Herbert', now - 8 * dayMs),
    finished('Children of Dune', 'Frank Herbert', now - 6 * dayMs),
    book('God Emperor of Dune', 'Frank Herbert', { progress: { percent: 50 }, lastRead: now - dayMs }),
    unread('Heretics of Dune', 'Frank Herbert', { rating: 4, added: 6000 }),
    unread('Chapterhouse: Dune', 'Frank Herbert', { rating: 5, added: 5000 }),
    finished('Neuromancer', 'William Gibson', now - 2 * dayMs),
    finished('Count Zero', 'William Gibson', now - dayMs),
    unread('Mona Lisa Overdrive', 'William Gibson', { rating: 5, added: 9000 }),
  ]),
  'From Frank Herbert, your most-read author, try Chapterhouse: Dune by Frank Herbert, rated 5 stars — you have not started it yet.'
);

// Tie on rating: most recently added wins.
assert.equal(
  ask([
    finished('Dune', 'Frank Herbert', now - 10 * dayMs),
    unread('Heretics of Dune', 'Frank Herbert', { rating: 4, added: 1000 }),
    unread('Chapterhouse: Dune', 'Frank Herbert', { rating: 4, added: 2000 }),
  ]),
  'From Frank Herbert, your most-read author, try Chapterhouse: Dune by Frank Herbert, rated 4 stars — you have not started it yet.'
);

// Unrated pick: no rating is stated, and the answer still names the author.
assert.equal(
  ask([
    finished('Dune', 'Frank Herbert', now - 10 * dayMs),
    unread('Heretics of Dune', 'Frank Herbert', { added: 1000 }),
  ]),
  'From Frank Herbert, your most-read author, try Heretics of Dune by Frank Herbert — you have not started it yet.'
);

// No unread book by the top author: every Herbert book is finished or started.
assert.equal(
  ask([
    finished('Dune', 'Frank Herbert', now - 10 * dayMs),
    finished('Dune Messiah', 'Frank Herbert', now - 8 * dayMs),
    book('Children of Dune', 'Frank Herbert', { progress: { percent: 50 }, lastRead: now - dayMs }),
    unread('Neuromancer', 'William Gibson', { rating: 5, added: 9000 }),
  ]),
  'There is no book by Frank Herbert you have not started yet.'
);

// No finished books at all, so there is no top author yet; empty library.
assert.equal(ask([unread('Dune', 'Frank Herbert', { added: 1000 })]),
  'You have not finished any books yet, so there is no top author to recommend from.');
assert.equal(ask([]), 'Your library is empty.');

console.log('library recommend-from-top-author checks passed.');
