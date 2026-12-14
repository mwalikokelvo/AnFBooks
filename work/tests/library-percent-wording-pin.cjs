// Pins the library voice answers' percent wording that the user decided to keep (Dec 13 2026):
// a started book whose progress rounds to 0 is spoken as "under 1 percent", and an unfinished
// book is never spoken above 99 percent. No behaviour change; real app.js helpers. (Grok, Test Writer)
'use strict';
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const assert = require('node:assert/strict');

const source = fs.readFileSync(path.join(__dirname, '../../outputs/ThingsBook/app.js'), 'utf8').replace(/\r\n/g, '\n');
const line = prefix => { const l = source.split('\n').find(x => x.startsWith(prefix)); assert(l, prefix + ' is in app.js'); return l; };
const between = (start, end) => { const a = source.indexOf(start), b = source.indexOf(end, a); assert(a > 0 && b > a); return source.slice(a, b); };
const fn = name => between('\nfunction ' + name + '(', '\nwindow.' + name + ' = ' + name + ';');
const code = [line('const plural = '), line('const spokenBy = '), line('const unfinishedPercent = '), line('function lastBookInProgress'),
  between('\nfunction booksMatching(', '\nconst spokenBy = '), fn('pagesReadOnBook'), fn('readingMemory')].join('\n');
function run(books) { const context = {books}; vm.createContext(context); vm.runInContext(code, context); return expr => vm.runInContext(expr, context); }

const pages = (percent, extra = {}) => run([{id: 'p', title: 'Pin Book', pages: 1000, progress: {percent}, status: 'reading', lastRead: 1, ...extra}]);

// "under 1 percent": started, but rounds to 0 percent.
assert.equal(pages(0.04)('pagesReadOnBook("Pin Book")'), 'You have read about 1 page of Pin Book (under 1 percent).');
assert.equal(pages(0.3)('pagesReadOnBook("Pin Book")'), 'You have read about 3 pages of Pin Book (under 1 percent).');
// Just over the rounding line it is "1 percent", not "under 1 percent".
assert.match(pages(0.6)('pagesReadOnBook("Pin Book")'), /\(1 percent\)\.$/);
// Not started stays "not started".
assert.equal(run([{id: 'n', title: 'Pin Book', pages: 1000}])('pagesReadOnBook("Pin Book")'), 'You have not started Pin Book yet (0 of 1000 pages).');

// 99 percent cap for an unfinished book, in both answers.
for (const percent of [99.5, 99.8, 99.99]) {
  assert.match(pages(percent)('pagesReadOnBook("Pin Book")'), /\(99 percent\)\.$/, 'pagesReadOnBook at ' + percent);
  assert.match(run([{id: 'r', title: 'Pin Book', pages: 1000, progress: {percent}, status: 'reading', lastRead: 1}])('readingMemory()'), /^You were reading Pin Book, 99 percent read/, 'readingMemory at ' + percent);
}
// Below the cap nothing changes.
assert.match(pages(98.2)('pagesReadOnBook("Pin Book")'), /\(98 percent\)\.$/);
// A finished book is still "all" its pages.
assert.equal(pages(40, {status: 'finished'})('pagesReadOnBook("Pin Book")'), 'You have read all 1000 pages of Pin Book.');

console.log('PASS: "under 1 percent" and the 99 percent cap are pinned.');
