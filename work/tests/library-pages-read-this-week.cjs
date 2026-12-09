// Tests for window.pagesReadThisWeek: total pages read in the current
// local calendar week (Monday-Sunday) — full pages of books finished
// this week plus the progress percent of pages of in-progress books
// touched this week. Node only.
'use strict';
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const assert = require('node:assert/strict');

const source = fs.readFileSync(path.join(__dirname, '../../outputs/ThingsBook/app.js'), 'utf8').replace(/\r\n/g, '\n');
assert(source.includes('window.pagesReadThisWeek = pagesReadThisWeek;'), 'pagesReadThisWeek is exported to window');

const spokenLine = source.split('\n').find(l => l.startsWith('const spokenBy = '));
const pluralLine = source.split('\n').find(l => l.startsWith('const plural = '));
const start = source.indexOf('\nfunction pagesReadThisWeek(');
const end = source.indexOf('\nwindow.pagesReadThisWeek = pagesReadThisWeek;');
assert(start > 0 && end > start, 'pagesReadThisWeek is in app.js');
const code = spokenLine + '\n' + pluralLine + '\n' + source.slice(start, end);

const ask = (books, call) => { const context = {books}; vm.createContext(context); vm.runInContext(code, context); return vm.runInContext(call, context); };

// Pinned "now" is a Wednesday noon UTC, but every datum is derived from
// the LOCAL Monday of that week, so the week boundary is exact in every
// timezone: a fixed UTC datum would fall in the next local week past
// UTC+12 and in the previous local week before UTC-12.
const now = Date.UTC(2027, 5, 16, 12, 0, 0);
const mondayOf = offsetWeeks => { const d = new Date(now); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - ((d.getDay() + 6) % 7) - 7 * offsetWeeks); return d.getTime(); };
const monday = mondayOf(0);
const lastSunday = monday - 1; // one ms before this week's Monday
const thisWeekNoon = monday + 12 * 60 * 60 * 1000;
const lastWeekNoon = monday - 7 * 24 * 60 * 60 * 1000 + 12 * 60 * 60 * 1000;
const library = [
  {title: 'Dune', author: 'Frank Herbert', status: 'finished', finishedAt: thisWeekNoon, lastRead: thisWeekNoon, progress: {percent: 100}, pages: 412, rating: 5},
  {title: 'Neuromancer', author: 'William Gibson', status: 'reading', lastRead: thisWeekNoon, progress: {percent: 50}, pages: 271, rating: 4},
  {title: 'The Left Hand of Darkness', author: 'Ursula K. Le Guin', status: 'finished', lastRead: thisWeekNoon, progress: {percent: 100}, pages: 304, rating: 3},
  {title: 'Monday Finish', author: 'Someone Else', status: 'finished', finishedAt: monday, lastRead: monday, progress: {percent: 100}, pages: 100, rating: 4},
  {title: 'Old Finish', author: 'Someone Else', status: 'finished', finishedAt: lastWeekNoon, lastRead: lastWeekNoon, progress: {percent: 100}, pages: 200, rating: 4},
  {title: 'Old Touch', author: 'Someone Else', status: 'reading', lastRead: lastWeekNoon, progress: {percent: 80}, pages: 100, rating: 4},
  {title: 'Sunday Finish', author: 'Someone Else', status: 'finished', finishedAt: lastSunday, lastRead: lastSunday, progress: {percent: 100}, pages: 150, rating: 4},
  {title: 'Unknown Finished', author: 'Someone', status: 'finished', finishedAt: thisWeekNoon, lastRead: thisWeekNoon, progress: {percent: 100}, rating: 5},
  {title: 'Unknown In Progress', author: 'Someone', status: 'reading', lastRead: thisWeekNoon, progress: {percent: 25}, rating: 4},
  {title: 'Almost Done', author: 'Someone', status: 'reading', lastRead: thisWeekNoon, progress: {percent: 99.6}, pages: 200, rating: 4},
  {title: 'Undated Finished', author: 'Someone', status: 'finished', progress: {percent: 100}, pages: 500, rating: 4},
  {title: 'Never Touched', author: 'Someone', status: 'reading', progress: {percent: 40}, pages: 500, rating: 4},
  {title: 'Unread', author: 'Someone', status: 'unread', progress: {percent: 0}, pages: 300, rating: 4},
];

// Finished this week contribute full pages (412 + 304 + 100, including
// the book finished exactly at Monday 00:00); the in-progress books
// touched this week contribute 50 percent of 271 (136) and 99 percent
// of 200 (198, capped at 99 percent even though progress reads 99.6);
// last week's finish, last week's touch, and the finish one millisecond
// before Monday contribute nothing; the never-touched in-progress book
// contributes nothing; the undated finished book cannot be placed in a
// week, so it contributes nothing and is not counted unknown; the two
// books with no known page count are counted in the "left out" note. A
// book finished this week with no finishedAt still counts through its
// lastRead.
assert.equal(ask(library, `pagesReadThisWeek(${now})`),
  'You read 1150 pages this week: 3 books finished (816 pages) and 2 books in progress (334 pages). 2 books have no known page count and were left out.');
assert.equal(ask([library[1]], `pagesReadThisWeek(${now})`),
  'You read 136 pages this week: 1 book in progress (136 pages).');
assert.equal(ask([library[0]], `pagesReadThisWeek(${now})`),
  'You read 412 pages this week: 1 book finished (412 pages).');
assert.equal(ask([library[9]], `pagesReadThisWeek(${now})`),
  'You read 198 pages this week: 1 book in progress (198 pages).');
assert.equal(ask([library[4]], `pagesReadThisWeek(${now})`),
  'You have not read any pages this week yet.');
assert.equal(ask([library[6]], `pagesReadThisWeek(${now})`),
  'You have not read any pages this week yet.');
assert.equal(ask([library[10]], `pagesReadThisWeek(${now})`),
  'You have not read any pages this week yet.');
assert.equal(ask([library[7], library[8]], `pagesReadThisWeek(${now})`),
  'You read no pages with a known page count this week. 2 books have no known page count and were left out.');
assert.equal(ask([], `pagesReadThisWeek(${now})`), 'Your library is empty.');

console.log('library pages-read-this-week checks passed.');
