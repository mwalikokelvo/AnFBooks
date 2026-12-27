'use strict';
/* Library & notes inbox: three piles from synthetic local records,
   summary + why on every item, confirm before opening, no
   delete/archive/move path, blanked on lock, lazy-loaded. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.join(__dirname, '..', '..');
const sandbox = { console };
vm.createContext(sandbox);
vm.runInNewContext(fs.readFileSync(path.join(root, 'outputs/ThingsBook/vendor/library-triage.js'), 'utf8'), sandbox);
const T = sandbox.ThingsLibraryTriage;
assert.ok(T && T.classify, 'module exposes classify');

const DAY = 86400000, now = Date.UTC(2026, 11, 23, 12);
const books = [
  { id: 'due', title: 'Due Notes', status: 'reading', added: now - 40 * DAY, lastRead: now - DAY,
    progress: { percent: 30 }, highlights: [{ text: 'a passage', note: '', recallDue: '2026-12-20' }, { text: '', note: '' }] },
  { id: 'stalled', title: 'Stalled', status: 'reading', added: now - 90 * DAY, lastRead: now - 21 * DAY,
    progress: { percent: 55 }, highlights: [] },
  { id: 'warm', title: 'Warm', status: 'reading', added: now - 10 * DAY, lastRead: now,
    progress: { percent: 12 }, highlights: [] },
  { id: 'marked', title: 'Marked First', status: 'unread', added: now - 2 * DAY, lastRead: 0,
    progress: { percent: 0 }, highlights: [{ text: 'marked', note: 'why', recallDue: '2027-01-05' }] },
  { id: 'fresh', title: 'Fresh Shelf', status: 'unread', added: now - DAY, lastRead: 0, pages: 210,
    progress: { percent: 0 }, highlights: [] },
  { id: 'done', title: 'Done Book', status: 'finished', added: now - 100 * DAY, lastRead: now - 30 * DAY,
    progress: { percent: 100 }, highlights: [{ text: 'kept', note: '' }] },
  null, { title: 'No id' }
];
const piles = T.classify(books, now);
assert.deepEqual({ ...piles.counts }, { needs: 2, worth: 3, low: 1 });
assert.equal(piles.needs[0].id, 'stalled', 'longest-stalled first');
assert.match(piles.needs.find(i => i.id === 'due').summary, /1 note due for recall/);
assert.match(piles.needs.find(i => i.id === 'stalled').why, /21 days ago/);
assert.ok(piles.worth.some(i => i.id === 'warm' && /momentum is warm/.test(i.why)));
assert.ok(piles.worth.some(i => i.id === 'marked'));
assert.ok(piles.worth.some(i => i.id === 'fresh' && /210 pages/.test(i.summary)));
assert.match(piles.low[0].summary, /Finished · 1 note kept/);
for (const pile of [piles.needs, piles.worth, piles.low])
  for (const item of pile) assert.ok(item.summary && item.why, 'summary+why: ' + item.id);
assert.deepEqual({ ...T.classify([], now).counts }, { needs: 0, worth: 0, low: 0 });
assert.deepEqual({ ...T.classify(null, now).counts }, { needs: 0, worth: 0, low: 0 });

const src = fs.readFileSync(path.join(root, 'outputs/ThingsBook/vendor/library-triage.js'), 'utf8');
assert.doesNotMatch(src, /fetch\(|XMLHttpRequest|localStorage|indexedDB/);
assert.match(src, /Nothing is deleted, archived or moved/);
assert.match(src, /Confirm: open details/);

const index = fs.readFileSync(path.join(root, 'outputs/ThingsBook/index.html'), 'utf8');
assert.match(index, /id="library-triage"/);
assert.doesNotMatch(index, /library-triage\.js/, 'triage loads lazily, not eagerly (eager-JS budget)');
const app = fs.readFileSync(path.join(root, 'outputs/ThingsBook/app.js'), 'utf8');
assert.match(app, /vendor\/library-triage\.js/);
assert.match(app, /ThingsTriageSource/);
assert.match(app, /ThingsLibraryTriage\?\.reset/, 'panel blanks on lock');
assert.match(app, /snapshot\(\)\{ if\(!key\) return null;/, 'snapshot only while unlocked');
const snapLine = app.split('\n').find(l => l.includes('snapshot(){ if(!key)') && l.includes('status:b.status'));
assert.ok(snapLine && !snapLine.includes('author'), 'snapshot exposes no field the panel does not use');
/* Follow-up digest delta: due-date watch, forgotten shelf, draft. */
const follow = T.classify([
  { id: 'overdue', title: 'Overdue Loan', status: 'reading', added: now - 60 * DAY, lastRead: now - DAY,
    dueDate: '2026-12-21', progress: { percent: 40 }, highlights: [] },
  { id: 'soon', title: 'Due Soon', status: 'reading', added: now - 60 * DAY, lastRead: now,
    dueDate: '2026-12-25', progress: { percent: 80 }, highlights: [] },
  { id: 'later', title: 'Due Later', status: 'reading', added: now - 60 * DAY, lastRead: now,
    dueDate: '2027-02-01', progress: { percent: 10 }, highlights: [] },
  { id: 'finished-due', title: 'Finished Due', status: 'finished', added: now - 60 * DAY, lastRead: now - DAY,
    dueDate: '2026-12-01', progress: { percent: 100 }, highlights: [] },
  { id: 'forgotten', title: 'Forgotten Shelf', status: 'unread', added: now - 45 * DAY, lastRead: 0,
    progress: { percent: 0 }, highlights: [] },
  { id: 'bad-date', title: 'Bad Date', status: 'reading', added: now - DAY, lastRead: now,
    dueDate: 'next week', progress: { percent: 5 }, highlights: [] }
], now);
assert.equal(follow.needs[0].id, 'overdue', 'most overdue due-date first');
assert.match(follow.needs[0].summary, /Overdue — due back 2 days ago/);
assert.match(follow.needs[0].why, /Renew it, return it, or finish it/);
assert.match(follow.needs.find(i => i.id === 'soon').summary, /Due back in 2 days/);
assert.ok(!follow.needs.some(i => i.id === 'later'), 'far due date is not a follow-up yet');
assert.ok(follow.low.some(i => i.id === 'finished-due'), 'finished book never chased for its due date');
assert.ok(!JSON.stringify(follow).includes('NaN'), 'malformed due date never yields NaN');
const forgot = follow.worth.find(i => i.id === 'forgotten');
assert.ok(forgot && /Forgotten on the shelf/.test(forgot.summary) && /45 days ago/.test(forgot.why));
const draft = T.progressDraft([{ id: 'overdue', title: 'Overdue Loan', status: 'reading',
  added: now - 60 * DAY, lastRead: now - DAY, dueDate: '2026-12-21',
  progress: { percent: 40 }, highlights: [] }], now);
assert.match(draft, /Overdue Loan/);
assert.match(draft, /Draft only — edit before sharing; the app sends nothing/);
assert.doesNotMatch(src, /sendBeacon|navigator\.share/);
console.log('library-triage ok');
