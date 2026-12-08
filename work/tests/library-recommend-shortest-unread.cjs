// Tests for window.recommendShortestUnread: the shortest never-started
// book by the real book.pages, with an honest note for unread books with
// no known page count. Node only.
'use strict';
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const assert = require('node:assert/strict');

const source = fs.readFileSync(path.join(__dirname, '../../outputs/ThingsBook/app.js'), 'utf8').replace(/\r\n/g, '\n');
assert(source.includes('window.recommendShortestUnread = recommendShortestUnread;'), 'recommendShortestUnread is exported to window');

const spokenLine = source.split('\n').find(l => l.startsWith('const spokenBy = '));
const pluralLine = source.split('\n').find(l => l.startsWith('const plural = '));
const start = source.indexOf('\nfunction recommendShortestUnread(');
const end = source.indexOf('\nwindow.recommendShortestUnread = recommendShortestUnread;');
assert(start > 0 && end > start, 'recommendShortestUnread is in app.js');
const code = spokenLine + '\n' + pluralLine + '\n' + source.slice(start, end);

const ask = (books, call) => { const context = {books}; vm.createContext(context); vm.runInContext(code, context); return vm.runInContext(call, context); };

const library = [
  {title: 'Short Unread', author: 'A', status: 'unread', progress: {percent: 0}, pages: 120, added: Date.UTC(2027, 0, 5, 12, 0, 0)},
  {title: 'Shorter Unread', author: 'B', status: 'unread', progress: {percent: 0}, pages: 90, added: Date.UTC(2027, 0, 8, 12, 0, 0)},
  {title: 'Tie Unread', author: 'C', status: 'unread', progress: {percent: 0}, pages: 90, added: Date.UTC(2027, 0, 10, 12, 0, 0)},
  {title: 'In Progress Short', author: 'D', status: 'reading', lastRead: Date.UTC(2027, 0, 12, 12, 0, 0), progress: {percent: 10}, pages: 50},
  {title: 'Finished Short', author: 'E', status: 'finished', finishedAt: Date.UTC(2027, 0, 6, 12, 0, 0), lastRead: Date.UTC(2027, 0, 6, 12, 0, 0), progress: {percent: 100}, pages: 40},
  {title: 'Unknown Unread', author: 'F', status: 'unread', progress: {percent: 0}, added: Date.UTC(2027, 0, 9, 12, 0, 0)},
  {title: 'Long Unread', author: 'G', status: 'unread', progress: {percent: 0}, pages: 800, added: Date.UTC(2027, 0, 11, 12, 0, 0)},
];

// Shortest never-started book wins; the 90-page tie breaks by most
// recently added; the started 50-page book and the finished 40-page book
// never rank; the unread book with no page count is counted as left out.
assert.equal(ask(library, 'recommendShortestUnread()'),
  'The shortest book you have not started is Tie Unread by C at 90 pages. 1 book has no known page count and was left out.');
assert.equal(ask([library[0], library[5]], 'recommendShortestUnread()'),
  'The shortest book you have not started is Short Unread by A at 120 pages. 1 book has no known page count and was left out.');
assert.equal(ask([library[5]], 'recommendShortestUnread()'),
  'No unread book in your library has a known page count, so I cannot say which is shortest.');
assert.equal(ask([library[3], library[4]], 'recommendShortestUnread()'),
  'You have started every book in your library.');
assert.equal(ask([], 'recommendShortestUnread()'), 'Your library is empty.');

console.log('library recommend-shortest-unread checks passed.');
