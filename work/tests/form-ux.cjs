'use strict';
/* Form UX gate: persistent visible labels (never placeholder-only),
   DOB never a calendar picker, no alert() form errors, 16px mobile
   input floor. Baseline honestly: desktop CSS still has <16px input
   rules (counted below); the mobile floor overrides them where the
   zoom harm happens. A reading due-date is not a date of birth. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..', '..');
const read = p => fs.readFileSync(path.join(root, p), 'utf8');

function auditHtml(html) {
  const problems = [];
  const labelFors = new Set([...html.matchAll(/<label[^>]*\bfor=["']([^"']+)/g)].map(m => m[1]));
  const labelSpans = [...html.matchAll(/<label\b[^>]*>[\s\S]*?<\/label>/g)].map(m => [m.index, m.index + m[0].length]);
  let controls = 0;
  for (const m of html.matchAll(/<(input|textarea|select)\b([^>]*)>/g)) {
    const attrs = m[2];
    if (/\bhidden\b/.test(attrs) || /type=["']hidden/.test(attrs)) continue;
    controls++;
    const id = (attrs.match(/\bid=["']([^"']+)/) || [])[1];
    const labelled = /aria-label=/.test(attrs) || (id && labelFors.has(id)) ||
      labelSpans.some(([a, b]) => a <= m.index && m.index < b);
    if (!labelled) problems.push('unlabelled/placeholder-only control: <' + m[1] + attrs.slice(0, 80) + '>');
    if (/type=["']date/.test(attrs) && /(dob|birth)/i.test(attrs))
      problems.push('DOB calendar picker: <' + m[1] + attrs.slice(0, 80) + '>');
  }
  return { controls, problems };
}
function auditCss(css) {
  const problems = [];
  if (!/@media\s*\(max-width:\s*640px\)\{input,textarea,select\{font-size:\s*16px!important\}\}/.test(css))
    problems.push('missing 16px mobile input floor');
  const small = [...css.matchAll(/[^{}]*\b(?:input|textarea|select)[^{}]*\{[^}]*font-size:\s*(\d+(?:\.\d+)?)px/g)]
    .filter(m => Number(m[1]) < 16).length;
  return { problems, smallDesktopRules: small };
}
const html = auditHtml(read('outputs/ThingsBook/index.html'));
assert.deepStrictEqual(html.problems, []);
assert(html.controls >= 30, 'control census ' + html.controls);
const css = auditCss(read('outputs/ThingsBook/style.css'));
assert.deepStrictEqual(css.problems, []);

// alert() is never a form error in shipped first-party JS.
const shipped = ['outputs/ThingsBook/app.js', 'outputs/ThingsBook/reader.js'];
for (const f of fs.readdirSync(path.join(root, 'outputs/ThingsBook/vendor')))
  if (f.endsWith('.js') && !/\.min\.js$|\.umd\.js$/.test(f)) shipped.push('outputs/ThingsBook/vendor/' + f);
let alerts = 0, dobCalendars = 0;
for (const f of shipped) {
  const s = read(f);
  alerts += (s.match(/\balert\s*\(/g) || []).length;
  dobCalendars += (s.match(/(dob|birth)[^\n]{0,60}type\s*=\s*['"]date|type\s*=\s*['"]date[^\n]{0,60}(dob|birth)/gi) || []).length;
}
assert.strictEqual(alerts, 0, 'alert() in shipped JS');
assert.strictEqual(dobCalendars, 0, 'DOB calendar picker in shipped JS');

// Hostile fixtures: the gate must catch each planted violation.
assert(auditHtml('<input placeholder="Name">').problems.length === 1);
assert(auditHtml('<label>Date of birth <input id="dob" type="date"></label>').problems.some(p => /DOB/.test(p)));
assert(auditCss('input{font-size:12px}').problems.length === 1);
console.log(`form-ux: ${html.controls} controls labelled, 0 placeholder-only, 0 DOB calendars, 0 alert(), ` +
  `mobile 16px floor present (${css.smallDesktopRules} desktop <16px rules baselined, overridden on mobile), ${shipped.length} JS files scanned`);
