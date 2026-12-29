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
assert.match(piles.needs.find(i => i.id === 'due').summary, /1 highlight due for recall/);
assert.match(piles.needs.find(i => i.id === 'stalled').why, /21 days ago/);
assert.ok(piles.worth.some(i => i.id === 'warm' && /momentum is warm/.test(i.why)));
assert.ok(piles.worth.some(i => i.id === 'marked'));
assert.ok(piles.worth.some(i => i.id === 'fresh' && /210 pages/.test(i.summary)));
assert.match(piles.low[0].summary, /Finished · 1 highlight kept/);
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
const lockPrefix = app.slice(app.indexOf('async function lock() {')).split(/\bawait\b/,1)[0];
assert.match(lockPrefix, /^async function lock\(\) \{\s*window\.ThingsTriageOwner=null;/, 'owner invalidated first on lock');
assert.match(lockPrefix, /window\.ThingsLibraryTriage\?\.reset\(\);/, 'triage reset before any await on lock');
assert.match(lockPrefix, /clearBackupDialog\(\);/, 'backup recovery and visit cleared before any await on lock');
assert.match(lockPrefix, /if\(proofGate%2\)proofGate\+\+;window\.ReadingProof\?\.reset\(\);/, 'proof gate invalidated before any await on lock');
assert.match(app, /window\.ThingsTriageOwner=\{\}/, 'fresh opaque owner on unlock');
assert.doesNotMatch(app, /ThingsTriageSource/, 'triage snapshot bridge stays lazy');
const snapLine = app.split('\n').find(l => l.includes('snapshot(){ if(!key)') && l.includes('status:b.status'));
assert.equal(snapLine, undefined, 'no eager triage snapshot exposes book fields');
const more = T.classify([
  {id:'zero',status:'reading',progress:{percent:0},lastRead:now-14*DAY},
  {id:'unknown',status:'reading',progress:{percent:20}},
  {id:'future',status:'reading',progress:{percent:30},lastRead:now+DAY},
  {id:'future-added',status:'unread',added:now+DAY},
  {id:'invalid-date',status:'finished',highlights:[{text:'quote',recallDue:'2026-02-30'}]},
  {id:'note-only',status:'finished',highlights:[{note:'not a highlight',recallDue:'2026-12-20'}]},
  {id:'valid-date',status:'finished',highlights:[{text:'quote',recallDue:'2026-12-20'}]},
],now);
assert.ok(more.needs.some(x=>x.id==='zero'));
assert.ok(more.needs.some(x=>x.id==='valid-date'));
assert.equal(more.needs.length,2);
for(const id of ['unknown','future'])assert.match(more.worth.find(x=>x.id===id).why,/date unknown/);
assert.doesNotMatch(more.worth.find(x=>x.id==='future-added').why,/Added this week/);
assert.doesNotMatch(more.low.find(x=>x.id==='note-only').summary,/highlight/);
let owner={}, records=[{id:'same',title:'Synthetic A',highlights:[{text:'quote',note:'private-not-returned'}]}], opens=[];
const source=T.makeSource(()=>owner,()=>owner&&records,id=>opens.push(id));
let view=source.snapshot()[0];
assert.doesNotMatch(JSON.stringify(view),/private-not-returned|quote/);
assert.equal(source.open(view.token),true);assert.equal(source.open(view.token),false);
view=source.snapshot()[0];records[0].title='Synthetic changed';assert.equal(source.open(view.token),false);
view=source.snapshot()[0];records=[{...records[0]}];assert.equal(source.open(view.token),false);
view=source.snapshot()[0];owner=null;assert.equal(source.snapshot(),null);assert.equal(source.open(view.token),false);
owner={};view=source.snapshot()[0];owner={};assert.equal(source.open(view.token),false);
assert.deepEqual(opens,['same']);
console.log('library-triage owner, exact record, one-time token, timestamp and recall truth ok');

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
// The import record initializes neither progress nor lastRead.
const imported={id:'imported',title:'Never opened',status:'unread',added:now-30*DAY,highlights:[]};
records=[imported];owner={};
assert.match(T.classify(source.snapshot(),now).worth[0].summary,/Forgotten on the shelf/);
for(const progress of [{},{percent:'0'},{percent:NaN},{percent:-1},0,false,'']) {
  records=[{...imported,progress}];
  assert.doesNotMatch(T.classify(source.snapshot(),now).worth[0].summary,/never opened/);
}
records=[{...imported,lastRead:now-DAY}];
assert.doesNotMatch(T.classify(source.snapshot(),now).worth[0].summary,/never opened/);
const draft = T.progressDraft([{ id: 'overdue', title: 'Overdue Loan', status: 'reading',
  added: now - 60 * DAY, lastRead: now - DAY, dueDate: '2026-12-21',
  progress: { percent: 40 }, highlights: [] }], now);
assert.match(draft, /Overdue Loan/);
assert.match(draft, /Draft only — edit before sharing; the app sends nothing/);
assert.doesNotMatch(src, /sendBeacon|navigator\.share/);

const invalidDays = ['2026-02-30','2026-04-31','2025-02-29','2026-00-01','2026-13-01'];
for (const dueDate of invalidDays) assert.equal(T.classify([{id:'bad',status:'unread',dueDate}],now).needs.length,0,dueDate);
owner={}; records=[{id:'due-signature',dueDate:'2026-12-24'}]; view=source.snapshot()[0];
assert.equal(view.dueDate,'2026-12-24');records[0].dueDate='2026-12-25';assert.equal(source.open(view.token),false);
assert.doesNotMatch(T.classify([{id:'future',status:'unread',added:now-45*DAY,lastRead:now+DAY,progress:{percent:0}}],now).worth[0].summary,/never opened/);
console.log('library-triage digest, valid civil dates, due-date signature ok');
