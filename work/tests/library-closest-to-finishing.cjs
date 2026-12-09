// Tests for window.closestToFinishing: the unfinished book with the
// highest real progress percent, with about how many pages are left when
// the page count is known. Finished means status finished or 100 percent,
// as in readingStats — so a book with status "reading" but 100 percent
// progress never ranks, and a never-started book (0 percent) is not a
// pick either. Distinct from whatToReadNext, which names the most
// recently read book, and from listUnfinished / inProgressBooks, which
// sort by recency: this one ranks by progress.
// Node only.
'use strict';
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const assert = require('node:assert/strict');

const source = fs.readFileSync(path.join(__dirname, '../../outputs/ThingsBook/app.js'), 'utf8').replace(/\r\n/g, '\n');
assert(source.includes('window.closestToFinishing = closestToFinishing;'), 'closestToFinishing is exported to window');

const line = start => { const found = source.split('\n').find(l => l.startsWith(start)); assert(found, `${start} is in app.js`); return found + '\n'; };
const start = source.indexOf('\nfunction closestToFinishing(');
const end = source.indexOf('\nwindow.closestToFinishing = closestToFinishing;');
assert(start > 0 && end > start, 'closestToFinishing is in app.js');
const code = line('const spokenBy = ') + line('const plural = ') + line('const unfinishedPercent = ')
  + source.slice(start, end);

const ask = (books, call) => { const context = {books}; vm.createContext(context); vm.runInContext(code, context); return vm.runInContext(call, context); };

const library = [
  {title: 'Dune', author: 'Frank Herbert', status: 'reading', lastRead: Date.UTC(2026, 11, 10), progress: {percent: 40}, rating: 5},
  {title: 'Neuromancer', author: 'William Gibson', status: 'reading', lastRead: Date.UTC(2026, 11, 3), progress: {percent: 80}, pages: 300, rating: 5},
  {title: 'Fourth Started', author: 'Someone', status: 'reading', lastRead: Date.UTC(2026, 11, 1), progress: {percent: 20}},
  // No lastRead: ranks by progress alone, so 55 percent still beats Dune's 40.
  {title: 'Half Done No Date', author: 'Someone', status: 'reading', added: Date.UTC(2026, 11, 1), progress: {percent: 55}},
  {title: 'The Left Hand of Darkness', author: 'Ursula K. Le Guin', status: 'finished', lastRead: Date.UTC(2026, 11, 12), progress: {percent: 100}, rating: 4},
  // Status "reading" but 100 percent: finished by the app's convention, never a pick.
  {title: 'Reading But Done', author: 'Someone', status: 'reading', lastRead: Date.UTC(2026, 11, 12), progress: {percent: 100}},
  {title: 'Not Started', author: 'Someone', status: 'unread', progress: {percent: 0}},
];

// Highest progress wins even though Dune was read more recently;
// 20 percent of Neuromancer's 300 pages is 60 pages left.
assert.equal(ask(library, 'closestToFinishing()'),
  'You are closest to finishing Neuromancer by William Gibson, 80 percent read — about 60 pages left.');
// No known page count: no pages-left note, just the percent.
assert.equal(ask([library[0]], 'closestToFinishing()'),
  'You are closest to finishing Dune by Frank Herbert, 40 percent read.');
// Tie on progress: the most recently read book wins.
assert.equal(ask([
  {title: 'Tied Older', author: 'A', status: 'reading', lastRead: Date.UTC(2026, 11, 2), progress: {percent: 80}},
  {title: 'Tied Newer', author: 'B', status: 'reading', lastRead: Date.UTC(2026, 11, 9), progress: {percent: 80}},
], 'closestToFinishing()'),
  'You are closest to finishing Tied Newer by B, 80 percent read.');
// Progress is capped at 99: 99.6 rounds to 100 but is reported as 99,
// so 1 percent of 300 pages is 3 pages left, never 0.
assert.equal(ask([{title: 'Almost Done', author: 'A', status: 'reading', lastRead: Date.UTC(2026, 11, 5), progress: {percent: 99.6}, pages: 300}], 'closestToFinishing()'),
  'You are closest to finishing Almost Done by A, 99 percent read — about 3 pages left.');
// Unfinished books exist but none started: nothing in progress.
assert.equal(ask([library[4], library[6]], 'closestToFinishing()'),
  'You have no books in progress right now.');
// Every book finished: same wording as listUnfinished / whatToReadNext.
assert.equal(ask([library[4], library[5]], 'closestToFinishing()'),
  'You have finished every book in your library.');
assert.equal(ask([], 'closestToFinishing()'), 'Your library is empty.');

console.log('library closest-to-finishing checks passed.');
