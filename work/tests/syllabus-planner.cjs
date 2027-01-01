'use strict';
const assert = require('assert');
const fs = require('fs');
const Planner = require('../../outputs/ThingsBook/vendor/syllabus-planner.js');

const today = new Date(2026, 11, 23); // Dec 23, 2026

// Parse: month-name, ISO, numeric, page ranges; headers skipped.
const parsed = Planner.parseSyllabus([
  'Course schedule',
  'Jan 12 — Church Fathers, pp. 7-31',
  '2027-01-18 Essay due: first paper',
  '1/20/2027 Read chapter 4, pages 40 to 58',
  'Read the introduction sometime',
  'Week 3: 26 Jan 2027 — pp. 43–63',
].join('\n'), today);
assert.equal(parsed.items.length, 4, 'four dated readings');
assert.deepEqual(parsed.items.map(i => i.due),
  ['2027-01-12', '2027-01-18', '2027-01-20', '2027-01-26'], 'sorted, December paste rolls January to next year');
assert.equal(parsed.items[0].title, 'Church Fathers');
assert.deepEqual(parsed.items[0].pages, { from: 7, to: 31 });
assert.deepEqual(parsed.items[2].pages, { from: 40, to: 58 });
assert.equal(parsed.undated.length, 1, 'undated reading shown, not scheduled');
assert.equal(parsed.undated[0].due, null);
assert.equal(parsed.skipped, 1, 'header counted skipped, never invented');

// No date is ever guessed from a weekday or a bare chapter.
assert.equal(Planner.parseSyllabus('Read chapter 3 by Friday', today).items.length, 0);
assert.equal(Planner.parseSyllabus('Feb 30 — impossible, pp. 1-9', today).items.length, 0,
  'impossible date refused, not rolled into March');
// Numeric day/month only when first number cannot be a month.
assert.equal(Planner.parseSyllabus('20/1/2027 — pp. 1-9', today).items[0].due, '2027-01-20');

// Sessions: split by pages/day, last session the day before due.
const plan = Planner.proposePlan(parsed.items, today, 15);
assert.deepEqual(plan[0].sessions.map(s => [s.date, s.label]),
  [['2027-01-10', 'pp. 7–19'], ['2027-01-11', 'pp. 20–31']],
  '25 pages at 15/day = two sessions ending the day before due');
assert.equal(plan[1].sessions.length, 1, 'unknown length is one honest session');
assert.match(plan[1].sessions[0].label, /length unknown/);
assert.equal(plan[1].sessions[0].date, '2027-01-17');

// Due today and overdue stay today and say so.
const urgent = Planner.proposePlan([
  { title: 'Today', due: '2026-12-23', pages: { from: 1, to: 30 } },
  { title: 'Late', due: '2026-12-20', pages: null },
], today, 15);
assert.ok(urgent[0].sessions.every(s => s.date === '2026-12-23'), 'due today reads today');
assert.equal(urgent[1].overdue, true);
assert.match(urgent[1].sessions[0].label, /Overdue/);

// Saved shape is cleaned: malformed entries dropped, caps held.
const clean = Planner.cleanPlan({ approvedAt: 'x', items: [
  { title: 'Ok', due: '2027-01-12', pages: { from: 7, to: 31 }, sessions: [{ date: '2027-01-11', label: 'pp. 7–31' }], done: false },
  { title: '', due: '2027-01-12', sessions: [] },
  { title: 'Bad date', due: 'soon', sessions: [] },
  { title: 'Markup', due: '2027-01-13', sessions: [{ date: 'nope', label: '<b>x</b>' }] },
] });
assert.equal(clean.items.length, 2);
assert.equal(clean.items[1].sessions.length, 0, 'malformed session dropped');
assert.equal(Planner.cleanPlan(null), null);
assert.equal(Planner.cleanPlan({ items: 'no' }), null);

