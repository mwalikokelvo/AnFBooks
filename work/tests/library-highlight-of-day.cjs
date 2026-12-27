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

// Recall-first grading: due passages beat the daily rotation, oldest due
// first; a passage graded into the future rests; all resting = no card.
const graded = [
  {id: 'b1', title: 'Dune', highlights: [
    {id: 'd1', text: 'Fresh passage'},
    {id: 'd2', text: 'Due yesterday', recallDue: '2026-12-12', recallStep: 1},
    {id: 'd3', text: 'Due today', recallDue: '2026-12-13', recallStep: 0},
    {id: 'd4', text: 'Resting', recallDue: '2026-12-20', recallStep: 2},
  ]},
];
assert.equal(pick(graded, day(13)), 'Dune:Due yesterday', 'oldest due passage comes first');
assert.equal(pick([{id: 'b', title: 'Solo', highlights: [{id: 'h', text: 'Resting', recallDue: '2026-12-20'}]}], day(13)), null, 'a resting passage is not reshown early');
assert.equal(pick([{id: 'b', title: 'Solo', highlights: [{id: 'h', text: 'Bad date', recallDue: 'soon'}]}], day(13)), 'Solo:Bad date', 'a damaged recallDue reads as never graded');

// highlightRecallNext: fuzzy returns tomorrow and resets; remembered rests
// 3/7/16/35/75 days as the step climbs, capped at the last interval.
const nextStart = source.indexOf('\nfunction highlightRecallNext(');
const nextEnd = source.indexOf('\nwindow.highlightRecallNext = highlightRecallNext;');
assert(nextStart > 0 && nextEnd > nextStart, 'highlightRecallNext is in app.js');
vm.runInContext(source.slice(nextStart, nextEnd) + '\nthis.next = highlightRecallNext;', context);
assert.deepEqual({...context.next({recallStep: 3}, false, day(13))}, {recallStep: 0, recallDue: '2026-12-14', recallLast: '2026-12-13'});
assert.deepEqual({...context.next({}, true, day(13))}, {recallStep: 1, recallDue: '2026-12-16', recallLast: '2026-12-13'});
assert.equal(context.next({recallStep: 1}, true, day(13)).recallDue, '2026-12-20');
assert.equal(context.next({recallStep: 4}, true, new Date(2026, 11, 31, 12)).recallDue, '2027-03-16', '75 days across the year boundary');
assert.equal(context.next({recallStep: 5}, true, day(13)).recallStep, 5, 'step caps at 5');
assert.deepEqual({...context.next({recallStep: -4}, true, day(13))}, {recallStep: 1, recallDue: '2026-12-16', recallLast: '2026-12-13'}, 'a damaged step reads as fresh, never an invalid due day');

console.log('PASS highlightOfTheDay: one passage per day, same all day, cycles through every passage with text, order-independent, null when empty; recall grading: due first, resting hidden, fuzzy tomorrow, remembered rests 3-75 days');

// Intent adds weight, never excludes legacy, quote or question.
const intentPool=[{id:'fixture',title:'Fixture',highlights:[
  {id:'a',text:'remember',intent:'remember'},{id:'b',text:'quote',intent:'quote'},
  {id:'c',text:'question',intent:'question'},{id:'d',text:'legacy'}
]}];
const picks=[1,2,3,4,5].map(n=>context.pick(intentPool,day(n)).highlight.text);
assert.equal(picks.filter(x=>x==='remember').length,2);
for(const text of ['legacy','quote','question'])assert.equal(picks.filter(x=>x===text).length,1);
const tied=[{id:'b',highlights:[{id:'1',text:'quote',intent:'quote',recallDue:'2026-12-13'},{id:'2',text:'remember',intent:'remember',recallDue:'2026-12-13'}]}];
assert.equal(context.pick(tied,day(13)).highlight.text,'remember');
tied[0].highlights[0].recallDue='2026-12-12';
assert.equal(context.pick(tied,day(13)).highlight.text,'quote');
for(const intent of ['quote','question']){
  assert.equal(context.next({intent},true,day(13)).recallDue,'2026-12-19');
  assert.equal(context.next({intent},false,day(13)).recallDue,'2026-12-14');
}
assert.equal(context.next({intent:'invalid'},true,day(13)).recallDue,'2026-12-16');
console.log('PASS highlight intent weighted full rotation, due-first tie break and explicit remembered rest');
