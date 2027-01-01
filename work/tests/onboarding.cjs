'use strict';
/* First-run onboarding logic: honest math, personal plan, and the
 * never-force / never-lock rules. Pure module tests plus source guards
 * (lazy load, no trackers, no paywall, 48px targets, skip always). */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const app = path.resolve(__dirname, '../../outputs/ThingsBook');
const ob = require(path.join(app, 'vendor/onboarding.js'));

// Math: 10 min/day, 300-page books, 1.5 min/page.
const m = ob.math({ unfinished: 4, minutes: 10, pages: 300 });
assert.equal(m.minutesPerBook, 450);
assert.equal(m.minutesPerYear, 3650);
assert.equal(m.hoursPerYear, 61);
assert.equal(m.booksPerYear, 8);
assert.equal(m.daysPerBook, 45);
assert.equal(m.unfinishedPages, 1200);
assert.equal(m.daysToClearUnfinished, 180);
// Hostile inputs clamp instead of producing nonsense or NaN.
for (const bad of [{}, null, { minutes: 0 }, { minutes: -5 }, { minutes: 'x' },
  { unfinished: 1e9, minutes: 1e9, pages: 1e9 }, { unfinished: -3, pages: 0 }]) {
  const r = ob.math(bad);
  for (const k of ['minutesPerYear', 'booksPerYear', 'daysPerBook', 'unfinishedPages'])
    assert.ok(Number.isFinite(r[k]) && r[k] >= 0, k + ' finite for ' + JSON.stringify(bad));
}
assert.equal(ob.math({ minutes: 0 }).minutes, 1, 'zero minutes clamps to 1, no divide-by-zero');
assert.equal(ob.math({ unfinished: 0, minutes: 10 }).daysToClearUnfinished, 0);

// Plan is personal: each problem changes the advice, numbers ride along.
const plans = ob.PROBLEMS.map(p => ob.planFor(p.id, m).join(' '));
assert.equal(new Set(plans).size, ob.PROBLEMS.length, 'every problem gets its own plan');
assert.ok(plans[0].includes('45 days'), 'finish plan carries the user pace');
assert.ok(ob.planFor('nonsense', m).length >= 2, 'unknown problem falls back, never crashes');

// Never force: existing libraries and finished/skipped users are left alone.
assert.equal(ob.shouldShow(0, null), true, 'fresh empty library sees it');
assert.equal(ob.shouldShow(1, null), false, 'existing library never forced');
assert.equal(ob.shouldShow(0, { done: true }), false);
assert.equal(ob.shouldShow(0, { skipped: true }), false);
assert.equal(ob.shouldShow(0, { step: 2 }), true, 'mid-flow resumes');

// Saved state is sanitized: hostile records cannot inject a problem or step.
const s = ob.sanitize({ problem: '<script>', step: 99, minutes: 'x', done: 'yes' });
assert.equal(s.problem, 'explore'); assert.equal(s.step, 4); assert.equal(s.done, true);
assert.equal(ob.sanitize(null), null);

// Source guards: lazy, tracker-free, no paywall, skip on every step.
const js = fs.readFileSync(path.join(app, 'vendor/onboarding.js'), 'utf8');
const css = fs.readFileSync(path.join(app, 'vendor/onboarding.css'), 'utf8');
const html = fs.readFileSync(path.join(app, 'index.html'), 'utf8');
const appJs = fs.readFileSync(path.join(app, 'app.js'), 'utf8');
assert.ok(!html.includes('vendor/onboarding.js'), 'onboarding loads lazily, not at startup');
assert.ok(!/fetch\(|XMLHttpRequest|sendBeacon|analytics|gtag/i.test(js), 'no requests, no trackers');
assert.ok(!/innerHTML/.test(js), 'DOM text only, no HTML injection surface');
assert.ok(js.includes('Skip — go to my library'), 'skip is always visible');
assert.ok(js.includes('Free forever. Nothing locked.'), 'free-forever ending, no paywall');
const userCopy = js.replace(/\/\*[\s\S]*?\*\//g, '').replace(/no paywall|No paywall/gi, '');
assert.ok(!/paywall|free trial|subscribe/i.test(userCopy), 'no paywall or trial language');
assert.ok(js.includes('optional tip jar'), 'tip jar labelled optional');
assert.ok(js.includes('speechSynthesis'), 'taste can be heard with the device voice');
assert.ok(js.includes('setReadingGoal'), 'taste can set a real first goal');
assert.ok(!/objectStore\('books'\)|indexedDB/.test(js), 'never touches the books store directly');
for (const sel of ['.ob-skip', '.ob-option', '.ob-seg-btn', '.ob-btn', '.ob-tip'])
  assert.ok(new RegExp(sel.replace('.', '\\.') + '\\{[^}]*min-height:(4[8-9]|5\\d)px').test(css),
    sel + ' is at least 48px');
assert.ok(css.includes('Georgia'), 'house heading face');
assert.ok(appJs.includes('onboardingSealed'), 'answers sealed with the library key');
assert.ok(appJs.includes('onboardingSeen'), 'finished/skipped flag stops re-nagging');
assert.ok(html.includes('id="onboarding-replay"'), 'explicit replay from the sidebar');
console.log('onboarding: math, plan, never-force, sanitize and source guards pass');
