#!/usr/bin/env node
'use strict';
/*
 * Thumb gate (static half) for AnFBooks.
 *
 * Rule (Dec 28 2026 thumb test): a ~7mm thumb pad fails a 24px icon.
 * WCAG 2.2 minimum is 24 CSS px, Apple asks 44pt, Material 48dp.
 * House rule: every tappable presents at least 48px of hit area in
 * each dimension it declares; the glyph may stay small, padding and
 * min-size grow the target. 44px is a labelled floor only, never the
 * target: a 44-47px declaration passes only with an allowlist entry
 * of kind "floor" naming why 48 breaks that layout. Anything under
 * 44px passes only as a glyph inside a >=48px label/proxy, a
 * non-tappable decoration/status box, hidden chrome, or an inline
 * link inside a sentence -- each allowlisted by exact file, selector
 * and property, with its reason, and reported on every run. A stale
 * allowlist entry (matching nothing) fails, so exceptions cannot
 * rot into a blanket pass.
 *
 * Scope, adapted to this repo: the shipped stylesheets
 * (outputs/ThingsBook/style.css, reader.css, vendor/link.css), the
 * <style> block and inline styles in index.html/tools.html, and
 * min-height/min-width declarations in app.js, reader.js and the
 * top-level vendor modules (inline/injected styles beat the
 * stylesheet, so they must carry the size themselves). Third-party
 * worker/wasm bundles (pdf.worker.mjs, vendor/ocr/, wasm/) ship no
 * first-party controls and are out of scope; a first-party control
 * moving there must grow this gate in the same change.
 *
 * Honest limit: this is a declaration gate. It cannot measure a
 * control sized only by padding/font, and it is not a rendered or
 * device audit. Device verdict remains UNVERIFIED until a thumb on
 * the installed app says otherwise.
 *
 * Usage: node work/thumb-gate/check-thumb.cjs [--self-test] [repoRoot]
 * The self-test seeds violations that must fail; a gate that cannot
 * fail is decoration, so it runs before every real scan too.
 */
const fs = require('fs');
const path = require('path');

const TARGET_PX = 48;
const FLOOR_PX = 44;

const CSS_FILES = [
  'outputs/ThingsBook/style.css',
  'outputs/ThingsBook/reader.css',
  'outputs/ThingsBook/vendor/link.css',
];
const HTML_FILES = [
  'outputs/ThingsBook/index.html',
  'outputs/ThingsBook/tools.html',
];
const JS_FILES = [
  'outputs/ThingsBook/app.js',
  'outputs/ThingsBook/reader.js',
];
const JS_VENDOR_DIR = 'outputs/ThingsBook/vendor';

/* Exact exceptions. kind: floor (44-47 only) | glyph (small box
 * inside a >=48px label/proxy, mechanically checked below where a
 * label selector is named) | non-tappable | hidden | inline. */
