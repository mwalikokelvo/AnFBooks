'use strict';
// Writing course companion: syllabus order, pace schedule, manuscript word
// goal, original practice prompts (EN/ES), critique packet export. No
// lecture media is bundled; official links only.
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path');
const root = path.resolve(__dirname, '../..');
const read = name => fs.readFileSync(path.join(root, name), 'utf8');
const m = require(path.join(root, 'outputs/ThingsBook/vendor/writing-course.js'));

// Syllabus: 16 entries, lectures #1-#12 plus .5 Q&As, unique ids, both languages.
assert.equal(m.LECTURES.length, 16);
assert.equal(new Set(m.LECTURES.map(l => l.id)).size, 16);
assert.ok(m.LECTURES.every(l => l.title && l.prompt.length > 30 && l.promptEs.length > 30));
assert.deepEqual([...new Set(m.LECTURES.map(l => l.unit))],
  ['Foundations', 'Plot', 'Character', 'World', 'Publishing', 'Ending']);
// Official links only; no media hosts, no bundled lecture content.
assert.match(m.LINKS.playlist2025, /^https:\/\/www\.youtube\.com\/playlist\?list=/);
assert.ok(Object.values(m.LINKS).every(u => /^https?:\/\//.test(u)));

// State normalization: hostile input cannot invent lectures or goals.
const s = m.normalizeState({ pace: 99, goalWords: -5, lang: 'fr',
  done: { l01: '2027-01-04', nope: '2027-01-04' }, log: [{ date: 'bad', words: 10 }, { date: '2027-01-04', words: 500, lecture: 'l01' }] });
assert.equal(s.pace, 1); assert.equal(s.goalWords, 30000); assert.equal(s.lang, 'en');
assert.deepEqual(Object.keys(s.done), ['l01']); assert.equal(s.log.length, 1);

// Progress + next lecture + word goal.
let p = m.progress(s);
assert.equal(p.doneCount, 1); assert.equal(p.next.id, 'l02'); assert.equal(p.words, 500);
assert.equal(m.progress({ done: Object.fromEntries(m.LECTURES.map(l => [l.id, '2027-01-01'])) }).next, null);

// Schedule: weekly pace = a 16-week semester; daily pace finishes in 16 days.
let rows = m.schedule({ pace: 1, start: '2027-01-04' });
assert.equal(rows[0].due, '2027-01-04'); assert.equal(rows[1].due, '2027-01-11');
assert.equal(m.finishDate({ pace: 1, start: '2027-01-04' }), '2027-04-19');
assert.equal(m.finishDate({ pace: 7, start: '2027-01-04' }), '2027-01-19');
assert.equal(m.schedule({})[0].due, ''); // no start, no invented dates

// Word counting incl. Spanish accents and apostrophes; logging is capped/safe.
assert.equal(m.countWords("Don't stop — ¡sigue escribiendo, corazón!"), 5);
assert.equal(m.countWords(''), 0);
const logged = m.logWords(s, 250, 'l02', '2027-01-05');
assert.equal(m.progress(logged).words, 750);
assert.equal(m.logWords(s, 0, 'l02').log.length, s.log.length);

// Export: journal carries progress, prompts, notes, checklists, official link.
const md = m.exportMarkdown({ ...logged, notes: { l01: 'Habit first.' }, publishing: [true] });
assert.match(md, /Lectures done: 1\/16/);
assert.match(md, /Habit first\./);
assert.match(md, /- \[x\] Finished draft exists/);
assert.match(md, /youtube\.com\/playlist/);
assert.ok(!/Kelvin/.test(md));

// Wired into the shipped app: sidebar entry, dialog, script tag.
const html = read('outputs/ThingsBook/index.html');
assert.match(html, /id="writing-course"/);
assert.match(html, /id="writing-course-dialog"/);
assert.ok(!/vendor\/writing-course\.js/.test(html), 'lazy-loaded, not eager JS');
const app = read('outputs/ThingsBook/app.js');
assert.match(app, /vendor\/writing-course\.js/);
assert.match(app, /writing-course.*openWritingCourse|openWritingCourse/);
assert.match(read('CHANGELOG.md'), /[Ww]riting course/);
console.log('writing-course: ok');
