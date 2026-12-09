// Tests for window.pagesReadThisYear: total pages read in the current
// local calendar year — full pages of books finished this year plus
// the progress percent of pages of in-progress books touched this year.
// Node only.
'use strict';
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const assert = require('node:assert/strict');

const source = fs.readFileSync(path.join(__dirname, '../../outputs/ThingsBook/app.js'), 'utf8').replace(/\r\n/g, '\n');
assert(source.includes('window.pagesReadThisYear = pagesReadThisYear;'), 'pagesReadThisYear is exported to window');

const spokenLine = source.split('\n').find(l => l.startsWith('const spokenBy = '));
const pluralLine = source.split('\n').find(l => l.startsWith('const plural = '));
const start = source.indexOf('\nfunction pagesReadThisYear(');
const end = source.indexOf('\nwindow.pagesReadThisYear = pagesReadThisYear;');
assert(start > 0 && end > start, 'pagesReadThisYear is in app.js');
const code = spokenLine + '\n' + pluralLine + '\n' + source.slice(start, end);

const ask = (books, call) => { const context = {books}; vm.createContext(context); vm.runInContext(code, context); return vm.runInContext(call, context); };

// Pinned "now" is noon UTC mid-year, so the local year boundary is
// unambiguous in every timezone: Jun 15 2027 noon UTC makes this year
// 2027. All datums are noon UTC, never midnight UTC on Jan 1.
const jun15 = Date.UTC(2027, 5, 15, 12, 0, 0);
const library = [
  {title: 'Dune', author: 'Frank Herbert', status: 'finished', finishedAt: Date.UTC(2027, 0, 6, 12, 0, 0), lastRead: Date.UTC(2027, 0, 6, 12, 0, 0), progress: {percent: 100}, pages: 412, rating: 5},
  {title: 'Neuromancer', author: 'William Gibson', status: 'reading', lastRead: Date.UTC(2027, 4, 12, 12, 0, 0), progress: {percent: 50}, pages: 271, rating: 4},
  {title: 'The Left Hand of Darkness', author: 'Ursula K. Le Guin', status: 'finished', lastRead: Date.UTC(2027, 2, 3, 12, 0, 0), progress: {percent: 100}, pages: 304, rating: 3},
  {title: 'Old Finish', author: 'Someone Else', status: 'finished', finishedAt: Date.UTC(2026, 11, 28, 12, 0, 0), lastRead: Date.UTC(2026, 11, 28, 12, 0, 0), progress: {percent: 100}, pages: 200, rating: 4},
  {title: 'Old Touch', author: 'Someone Else', status: 'reading', lastRead: Date.UTC(2026, 11, 30, 12, 0, 0), progress: {percent: 80}, pages: 100, rating: 4},
  {title: 'Unknown Finished', author: 'Someone', status: 'finished', finishedAt: Date.UTC(2027, 0, 8, 12, 0, 0), lastRead: Date.UTC(2027, 0, 8, 12, 0, 0), progress: {percent: 100}, rating: 5},
  {title: 'Unknown In Progress', author: 'Someone', status: 'reading', lastRead: Date.UTC(2027, 3, 10, 12, 0, 0), progress: {percent: 25}, rating: 4},
  {title: 'Never Touched', author: 'Someone', status: 'reading', progress: {percent: 40}, pages: 500, rating: 4},
  {title: 'Unread', author: 'Someone', status: 'unread', progress: {percent: 0}, pages: 300, rating: 4},
];

// Finished this year contribute full pages (412 + 304); the in-progress
// book touched this year contributes 50 percent of 271, rounded to 136;
// last year's finish and last year's touch contribute nothing; the
// never-touched in-progress book contributes nothing; the two books with
// no known page count are counted in the "left out" note. A book finished
// in January still counts in June — the year window, not the month one.
assert.equal(ask(library, `pagesReadThisYear(${jun15})`),
  'You read 852 pages this year: 2 books finished (716 pages) and 1 book in progress (136 pages). 2 books have no known page count and were left out.');
assert.equal(ask([library[1]], `pagesReadThisYear(${jun15})`),
  'You read 136 pages this year: 1 book in progress (136 pages).');
assert.equal(ask([library[0]], `pagesReadThisYear(${jun15})`),
  'You read 412 pages this year: 1 book finished (412 pages).');
assert.equal(ask([library[3]], `pagesReadThisYear(${jun15})`),
  'You have not read any pages this year yet.');
assert.equal(ask([library[5], library[6]], `pagesReadThisYear(${jun15})`),
  'You read no pages with a known page count this year. 2 books have no known page count and were left out.');
assert.equal(ask([], `pagesReadThisYear(${jun15})`), 'Your library is empty.');

// A book finished last year only does not count, even though the month
// version would have counted it in its own month.
assert.equal(ask([library[3], library[4]], `pagesReadThisYear(${jun15})`),
  'You have not read any pages this year yet.');

console.log('library pages-read-this-year checks passed.');