const ALLOWLIST = [
  { file: 'outputs/ThingsBook/style.css', selectors: ['.private-badge i'], props: ['height', 'width'], kind: 'non-tappable', reason: 'status dot inside the private badge; the badge is not a control' },
  { file: 'outputs/ThingsBook/style.css', selectors: ['.error'], props: ['min-height'], kind: 'non-tappable', reason: 'error message text reserve, not a control' },
  { file: 'outputs/ThingsBook/style.css', selectors: ['.import-progress'], props: ['height'], kind: 'non-tappable', reason: 'import progress bar track, not tappable' },
  { file: 'outputs/ThingsBook/style.css', selectors: ['.gate-progress span'], props: ['height', 'width'], kind: 'non-tappable', reason: 'unlock progress dot, not tappable' },
  { file: 'outputs/ThingsBook/style.css', selectors: ['.gate-progress'], props: ['min-height'], kind: 'non-tappable', reason: 'unlock progress row reserve, not a control' },
  { file: 'outputs/ThingsBook/style.css', selectors: ['.shelf-floor'], props: ['height'], kind: 'non-tappable', reason: 'shelf artwork plank under the books, not tappable' },
  { file: 'outputs/ThingsBook/style.css', selectors: ['.art-shelf'], props: ['height'], kind: 'non-tappable', reason: 'welcome artwork shelf, decoration only' },
  { file: 'outputs/ThingsBook/style.css', selectors: ['.backup-ack input'], props: ['min-height'], kind: 'glyph', reason: 'checkbox glyph; the .backup-ack label row carries the >=48px hit area' },
  { file: 'outputs/ThingsBook/style.css', selectors: ['.catalog-consent input'], props: ['height', 'width'], kind: 'glyph', reason: 'checkbox glyph; the .catalog-consent label row carries the >=48px hit area' },
  { file: 'outputs/ThingsBook/style.css', selectors: ['.upload-symbol'], props: ['height', 'width'], kind: 'non-tappable', reason: 'upload glyph medallion inside the drop zone; the whole drop zone is the target' },
  { file: 'outputs/ThingsBook/reader.css', selectors: ['.visually-hidden'], props: ['height', 'width'], kind: 'hidden', reason: 'screen-reader-only box, never tappable' },
  { file: 'outputs/ThingsBook/reader.css', selectors: [
    '#reader-dialog[data-chrome=hidden]>.reader-screen-bar',
    '#reader-dialog[data-chrome=hidden]>.reader-footer',
    '#reader-dialog[data-chrome=hidden]>.reader-notes',
    '#reader-dialog[data-focus=true][data-chrome=hidden]>.reader-screen-bar',
    '#reader-dialog[data-focus=true][data-chrome=hidden]>.reader-footer',
    '#reader-dialog[data-focus=true][data-chrome=hidden]>.reader-notes',
  ], props: ['height', 'width'], kind: 'hidden', reason: 'reader chrome collapsed while hidden; nothing tappable is presented at this size' },
  { file: 'outputs/ThingsBook/reader.css', selectors: ['.reading-progress'], props: ['height'], kind: 'non-tappable', reason: 'reading progress hairline, not tappable' },
  { file: 'outputs/ThingsBook/reader.css', selectors: ['#reader-dialog.has-reader-dock>.reader-footer'], props: ['height', 'min-height'], kind: 'non-tappable', reason: 'status strip above the dock; the dock bar buttons below it are the controls' },
  { file: 'outputs/ThingsBook/reader.css', selectors: ['.narrator-bar input[type=checkbox]'], props: ['height', 'width'], kind: 'glyph', reason: 'checkbox glyph; the .narrator-bar label row carries the >=48px hit area' },
  { file: 'outputs/ThingsBook/reader.css', selectors: ['.sanctuary-reader-tools input[type=checkbox]'], props: ['width'], kind: 'glyph', reason: 'checkbox glyph; the .sanctuary-reader-tools label row carries the >=48px hit area' },
  { file: 'outputs/ThingsBook/reader.css', selectors: ['.reader-dock input[type=checkbox]'], props: ['height', 'width', 'min-width'], kind: 'glyph', reason: 'checkbox glyph; the reader-dock label:has row carries the >=48px hit area' },
  { file: 'outputs/ThingsBook/reader.css', selectors: ['#reader-dialog.has-reader-dock>.reader-message'], props: ['min-height'], kind: 'non-tappable', reason: 'reader status message reserve, not a control' },
  { file: 'outputs/ThingsBook/reader.css', selectors: ['.reader-message'], props: ['min-height', 'max-height'], kind: 'non-tappable', reason: 'reader status message box, not a control; its inline action is allowlisted separately' },
  { file: 'outputs/ThingsBook/reader.css', selectors: ['.reader-message .reader-message-action'], props: ['min-height'], kind: 'inline', reason: 'underlined action inside a status sentence; 48px would tear the line (WCAG inline exception)' },
  { file: 'outputs/ThingsBook/reader.css', selectors: ['.progress-ring'], props: ['height', 'width'], kind: 'non-tappable', reason: 'reading progress ring badge, not tappable' },
  { file: 'outputs/ThingsBook/style.css', selectors: ['#reader-content'], props: ['min-height'], kind: 'non-tappable', reason: 'book text container flex-shrink guard, not a control' },
  { file: 'outputs/ThingsBook/reader.css', selectors: [
    '#reader-dialog[data-chrome=hidden]>.dialog-heading',
    '#reader-dialog[data-chrome=hidden]>.reader-toolbar',
    '#reader-dialog[data-chrome=hidden]>.narrator-bar',
    '#reader-dialog[data-chrome=hidden]>.reader-display',
    '#reader-dialog[data-chrome=hidden]>.reader-search-bar',
    '#reader-dialog[data-chrome=hidden]>.reader-message',
    '#reader-dialog[data-chrome=hidden]>.reader-screen-bar',
    '#reader-dialog[data-chrome=hidden]>.reader-footer',
    '#reader-dialog[data-chrome=hidden]>.reader-notes',
  ], props: ['min-height'], kind: 'hidden', reason: 'reader chrome collapsed while hidden; no control is presented at this size' },
  { file: 'outputs/ThingsBook/reader.css', selectors: [
    '#reader-dialog.has-reader-dock>.reader-body',
    '#reader-dialog.has-reader-dock[data-chrome=hidden]>.reader-body',
    '#reader-dialog.has-reader-dock #reader-content',
    '#reader-dialog[data-layout=concurrent] .reader-pane-visual',
    '#reader-dialog[data-layout=concurrent] .reader-pane-text',
  ], props: ['min-height'], kind: 'non-tappable', reason: 'reader layout container flex-shrink guard, not a control' },
  { file: 'outputs/ThingsBook/tools.html', selectors: ['.wd .bar'], props: ['height', 'min-width'], kind: 'non-tappable', reason: 'sentence-rhythm bar in the writing desk chart, not tappable' },
];


