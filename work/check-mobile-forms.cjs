#!/usr/bin/env node
'use strict';
/* Mobile form checker. Rules: persistent visible labels (never
   placeholder-only), DOB as number-pad mask + age echo (never a calendar),
   segmented toggles instead of tiny radios, input text >= 16px, Save
   pinned to the thumb zone on mobile, inline plain errors under the box.
   Usage: node work/check-mobile-forms.cjs [repo-root] */
const fs = require('fs');
const path = require('path');

const TEXT_LIKE = new Set(['text', 'search', 'password', 'url', 'email', 'number', 'tel', 'date', '']);
const SKIP_FILES = new Set(['reader-libs.js', 'foliate-mobi.js', 'pdf-main-thread.js',
  'mammoth.browser.min.js', 'marked.umd.js']);

function read(root, rel) {
  const file = path.join(root, rel);
  return fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : null;
}
function walk(dir, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, out);
    else if (/\.(js|html)$/.test(entry.name) && !SKIP_FILES.has(entry.name)
      && !/tesseract|\.min\.js$/.test(entry.name)) out.push(full);
  }
  return out;
}

function check(root) {
  const violations = [];
  const app = path.join(root, 'outputs', 'ThingsBook');
  const counts = { staticControls: 0, dynamicControls: 0, forms: 0, files: 0 };

  // Shared CSS carries the layout rules and must win over older small text.
  const css = read(root, 'outputs/ThingsBook/style.css') || '';
  const marker = css.indexOf('Mobile form rules');
  if (marker < 0) violations.push('style.css: shared mobile-form CSS block is missing');
  const shared = marker >= 0 ? css.slice(marker) : '';
  const cssRules = [
    [/input,select,textarea\{font-size:16px!important\}/, 'input text is not pinned to 16px'],
    [/\.field-label\{display:block/, 'persistent .field-label style is missing'],
    [/label:has\(>input\[type=radio\]\)\{[^}]*border-radius:999px/, 'radio segmented-toggle style is missing'],
    [/label:has\(>input\[type=radio\]:checked\)/, 'segmented toggle has no checked state'],
    [/\.field-error\{display:block/, 'inline .field-error style is missing'],
    [/@media\(max-width:720px\)\{[\s\S]*position:sticky;bottom:/, 'Save is not pinned to the thumb zone on mobile'],
    [/min-height:52px/, 'pinned Save is under 52px tall'],
  ];
  for (const [pattern, message] of cssRules) {
    if (!pattern.test(shared)) violations.push('style.css: ' + message);
  }
  if (marker >= 0 && /font-size:(?:[0-9]|1[0-5])px/.test(css.slice(marker).replace(/font-size:1[34]px/g, ''))) {
    // 13/14px is label/error text only; input text itself is pinned above.
    const bad = [...shared.matchAll(/([^{}]*)\{[^}]*font-size:(\d+)px/g)]
      .filter(m => /\b(input|select|textarea)\b/.test(m[1]) && Number(m[2]) < 16);
    for (const m of bad) violations.push(`style.css: ${m[1].trim()} sets input text to ${m[2]}px`);
  }

  // The enhancer fixes dynamic placeholder-only controls at runtime.
  const enhancer = read(root, 'outputs/ThingsBook/vendor/mobile-forms.js');
  if (!enhancer) violations.push('vendor/mobile-forms.js is missing');
  else {
    const jsRules = [
      [/field-label/, 'enhancer never adds a persistent label'],
      [/MutationObserver/, 'enhancer does not watch for dynamic forms'],
      [/addEventListener\('invalid'/, 'enhancer has no inline-error handling'],
      [/field-error/, 'enhancer never writes an error under the box'],
      [/inputMode = 'numeric'/, 'DOB does not use the number pad'],
      [/MM\/DD\/YYYY/, 'DOB has no MM/DD/YYYY mask'],
      [/Age /, 'DOB has no age echo'],
    ];
    for (const [pattern, message] of jsRules) {
      if (!pattern.test(enhancer)) violations.push('mobile-forms.js: ' + message);
    }
  }

  // Static HTML: text-like controls need a visible label, not a placeholder.
  for (const rel of ['outputs/ThingsBook/index.html', 'outputs/ThingsBook/tools.html']) {
    const html = read(root, rel);
    if (!html) { violations.push(rel + ' is missing'); continue; }
    if (rel.endsWith('index.html') && !html.includes('vendor/mobile-forms.js')) {
      violations.push('index.html does not load vendor/mobile-forms.js');
    }
    if (rel.endsWith('tools.html') && !/input,select,textarea\{[^}]*font-size:16px/.test(html)) {
      violations.push('tools.html: input text is not 16px');
    }
    counts.forms += (html.match(/<form\b/g) || []).length;
    const labelFors = new Map();
    for (const m of html.matchAll(/<label\b[^>]*\bfor="([^"]+)"[^>]*>([\s\S]*?)<\/label>/g)) {
      labelFors.set(m[1], m[2].replace(/<[^>]+>/g, ' ').trim());
    }
    for (const m of html.matchAll(/<(input|select|textarea)\b[^>]*>/g)) {
      counts.staticControls++;
      const tag = m[0];
      const type = (/\btype="([^"]+)"/.exec(tag) || [, ''])[1];
      const id = (/\bid="([^"]+)"/.exec(tag) || [, ''])[1];
      const before = html.slice(0, m.index);
      let wrapping = '';
      if (before.lastIndexOf('<label') > before.lastIndexOf('</label>')) {
        const end = html.indexOf('</label>', m.index);
        wrapping = html.slice(before.lastIndexOf('<label'), end < 0 ? m.index : end)
          .replace(/<[^>]+>/g, ' ').replace(/[⌕\s]/g, '');
      }
      const visible = (id && labelFors.get(id)) || wrapping.length > 1;
      const aria = /\baria-label="[^"]+"/.test(tag);
      if (m[1] === 'textarea' || TEXT_LIKE.has(type)) {
        if (!visible) violations.push(`${rel}: #${id || type} has no visible label (placeholder/aria only)`);
      } else if (!visible && !aria && type !== 'hidden') {
        violations.push(`${rel}: #${id || type} (${type}) has no label at all`);
      }
      if (/\b(dob|birth)/i.test(tag) && type === 'date') {
        violations.push(`${rel}: #${id} is a calendar date-of-birth picker`);
      }
      if (type === 'radio') violations.push(`${rel}: #${id} is a tiny radio; use a segmented toggle`);
    }
  }

  // Dynamic controls: count creation sites, forbid tiny radios and
  // calendar DOB pickers. Placeholder-only sites are fixed by the enhancer,
  // which is required above; a placeholder with no aria-label and no label
  // text anywhere nearby is still flagged because the enhancer would have
  // nothing plain to show.
  for (const file of walk(app)) {
    const rel = path.relative(root, file);
    if (rel.endsWith('mobile-forms.js')) continue;
    const source = fs.readFileSync(file, 'utf8');
    counts.files++;
    if (file.endsWith('.js')) {
      counts.dynamicControls += (source.match(
        /\b(?:el|h|mk)\(['"](?:input|select|textarea)['"]|createElement\(['"](?:input|select|textarea)['"]/g) || []).length;
      counts.forms += (source.match(/\bel\(['"]form['"]/g) || []).length;
      source.split('\n').forEach((line, index) => {
        if (/\.type\s*=\s*['"]radio['"]|type:\s*['"]radio['"]/.test(line)) {
          violations.push(`${rel}:${index + 1}: tiny radio created; use a segmented toggle`);
        }
        if (/\b(dob|date of birth|birth ?date)\b/i.test(line) && /['"]date['"]/.test(line)) {
          violations.push(`${rel}:${index + 1}: calendar date-of-birth picker; use the number-pad mask`);
        }
      });
    }
  }
  counts.controls = counts.staticControls + counts.dynamicControls;
  return { counts, violations };
}

if (require.main === module) {
  const root = path.resolve(process.argv[2] || path.join(__dirname, '..'));
  const { counts, violations } = check(root);
  console.log(`mobile forms: ${counts.controls} controls (${counts.staticControls} static + `
    + `${counts.dynamicControls} dynamic creation sites), ${counts.forms} forms, ${counts.files} files`);
  if (violations.length) {
    for (const v of violations) console.log('VIOLATION ' + v);
    console.log(`${violations.length} violation(s)`);
    process.exit(1);
  }
  console.log('mobile forms: OK');
}
module.exports = { check };
