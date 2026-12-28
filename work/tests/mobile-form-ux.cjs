'use strict';
/* Mobile form rules: checker passes on the repo and catches each rule
   broken in a synthetic copy. Device UNVERIFIED. */
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { check } = require('../check-mobile-forms.cjs');

const root = path.resolve(__dirname, '..', '..');
const repo = check(root);
assert.deepEqual(repo.violations, [], repo.violations.join('\n'));
assert.ok(repo.counts.controls >= 149, `expected >=149 controls, counted ${repo.counts.controls}`);
assert.ok(repo.counts.forms >= 11, `expected >=11 forms, counted ${repo.counts.forms}`);

function synthetic(mutate) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mobile-forms-'));
  const app = path.join(dir, 'outputs', 'ThingsBook', 'vendor');
  fs.mkdirSync(app, { recursive: true });
  const files = {
    'outputs/ThingsBook/style.css': fs.readFileSync(path.join(root, 'outputs/ThingsBook/style.css'), 'utf8'),
    'outputs/ThingsBook/index.html': '<script src="vendor/mobile-forms.js" defer></script>'
      + '<form><label for="t">Title</label><input id="t" placeholder="Title"></form>',
    'outputs/ThingsBook/tools.html': '<style>input,select,textarea{font-size:16px}</style>'
      + '<label>Search <input id="q" type="search"></label>',
    'outputs/ThingsBook/vendor/mobile-forms.js':
      fs.readFileSync(path.join(root, 'outputs/ThingsBook/vendor/mobile-forms.js'), 'utf8'),
  };
  mutate(files);
  for (const [rel, body] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(dir, rel)), { recursive: true });
    fs.writeFileSync(path.join(dir, rel), body);
  }
  try { return check(dir).violations; }
  finally { fs.rmSync(dir, { recursive: true, force: true }); }
}

assert.deepEqual(synthetic(() => {}), [], 'clean synthetic copy must pass');
const cases = [
  [f => { f['outputs/ThingsBook/index.html'] = f['outputs/ThingsBook/index.html']
      .replace('<label for="t">Title</label>', ''); }, /no visible label/],
  [f => { f['outputs/ThingsBook/index.html'] += '<label>Date of birth <input id="dob" type="date"></label>'; },
    /calendar date-of-birth/],
  [f => { f['outputs/ThingsBook/index.html'] += '<label><input id="r" type="radio">Yes</label>'; },
    /tiny radio/],
  [f => { f['outputs/ThingsBook/style.css'] = f['outputs/ThingsBook/style.css']
      .replace('font-size:16px!important', 'font-size:13px'); }, /16px/],
  [f => { f['outputs/ThingsBook/style.css'] = f['outputs/ThingsBook/style.css']
      .replace('position:sticky;bottom:', 'position:static;bottom:'); }, /thumb zone/],
  [f => { f['outputs/ThingsBook/vendor/mobile-forms.js'] = "'use strict';"; }, /persistent label/],
  [f => { f['outputs/ThingsBook/tools.html'] = '<label>Search <input id="q" type="search"></label>'; },
    /tools\.html: input text is not 16px/],
];
for (const [mutate, pattern] of cases) {
  const violations = synthetic(mutate);
  assert.ok(violations.some(v => pattern.test(v)),
    `expected ${pattern} in: ${violations.join('; ') || '(none)'}`);
}
console.log(`mobile form UX: OK (${repo.counts.controls} controls, ${repo.counts.forms} forms)`);
