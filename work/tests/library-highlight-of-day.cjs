// Tests for highlightOfTheDay (the library home's "Highlight of the day"):
// one saved passage per local calendar day, the same one all day and a
// different one the next, cycling through every passage with text in the
// real highlights store (book.highlights[]); note-only, blank and damaged
// entries are never shown; the pick does not depend on library order.
// Read-only. Node only.
'use strict';
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const assert = require('node:assert/strict');

const source = fs.readFileSync(path.join(__dirname, '../../outputs/ThingsBook/app.js'), 'utf8').replace(/\r\n/g, '\n');
assert(source.includes('window.highlightOfTheDay = highlightOfTheDay;'), 'highlightOfTheDay is exported to window');
assert(/const daily = highlightOfTheDay\(books\)/.test(source), 'the library render shows the highlight of the day');
const html = fs.readFileSync(path.join(__dirname, '../../outputs/ThingsBook/index.html'), 'utf8');
assert(/<section id="highlight-of-day"[^>]*hidden><\/section>/.test(html), 'the library home has a hidden highlight-of-the-day slot');

const fnStart = source.indexOf('\nfunction highlightOfTheDay(');
const fnEnd = source.indexOf('\nwindow.highlightOfTheDay = highlightOfTheDay;');
assert(fnStart > 0 && fnEnd > fnStart, 'highlightOfTheDay is in app.js');
const context = {};
vm.createContext(context);
vm.runInContext(source.slice(fnStart, fnEnd) + '\nthis.pick = highlightOfTheDay;', context);
const pick = (list, date) => { const r = context.pick(list, date); return r && `${r.book.title}:${r.highlight.text}`; };

const library = () => [
  {id: 'b2', title: 'Emma', highlights: [
    {id: 'e1', location: 0, paragraph: 2, text: 'It is a truth'},
    {id: 'e2', text: '', note: 'a note with no passage is not shown'},
    {id: 'e3', text: '   '},
    null,
  ]},
  {id: 'b1', title: 'Dune', highlights: [
    {id: 'd2', location: 3, paragraph: 0, text: 'Fear is the mind-killer.'},
    {id: 'd1', location: 1, paragraph: 4, text: 'A beginning is a delicate time.'},
  ]},
  {id: 'b3', title: 'No highlights'},
  {id: 'b4', title: 'Empty', highlights: []},
];
const day = (d, h = 9) => new Date(2026, 11, d, h, 30);

// Same pick all day (morning and late evening), whatever order the library is in.
assert.equal(pick(library(), day(13, 0)), pick(library(), day(13, 23)));
assert.equal(pick([...library()].reverse(), day(13)), pick(library(), day(13)), 'library order does not change the pick');

// Three passages with text: three days in a row show all three, the fourth repeats the first.
const week = [13, 14, 15, 16].map(d => pick(library(), day(d)));
assert.deepEqual([...new Set(week.slice(0, 3))].sort(), ['Dune:A beginning is a delicate time.', 'Dune:Fear is the mind-killer.', 'Emma:It is a truth'].sort());
assert.equal(week[3], week[0], 'it cycles back after every passage was shown');
assert.notEqual(week[1], week[0], 'the next day shows a different passage');

// Across a month and a year boundary, consecutive days still step through the list.
assert.notEqual(pick(library(), new Date(2026, 11, 31, 12)), pick(library(), new Date(2027, 0, 1, 12)));

// The full record comes back, so the page can be opened.
const r = context.pick(library(), day(13));
assert(r.book.id && r.highlight.id && 'location' in r.highlight, 'returns the book and the highlight with its location');

// Nothing to show: no passages with text, no books, missing list.
assert.equal(context.pick([{id: 'x', title: 'Notes only', highlights: [{id: 'n', text: '', note: 'only a note'}]}], day(13)), null);
assert.equal(context.pick([], day(13)), null);
assert.equal(context.pick(undefined, day(13)), null);

// A single passage is shown every day.
const one = [{id: 'b', title: 'Solo', highlights: [{id: 'h', location: 0, paragraph: 0, text: 'Only one'}]}];
assert.equal(pick(one, day(1)), 'Solo:Only one'); assert.equal(pick(one, day(2)), 'Solo:Only one');

console.log('PASS highlightOfTheDay: one passage per day, same all day, cycles through every passage with text, order-independent, null when empty');
