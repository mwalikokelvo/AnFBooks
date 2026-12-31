'use strict';
// Writing course companion: syllabus order, pace schedule, manuscript word
// goal, original practice prompts (EN/ES), critique packet export. No
// lecture media is bundled; official links only.
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path');
const root = path.resolve(__dirname, '../..');
const read = name => fs.readFileSync(path.join(root, name), 'utf8');
const m = require(path.join(root, 'outputs/ThingsBook/vendor/writing-course.js'));

// Union preservation: main's window-wide drag-and-drop must survive
// beside the writing-course wiring (overlay, depth, locked/busy toasts).
const appSource = read('outputs/ThingsBook/app.js');
assert.match(appSource, /drop-overlay/, 'drop overlay wiring survives');
assert.match(appSource, /dragDepth/, 'drag depth tracking survives');
assert.match(appSource, /Unlock first, then drop the books again/, 'locked drop toast survives');
assert.match(appSource, /writing-course.*openWritingCourse/, 'writing course wiring present');

// Syllabus: 16 entries, lectures #1-#12 plus .5 Q&As, unique ids, both languages.
assert.equal(m.LECTURES.length, 16);
assert.equal(new Set(m.LECTURES.map(l => l.id)).size, 16);
assert.ok(m.LECTURES.every(l => l.title && l.prompt.length > 30 && l.promptEs.length > 30));
assert.deepEqual([...new Set(m.LECTURES.map(l => l.unit))],
  ['Foundations', 'Plot', 'Character', 'World', 'Publishing', 'Ending']);
