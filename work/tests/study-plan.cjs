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
