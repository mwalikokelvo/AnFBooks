'use strict';
/* Thumb-target gate: floor sheet present and linked last, checker passes
   on the shipped CSS, and seeded sub-44 / sub-48 caps fail it. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {execFileSync} = require('node:child_process');
const {scan, checkFloor} = require('../check-thumb-targets.cjs');
const root = path.resolve(__dirname, '../..');
const app = path.join(root, 'outputs', 'ThingsBook');

// Checker passes on the repo as shipped.
const out = execFileSync(process.execPath, [path.join(root, 'work', 'check-thumb-targets.cjs')], {encoding: 'utf8'});
assert.match(out, /0 failure\(s\)/);

// Seeded fail: a 24px icon button capped with !important (the exact
// failure the thumb test named) must fail below the 44px absolute floor.
let r = scan('#toolbar button.icon { min-width: 24px !important; min-height: 24px !important; }', 'seed.css');
assert.equal(r.failures.length, 2, JSON.stringify(r));
assert.match(r.failures[0], /below 44px floor/);

// Seeded fail: 44px without a labelled exception is reported as a
// failure, not silently accepted as the floor.
r = scan('.dense button { min-height: 44px !important; }', 'seed.css');
assert.equal(r.failures.length, 1);
assert.match(r.failures[0], /below 48px without a labelled exception/);

// Labelled exceptions pass as reports, with their reason attached.
r = scan('p a[href] { min-height: 0px !important; }', 'seed.css');
assert.equal(r.failures.length, 0);
assert.match(r.reports[0], /allowlisted \(prose link/);

// Ordinary sub-48 component sizes are reported, not failed: the floor
// sheet overrides them in the browser.
r = scan('.reader-toolbar button { min-height: 38px; }', 'seed.css');
assert.equal(r.failures.length, 0);
assert.equal(r.reports.length, 1);

// A weakened floor sheet fails.
const floor = fs.readFileSync(path.join(app, 'thumb-targets.css'), 'utf8');
assert.deepEqual(checkFloor(floor), []);
assert.ok(checkFloor(floor.replace(/48px\s*!important/g, '40px !important')).length >= 5,
  'weakening the floor to 40px must fail');
assert.ok(checkFloor('').length >= 5, 'an empty floor sheet must fail');

// Linked last in the app, linked in tools, icons not enlarged: the floor
// sheet must not set font-size on tappables.
const index = fs.readFileSync(path.join(app, 'index.html'), 'utf8');
const sheets = [...index.matchAll(/<link rel="stylesheet" href="([^"]+)">/g)].map(m => m[1]);
assert.equal(sheets[sheets.length - 1], 'thumb-targets.css');
assert.ok(fs.readFileSync(path.join(app, 'tools.html'), 'utf8').includes('href="thumb-targets.css"'));
assert.ok(!/font-size/.test(floor), 'floor sheet grows hit area only, never the icon/glyph');

console.log('thumb-targets: checker passes shipped CSS, seeded 24px and unlabelled 44px caps fail, exceptions labelled');