// Official links only; no media hosts, no bundled lecture content.
assert.match(m.LINKS.playlist2025, /^https:\/\/www\.youtube\.com\/playlist\?list=/);
assert.ok(Object.values(m.LINKS).every(u => /^https:\/\//.test(u)), 'https only');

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

// --- Review HOLD fixes -------------------------------------------------
// All five official links are https and pinned exactly in both shells.
assert.ok(Object.values(m.LINKS).every(u => u.startsWith('https://')), 'no http downgrade link');
const desktopLinks = read('work/thingsbook-desktop/external-links.cjs');
const androidLinks = read('outputs/ThingsBook/android/java/com/thingsbook/library/MainActivity.java');
for (const u of Object.values(m.LINKS)) {
  assert.ok(desktopLinks.includes(`'${u}'`), `desktop pins ${u}`);
  assert.ok(androidLinks.includes(`"${u}"`), `android pins ${u}`);
}
// Non-date done values are dropped, not displayed as a done date.
assert.deepEqual(m.normalizeState({ done: { l01: 'not-a-date!!', l02: '2027-01-04' } }).done, { l02: '2027-01-04' });
// Sprint logs the delta only: repeat finish of the same draft adds 0.
{
  const draft = 'word '.repeat(500);
  let r = m.logSprint({ log: [] }, 500, draft, 'l01', '2027-01-05');
  assert.equal(r.words, 0); assert.equal(m.progress(r.state).words, 0);
  r = m.logSprint(r.state, 500, draft + 'new '.repeat(120), 'l01', '2027-01-05');
  assert.equal(r.words, 120); assert.equal(m.progress(r.state).words, 120);
  r = m.logSprint(r.state, 620, draft + 'new '.repeat(120), 'l01', '2027-01-06');
  assert.equal(r.words, 0); assert.equal(m.progress(r.state).words, 120, 'no double-count');
  assert.equal(m.logSprint({}, 10, 'only three words', 'l01').words, 0, 'deleting never logs negative');
}
// Legacy parse: corrupt is named, never a silent fresh state.
assert.equal(m.parseLegacy('{broken').kind, 'corrupt');
assert.equal(m.parseLegacy('[1]').kind, 'corrupt');
assert.equal(m.parseLegacy(JSON.stringify({ drafts: { l01: 'kept' } })).state.drafts.l01, 'kept');
// Migration merge preserves every draft/note, incl. same-lecture clashes.
{
  const merged = m.mergeLegacy(
    { drafts: { l01: 'sealed draft' }, notes: { l01: 'sealed note' }, log: [{ date: '2027-01-05', words: 100, lecture: 'l01' }] },
    { drafts: { l01: 'legacy draft', l02: 'second draft' }, notes: { l01: 'legacy note' },
      done: { l02: '2027-01-06' }, log: [{ date: '2027-01-05', words: 100, lecture: 'l01' }, { date: '2027-01-06', words: 50, lecture: 'l02' }] });
  assert.match(merged.drafts.l01, /sealed draft/); assert.match(merged.drafts.l01, /legacy draft/);
  assert.equal(merged.drafts.l02, 'second draft');
  assert.match(merged.notes.l01, /sealed note/); assert.match(merged.notes.l01, /legacy note/);
  assert.equal(merged.done.l02, '2027-01-06');
  assert.equal(m.progress(merged).words, 150, 'identical log entries not duplicated');
}
// Sealed store wiring: bridge in app.js, lock reset, no plaintext writes.
const vendor = read('outputs/ThingsBook/vendor/writing-course.js');
assert.ok(!/\.setItem\(/.test(vendor), 'module never writes plaintext storage');
assert.match(app, /ThingsWritingCourseStore=\{owner:\(\)=>key/);
assert.match(app, /ThingsVault\.sealJSON\(s,k\)/);
assert.match(app, /writingCourseSealed:sealed/);
assert.match(app, /ThingsWritingCourse\?\.reset\?\.\(\)/, 'lock resets the panel');
assert.match(read('outputs/ThingsBook/vendor/backup.js'), /'writingCourseSealed'/, 'encrypted backup carries sealed course');
assert.ok(!/openBtn\.addEventListener/.test(vendor), 'single opener: app.js owns the button');
assert.match(vendor, /!dialog\.open/, 'double showModal guarded');
assert.ok(vendor.indexOf('await save()') < vendor.indexOf('legacy.removeItem(KEY)'),
  'plain copy removed only after sealed save + read-back verify');

// Fake-DOM journey: sealed load, owner-fenced save, save-failure receipt,
// corrupt fail-closed, legacy migration, lock reset, sprint delta, and
// reopening an open dialog.
class FakeEl {
  constructor(tag) { this.tagName = tag; this.children = []; this.dataset = {}; this.style = {};
    this.listeners = {}; this._text = ''; this.value = ''; this.open = false; }
  set textContent(v) { this._text = String(v); if (!v) this.children = []; }
  get textContent() { return this._text + this.children.map(c => c.textContent || '').join(''); }
  append(...nodes) { for (const n of nodes) this.appendChild(n); }
  appendChild(n) { n.parent = this; this.children.push(n); return n; }
  addEventListener(t, fn) { (this.listeners[t] = this.listeners[t] || []).push(fn); }
  dispatch(t) { for (const fn of this.listeners[t] || []) fn(); }
  setAttribute(k, v) { this[k] = v; }
  remove() { if (this.parent) this.parent.children = this.parent.children.filter(c => c !== this); }
  focus() { this.focused = true; }
  showModal() { if (this.open) throw new Error('InvalidStateError'); this.open = true; this.shown = (this.shown || 0) + 1; }
  close() { this.open = false; }
  querySelector(sel) {
    const mm = sel.match(/\[data-status="([^"]+)"\]/);
    const walk = n => { for (const c of n.children || []) { if (mm && c.dataset && c.dataset.status === mm[1]) return c; const r = walk(c); if (r) return r; } return null; };
    return walk(this);
  }
}
function fakeDoc() {
  const panel = new FakeEl('div'), dialog = new FakeEl('dialog');
  const byId = { 'writing-course-panel': panel, 'writing-course-dialog': dialog };
  return { panel, dialog, body: new FakeEl('body'),
    getElementById: id => byId[id] || null,
    createElement: tag => new FakeEl(tag),
    createTextNode: text => ({ textContent: text, children: [] }) };
}
const tick = async () => { for (let i = 0; i < 8; i++) await new Promise(r => setImmediate(r)); };
const findAll = (node, pred, out = []) => { for (const c of node.children || []) { if (pred(c)) out.push(c); findAll(c, pred, out); } return out; };
const fakeLegacy = raw => ({ raw, getItem() { return this.raw; }, removeItem() { this.raw = null; } });

(async () => {
  // Bounded editor: a rejected paste never changes accepted words, save, or export.
  {
    const clone = s => JSON.parse(JSON.stringify(s));
    let saved = { drafts: { l01: 'A short scene.' }, notes: { l01: 'Una nota.' } };
    const writes = []; let release;
    const pending = new Promise(r => { release = r; });
    const store = { owner: () => 'synthetic-owner', load: async () => clone(saved),
      save: async s => { const snapshot = clone(s); writes.push(snapshot); if (writes.length === 1) await pending; saved = snapshot; } };
    const doc = fakeDoc(); m.mount(doc, { store, legacy: fakeLegacy(null) }); await tick();
    const field = (d, name) => findAll(d.panel, n => n.dataset && n.dataset[name] === 'l01')[0];
    const draft = field(doc, 'draft'), notes = field(doc, 'notes');
    const dMax = 'd'.repeat(19998) + '😀', nMax = 'ñ'.repeat(3998) + '😀';
    assert.equal(dMax.length, 20000); assert.equal(nMax.length, 4000);
    draft.value = dMax; draft.dispatch('input');
    assert.equal(draft.value, dMax); assert.equal(writes.length, 1);
    draft.value = dMax + 'z'; draft.dispatch('input');
    assert.equal(draft.value, dMax, 'oversized draft restores prior accepted text');
    assert.match(field(doc,'draftLimit').textContent, /Draft edit not saved/);
    notes.value = nMax; notes.dispatch('input');
    notes.value = nMax + 'z'; notes.dispatch('input');
    assert.equal(notes.value, nMax, 'oversized note restores prior accepted text');
    notes.dispatch('change');
    assert.match(field(doc,'noteLimit').textContent, /Note edit not saved/);
    assert.equal(writes.length, 1, 'no extra save while first accepted edit is pending');
    release(); await tick();
    assert.equal(writes.length, 2, 'only accepted draft and note persisted');
    assert.equal(saved.drafts.l01, dMax); assert.equal(saved.notes.l01, nMax);
    assert.match(field(doc,'draftLimit').textContent, /Draft edit not saved/);
    assert.match(field(doc,'noteLimit').textContent, /Note edit not saved/);
    const journal = m.exportMarkdown(saved);
    assert.ok(journal.includes(dMax) && journal.includes(nMax));
    assert.ok(!journal.includes(dMax+'z') && !journal.includes(nMax+'z'));
    m.reset(); const reopened = fakeDoc(); m.mount(reopened,{store,legacy:fakeLegacy(null)}); await tick();
    assert.equal(field(reopened,'draft').value, dMax); assert.equal(field(reopened,'notes').value, nMax);
    const d2 = field(reopened,'draft'), n2 = field(reopened,'notes');
    // Reject when only a supplementary character crosses the cap (one unit over).
    d2.value = 'd'.repeat(19999)+'😀'; d2.dispatch('input');
    n2.value = 'ñ'.repeat(3999)+'😀'; n2.dispatch('change');
    assert.equal(d2.value,dMax); assert.equal(n2.value,nMax); await tick();
    assert.equal(writes.length,2);
    d2.value='Ordinary short scene.'; d2.dispatch('input');
    n2.value='Otra nota breve.'; n2.dispatch('change'); await tick();
    assert.equal(saved.drafts.l01,d2.value); assert.equal(saved.notes.l01,n2.value);
    assert.doesNotMatch(field(reopened,'draftLimit').textContent,/not saved/);
    assert.doesNotMatch(field(reopened,'noteLimit').textContent,/not saved/);
    const before = m.progress(saved).words;
    field(reopened,'sprint').dispatch('click');
    d2.value = 'word '.repeat(4001); d2.dispatch('input');
    assert.equal(d2.value,'Ordinary short scene.');
    field(reopened,'sprint').dispatch('click'); await tick();
    assert.equal(m.progress(saved).words,before,'rejected extra writing never counts toward sprint');
    assert.match(field(reopened,'draftLimit').textContent,/Draft edit not saved/,'warning survives sprint rerender');
    m.reset();
  }
  // Sealed draft renders; typing saves through the owner-fenced bridge.
  {
    const doc = fakeDoc(); let saved = null, loadOwner = null, saveOwner = null;
    const store = { owner: () => 'owner-1',
      load: async o => { loadOwner = o; return { drafts: { l01: 'Sealed draft words' } }; },
      save: async (s, o) => { saveOwner = o; saved = s; } };
    m.mount(doc, { store, legacy: fakeLegacy(null) }); await tick();
    assert.equal(loadOwner, 'owner-1');
    const draft = findAll(doc.panel, n => n.dataset && n.dataset.draft === 'l01')[0];
    assert.equal(draft.value, 'Sealed draft words');
    draft.value = 'Sealed draft words plus more'; draft.dispatch('input'); await tick();
    assert.equal(saveOwner, 'owner-1');
    assert.equal(saved.drafts.l01, 'Sealed draft words plus more');
    assert.match(doc.panel.textContent, /Saved, sealed with your library key/);
    // Lock reset: panel DOM and dialog cleared, draft gone from view.
    doc.dialog.open = true; m.reset();
    assert.equal(doc.panel.children.length, 0); assert.equal(doc.dialog.open, false);
    assert.ok(!doc.panel.textContent.includes('Sealed draft'));
  }
  // Save failure is a visible receipt, never swallowed.
  {
    const doc = fakeDoc();
    const store = { owner: () => 'o', load: async () => ({}),
      save: async () => { throw new Error('quota'); } };
    m.mount(doc, { store, legacy: fakeLegacy(null) }); await tick();
    const draft = findAll(doc.panel, n => n.dataset && n.dataset.draft === 'l01')[0];
    draft.value = 'unsaved manuscript'; draft.dispatch('input'); await tick();
    assert.match(doc.panel.textContent, /Could NOT save/);
    m.reset();
  }
  // Corrupt sealed record: fail closed, no editor, no overwrite save.
  {
    const doc = fakeDoc(); let saves = 0;
    const store = { owner: () => 'o', load: async () => { throw new Error('bad seal'); },
      save: async () => { saves++; } };
    m.mount(doc, { store, legacy: fakeLegacy(null) }); await tick();
    assert.match(doc.panel.textContent, /could not be opened/);
    assert.match(doc.panel.textContent, /Nothing was overwritten/);
    assert.equal(findAll(doc.panel, n => n.dataset && n.dataset.draft).length, 0);
    assert.equal(saves, 0);
    m.reset();
  }
  // Locked (no bridge): honest message, nothing readable or writable.
  {
    const doc = fakeDoc();
    m.mount(doc, { store: null, legacy: fakeLegacy(null) }); await tick();
    assert.match(doc.panel.textContent, /Open your library first/);
    assert.equal(findAll(doc.panel, n => n.dataset && n.dataset.draft).length, 0);
    m.reset();
  }
  // Legacy migration: preserved, verified, plain copy removed after.
  {
    const doc = fakeDoc(); let sealed = { drafts: { l01: 'sealed words' } };
    const legacy = fakeLegacy(JSON.stringify(
      { drafts: { l01: 'legacy words', l02: 'second lecture draft' }, notes: { l01: 'old note' } }));
    const store = { owner: () => 'o', load: async () => sealed,
      save: async s => { sealed = s; } };
    m.mount(doc, { store, legacy }); await tick();
    assert.ok(!doc.panel.textContent.includes('legacy words'), 'not auto-attributed before the user chooses');
    const move = findAll(doc.panel, n => n.id === 'writing-course-migrate')[0];
    assert.ok(move, 'migration offered');
    move.dispatch('click'); await tick();
    assert.equal(legacy.raw, null, 'plain copy removed after verified sealed save');
    assert.match(sealed.drafts.l01, /sealed words/); assert.match(sealed.drafts.l01, /legacy words/);
    assert.equal(sealed.drafts.l02, 'second lecture draft');
    assert.equal(sealed.notes.l01, 'old note');
    assert.match(doc.panel.textContent, /Moved into sealed storage and verified/);
    m.reset();
  }
  // Corrupt legacy: named, left as found, sealed course still usable.
  {
    const doc = fakeDoc(); const legacy = fakeLegacy('{broken json');
    const store = { owner: () => 'o', load: async () => ({ drafts: { l01: 'still here' } }), save: async () => {} };
    m.mount(doc, { store, legacy }); await tick();
    assert.match(doc.panel.textContent, /could not be read \(it is damaged\)/);
    assert.equal(legacy.raw, '{broken json', 'corrupt plain copy untouched');
    assert.equal(findAll(doc.panel, n => n.dataset && n.dataset.draft === 'l01')[0].value, 'still here');
    m.reset();
  }
  // Sprint UI logs only new words; a repeat sprint logs nothing more.
  {
    const doc = fakeDoc(); let sealed = { drafts: { l01: 'one two three' } };
    const store = { owner: () => 'o', load: async () => sealed, save: async s => { sealed = s; } };
    m.mount(doc, { store, legacy: fakeLegacy(null) }); await tick();
    const sprintBtn = () => findAll(doc.panel, n => n.dataset && n.dataset.sprint === 'l01')[0];
    const draft = () => findAll(doc.panel, n => n.dataset && n.dataset.draft === 'l01')[0];
    const draftBefore = draft();
    sprintBtn().dispatch('click');
    assert.equal(draft(), draftBefore, 'sprint start updates in place, draft/caret not re-rendered away');
    assert.equal(draftBefore.focused, true);
    draft().value = 'one two three four five'; draft().dispatch('input'); await tick();
    sprintBtn().dispatch('click'); await tick();
    assert.equal(m.progress(sealed).words, 2, 'only the 2 new words logged');
    sprintBtn().dispatch('click'); await tick();
    sprintBtn().dispatch('click'); await tick();
    assert.equal(m.progress(sealed).words, 2, 'repeat sprint does not double-count');
    assert.match(doc.panel.textContent, /no new words since it started/);
    m.reset();
  }
  // Reopening an open dialog never throws / never double-showModal.
  {
    const doc = fakeDoc();
    assert.equal(m.open(doc), true); await tick();
    assert.equal(m.open(doc), true); await tick();
    assert.equal(doc.dialog.shown, 1);
    m.reset();
  }
  // Ordinary reopen waits for accepted edits to finish sealing. A reset
  // or different owner still invalidates the pending mount as before.
  for (const scenario of ['control', 'reopen', 'second', 'failure', 'reset', 'owner-change', 'owner-change-no-open']) {
    const doc = fakeDoc(); let owner = 'synthetic-a', release, releaseSecond, loads = 0;
    const saved = { 'synthetic-a': {}, 'synthetic-b': { drafts: { l01: 'Other synthetic library' } } };
    let outstanding = Promise.resolve(); const writes = [];
    const clone = s => JSON.parse(JSON.stringify(s));
    const store = { owner: () => owner,
      load: async o => { loads++; await outstanding.catch(() => {}); return clone(saved[o]); },
      save: (s,o) => {
        const snapshot = clone(s); writes.push({snapshot,owner:o});
        const wait = writes.length === 1 ? new Promise(r => { release = r; }) :
          scenario === 'second' && writes.length === 2 ? new Promise(r => { releaseSecond = r; }) : Promise.resolve();
        outstanding = wait.then(() => {
          if (o !== owner || (scenario === 'failure' && writes.length === 2)) throw new Error('synthetic refusal');
          saved[o] = snapshot;
        });
        return outstanding;
      }
    };
    globalThis.ThingsWritingCourseStore = store;
    try {
      assert.equal(m.open(doc),true); await tick();
      const field = () => findAll(doc.panel,n => n.dataset?.draft === 'l01')[0];
      field().value='Synthetic first'; field().dispatch('input');
      field().value='Synthetic latest'; field().dispatch('input');
      assert.equal(writes.length,1);
      if (scenario === 'second') {
        release(); await tick(); assert.equal(writes.length,2);
        field().value='Synthetic newest'; field().dispatch('input');
      }
      if (scenario !== 'control') { doc.dialog.close(); assert.equal(m.open(doc),true); }
      if (scenario === 'reset') { owner=null; m.reset(); }
      if (scenario === 'owner-change') { owner='synthetic-b'; assert.equal(m.open(doc),true); }
      if (scenario === 'owner-change-no-open') owner='synthetic-b';
      if (scenario === 'second') releaseSecond(); else release(); await tick();
      if (scenario === 'reset') {
        assert.equal(doc.dialog.open,false); assert.equal(doc.panel.children.length,0);
        assert.equal(writes.length,1);
      } else if (scenario === 'owner-change') {
        assert.equal(field().value,'Other synthetic library'); assert.equal(writes.length,1);
      } else if (scenario === 'owner-change-no-open') {
        assert.equal(doc.dialog.open,false);
        assert.equal(m.open(doc),true); await tick();
        assert.equal(field().value,'Other synthetic library');
      } else {
        const latest = scenario === 'second' ? 'Synthetic newest' : 'Synthetic latest';
        assert.equal(writes.length,scenario === 'second' ? 3 : 2);
        assert.equal(field().value,latest);
        assert.equal(doc.dialog.open,true);
        if (scenario === 'failure') {
          assert.equal(saved[owner].drafts.l01,'Synthetic first');
          assert.match(doc.panel.textContent,/Could NOT save/);
        } else {
          assert.equal(saved[owner].drafts.l01,latest);
          assert.ok(m.exportMarkdown(saved[owner]).includes(latest));
          assert.equal(loads,scenario === 'control' ? 1 : 2);
          doc.dialog.close(); assert.equal(m.open(doc),true); await tick();
          assert.equal(loads,scenario === 'control' ? 2 : 3);
        }
      }
    } finally { m.reset(); delete globalThis.ThingsWritingCourseStore; }
  }
  console.log('writing-course: ok');
})().catch(e => { console.error(e); process.exit(1); });
