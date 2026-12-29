'use strict';
/* Synthetic tests for the 10-day/7-topic study-plan engine (original code). */
const assert = require('assert');
const path = require('path');
const sp = require(path.join(__dirname, '..', '..', 'outputs', 'ThingsBook', 'vendor', 'study-plan.js'));

// Core set: exactly 7 topics, 10 days, honest frame present
assert.strictEqual(sp.TOPICS.length, 7);
const plan = sp.buildPlan('2026-12-27');
assert.strictEqual(plan.length, 10);
assert.deepStrictEqual(plan.slice(0, 7).map(d => d.topic),
  ['persuasion', 'ai', 'nervous', 'money', 'stoicism', 'communication', 'values']);
assert.strictEqual(plan[0].date, '2026-12-27');
assert.strictEqual(plan[9].date, '2027-01-05');
assert.strictEqual(plan[7].kind, 'retrieval');
assert.strictEqual(plan[8].kind, 'teachback');
assert.strictEqual(plan[9].kind, 'review');
// Every day: claim, source, read, practice, closed-book recall, abstract field
for (const d of plan) {
  for (const k of ['claim', 'source', 'read', 'practice', 'recall', 'abstractField'])
    assert.ok(d[k] && String(d[k]).length > 3, `day ${d.day} missing ${k}`);
  assert.ok(sp.FIELDS.includes(d.abstractField));
  assert.ok(d.reviews.length >= 2, 'spacing queue present');
}
// Spacing: day 1 reviews at +1/+3/+7/+14/+30
assert.deepStrictEqual(plan[0].reviews,
  ['2026-12-28', '2026-12-30', '2027-01-03', '2027-01-10', '2027-01-26']);
// Abstract ritual: rotation covers all five fields; money routes to Business chat
const fields = new Set(plan.map(d => d.abstractField));
assert.strictEqual(fields.size, 5);
const moneyDay = plan.find(d => d.abstractField === 'money');
assert.ok(sp.abstractPrompt(moneyDay).includes('Business chat'));
// Adjacent 15-day variant set included and labelled
const ext = sp.buildPlan('2026-12-27', { extension15: true });
assert.strictEqual(ext.length, 15);
assert.ok(ext.slice(10, 13).every(d => d.title.includes('15-day variant')));
// Conflated actual-file set: voice-clone gate labelled, consent + pack-truth gates present
assert.ok(sp.VOICE_CLONE_GATE.label.includes('conflated'));
assert.ok(sp.VOICE_CLONE_GATE.gates.some(g => /Consent/.test(g)));
assert.ok(sp.VOICE_CLONE_GATE.gates.some(g => /Pack truth/.test(g)));
assert.ok(sp.VOICE_CLONE_GATE.facts.some(f => /Apache 2\.0/.test(f)));
console.log('study-plan: all assertions passed (7 topics, 10 days, 15-day extension, spacing, abstract rotation, voice-clone gate)');

// Wiring: lazy-loaded from the sidebar button (never eager, never in the
// status-shortcut row), and the dialog is built with DOM text only.
{
  const fs = require('fs');
  const root = path.join(__dirname, '..', '..');
  const index = fs.readFileSync(path.join(root, 'outputs/ThingsBook/index.html'), 'utf8');
  const app = fs.readFileSync(path.join(root, 'outputs/ThingsBook/app.js'), 'utf8');
  const vendor = fs.readFileSync(path.join(root, 'outputs/ThingsBook/vendor/study-plan.js'), 'utf8');
  assert.ok(!index.includes('src="vendor/study-plan.js"'), 'study plan is not eager');
  assert.ok(index.includes('id="study-plan-nav"'), 'sidebar entry present');
  assert.ok(app.includes("sc.src = 'vendor/study-plan.js'"), 'loaded on first use');
  assert.ok(!/innerHTML/.test(vendor), 'dialog assigns no markup');
}
console.log('study-plan wiring: lazy sidebar entry, DOM-only dialog');

// Progress storage P1: sealed + owner-scoped, corrupt surfaced, legacy preserved.
{
  // cleanState validates shape; non-objects are corruption, not empty plans.
  assert.strictEqual(sp.cleanState(null), null);
  assert.strictEqual(sp.cleanState('x'), null);
  assert.strictEqual(sp.cleanState([1]), null);
  assert.deepStrictEqual(
    sp.cleanState({ start: '2026-12-27', extension15: true, done: { 1: true, 2: false, x: true, 99: 'yes' }, junk: 1 }),
    { start: '2026-12-27', extension15: true, done: { 1: true } });
  assert.deepStrictEqual(sp.cleanState({ start: '2026-13-45', done: { 1: true } }),
    { extension15: false, done: { 1: true } }, 'impossible date dropped, ticks kept');
  assert.deepStrictEqual(sp.cleanState({ start: '27/12/2026', done: null }),
    { extension15: false, done: {} });
  // parseLegacy: absent is fine, corrupt is named, valid progress survives.
  assert.strictEqual(sp.parseLegacy(null), null);
  assert.deepStrictEqual(sp.parseLegacy('{broken'), { corrupt: true });
  assert.deepStrictEqual(sp.parseLegacy('"text"'), { corrupt: true });
  assert.deepStrictEqual(
    sp.parseLegacy(JSON.stringify({ start: '2026-12-27', extension15: false, done: { 3: true } })),
    { state: { start: '2026-12-27', extension15: false, done: { 3: true } } });
  // mergeProgress never loses a tick from either copy.
  assert.deepStrictEqual(
    sp.mergeProgress({ start: '2027-01-01', extension15: false, done: { 2: true } },
                     { start: '2026-12-27', extension15: true, done: { 1: true, 2: true } }),
    { start: '2027-01-01', extension15: true, done: { 1: true, 2: true } });

  const fs = require('fs');
  const root = path.join(__dirname, '..', '..');
  const app = fs.readFileSync(path.join(root, 'outputs/ThingsBook/app.js'), 'utf8');
  const vendor = fs.readFileSync(path.join(root, 'outputs/ThingsBook/vendor/study-plan.js'), 'utf8');
  // No plain-storage writes remain; the legacy key is read/remove only.
  assert.ok(!vendor.includes('localStorage.setItem'), 'progress never written to plain storage');
  assert.ok(vendor.includes("LEGACY_KEY = 'anfbooks.studyPlan.v1'"), 'legacy copy still recognised for migration');
  assert.ok(!/catch\s*\(e\)\s*\{\s*return \{\}/.test(vendor), 'corrupt progress never becomes an empty plan');
  // Sealed, owner-fenced bridge in app.js; lock resets the module.
  assert.ok(app.includes('window.ThingsStudyPlanStore'), 'sealed bridge present');
  assert.ok(app.includes('studyPlanSealed'), 'progress sealed in the vault settings record');
  assert.ok(app.includes('window.StudyPlan?.reset?.()'), 'lock drops study-plan state');
  // Migration is verified before the plain copy is removed; failures surface.
  assert.ok(vendor.includes('bridge.load(owner)'), 'migration reads the sealed copy back');
  assert.ok(vendor.includes('Could not save — your saved progress is unchanged'), 'save failure is surfaced, not swallowed');
  assert.ok(vendor.includes('left untouched'), 'corrupt legacy copy is left untouched until discarded');
}
console.log('study-plan progress: sealed owner-scoped storage, corrupt surfaced, legacy migration verified');