/* Exact JS size-assignment exceptions (file + property + value).
 * A stale entry fails the same way as a CSS allowlist entry. */
const JS_ALLOWLIST = [
  { file: 'outputs/ThingsBook/vendor/research.js', prop: 'width', px: 24, kind: 'glyph', reason: 'spine title text column inside the 48px-wide book spine button; the button is the target' },
  { file: 'outputs/ThingsBook/vendor/reader-libs.js', prop: 'height', px: 10, kind: 'non-tappable', reason: 'third-party pdf.js text-layer span sizing, not a first-party control' },
];

/* Floors that must exist mechanically, so a glyph allowlist reason
 * ("the label is the target") cannot be prose alone. Each selector
 * must carry min-height >= 48px in the shipped CSS. */
const REQUIRED_FLOORS = [
  { file: 'outputs/ThingsBook/style.css', selector: '.backup-ack', why: 'checkbox label row is the hit area' },
  { file: 'outputs/ThingsBook/style.css', selector: '.catalog-consent', why: 'checkbox label row is the hit area' },
  { file: 'outputs/ThingsBook/style.css', selector: '.import-copies', why: 'checkbox label row is the hit area' },
  { file: 'outputs/ThingsBook/style.css', selector: '.free-shelf-check', why: 'checkbox label row is the hit area' },
  { file: 'outputs/ThingsBook/style.css', selector: '.primary', why: 'primary action buttons present a 48px target' },
  { file: 'outputs/ThingsBook/style.css', selector: '.secondary', why: 'secondary action buttons present a 48px target' },
  { file: 'outputs/ThingsBook/reader.css', selector: '.narrator-bar label', why: 'checkbox/select label row is the hit area' },
  { file: 'outputs/ThingsBook/reader.css', selector: '.sanctuary-reader-tools label', why: 'checkbox label row is the hit area' },
  { file: 'outputs/ThingsBook/reader.css', selector: '.reader-dock label:has(input[type=checkbox])', why: 'checkbox label row is the hit area' },
];

/* A selector part is tappable when it names a control element, a
 * control role, or a known control class in this app, or when the
 * rule itself says cursor:pointer. min-height/min-width declarations
 * are checked on every selector (a small min-size is a trap for the
 * next edit whatever it styles today); height/width/max-* caps are
 * checked on tappable selectors. */
