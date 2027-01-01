#!/usr/bin/env node
'use strict';
/* Thumb-target gate (Dec 28, 2026).
   Floor: 48px hit area for every tappable (Material 48dp ~9mm; a thumb
   pad is ~7mm, Apple asks 44pt, WCAG 2.2 AA 24 CSS px). 44px is the
   absolute floor, allowed only where 48 genuinely breaks layout and the
   exception is labelled in ALLOWLIST below with its reason.
   The floor itself lives in outputs/ThingsBook/thumb-targets.css, loaded
   last, with !important min-width/min-height so component rules cannot
   shrink a target under it. This checker fails when:
   - the floor sheet is missing, unlinked, not last, or weakened;
   - any shipped rule uses !important to cap a tappable below 44px
     (or below 48px without a labelled allowlist entry);
   and reports (does not fail) ordinary sub-48px component sizes, which
   the floor sheet overrides in the browser. Rendered proof is in
   work/tests/thumb-targets-browser.cjs. */
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const app = path.join(root, 'outputs', 'ThingsBook');

// Labelled exceptions: selector fragment -> reason it may sit below 48.
const ALLOWLIST = [
  ['.visually-hidden', 'file input behind a real 48px proxy button, tabIndex -1; not itself a target'],
  ['p a[href]', 'prose link inside a sentence; 48px would tear the line (WCAG 2.2 inline exception)'],
  ['li a[href]', 'prose link inside a list item; same inline exception'],
  ['td a[href]', 'prose link inside a table cell; same inline exception'],
  ['th a[href]', 'prose link inside a table cell; same inline exception'],
  ['#reader-content a[href]', 'link inside the book text; same inline exception'],
  ['.reading-article a[href]', 'link inside the book text; same inline exception'],
];
const TAPPABLE = /(^|[\s,>+~])(button|a|input|select|textarea|summary)\b|\[role="(button|tab|switch)"\]|\.(close|tag-chip|catalog-chip|nav-item|text-button)\b/;

function rules(css) {
  const clean = css.replace(/\/\*[\s\S]*?\*\//g, '');
  const out = [];
  for (const m of clean.matchAll(/([^{}]+)\{([^{}]*)\}/g)) out.push({selector: m[1].trim(), body: m[2]});
  return out;
}

// Scan one stylesheet's text. Returns {failures, reports}.
function scan(css, name) {
  const failures = [], reports = [];
  for (const {selector, body} of rules(css)) {
    if (!TAPPABLE.test(selector)) continue;
    for (const m of body.matchAll(/(?<![-\w])(min-height|min-width|max-height|max-width|height|width)\s*:\s*(\d+(?:\.\d+)?)px(\s*!important)?/g)) {
      const [, prop, raw, important] = m;
      const px = parseFloat(raw);
      if (px >= 48) continue;
      const allowed = ALLOWLIST.find(([frag]) => selector.includes(frag));
      const line = `${name}: ${selector.slice(-80)} { ${prop}: ${px}px${important ? ' !important' : ''} }`;
      if (important && px < 44 && !allowed) failures.push(`below 44px floor: ${line}`);
      else if (important && px < 48 && !allowed) failures.push(`below 48px without a labelled exception: ${line}`);
      else if (allowed) reports.push(`allowlisted (${allowed[1]}): ${line}`);
      else reports.push(`sub-48 component size, floor sheet overrides: ${line}`);
    }
  }
  return {failures, reports};
}

function checkFloor(css) {
  const failures = [];
  const need = [
    [/button[^{]*\{[^}]*min-height:\s*48px\s*!important/, 'button min-height floor'],
    [/button[^{]*\{[^}]*min-width:\s*48px\s*!important/, 'button min-width floor'],
    [/a\[href\][^{]*\{[^}]*min-height:\s*48px\s*!important/, 'link min-height floor'],
    [/select[^{]*\{[^}]*min-height:\s*48px\s*!important/, 'select min-height floor'],
    [/input\[type="range"\][^{]*\{[^}]*min-height:\s*48px\s*!important/, 'slider min-height floor'],
    [/label:has\(input\[type="checkbox"\]\)[^{]*\{[^}]*min-height:\s*48px\s*!important/, 'checkbox label hit area'],
    [/summary[^{]*\{[^}]*min-height:\s*48px\s*!important/, 'summary min-height floor'],
  ];
  const flat = css.replace(/\s+/g, ' ');
  for (const [re, label] of need) if (!re.test(flat)) failures.push(`thumb-targets.css: missing or weakened ${label}`);
  return failures;
}

function main() {
  const failures = [], reports = [];
  const index = fs.readFileSync(path.join(app, 'index.html'), 'utf8');
  const tools = fs.readFileSync(path.join(app, 'tools.html'), 'utf8');
  const sheets = [...index.matchAll(/<link rel="stylesheet" href="([^"]+)">/g)].map(m => m[1]);
  if (sheets[sheets.length - 1] !== 'thumb-targets.css')
    failures.push(`index.html: thumb-targets.css must be the last stylesheet (found: ${sheets.join(', ')})`);
  if (!tools.includes('href="thumb-targets.css"'))
    failures.push('tools.html: thumb-targets.css is not linked');
  // Every route that serves or packages the app must carry the floor
  // sheet, or it 404s and the floor silently vanishes on that platform.
  for (const rel of ['outputs/ThingsBook/server.py',
    'outputs/ThingsBook/android/java/com/thingsbook/library/MainActivity.java',
    'work/build-apps.py', 'work/prepare-independent.py',
    'work/thingsbook-desktop/main.cjs',
    'outputs/ThingsBook/android/Build-Android.ps1']) {
    const p = path.join(root, rel);
    if (fs.existsSync(p) && !fs.readFileSync(p, 'utf8').includes('thumb-targets.css'))
      failures.push(`${rel}: allowlist/packaging does not carry thumb-targets.css`);
  }
  const floorPath = path.join(app, 'thumb-targets.css');
  if (!fs.existsSync(floorPath)) failures.push('outputs/ThingsBook/thumb-targets.css is missing');
  else failures.push(...checkFloor(fs.readFileSync(floorPath, 'utf8')));
  for (const rel of ['style.css', 'reader.css', 'vendor/link.css', 'thumb-targets.css']) {
    const p = path.join(app, rel);
    if (!fs.existsSync(p)) continue;
    const r = scan(fs.readFileSync(p, 'utf8'), rel);
    failures.push(...r.failures); reports.push(...r.reports);
  }
  const inline = [...tools.matchAll(/<style>([\s\S]*?)<\/style>/g)].map(m => m[1]).join('\n');
  const r = scan(inline, 'tools.html <style>');
  failures.push(...r.failures); reports.push(...r.reports);
  for (const line of reports) console.log(`report: ${line}`);
  console.log(`thumb targets: ${reports.length} sub-48 component size(s) reported, ${failures.length} failure(s)`);
  for (const f of failures) console.error(`FAIL: ${f}`);
  if (failures.length) process.exit(1);
  console.log('thumb targets: floor sheet linked last, no tappable capped below 48px (44px absolute floor, exceptions labelled)');
}

if (require.main === module) main();
module.exports = {scan, checkFloor, ALLOWLIST};
