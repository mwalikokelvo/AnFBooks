// Tests for window.pagesReadToday: total pages read in the current
// local calendar day — full pages of books finished today plus
// the progress percent of pages of in-progress books touched today.
// Node only.
'use strict';
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const assert = require('node:assert/strict');

const source = fs.readFileSync(path.join(__dirname, '../../outputs/ThingsBook/app.js'), 'utf8').replace(/\r\n/g, '\n');
assert(source.includes('window.pagesReadToday = pagesReadToday;'), 'pagesReadToday is exported to window');

const spokenLine = source.split('\n').find(l => l.startsWith('const spokenBy = '));
const pluralLine = source.split('\n').find(l => l.startsWith('const plural = '));
const start = source.indexOf('\nfunction pagesReadToday(');
const end = source.indexOf('\nwindow.pagesReadToday = pagesReadToday;');
assert(start > 0 && end > start, 'pagesReadToday is in app.js');
const code = spokenLine + '\n' + pluralLine + '\n' + source.slice(start, end);

const ask = (books, call) => { const context = {books}; vm.createContext(context); vm.runInContext(code, context); return vm.runInContext(call, context); };

// Pinned "now" is noon UTC, but every datum is derived from the LOCAL
// day start of that "now" (local midnight, noon local, noon local
// yesterday), so the day boundary is exact in every timezone: a fixed
// noon-UTC datum would fall on the next local day past UTC+12 and on
// the previous local day before UTC-12.
const now = Date.UTC(2027, 5, 15, 12, 0, 0);
const dayStart = (() => { const d = new Date(now); d.setHours(0, 0, 0, 0); return d.getTime(); })();
const todayNoon = dayStart + 12 * 60 * 60 * 1000;
const yesterdayNoon = dayStart - 12 * 60 * 60 * 1000;
const library = [
  {title: 'Dune', author: 'Frank Herbert', status: 'finished', finishedAt: todayNoon, lastRead: todayNoon, progress: {percent: 100}, pages: 412, rating: 5},
  {title: 'Neuromancer', author: 'William Gibson', status: 'reading', lastRead: todayNoon, progress: {percent: 50}, pages: 271, rating: 4},
  {title: 'The Left Hand of Darkness', author: 'Ursula K. Le Guin', status: 'finished', lastRead: todayNoon, progress: {percent: 100}, pages: 304, rating: 3},
  {title: 'Old Finish', author: 'Someone Else', status: 'finished', finishedAt: yesterdayNoon, lastRead: yesterdayNoon, progress: {percent: 100}, pages: 200, rating: 4},
  {title: 'Old Touch', author: 'Someone Else', status: 'reading', lastRead: yesterdayNoon, progress: {percent: 80}, pages: 100, rating: 4},
  {title: 'Unknown Finished', author: 'Someone', status: 'finished', finishedAt: todayNoon, lastRead: todayNoon, progress: {percent: 100}, rating: 5},
  {title: 'Unknown In Progress', author: 'Someone', status: 'reading', lastRead: todayNoon, progress: {percent: 25}, rating: 4},
  {title: 'Never Touched', author: 'Someone', status: 'reading', progress: {percent: 40}, pages: 500, rating: 4},
  {title: 'Unread', author: 'Someone', status: 'unread', progress: {percent: 0}, pages: 300, rating: 4},
];

// Finished today contribute full pages (412 + 304); the in-progress
// book touched today contributes 50 percent of 271, rounded to 136;
// yesterday's finish and yesterday's touch contribute nothing; the
// never-touched in-progress book contributes nothing; the two books with
// no known page count are counted in the "left out" note. A book finished
// today with no finishedAt still counts through its lastRead.
assert.equal(ask(library, `pagesReadToday(${now})`),
  'You read 852 pages today: 2 books finished (716 pages) and 1 book in progress (136 pages). 2 books have no known page count and were left out.');
assert.equal(ask([library[1]], `pagesReadToday(${now})`),
  'You read 136 pages today: 1 book in progress (136 pages).');
assert.equal(ask([library[0]], `pagesReadToday(${now})`),
  'You read 412 pages today: 1 book finished (412 pages).');
assert.equal(ask([library[3]], `pagesReadToday(${now})`),
  'You have not read any pages today yet.');
assert.equal(ask([library[5], library[6]], `pagesReadToday(${now})`),
  'You read no pages with a known page count today. 2 books have no known page count and were left out.');
assert.equal(ask([], `pagesReadToday(${now})`), 'Your library is empty.');

// A book finished yesterday only does not count, even though the month
// version would have counted it in its own month.
assert.equal(ask([library[3], library[4]], `pagesReadToday(${now})`),
  'You have not read any pages today yet.');

console.log('library pages-read-today checks passed.');
