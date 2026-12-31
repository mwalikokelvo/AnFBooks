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
 * Scope, adapted to this repo: every shipped stylesheet, page and
 * top-level JS module discovered under outputs/ThingsBook/ and
 * outputs/ThingsBook/vendor/ (a new shipped file is scanned, not
 * skipped), including <style> blocks, inline styles in every
 * attribute form, inline scripts/handlers, and size assignments in
 * JS (inline/injected styles beat the stylesheet, so they must
 * carry the size themselves). Syntax cannot evade it: case, signs,
 * exponents, absolute units (pt/cm/mm/in/...), logical properties,
 * flex-basis, quoted/spaced role selectors, CSS escapes, comments,
 * nested rules, zoom/scale shrink, @import/link to an unscanned
 * stylesheet, and JS backtick/bracket/setProperty/cssText/object/
 * concat/template/const-bound forms are all classified the same as
 * a plain px declaration; relative/var/function sizes that cannot
 * be proven >= 48px fail unless allowlisted by exact value.
 * Third-party worker/wasm bundles (pdf.worker.mjs, vendor/ocr/,
 * wasm/) ship no first-party controls and are out of scope; a
 * first-party control moving there must grow this gate in the same
 * change. Dynamic JS sizes computed at runtime (canvas/selection
 * geometry) are beyond a static gate and are not claimed.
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
  { file: 'outputs/ThingsBook/reader.css', selectors: ['.table-book .book-title'], props: ['width'], values: ['25%', '45%'], kind: 'glyph', reason: 'title text column inside the full-width table-book button; the button row is the target' },
  { file: 'outputs/ThingsBook/reader.css', selectors: ['.table-book .book-author'], props: ['width'], values: ['25%'], kind: 'glyph', reason: 'author text column inside the full-width table-book button; the button row is the target' },
  { file: 'outputs/ThingsBook/reader.css', selectors: ['#reader-dialog[open][data-notes=true] .scratchpad textarea', '.reader-body .scratchpad textarea'], props: ['height'], values: ['75%'], kind: 'non-tappable', reason: 'note textarea fills 75% of the scratchpad panel beside its 48px actions; the panel, not a 20px cap, sets its height' },
];


/* Exact JS size-assignment exceptions (file + property + value).
 * A stale entry fails the same way as a CSS allowlist entry. */