// Next session skips done and past work.
assert.deepEqual(Planner.nextSession(clean, today),
  { date: '2027-01-11', label: 'pp. 7–31', title: 'Ok', due: '2027-01-12' });
clean.items[0].done = true;
assert.equal(Planner.nextSession(clean, today), null);

// Wiring: approve-first UI, sealed store only, no plaintext plan storage,
// no network/model in the module, voice code untouched by this slice.
const html = fs.readFileSync('outputs/ThingsBook/index.html', 'utf8');
const app = fs.readFileSync('outputs/ThingsBook/app.js', 'utf8');
const mod = fs.readFileSync('outputs/ThingsBook/vendor/syllabus-planner.js', 'utf8');
assert(!html.includes('vendor/syllabus-planner.js'), 'planner lazy-loaded, not eager JS');
assert(app.includes("sc.src = 'vendor/syllabus-planner.js'"), 'planner loads on first library render');
assert(html.includes('id="syllabus-planner"'), 'planner section in library');
assert(mod.includes('Preview plan — saves nothing'), 'preview says it saves nothing');
assert(mod.includes('Approve & save selected'), 'explicit approval gate');
assert(mod.includes('Nothing is saved yet'), 'proposal state is plain');
assert(!/localStorage/.test(mod), 'plan never in plaintext localStorage');
assert(!/fetch\(|XMLHttpRequest/.test(mod), 'parsing is local, no network');
assert(app.includes('await ThingsVault.sealJSON(plan,vaultKey)') && app.includes('syllabusPlanSealed:sealed'), 'approved plan sealed with library key');
assert(app.includes('ThingsSyllabusPlanner?.refresh'), 'library render refreshes planner after unlock');
assert(!/innerHTML/.test(mod), 'syllabus text rendered as text, never markup');
assert(app.includes('ThingsSyllabusPlanner?.reset'), 'locking drops the plan from memory');

// Review fixes: even split never reverses, long plans keep every
// previewed session, lock invalidates a pending load.
const tight = Planner.proposeSessions({ title: 'T', due: '2026-12-29', pages: { from: 1, to: 10 } }, today, 1);
assert.equal(tight.length, 6);
assert.ok(tight.every(x => x.from <= x.to), 'no reversed ranges');
assert.equal(tight[0].from, 1); assert.equal(tight[tight.length - 1].to, 10);
assert.equal(tight.reduce((n, x) => n + (x.to - x.from + 1), 0), 10, 'every page exactly once');
const long = Planner.proposePlan([{ title: 'Long', due: '2027-12-31', pages: { from: 1, to: 500 } }], today, 1)[0];
assert.ok(long.sessions.length > 120, 'long reading previews many sessions');
assert.equal(Planner.cleanPlan({ items: [long] }).items[0].sessions.length, long.sessions.length,
  'approving saves every previewed session, none silently dropped');
assert(mod.includes('gen !== generation'), 'lock during load cannot resurrect the plan');
assert(mod.includes('if (draft) area.value = draft'), 'draft survives a done-toggle re-render');
assert(mod.includes('enqueueSave'), 'done-toggle saves serialize, concurrent ticks cannot revert each other');

assert.equal(Planner.parseSyllabus('Augustine, pp. 7-31', today).undated.length, 1,
  'undated reading with abbreviated page range is shown, not skipped');
assert((mod.match(/enqueueSave/g) || []).length >= 4, 'toggle, removal and approve all serialize');

assert.equal(Planner.parseSyllabus('Feb 29 — Read Augustine, pp. 7-31', new Date(2027, 11, 23)).items[0].due,
  '2028-02-29', 'leap-day syllabus rolls to the leap year, shown in preview');
assert(mod.includes('boundTitle'), 'queued tick is bound to the reading it was clicked on');

console.log('syllabus-planner: all checks passed');

// Execute the actual bridge against deferred crypto and storage, with synthetic
// identity objects (never a real key). A stale save must reject, not target
// the next vault or republish old settings after transaction completion.
const vm = require('node:vm');
(async () => {
  const bridge = app.slice(app.indexOf('async function writeSyllabusPlan'), app.indexOf('// Shelf lifecycle'));
  const context = {key:{id:1}, db:{id:1}, config:{id:1}, window:{}, writes:[], books:[], shelves:[],
    saveShelves:async()=>{}, updateBook:async()=>{}, render:()=>{}, toast:()=>{}, deleteBooks:()=>{},
    ThingsVault:{sealJSON:()=>new Promise(resolve=>{context.finishSeal=resolve;})},
    transaction:(_stores, fn)=>new Promise(resolve=>{fn({objectStore:()=>({put:v=>context.writes.push(v)})});context.finishWrite=resolve;})};
  vm.createContext(context); vm.runInContext(bridge,context);
  const first = context.window.ThingsSyllabusStore.save({items:[]});
  context.key={id:2}; context.config={id:2}; context.finishSeal('cipher');
  await assert.rejects(first); assert.equal(context.writes.length,0);
  const second = context.window.ThingsSyllabusStore.save({items:[]});
  context.finishSeal('newcipher'); await new Promise(resolve=>setImmediate(resolve));
  assert.equal(context.writes.length,1); assert.equal(context.writes[0].id,2);
  context.key={id:3}; context.config={id:3}; context.finishWrite();
  await assert.rejects(second); assert.equal(context.config.id,3);
  context.key=null;
  await assert.rejects(context.window.ThingsSyllabusStore.clear());
  console.log('syllabus bridge: stale encryption/write rejected');
})().catch(e=>{console.error(e);process.exitCode=1;});

// A transaction already issued before lock can durably finish afterwards.
// Reopen must use that durable vault record, not the rejected old callback.
(async () => {
  const bridge = app.slice(app.indexOf('async function writeSyllabusPlan'), app.indexOf('// Shelf lifecycle'));
  const lifecycle = app.slice(app.indexOf('async function lock()'), app.indexOf('function bookButton('));
  const nodes = new Map();
  const fakePlan = {items:[{title:'synthetic old plan'}]};
  const original = {salt:[],check:{iv:[]},library:'synthetic shelves',syllabusPlanSealed:fakePlan};
  let durable=original, commit, failCommit, reads=0, backupDialogClears=0;
  // The lifecycle slice excludes the real presentation helper, defined later in app.js.
  assert(app.includes('function clearBackupDialog(){'), 'backup dialog reset helper exists in production');
  const context={proofGate:0,key:{owner:1},config:original,db:{transaction:()=>({objectStore:()=>({get:k=>{if(k==='vault'){reads++;return durable;}return 'remembered';}})})},window:{},busy:false,pendingLock:null,pendingBackup:null,hasDeviceAccess:true,metadataQueue:Promise.resolve(),settingsChain:Promise.resolve(),accountSyncDeleted:new Map(),accountSyncAliases:{},accountSyncKnownShelves:[],accountSyncDuplicates:[],saveShelves:async()=>{},updateBook:async()=>{},deleteBooks:()=>{}, readerUrl:null,books:[],shelves:[],activeBook:null,searchTimer:null,idleTimer:null,libraryNeedsRender:false,storagePreview:0,filter:'all',tagFilter:'',
    document:{querySelectorAll:()=>[]},$:id=>{if(!nodes.has(id))nodes.set(id,{value:'',replaceChildren(){},reset(){},focus(){}});return nodes.get(id);},
    clearBackupDialog(){backupDialogClears++;},cancelImport(){},closeReader:async()=>{},clearTimeout(){},gateState(){},toast(){},restoreVoiceSettings(){},render(){},resetIdle(){}, navigator:{},
    request:async x=>x,dbGet:async(_store,k)=>{if(k==='vault'){reads++;return durable;}return 'remembered';},liveDb:async()=>{if(!context.db)await context.openDb();},openDb:async()=>{},ThingsDeviceAccess:{open:async()=>({owner:2})},ThingsVault:{sealJSON:async p=>p},
    decoder:{decode:()=> 'ThingsBook vault v1'},unseal:async()=>null,readJSON:async x=>x==='synthetic shelves'?[{id:'s',name:'S'}]:x,
    allMetadata:async()=>[],removeOrphanChunks:async()=>{},removeOrphanRecognizedText:async()=>{},migrateBooks:async()=>{},tidyBookDetails(){},fingerprintBooks(){},storageError:e=>String(e),
    transaction:(_stores,fn)=>new Promise((resolve,reject)=>{let updated;fn({objectStore:()=>({put:v=>{updated=v;}})});commit=()=>{durable=updated;resolve();};failCommit=()=>reject(new Error('synthetic storage refusal'));})};
  vm.createContext(context);vm.runInContext(bridge+'\n'+lifecycle,context);
  const pending=context.window.ThingsSyllabusStore.clear();
  const rejected=assert.rejects(pending);
  assert.equal(typeof commit,'function');
  await context.lock();
  assert.equal(backupDialogClears,1,'lock calls the backup dialog presentation reset');
  assert.equal(context.key,null);
  commit(); await rejected;
  assert.equal(durable.syllabusPlanSealed,null);
  assert.equal(context.config.syllabusPlanSealed,fakePlan,'late callback does not republish settings');
  await context.unlock({preventDefault(){}});
  assert.equal(await context.window.ThingsSyllabusStore.load(),null,'ordinary reopen honors the committed clear');
  assert.equal(reads,1,'reopen reads durable vault settings exactly once');
  // Approved save and completion tick have the same durable semantics.
  for(const title of ['synthetic approved plan','synthetic completed plan']){
    const plan={items:[{title,done:title.includes('completed')}]};
    const pending=context.window.ThingsSyllabusStore.save(plan);
    const rejected=assert.rejects(pending);
    await new Promise(resolve=>setImmediate(resolve));
    await context.lock();
    commit(); await rejected;
    assert.equal(durable.syllabusPlanSealed,plan);
    await context.unlock({preventDefault(){}});
    assert.equal(await context.window.ThingsSyllabusStore.load(),plan);
  }
  assert.equal(reads,3);
  const prior=durable.syllabusPlanSealed;
  const failed=context.window.ThingsSyllabusStore.clear();const failedResult=assert.rejects(failed);
  await context.lock(); failCommit(); await failedResult;
  await context.unlock({preventDefault(){}});
  assert.equal(await context.window.ThingsSyllabusStore.load(),prior,'failed transaction leaves durable plan intact');
  await context.lock();
  durable=null;
  await context.unlock({preventDefault(){}});
  assert.equal(context.key,null,'missing durable existing vault cannot create a new one');
  assert.match(nodes.get('gate-error').textContent,/library settings/i);
  // A pending backup is a separately selected source; cancel its restore
  // without reading the missing durable vault or modifying either source.
  const backupConfig={...original,syllabusPlanSealed:{items:[{title:'synthetic backup'}]}};
  context.pendingBackup={config:backupConfig,books:[]};
  nodes.get('password').value='synthetic backup password';
  context.derive=async()=>({owner:3});context.encoder={encode:x=>x};
  context.seal=async x=>x;context.ThingsStorage={payload:()=>0};
  context.confirmStorage=async()=>false;
  const beforeRestoreReads=reads;
  await context.unlock({preventDefault(){}});
  assert.equal(reads,beforeRestoreReads,'backup restore does not read ordinary vault settings');
  assert.equal(context.pendingBackup.config,backupConfig);
  assert.match(nodes.get('gate-error').textContent,/Restore cancelled/);
  assert.equal(context.key,null);
  console.log('syllabus durable reopen: late clear remains cleared, missing settings refused');
})().catch(e=>{console.error(e);process.exitCode=1;});