const TAPPABLE_RE = /(^|[\s>+~,(])(button|input|select|textarea|summary|a)(?=[\s.:#\[]|$)|\[role=(button|tab|switch)\]|label:has|\.(close|nav-item|catalog-chip|catalog-borrow|free-shelf-check|free-shelf-import|primary|secondary|danger|book|view-toggle|reader-dock-toggle)\b|#(pause-import|timeline-scrub|narrator-stop|narrator-play)\b|\.(btn|button|chip|toggle|tab)[-_a-z0-9]*/i;

const SIZE_RE = /(?<![-\w])(min-height|min-width|max-height|max-width|height|width)\s*:\s*([0-9]*\.?[0-9]+)(px|rem|em)?(\s*!important)?/g;

function normSelector(sel) {
  return sel.trim().replace(/\s+/g, ' ').replace(/\s*([>+~])\s*/g, '$1');
}

function cssRules(css) {
  const clean = css.replace(/\/\*[\s\S]*?\*\//g, '');
  const rules = [];
  for (const m of clean.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const sel = m[1].trim();
    if (!sel || sel.startsWith('@') || sel === 'from' || sel === 'to' || sel.includes('%')) continue;
    rules.push({ selector: sel, body: m[2] });
  }
  return rules;
}

function expandAllowlist(allowlist) {
  const map = new Map();
  const problems = [];
  for (const entry of allowlist) {
    if (!entry.reason || entry.reason.trim().length < 20) {
      problems.push(`allowlist entry for ${entry.file} ${entry.selectors.join(',')} has no real reason`);
    }
    for (const selector of entry.selectors) {
      for (const prop of entry.props) {
        const key = `${entry.file}|${normSelector(selector)}|${prop}`;
        if (map.has(key)) problems.push(`duplicate allowlist entry: ${key}`);
        map.set(key, { ...entry, selector: normSelector(selector), prop, used: false });
      }
    }
  }
  return { map, problems };
}

function scanSources({ css = [], html = [], js = [], allowlist = ALLOWLIST, jsAllowlist = JS_ALLOWLIST, requiredFloors = REQUIRED_FLOORS }) {
  const failures = [];
  const reports = [];
  const counts = { declarations: 0, under48: 0, floor44: 0, under44: 0, allowlisted: 0 };
  const { map: allow, problems } = expandAllowlist(allowlist);
  failures.push(...problems);

  const floorSeen = new Set();
  const checkDecl = ({ file, selector, body, prop, px, important }) => {
    counts.declarations++;
    if (px >= TARGET_PX) {
      if ((prop === 'min-height') && selector) floorSeen.add(`${file}|${selector}`);
      return;
    }
    const tappable = selector !== null &&
      (TAPPABLE_RE.test(selector) || /cursor\s*:\s*pointer/.test(body || ''));
    const isMin = prop === 'min-height' || prop === 'min-width';
    /* min-width:0 is a flex-overflow guard, not a hit-area cap; the
     * width itself is set by flex/content and width/max-width caps
     * are checked. min-height:0 on a control is a shrink trap. */
    if (prop === 'min-width' && px === 0) return;
    if (!isMin && !tappable && selector !== null) {
      /* Still honour an explicit allowlist entry so non-tappable
       * boxes are reported with reasons, never silently skipped. */
      const hit = allow.get(`${file}|${selector}|${prop}`);
      if (!hit) return;
    }
    counts.under48++;
    if (px >= FLOOR_PX) counts.floor44++; else counts.under44++;
    const where = selector ? `${file}: ${selector} { ${prop}: ${px}px }` : `${file}: inline/injected ${prop}: ${px}px`;
    const hit = selector ? allow.get(`${file}|${selector}|${prop}`) : null;
    if (hit) {
      hit.used = true;
      if (hit.kind === 'floor' && px < FLOOR_PX) {
        failures.push(`${where} -- allowlisted as 44px floor but declares ${px}px; the floor label cannot cover under-floor sizes, grow it to ${TARGET_PX}px or re-justify as glyph/non-tappable`);
        return;
      }
      counts.allowlisted++;
      reports.push(`${where} -- allowlisted (${hit.kind}): ${hit.reason}`);
      return;
    }
    if (px < FLOOR_PX) {
      failures.push(`${where} -- under the ${FLOOR_PX}px floor with no allowlist reason; grow the hit area to ${TARGET_PX}px (glyph may stay small) or allowlist the exact selector with why it is not the target`);
    } else {
      failures.push(`${where} -- ${px}px is the labelled floor, not the ${TARGET_PX}px target; grow it to ${TARGET_PX}px where layout allows, or allowlist it as kind "floor" naming why 48 breaks this layout`);
    }
    if (important) failures.push(`${where} -- !important cap under ${TARGET_PX}px cannot be overridden by a later floor rule`);
  };

  const scanCssText = (file, text) => {
    for (const rule of cssRules(text)) {
      for (const u of rule.body.matchAll(/(?<![-\w])(min-height|min-width)\s*:\s*(var|calc|clamp|min|max)\(/g)) {
        failures.push(`${file}: ${normSelector(rule.selector.split(',')[0])} { ${u[1]}: ${u[2]}(...) } -- unresolved size the gate cannot verify against ${TARGET_PX}px; declare a plain px/rem size or grow the gate in the same change`);
      }
      for (const part of rule.selector.split(',')) {
        const selector = normSelector(part);
        if (!selector) continue;
        for (const d of rule.body.matchAll(SIZE_RE)) {
          const [, prop, num, unit, important] = d;
          if (!unit && Number(num) !== 0) continue;
          const px = Number(num) * (unit === 'rem' || unit === 'em' ? 16 : 1);
          checkDecl({ file, selector, body: rule.body, prop, px, important: Boolean(important) });
        }
      }
    }
  };

  for (const { file, text } of css) scanCssText(file, text);
  for (const { file, text } of html) {
    for (const m of text.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/gi)) scanCssText(file, m[1]);
    for (const m of text.matchAll(/style="([^"]*)"/gi)) {
      for (const d of m[1].matchAll(SIZE_RE)) {
        const [, prop, num, unit, important] = d;
        if (!unit && Number(num) !== 0) continue;
        const px = Number(num) * (unit === 'rem' || unit === 'em' ? 16 : 1);
        checkDecl({ file, selector: null, body: m[1], prop, px, important: Boolean(important) });
      }
    }
  }
  const jsAllow = new Map(jsAllowlist.map((e) => [`${e.file}|${e.prop}|${e.px}`, { ...e, used: false }]));
  for (const { file, text } of js) {
    const re = /(?<![-\w])(min-height|min-width|height|width)\s*:\s*([0-9]*\.?[0-9]+)px|style\.(minHeight|minWidth|maxHeight|maxWidth|height|width)\s*=\s*['"]([0-9]*\.?[0-9]+)px['"]/g;
    for (const d of text.matchAll(re)) {
      /* Bare height:/width: in JS is usually object/canvas geometry;
       * only min-* declarations and style.* assignments set a
       * control's hit area, so only those are gated. */
      if (d[1] && d[1] !== 'min-height' && d[1] !== 'min-width') continue;
      const prop = d[1] || d[3].replace(/([A-Z])/g, '-$1').toLowerCase();
      const px = Number(d[2] || d[4]);
      const hit = jsAllow.get(`${file}|${prop}|${px}`);
      if (hit && px < TARGET_PX) {
        hit.used = true;
        counts.declarations++; counts.under48++; counts.under44++; counts.allowlisted++;
        reports.push(`${file}: inline/injected ${prop}: ${px}px -- allowlisted (${hit.kind}): ${hit.reason}`);
        continue;
      }
      checkDecl({ file, selector: null, body: '', prop, px, important: false });
    }
  }
  for (const entry of jsAllow.values()) {
    if (!entry.used && js.some(({ file }) => file === entry.file)) {
      failures.push(`stale JS allowlist entry ${entry.file}: ${entry.prop}: ${entry.px}px matches no assignment; remove it so exceptions cannot rot into a blanket pass`);
    }
  }

  for (const req of requiredFloors) {
    if (!floorSeen.has(`${req.file}|${normSelector(req.selector)}`)) {
      failures.push(`${req.file}: required 48px floor missing for ${req.selector} (${req.why}); restore min-height:${TARGET_PX}px on that selector`);
    }
  }
  for (const entry of allow.values()) {
    if (!entry.used) {
      failures.push(`stale allowlist entry ${entry.file}: ${entry.selector} { ${entry.prop} } matches no under-${TARGET_PX}px declaration; remove it so exceptions cannot rot into a blanket pass`);
    }
  }
  return { failures, reports, counts };
}

function selfTest() {
  const css = (text) => [{ file: 'outputs/ThingsBook/style.css', text }];
  const noAllow = { allowlist: [], requiredFloors: [] };
  const cases = [
    ['seeded 20px button fails under floor',
      scanSources({ css: css('.x button{min-height:20px}'), ...noAllow }).failures.length >= 1],
    ['seeded unlabelled 44px button fails as floor-not-target',
      scanSources({ css: css('.x button{min-height:44px}'), ...noAllow }).failures.length >= 1],
    ['48px button passes',
      scanSources({ css: css('.x button{min-height:48px;min-width:48px}'), ...noAllow }).failures.length === 0],
    ['seeded 30px max-height cap on a button fails',
      scanSources({ css: css('.x button{max-height:30px}'), ...noAllow }).failures.length >= 1],
    ['seeded min-height:0 shrink trap on a button fails',
      scanSources({ css: css('.x button{min-height:0}'), ...noAllow }).failures.length >= 1],
    ['seeded JS inline 44px fails',
      scanSources({ js: [{ file: 'outputs/ThingsBook/app.js', text: "b.style.cssText='min-height:44px'" }], ...noAllow }).failures.length >= 1],
    ['allowlisted glyph passes and is reported',
      (() => { const r = scanSources({ css: css('.x input[type=checkbox]{width:20px}'),
        allowlist: [{ file: 'outputs/ThingsBook/style.css', selectors: ['.x input[type=checkbox]'], props: ['width'], kind: 'glyph', reason: 'checkbox glyph inside its 48px label row' }],
        requiredFloors: [] }); return r.failures.length === 0 && r.reports.length === 1; })()],
    ['floor allowlist cannot cover a 40px declaration',
      scanSources({ css: css('.x button{min-height:40px}'),
        allowlist: [{ file: 'outputs/ThingsBook/style.css', selectors: ['.x button'], props: ['min-height'], kind: 'floor', reason: 'labelled floor claim that must not cover 40px' }],
        requiredFloors: [] }).failures.length >= 1],
    ['stale allowlist entry fails',
      scanSources({ css: css('.x button{min-height:48px}'),
        allowlist: [{ file: 'outputs/ThingsBook/style.css', selectors: ['.gone button'], props: ['min-height'], kind: 'floor', reason: 'stale exception that matches nothing at all' }],
        requiredFloors: [] }).failures.length >= 1],
    ['seeded unresolved var() min-height fails',
      scanSources({ css: css('.x button{min-height:var(--tap)}'), ...noAllow }).failures.length >= 1],
    ['seeded JS style.height 20px fails',
      scanSources({ js: [{ file: 'outputs/ThingsBook/app.js', text: "b.style.height='20px'" }], ...noAllow }).failures.length >= 1],
    ['missing required label floor fails',
      scanSources({ css: css('.x{min-height:20px}'), allowlist: [],
        requiredFloors: [{ file: 'outputs/ThingsBook/style.css', selector: '.x-label', why: 'label is the hit area' }] }).failures.length >= 1],
  ];
  const failed = cases.filter(([, ok]) => !ok).map(([name]) => name);
  console.log(`thumb-gate self-test: ${cases.length - failed.length}/${cases.length} seeded cases behave` +
    (failed.length ? ` -- GATE CANNOT FAIL: ${failed.join('; ')}` : ' -- gate can fail'));
  return failed.length === 0;
}

function loadSources(root) {
  const read = (rel) => {
    const abs = path.join(root, rel);
    if (!fs.existsSync(abs)) throw new Error(`thumb-gate: missing shipped source ${rel} under ${root}`);
    return { file: rel, text: fs.readFileSync(abs, 'utf8') };
  };
  const vendorDir = path.join(root, JS_VENDOR_DIR);
  const vendorJs = fs.readdirSync(vendorDir).sort()
    .filter((name) => /\.(js|mjs)$/.test(name))
    .map((name) => read(`${JS_VENDOR_DIR}/${name}`));
  return {
    css: CSS_FILES.map(read),
    html: HTML_FILES.map(read),
    js: [...JS_FILES.map(read), ...vendorJs],
  };
}

function main(argv) {
  if (!selfTest()) process.exit(1);
  if (argv.includes('--self-test')) return;
  const root = path.resolve(argv.find((a) => !a.startsWith('--')) || path.join(__dirname, '..', '..'));
  const sources = loadSources(root);
  const { failures, reports, counts } = scanSources(sources);
  console.log(`Thumb census: ${sources.css.length} stylesheets, ${sources.html.length} pages, ${sources.js.length} JS files; ` +
    `${counts.declarations} size declarations scanned, ${counts.under48} under ${TARGET_PX}px ` +
    `(${counts.floor44} at the ${FLOOR_PX}px floor, ${counts.under44} under it), ${counts.allowlisted} allowlisted with reasons.`);
  for (const report of reports) console.log(`  REPORT ${report}`);
  if (failures.length) {
    console.error(`thumb-gate: ${failures.length} failure(s)`);
    for (const failure of failures) console.error(`  FAIL ${failure}`);
    process.exit(1);
  }
  console.log(`thumb-gate: pass -- no unlabelled under-${TARGET_PX}px hit-area declaration in shipped CSS/HTML/JS; ` +
    `every exception above carries its reason. Static gate only; device UNVERIFIED.`);
}

if (require.main === module) main(process.argv.slice(2));
module.exports = { scanSources, selfTest, ALLOWLIST, REQUIRED_FLOORS, TARGET_PX, FLOOR_PX };