const JS_ALLOWLIST = [
  { file: 'outputs/ThingsBook/vendor/research.js', prop: 'width', px: 24, kind: 'glyph', reason: 'spine title text column inside the 48px-wide book spine button; the button is the target' },
  { file: 'outputs/ThingsBook/vendor/listening-moments.js', prop: 'max-height', value: '46vh', kind: 'non-tappable', reason: 'listening-moments panel height cap relative to the viewport; the panel scrolls and its controls carry their own 48px floors' },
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
 * control role/type/tabindex, or a known control class in this app,
 * or when the rule itself says cursor:pointer (any case, escapes
 * decoded before matching). min-height/min-width declarations are
 * checked on every selector (a small min-size is a trap for the next
 * edit whatever it styles today); height/width/max/flex-basis caps
 * are checked on tappable selectors. Logical properties map onto
 * their physical twins (block-size = height in this horizontal app),
 * so renaming a cap cannot evade the gate. */
const TAPPABLE_RE = /(^|[\s>+~,(])(?:[\w*]+\|)?(button|input|select|textarea|summary|a)(?=[\s.:#\[\),]|$)|label:has|\[\s*(?:role\s*=\s*["']?(?:button|tab|switch|link|checkbox|radio)["']?|type\s*=\s*["']?(?:button|submit|reset|image|checkbox|radio|range|file)["']?|tabindex|onclick|contenteditable)(?=[\s\]=~|^$*])|\.(close|nav-item|catalog-chip|catalog-borrow|free-shelf-check|free-shelf-import|primary|secondary|danger|book|view-toggle|reader-dock-toggle|clickable|cta)\b|#(pause-import|timeline-scrub|narrator-stop|narrator-play)\b|\.(btn|button|chip|toggle|tab)[-_a-z0-9]*/i;

const LOGICAL_PROPS = {
  'block-size': 'height', 'inline-size': 'width',
  'min-block-size': 'min-height', 'min-inline-size': 'min-width',
  'max-block-size': 'max-height', 'max-inline-size': 'max-width',
};
const SIZE_PROPS = new Set(['min-height', 'min-width', 'max-height', 'max-width', 'height', 'width', 'flex-basis']);
/* Absolute CSS lengths convert exactly; rem/em use the 16px root the
 * shipped CSS assumes. Relative lengths (%/viewport/ch/...) cannot
 * be verified statically: full-bleed (>=100%) and large-viewport
 * (>=50vw/vh) forms pass, anything smaller is unresolved and fails
 * unless allowlisted by exact file+selector+property+value. */
const ABS_UNITS = { px: 1, pt: 96 / 72, pc: 16, in: 96, cm: 96 / 2.54, mm: 96 / 25.4, q: 96 / 101.6, rem: 16, em: 16 };
const LENGTH_RE = /^([+-]?(?:[0-9]+\.?[0-9]*|\.[0-9]+)(?:e[+-]?[0-9]+)?)([a-z%]+)?$/i;

function decodeCssEscapes(s) {
  return s.replace(/\\([0-9a-f]{1,6})\s?/gi, (_, hex) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/\\(.)/g, '$1');
}

function normSelector(sel) {
  return decodeCssEscapes(sel).trim().replace(/\s+/g, ' ')
    .replace(/\s*([>+~])\s*/g, '$1')
    .replace(/\[\s*([^\]=~|^$*\s]+)\s*([~|^$*]?=)\s*["']?([^"'\]]*?)["']?\s*\]/g, '[$1$2$3]');
}

function splitTopLevel(s, sep) {
  const parts = [];
  let depth = 0; let quote = null; let cur = '';
  for (const ch of s) {
    if (quote) { cur += ch; if (ch === quote) quote = null; continue; }
    if (ch === '"' || ch === "'") { quote = ch; cur += ch; continue; }
    if (ch === '(' || ch === '[') depth++;
    if (ch === ')' || ch === ']') depth--;
    if (ch === sep && depth === 0) { parts.push(cur); cur = ''; continue; }
    cur += ch;
  }
  parts.push(cur);
  return parts;
}

/* Brace-aware rule walk: nested rules (@media, & nesting) yield
 * their inner rules AND the parent rule's own declarations, so a
 * declaration parked beside a nested block cannot hide. */
function cssRules(css) {
  const clean = css.replace(/\/\*[\s\S]*?\*\//g, '');
  const rules = [];
  const walk = (text) => {
    let i = 0;
    while (i < text.length) {
      const open = text.indexOf('{', i);
      if (open === -1) return;
      const prelude = text.slice(i, open).trim();
      let depth = 1; let j = open + 1; let quote = null;
      while (j < text.length && depth > 0) {
        const ch = text[j];
        if (quote) { if (ch === quote) quote = null; }
        else if (ch === '"' || ch === "'") quote = ch;
        else if (ch === '{') depth++;
        else if (ch === '}') depth--;
        j++;
      }
      const inner = text.slice(open + 1, j - 1);
      if (inner.includes('{')) {
        /* Parent's own declarations are the segments outside nested
         * blocks; nested blocks are walked as their own rules. */
        let own = ''; let k = 0;
        while (k < inner.length) {
          const o2 = inner.indexOf('{', k);
          if (o2 === -1) { own += inner.slice(k); break; }
          const semi = inner.lastIndexOf(';', o2);
          own += inner.slice(k, semi === -1 ? k : semi + 1);
          let d2 = 1; let m = o2 + 1; let q2 = null;
          while (m < inner.length && d2 > 0) {
            const c2 = inner[m];
            if (q2) { if (c2 === q2) q2 = null; }
            else if (c2 === '"' || c2 === "'") q2 = c2;
            else if (c2 === '{') d2++;
            else if (c2 === '}') d2--;
            m++;
          }
          k = m;
        }
        if (prelude && !prelude.startsWith('@') && own.trim()) rules.push({ selector: prelude, body: own });
        walk(inner);
      } else if (prelude && !prelude.startsWith('@')) {
        rules.push({ selector: prelude, body: inner });
      }
      i = j;
    }
  };
  walk(clean);
  return rules;
}

function parseDecls(body) {
  const decls = [];
  for (const part of splitTopLevel(body, ';')) {
    const colon = part.indexOf(':');
    if (colon === -1) continue;
    let prop = decodeCssEscapes(part.slice(0, colon)).trim().toLowerCase()
      .replace(/^-(webkit|moz|ms|o)-/, '');
    prop = LOGICAL_PROPS[prop] || prop;
    decls.push({ prop, value: part.slice(colon + 1).trim() });
  }
  return decls;
}

/* Tiny arithmetic evaluator for calc() over absolute lengths only;
 * any relative unit, var() or unknown token makes it unresolved. */
function evalAbsoluteCalc(inner) {
  const tokens = [];
  const re = /\s*([+-]?(?:[0-9]+\.?[0-9]*|\.[0-9]+)(?:e[+-]?[0-9]+)?)([a-z%]+)?|\s*([-+*/()])/gi;
  let m; let consumed = 0;
  while ((m = re.exec(inner)) !== null) {
    if (m.index > consumed && inner.slice(consumed, m.index).trim()) return null;
    consumed = re.lastIndex;
    if (m[3]) { tokens.push(m[3]); continue; }
    const unit = (m[2] || '').toLowerCase();
    if (unit && !(unit in ABS_UNITS)) return null;
    tokens.push(Number(m[1]) * (unit ? ABS_UNITS[unit] : 1));
  }
  if (inner.slice(consumed).trim()) return null;
  let pos = 0;
  const parseExpr = () => {
    let v = parseTerm();
    while (tokens[pos] === '+' || tokens[pos] === '-') { const op = tokens[pos++]; const r = parseTerm(); v = op === '+' ? v + r : v - r; }
    return v;
  };
  const parseTerm = () => {
    let v = parseFactor();
    while (tokens[pos] === '*' || tokens[pos] === '/') { const op = tokens[pos++]; const r = parseFactor(); v = op === '*' ? v * r : v / r; }
    return v;
  };
  const parseFactor = () => {
    const t = tokens[pos++];
    if (t === '(') { const v = parseExpr(); if (tokens[pos++] !== ')') throw new Error('paren'); return v; }
    if (t === '-') return -parseFactor();
    if (t === '+') return parseFactor();
    if (typeof t !== 'number') throw new Error('token');
    return t;
  };
  try {
    const v = parseExpr();
    return pos === tokens.length && Number.isFinite(v) ? v : null;
  } catch { return null; }
}

/* Classify one declared size. Returns {type:'px',px,important},
 * {type:'pass'} (provably >= target / full-bleed / keyword that is
 * not a cap), {type:'unresolved',raw,important} (relative, var(),
 * or a function whose floor/cap cannot be proven), or
 * {type:'ignore'} (invalid declaration a browser drops). */
function classifyValue(prop, rawValue) {
  let value = decodeCssEscapes(String(rawValue)).trim();
  const important = /\!\s*important\s*$/i.test(value);
  value = value.replace(/\!\s*important\s*$/i, '').trim();
  const raw = value.toLowerCase().replace(/\s+/g, '');
  if (/^(auto|none|normal|max-content|min-content|fit-content|stretch|fill-available|-webkit-fill-available|inherit|initial|unset|revert|revert-layer)$/i.test(value)) {
    return { type: 'pass', important };
  }
  const len = value.match(LENGTH_RE);
  if (len) {
    const num = Number(len[1]);
    const unit = (len[2] || '').toLowerCase();
    if (!unit) return num === 0 ? { type: 'px', px: 0, important } : { type: 'ignore', important };
    if (num < 0) return { type: 'ignore', important };
    if (unit in ABS_UNITS) return { type: 'px', px: num * ABS_UNITS[unit], important };
    if (unit === '%' && num >= 100) return { type: 'pass', important };
    if (/^[sd]?(vw|vh|vmin|vmax)$/.test(unit) && num >= 50) return { type: 'pass', important };
    return { type: 'unresolved', raw, important };
  }
  const fn = value.match(/^(var|calc|min|max|clamp|fit-content|env|attr)\(([\s\S]*)\)$/i);
  if (fn) {
    const name = fn[1].toLowerCase(); const inner = fn[2];
    if (name === 'calc') {
      const px = evalAbsoluteCalc(inner);
      return px === null ? { type: 'unresolved', raw, important } : { type: 'px', px, important };
    }
    if (name === 'fit-content') return classifyValue(prop, inner);
    if (name === 'min' || name === 'max' || name === 'clamp') {
      const args = splitTopLevel(inner, ',').map((a) => classifyValue(prop, a));
      if (name === 'min') {
        const small = args.find((a) => a.type === 'px' && a.px < TARGET_PX);
        if (small) return { type: 'px', px: small.px, important };
        return args.every((a) => a.type === 'pass' || (a.type === 'px' && a.px >= TARGET_PX))
          ? { type: 'pass', important } : { type: 'unresolved', raw, important };
      }
      if (name === 'max') {
        if (args.some((a) => a.type === 'pass' || (a.type === 'px' && a.px >= TARGET_PX))) return { type: 'pass', important };
        if (args.every((a) => a.type === 'px')) return { type: 'px', px: Math.max(...args.map((a) => a.px)), important };
        return { type: 'unresolved', raw, important };
      }
      /* clamp(lo, preferred, hi) */
      const [lo, , hi] = args;
      if (prop.startsWith('max-')) {
        if (hi && hi.type === 'px' && hi.px < TARGET_PX) return { type: 'px', px: hi.px, important };
        return hi && (hi.type === 'pass' || (hi.type === 'px' && hi.px >= TARGET_PX))
          ? { type: 'pass', important } : { type: 'unresolved', raw, important };
      }
      return lo && (lo.type === 'pass' || (lo.type === 'px' && lo.px >= TARGET_PX))
        ? { type: 'pass', important } : { type: 'unresolved', raw, important };
    }
    return { type: 'unresolved', raw, important };
  }
  return { type: 'ignore', important };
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
  const scannedCss = new Set(css.map(({ file }) => file));
  const floorSeen = new Set();

  const checkDecl = ({ file, selector, body, prop, classified }) => {
    if (classified.type === 'ignore') return;
    counts.declarations++;
    const tappable = selector !== null &&
      (TAPPABLE_RE.test(selector) || /cursor\s*:\s*pointer/i.test(decodeCssEscapes(body || '')));
    const isMin = prop === 'min-height' || prop === 'min-width';
    /* min-width:0 is a flex-overflow guard, not a hit-area cap; the
     * width itself is set by flex/content and width/max-width caps
     * are checked. min-height:0 on a control is a shrink trap. */
    if (prop === 'min-width' && classified.type === 'px' && classified.px === 0) return;
    const gated = isMin || tappable || selector === null;
    const hit = selector ? allow.get(`${file}|${selector}|${prop}`) : null;
    if (classified.type === 'pass') {
      if (prop === 'min-height' && selector) floorSeen.add(`${file}|${selector}`);
      return;
    }
    if (classified.type === 'px' && classified.px >= TARGET_PX) {
      if (prop === 'min-height' && selector) floorSeen.add(`${file}|${selector}`);
      return;
    }
    if (!gated && !hit) return;
    const shown = classified.type === 'px' ? `${Math.round(classified.px * 100) / 100}px` : classified.raw;
    const where = selector ? `${file}: ${selector} { ${prop}: ${shown} }` : `${file}: inline/injected ${prop}: ${shown}`;
    if (hit) {
      const valueOk = classified.type === 'unresolved'
        ? Array.isArray(hit.values) && hit.values.includes(classified.raw)
        : !hit.values;
      if (valueOk) {
        hit.used = true;
        if (classified.type === 'px') {
          if (hit.kind === 'floor' && classified.px < FLOOR_PX) {
            failures.push(`${where} -- allowlisted as 44px floor but declares ${shown}; the floor label cannot cover under-floor sizes, grow it to ${TARGET_PX}px or re-justify as glyph/non-tappable`);
            return;
          }
          if (hit.kind !== 'floor' && classified.px >= FLOOR_PX) {
            failures.push(`${where} -- allowlisted as ${hit.kind} but declares ${shown} in the 44-47px band; that band needs a kind "floor" entry naming why ${TARGET_PX}px breaks the layout`);
            return;
          }
          counts.under48++;
          if (classified.px >= FLOOR_PX) counts.floor44++; else counts.under44++;
        }
        counts.allowlisted++;
        reports.push(`${where} -- allowlisted (${hit.kind}): ${hit.reason}`);
        return;
      }
    }
    if (!gated) return;
    if (classified.type === 'unresolved') {
      failures.push(`${where} -- size the gate cannot verify against ${TARGET_PX}px (relative/var/function); declare a plain absolute size, a full-bleed/large-viewport form, or allowlist the exact selector+value with its reason`);
    } else {
      counts.under48++;
      if (classified.px >= FLOOR_PX) counts.floor44++; else counts.under44++;
      if (classified.px < FLOOR_PX) {
        failures.push(`${where} -- under the ${FLOOR_PX}px floor with no allowlist reason; grow the hit area to ${TARGET_PX}px (glyph may stay small) or allowlist the exact selector with why it is not the target`);
      } else {
        failures.push(`${where} -- ${shown} is the labelled floor, not the ${TARGET_PX}px target; grow it to ${TARGET_PX}px where layout allows, or allowlist it as kind "floor" naming why 48 breaks this layout`);
      }
    }
    if (classified.important) failures.push(`${where} -- !important cap under ${TARGET_PX}px cannot be overridden by a later floor rule`);
  };

  /* zoom/scale/transform:scale shrink the presented (and tappable)
   * box without touching any size declaration. */
  const checkShrink = ({ file, selector, body, prop, value }) => {
    const tappable = selector === null ||
      TAPPABLE_RE.test(selector) || /cursor\s*:\s*pointer/i.test(decodeCssEscapes(body || ''));
    if (!tappable) return;
    let factor = null;
    if (prop === 'transform') {
      const m = String(value).match(/scale[xy]?\s*\(\s*([0-9]*\.?[0-9]+)(%?)/i);
      if (m) factor = Number(m[1]) * (m[2] ? 0.01 : 1);
    } else {
      const nums = String(value).match(/[0-9]*\.?[0-9]+%?/g) || [];
      if (nums.length) factor = Math.min(...nums.map((n) => parseFloat(n) * (n.endsWith('%') ? 0.01 : 1)));
    }
    if (factor !== null && factor < 1) {
      failures.push(`${file}: ${selector || 'inline/injected'} { ${prop}: ${value} } -- shrink factor ${factor} presents a smaller hit area than declared; keep tappable boxes at scale/zoom >= 1`);
    }
  };

  const scanDeclList = (file, selector, body, { skipMin = false } = {}) => {
    for (const { prop, value } of parseDecls(body)) {
      if (SIZE_PROPS.has(prop)) {
        if (skipMin && (prop === 'min-height' || prop === 'min-width')) continue;
        checkDecl({ file, selector, body, prop, classified: classifyValue(prop, value) });
      } else if (prop === 'flex') {
        /* flex: <grow> <shrink> <basis> -- a small absolute basis caps
         * the main size of a tappable flex item. */
        const basis = value.trim().split(/\s+/).pop();
        if (basis && basis !== value.trim()) {
          checkDecl({ file, selector, body, prop: 'flex-basis', classified: classifyValue('flex-basis', basis) });
        }
      } else if (prop === 'zoom' || prop === 'scale' || prop === 'transform') {
        checkShrink({ file, selector, body, prop, value });
      }
    }
  };

  const resolveRelative = (fromFile, href) => {
    const clean = href.split(/[?#]/)[0];
    if (/^(https?:)?\/\//i.test(clean) || clean.startsWith('data:')) return null;
    const dir = fromFile.split('/').slice(0, -1);
    for (const part of clean.split('/')) {
      if (part === '..') dir.pop();
      else if (part && part !== '.') dir.push(part);
    }
    return dir.join('/');
  };

  const scanCssText = (file, text) => {
    for (const m of text.matchAll(/@import\s+(?:url\(\s*)?["']?([^"')\s]+)/gi)) {
      const target = resolveRelative(file, m[1]);
      if (target && !scannedCss.has(target)) {
        failures.push(`${file}: @import "${m[1]}" pulls in unscanned stylesheet ${target}; the gate must scan every shipped stylesheet in the same change`);
      }
    }
    for (const rule of cssRules(text)) {
      for (const part of splitTopLevel(rule.selector, ',')) {
        const selector = normSelector(part);
        if (!selector) continue;
        scanDeclList(file, selector, rule.body);
      }
    }
  };

  for (const { file, text } of css) scanCssText(file, text);

  const jsAllow = new Map(jsAllowlist.map((e) => [
    `${e.file}|${e.prop}|${e.value !== undefined ? e.value : e.px}`, { ...e, used: false },
  ]));
  const checkJsDecl = (file, prop, classified) => {
    if (classified.type === 'ignore' || classified.type === 'pass') { counts.declarations++; return; }
    if (classified.type === 'px' && classified.px >= TARGET_PX) { counts.declarations++; return; }
    const key = `${file}|${prop}|${classified.type === 'px' ? classified.px : classified.raw}`;
    const hit = jsAllow.get(key);
    if (hit) {
      hit.used = true;
      counts.declarations++; counts.allowlisted++;
      if (classified.type === 'px') { counts.under48++; counts.under44++; }
      reports.push(`${file}: inline/injected ${prop}: ${classified.type === 'px' ? `${classified.px}px` : classified.raw} -- allowlisted (${hit.kind}): ${hit.reason}`);
      return;
    }
    checkDecl({ file, selector: null, body: '', prop, classified });
  };

  /* JS literal value expressions: '20px', "20px", `20px`, `${20}px`,
   * '20'+'px', 20+'px', and identifiers bound to such literals by a
   * const in the same file. Dynamic expressions (runtime
   * geometry) are the static gate's honest limit, named in docs. */
  const LITERAL = String.raw`(?:'(?:[^'\\]|\\.)*'|"(?:[^"\\]|\\.)*"|` + '`(?:[^`\\\\]|\\\\.)*`' + String.raw`|[0-9]*\.?[0-9]+|[A-Za-z_$][\w$]*)`;
  const VALUE_EXPR = `${LITERAL}(?:\\s*\\+\\s*${LITERAL})*`;
  const literalString = (expr, consts) => {
    const parts = splitTopLevel(expr, '+').map((p) => p.trim());
    let out = '';
    for (const part of parts) {
      const q = part.match(/^(['"`])([\s\S]*)\1$/);
      if (q) {
        let inner = q[2];
        if (q[1] === '`') {
          let ok = true;
          inner = inner.replace(/\$\{([^}]*)\}/g, (_, e) => {
            const v = literalString(e.trim(), consts);
            if (v === null) { ok = false; return ''; }
            return v;
          });
          if (!ok) return null;
        }
        out += inner.replace(/\\(.)/g, '$1');
      } else if (/^[0-9]*\.?[0-9]+$/.test(part)) {
        out += part;
      } else if (/^[A-Za-z_$][\w$]*$/.test(part) && consts.has(part)) {
        out += consts.get(part);
      } else return null;
    }
    return out;
  };

  const CAMEL_PROPS = {
    minHeight: 'min-height', minWidth: 'min-width', maxHeight: 'max-height', maxWidth: 'max-width',
    height: 'height', width: 'width', blockSize: 'height', inlineSize: 'width',
    minBlockSize: 'min-height', minInlineSize: 'min-width',
    maxBlockSize: 'max-height', maxInlineSize: 'max-width', flexBasis: 'flex-basis',
  };

  const scanJsText = (file, text) => {
    const consts = new Map();
    for (const m of text.matchAll(new RegExp(String.raw`\bconst\s+([A-Za-z_$][\w$]*)\s*=\s*(${VALUE_EXPR})\s*;`, 'g'))) {
      const v = literalString(m[2], consts);
      if (v === null) continue;
      if (consts.has(m[1]) && consts.get(m[1]) !== v) consts.delete(m[1]);
      else consts.set(m[1], v);
    }
    const declFromValue = (prop, expr) => {
      const v = literalString(expr, consts);
      if (v === null) return;
      if (prop === 'zoom' || prop === 'scale' || prop === 'transform') {
        checkShrink({ file, selector: null, body: '', prop, value: v });
        return;
      }
      checkJsDecl(file, prop, classifyValue(prop, v));
    };
    const declListFromValue = (expr) => {
      const v = literalString(expr, consts);
      if (v === null) return;
      /* min-* in the same string is caught by the bare-declaration
       * scan below; skip it here so one declaration counts once. */
      for (const { prop, value } of parseDecls(v)) {
        if (prop === 'min-height' || prop === 'min-width') continue;
        if (SIZE_PROPS.has(prop)) checkJsDecl(file, prop, classifyValue(prop, value));
        else if (prop === 'zoom' || prop === 'scale' || prop === 'transform') {
          checkShrink({ file, selector: null, body: '', prop, value });
        }
      }
    };
    /* el.style.minHeight = ... / el.style['min-height'] = ... /
     * el.style.cssText = ... (any quotes, spacing, concat, template) */
    const styleRe = new RegExp(
      String.raw`\.style\s*(?:\.\s*([A-Za-z]+)|\[\s*(['"\x60])([A-Za-z-]+)\2\s*\])\s*\+?=\s*(${VALUE_EXPR})`, 'g');
    for (const m of text.matchAll(styleRe)) {
      const name = m[1] || m[3];
      if (name === 'cssText') { declListFromValue(m[4]); continue; }
      const prop = CAMEL_PROPS[name] || LOGICAL_PROPS[name] || (SIZE_PROPS.has(name) ? name : null);
      if (prop) declFromValue(prop, m[4]);
      else if (name === 'zoom' || name === 'scale' || name === 'transform') declFromValue(name, m[4]);
    }
    /* style.setProperty('min-height', '20px') / .css('height','20px') */
    const setPropRe = new RegExp(
      String.raw`\.(?:setProperty|css)\(\s*(['"\x60])([a-z-]+)\1\s*,\s*(${VALUE_EXPR})`, 'g');
    for (const m of text.matchAll(setPropRe)) {
      const prop = LOGICAL_PROPS[m[2]] || (SIZE_PROPS.has(m[2]) ? m[2] : null);
      if (prop) declFromValue(prop, m[3]);
      else if (m[2] === 'zoom' || m[2] === 'scale' || m[2] === 'transform') declFromValue(m[2], m[3]);
    }
    /* setAttribute('style', 'height:20px') */
    const setAttrRe = new RegExp(
      String.raw`\.setAttribute\(\s*(['"\x60])style\1\s*,\s*(${VALUE_EXPR})`, 'g');
    for (const m of text.matchAll(setAttrRe)) declListFromValue(m[2]);
    /* Object.assign(el.style, {minHeight:'20px'}) / .css({height:'20px'}) */
    const objectRe = /(?:Object\.assign\([^)]*\.style[^)]*?|\.css\()\s*\{([^{}]*)\}/g;
    for (const m of text.matchAll(objectRe)) {
      for (const entry of splitTopLevel(m[1], ',')) {
        const kv = entry.match(new RegExp(String.raw`^\s*['"]?([A-Za-z-]+)['"]?\s*:\s*(${VALUE_EXPR})\s*$`));
        if (!kv) continue;
        const prop = CAMEL_PROPS[kv[1]] || LOGICAL_PROPS[kv[1]] || (SIZE_PROPS.has(kv[1]) ? kv[1] : null);
        if (prop) declFromValue(prop, kv[2]);
      }
    }
    /* Camel-case min/max keys in any style object. Bare height/width
     * keys stay ungated: in JS they are usually canvas/object
     * geometry, and style-context height/width is gated above. */
    const camelRe = new RegExp(
      String.raw`\b(minHeight|minWidth|maxHeight|maxWidth|minBlockSize|minInlineSize|maxBlockSize|maxInlineSize)\s*:\s*(${VALUE_EXPR})(?=\s*(?:,|}|;|\n|$))`, 'g');
    for (const m of text.matchAll(camelRe)) {
      const v = literalString(m[2], consts);
      if (v === null) continue;
      const prop = CAMEL_PROPS[m[1]];
      checkJsDecl(file, prop, classifyValue(prop, /^[0-9]*\.?[0-9]+$/.test(v.trim()) ? `${v.trim()}px` : v));
    }
    /* Bare kebab min-size declarations anywhere in JS strings
     * (cssText, injected <style> text, style objects): any case,
     * sign, exponent, absolute/relative unit, or function form. */
    const bareRe = /(?<![-\w])(min-height|min-width|min-block-size|min-inline-size)\s*:\s*([+-]?(?:[0-9]+\.?[0-9]*|\.[0-9]+)(?:e[+-]?[0-9]+)?[a-z%]+|(?:var|calc|clamp|min|max)\([^)]*\)|0(?![0-9a-z%]))/gi;
    for (const m of text.matchAll(bareRe)) {
      const prop = LOGICAL_PROPS[m[1].toLowerCase()] || m[1].toLowerCase();
      checkJsDecl(file, prop, classifyValue(prop, m[2]));
    }
    /* Injected stylesheet text: el.textContent = '.x button{height:20px}' */
    const injectRe = new RegExp(
      String.raw`\.(?:textContent|innerHTML)\s*\+?=\s*(${VALUE_EXPR})|\.insertAdjacentHTML\(\s*['"][^'"]*['"]\s*,\s*(${VALUE_EXPR})`, 'g');
    for (const m of text.matchAll(injectRe)) {
      const v = literalString(m[1] || m[2], consts);
      if (v && v.includes('{')) scanCssText(file, v);
    }
  };

  for (const { file, text } of html) {
    for (const m of text.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/gi)) scanCssText(file, m[1]);
    for (const m of text.matchAll(/<link\b[^>]*>/gi)) {
      if (!/rel\s*=\s*["']?stylesheet/i.test(m[0])) continue;
      const href = m[0].match(/href\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i);
      if (!href) continue;
      const target = resolveRelative(file, href[1] || href[2] || href[3]);
      if (target && !scannedCss.has(target)) {
        failures.push(`${file}: stylesheet link "${href[1] || href[2] || href[3]}" is not scanned by the gate (${target}); add it to the scanned set in the same change`);
      }
    }
    /* Inline styles in every attribute form: double, single,
     * unquoted, spaced around the equals sign. */
    for (const m of text.matchAll(/\bstyle\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/gi)) {
      scanDeclList(file, null, m[1] || m[2] || m[3]);
    }
    /* height/width attributes on control elements. */
    for (const m of text.matchAll(/<(button|input|select|textarea|a)\b[^>]*?\b(height|width)\s*=\s*["']?([0-9]+)/gi)) {
      checkDecl({ file, selector: null, body: '', prop: m[2].toLowerCase(),
        classified: { type: 'px', px: Number(m[3]), important: false } });
    }
    /* Inline scripts and event handlers are JS like any other. */
    for (const m of text.matchAll(/<script(?![^>]*\bsrc\s*=)[^>]*>([\s\S]*?)<\/script>/gi)) {
      scanJsText(file, m[1]);
    }
    for (const m of text.matchAll(/\bon[a-z]+\s*=\s*(?:"([^"]*)"|'([^']*)')/gi)) {
      scanJsText(file, m[1] || m[2]);
    }
  }
  for (const { file, text } of js) scanJsText(file, text);

  for (const entry of jsAllow.values()) {
    if (!entry.used && js.some(({ file }) => file === entry.file)) {
      failures.push(`stale JS allowlist entry ${entry.file}: ${entry.prop}: ${entry.value !== undefined ? entry.value : `${entry.px}px`} matches no assignment; remove it so exceptions cannot rot into a blanket pass`);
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
  const html = (text) => [{ file: 'outputs/ThingsBook/index.html', text }];
  const js = (text) => [{ file: 'outputs/ThingsBook/app.js', text }];
  const noAllow = { allowlist: [], jsAllowlist: [], requiredFloors: [] };
  const failsCss = (text) => scanSources({ css: css(text), ...noAllow }).failures.length >= 1;
  const failsHtml = (text) => scanSources({ html: html(text), ...noAllow }).failures.length >= 1;
  const failsJs = (text) => scanSources({ js: js(text), ...noAllow }).failures.length >= 1;
  const passesCss = (text) => scanSources({ css: css(text), ...noAllow }).failures.length === 0;
  const cases = [
    ['seeded 20px button fails under floor', failsCss('.x button{min-height:20px}')],
    ['seeded unlabelled 44px button fails as floor-not-target', failsCss('.x button{min-height:44px}')],
    ['48px button passes', passesCss('.x button{min-height:48px;min-width:48px}')],
    ['seeded 30px max-height cap on a button fails', failsCss('.x button{max-height:30px}')],
    ['seeded min-height:0 shrink trap on a button fails', failsCss('.x button{min-height:0}')],
    ['seeded JS inline 44px fails', failsJs("b.style.cssText='min-height:44px'")],
    ['allowlisted glyph passes and is reported',
      (() => { const r = scanSources({ css: css('.x input[type=checkbox]{width:20px}'),
        allowlist: [{ file: 'outputs/ThingsBook/style.css', selectors: ['.x input[type=checkbox]'], props: ['width'], kind: 'glyph', reason: 'checkbox glyph inside its 48px label row' }],
        jsAllowlist: [], requiredFloors: [] }); return r.failures.length === 0 && r.reports.length === 1; })()],
    ['floor allowlist cannot cover a 40px declaration',
      scanSources({ css: css('.x button{min-height:40px}'),
        allowlist: [{ file: 'outputs/ThingsBook/style.css', selectors: ['.x button'], props: ['min-height'], kind: 'floor', reason: 'labelled floor claim that must not cover 40px' }],
        jsAllowlist: [], requiredFloors: [] }).failures.length >= 1],
    ['glyph allowlist cannot cover a 46px declaration',
      scanSources({ css: css('.x button{min-height:46px}'),
        allowlist: [{ file: 'outputs/ThingsBook/style.css', selectors: ['.x button'], props: ['min-height'], kind: 'glyph', reason: 'glyph claim that must not cover the floor band' }],
        jsAllowlist: [], requiredFloors: [] }).failures.length >= 1],
    ['stale allowlist entry fails',
      scanSources({ css: css('.x button{min-height:48px}'),
        allowlist: [{ file: 'outputs/ThingsBook/style.css', selectors: ['.gone button'], props: ['min-height'], kind: 'floor', reason: 'stale exception that matches nothing at all' }],
        jsAllowlist: [], requiredFloors: [] }).failures.length >= 1],
    ['seeded unresolved var() min-height fails', failsCss('.x button{min-height:var(--tap)}')],
    ['seeded JS style.height 20px fails', failsJs("b.style.height='20px'")],
    ['missing required label floor fails',
      scanSources({ css: css('.x{min-height:20px}'), allowlist: [], jsAllowlist: [],
        requiredFloors: [{ file: 'outputs/ThingsBook/style.css', selector: '.x-label', why: 'label is the hit area' }] }).failures.length >= 1],
    /* Hostile syntax evasions (independent-review BLOCK, Dec 31):
     * every spelling below presents the same small hit area and must
     * fail the same way as the plain px declaration. */
    ['uppercase property and unit fail', failsCss('.x button{MIN-HEIGHT:20PX}')],
    ['signed length fails', failsCss('.x button{min-height:+20px}')],
    ['exponent length fails', failsCss('.x button{min-height:2e1px}')],
    ['point length fails (15pt = 20px)', failsCss('.x button{min-height:15pt}')],
    ['centimetre length fails', failsCss('.x button{min-height:0.5cm}')],
    ['millimetre length fails', failsCss('.x button{min-height:5mm}')],
    ['inch length fails', failsCss('.x button{min-height:0.25in}')],
    ['small viewport-unit min-height fails', failsCss('.x button{min-height:3vh}')],
    ['small percentage min-height fails', failsCss('.x button{min-height:10%}')],
    ['ch-unit min-width fails', failsCss('.x button{min-width:3ch}')],
    ['logical min-block-size fails', failsCss('.x button{min-block-size:20px}')],
    ['logical block-size cap fails', failsCss('.x button{block-size:20px}')],
    ['logical max-inline-size cap fails', failsCss('.x button{max-inline-size:20px}')],
    ['flex-basis cap fails', failsCss('.x button{flex-basis:20px}')],
    ['flex shorthand basis cap fails', failsCss('.x button{flex:0 0 20px}')],
    ['height var() on a button fails', failsCss('.x button{height:var(--h)}')],
    ['max-height calc(20px) fails', failsCss('.x button{max-height:calc(20px)}')],
    ['uppercase CALC min-height fails', failsCss('.x button{min-height:CALC(20px)}')],
    ['calc arithmetic under target fails', failsCss('.x button{min-height:calc(10px + 10px)}')],
    ['clamp with a low floor fails', failsCss('.x button{min-height:clamp(20px,5vh,64px)}')],
    ['min() with a small cap fails', failsCss('.x button{height:min(20px,100%)}')],
    ['quoted role selector cap fails', failsCss('.x [role="button"]{height:20px}')],
    ['spaced role selector cap fails', failsCss('.x [role = button]{height:20px}')],
    ['type selector cap fails', failsCss('.x [type="submit"]{height:20px}')],
    ['uppercase cursor:pointer cap fails', failsCss('.x{CURSOR:POINTER;height:20px}')],
    ['escaped property name fails', failsCss('.x button{min\\-height:20px}')],
    ['escaped unit fails', failsCss('.x button{min-height:20\\70 x}')],
    ['comment-split declaration fails', failsCss('.x button{min-height/**/:/**/20px}')],
    ['nested-rule parent declaration fails', failsCss('.card{& span{color:red} min-height:20px}')],
    ['@media nested cap fails', failsCss('@media (max-width:600px){.x button{min-height:20px}}')],
    [':is(button) cap fails', failsCss(':is(button){height:20px}')],
    ['zoom shrink fails', failsCss('.x button{zoom:.4;min-height:48px}')],
    ['transform scale shrink fails', failsCss('.x button{transform:scale(.4);min-height:48px}')],
    ['scale property shrink fails', failsCss('.x button{scale:.4;min-height:48px}')],
    ['@import of unscanned stylesheet fails', failsCss('@import "small.css";')],
    ['full-bleed and large-viewport sizes pass',
      passesCss('.x button{width:100%;min-height:70vh;max-width:min(350px,70vw)}')],
    ['clamp with a 48px floor passes', passesCss('.x button{min-height:clamp(48px,5vh,64px)}')],
    ['single-quoted inline style fails', failsHtml("<button style='min-height:20px'>x</button>")],
    ['spaced style attribute fails', failsHtml('<button style = "min-height:20px">x</button>')],
    ['unquoted style attribute fails', failsHtml('<button style=min-height:20px>x</button>')],
    ['inline style height cap fails', failsHtml('<button style="height:20px">x</button>')],
    ['control height attribute fails', failsHtml('<input type="image" height="20">')],
    ['unscanned stylesheet link fails', failsHtml('<link rel="stylesheet" href="small.css">')],
    ['inline script style assignment fails',
      failsHtml("<script>b.style.minHeight='20px'</script>")],
    ['event-handler style assignment fails',
      failsHtml('<button onclick="this.style.minHeight=\'20px\'">x</button>')],
    ['JS backtick assignment fails', failsJs('b.style.minHeight=`20px`')],
    ['JS bracket assignment fails', failsJs("b.style['minHeight']='20px'")],
    ['JS bracket kebab assignment fails', failsJs("b.style['min-height']='20px'")],
    ['JS setProperty fails', failsJs("b.style.setProperty('min-height','20px')")],
    ['JS setProperty height fails', failsJs("b.style.setProperty('height','20px')")],
    ['JS cssText height fails', failsJs("b.style.cssText='height:20px'")],
    ['JS cssText uppercase fails', failsJs("b.style.cssText='MIN-HEIGHT:20PX'")],
    ['JS Object.assign style object fails', failsJs("Object.assign(b.style,{minHeight:'20px'})")],
    ['JS Object.assign height fails', failsJs("Object.assign(b.style,{height:'20px'})")],
    ['JS rem assignment fails', failsJs("b.style.minHeight='1rem'")],
    ['JS point assignment fails', failsJs("b.style.minHeight='15pt'")],
    ['JS leading-space value fails', failsJs("b.style.minHeight=' 20px'")],
    ['JS concatenated value fails', failsJs("b.style.minHeight='20'+'px'")],
    ['JS template-expression value fails', failsJs('b.style.minHeight=`${20}px`')],
    ['JS numeric concatenation fails', failsJs("b.style.minHeight=20+'px'")],
    ['JS const-bound value fails', failsJs("const h='20px';b.style.minHeight=h;")],
    ['JS setAttribute style height fails', failsJs("b.setAttribute('style','height:20px')")],
    ['JS injected stylesheet height fails', failsJs("s.textContent='.x button{height:20px}'")],
    ['JS spaced style access fails', failsJs("b.style . minHeight = '20px'")],
    ['JS .css() assignment fails', failsJs("$(b).css('min-height','20px')")],
    ['JS camel-case minHeight key fails', failsJs("const s={minHeight:'20px'};")],
    ['JS logical blockSize assignment fails', failsJs("b.style.blockSize='20px'")],
    ['JS zoom shrink fails', failsJs("b.style.zoom='0.4'")],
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
  /* Discover shipped files instead of listing them: a new top-level
   * stylesheet, page or JS module is scanned automatically, so
   * moving a control into a fresh file cannot evade the gate.
   * pdf.worker.mjs is the third-party worker bundle named above. */
  const discover = (dir, exts) => fs.readdirSync(path.join(root, dir)).sort()
    .filter((name) => exts.some((ext) => name.endsWith(ext)) && name !== 'pdf.worker.mjs')
    .map((name) => `${dir}/${name}`);
  const top = 'outputs/ThingsBook';
  const vendor = 'outputs/ThingsBook/vendor';
  return {
    css: [...discover(top, ['.css']), ...discover(vendor, ['.css'])].map(read),
    html: discover(top, ['.html']).map(read),
    js: [...discover(top, ['.js', '.mjs', '.cjs']), ...discover(vendor, ['.js', '.mjs', '.cjs'])].map(read),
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
