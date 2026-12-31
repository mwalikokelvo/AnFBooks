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
 * skipped), plus the first-party OCR controller, including <style>
 * blocks, inline styles in every attribute form (entity-encoded
 * included), inline scripts/handlers, iframe srcdoc, and size
 * assignments in JS (inline/injected styles beat the stylesheet,
 * so they must carry the size themselves). Syntax cannot evade
 * it: case, signs, exponents, every unit (absolute units convert
 * exactly; font-relative em/rem/ex/ch/lh and percentage min-sizes
 * prove no floor and fail closed, as do %/viewport/container
 * sizes that cannot be proven), logical properties, flex/grid/
 * contain-intrinsic shorthand caps, content keywords, unknown or
 * unprovable functions (var/env/attr/round/mod/hypot, min/max/
 * clamp compositions whose floor is not proven), quoted/spaced/
 * ~= role, type and class selectors, ::part, label/option/area
 * subjects, a generic class/id shipped markup puts on a control,
 * cursor:pointer split into another rule, a cap on a variant of
 * a required-floor selector, CSS escapes (including escaped
 * at-rule names), comments (including inside an inline-style or
 * cssText property name), @media/@supports/@layer/@container
 * nested inside a rule, & and selector-list nesting, @keyframes
 * sizes and persistent (fill/infinite) keyframe shrink,
 * zoom/scale/transform/clip shrink, all:unset floor resets, and
 * JS backtick/bracket/computed-name setProperty/cssText/object/
 * concat/template/ternary/let-var-bound/alias/animate/
 * attributeStyleMap/innerHTML/insertRule/DOMParser/fragment/
 * setHTML/Blob/tagged-template/prototype-call/descriptor/
 * attribute-node forms, plus encoded literal values
 * (atob/fromCharCode/join/decodeURIComponent), are all
 * classified the same as a plain px declaration. A reference to
 * unscanned code, styles or embedded pages (@import, stylesheet
 * link, script src, dynamic import, Worker/serviceWorker/
 * importScripts/fetch, script/link/iframe element loads,
 * iframe/object/embed src, modulepreload, importmap, .src/
 * .href/workerSrc, external URL) fails closed, as does computed
 * code (eval/Function with a non-literal body) and a computed
 * module/worker specifier; data: payloads are decoded and
 * scanned. Relative/var/function sizes that cannot be proven
 * >= 48px fail unless allowlisted by exact value or floored by
 * a proven min-size in the same block. Third-party worker/wasm
 * bundles (pdf.worker.mjs, tesseract, wasm/) ship no
 * first-party controls and are reached only through exact
 * allowlist entries (reference, computed-site and code-exec
 * sites are all stale-checked); a first-party control moving
 * there must grow this gate in the same change. Dynamic JS
 * sizes computed at runtime (canvas/selection geometry), a
 * computed markup/stylesheet payload (book content), transient
 * keyframe scale, and a control sized only by padding/font or
 * absolute inset geometry are beyond a static gate and are not
 * claimed.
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
];


/* Exact JS size-assignment exceptions (file + property + value).
 * A stale entry fails the same way as a CSS allowlist entry. */
const JS_ALLOWLIST = [
  { file: 'outputs/ThingsBook/vendor/research.js', prop: 'width', px: 24, kind: 'glyph', reason: 'spine title text column inside the 48px-wide book spine button; the button is the target' },
  { file: 'outputs/ThingsBook/vendor/listening-moments.js', prop: 'max-height', value: '46vh', kind: 'non-tappable', reason: 'listening-moments panel height cap relative to the viewport; the panel scrolls and its controls carry their own 48px floors' },
  { file: 'outputs/ThingsBook/vendor/reader-libs.js', prop: 'height', px: 10, kind: 'non-tappable', reason: 'third-party pdf.js text-layer span sizing, not a first-party control' },
];

/* Exact references to third-party bundles the gate does not scan
 * (file + resolved target). Stale entries fail. First-party code
 * can never be allowlisted here: it must be scanned. */
const REFERENCE_ALLOWLIST = [
  { file: 'outputs/ThingsBook/reader.js', target: 'outputs/ThingsBook/pdf.worker.mjs', reason: 'third-party pdf.js worker bundle; it ships no first-party controls and runs off the UI thread' },
  { file: 'outputs/ThingsBook/vendor/pdf-photo-tools.js', target: 'outputs/ThingsBook/pdf.worker.mjs', reason: 'third-party pdf.js worker bundle; it ships no first-party controls and runs off the UI thread' },
  { file: 'outputs/ThingsBook/vendor/reader-libs.js', target: 'outputs/ThingsBook/pdf.worker.mjs', reason: 'third-party pdf.js worker bundle; it ships no first-party controls and runs off the UI thread' },
];

/* Exact computed-code sites in third-party bundles (file + exact
 * call snippet, whitespace-insensitive). eval/Function with a
 * literal body is scanned as JS; a computed body fails closed
 * unless it is one of these reviewed bundle-internal sites.
 * Stale entries fail. First-party code can never be listed here:
 * it must write the code where the gate can read it. */
const CODE_EXEC_ALLOWLIST = [
  { file: 'outputs/ThingsBook/vendor/mammoth.browser.min.js', snippet: 'newFunction(argument,"_",source)', reason: 'third-party mammoth template compiler inside the vendored bundle; it generates document-conversion code, no first-party controls' },
  { file: 'outputs/ThingsBook/vendor/pdf-main-thread.js', snippet: "Function('returnrequire(\"'", reason: 'third-party pdf.js bundle module loader shim; no first-party controls are generated' },
  { file: 'outputs/ThingsBook/vendor/pdf-main-thread.js', snippet: 'newFunction("src","srcOffset","dest","destOffset",p)', reason: 'third-party pdf.js bundle generated copy routine; no first-party controls are generated' },
  { file: 'outputs/ThingsBook/vendor/reader-libs.js', snippet: "Function('returnrequire(\"'", reason: 'third-party pdf.js bundle module loader shim; no first-party controls are generated' },
];

/* Exact computed module/worker/element loads (file + exact call
 * snippet). A literal import()/Worker() must resolve to a
 * scanned file; a computed specifier fails closed unless it is
 * one of these reviewed sites: third-party bundle-internal loads,
 * or a lazy loader whose callers pass only literal filenames of
 * discovered, scanned files. Stale entries fail. */
const COMPUTED_REFERENCE_ALLOWLIST = [
  { file: 'outputs/ThingsBook/vendor/pdf-main-thread.js', snippet: 'import(n)', reason: 'third-party pdf.js bundle internal dynamic module load; the worker bundle it reaches is reference-allowlisted exactly' },
  { file: 'outputs/ThingsBook/vendor/reader-libs.js', snippet: 'import(this.workerSrc)', reason: 'third-party pdf.js worker load through its workerSrc property; the worker bundle is reference-allowlisted exactly' },
  { file: 'outputs/ThingsBook/vendor/reader-libs.js', snippet: 'newWorker(e,{type:"module"})', reason: 'third-party pdf.js bundle spawns its worker from a computed URL; the worker bundle is reference-allowlisted exactly' },
  { file: 'outputs/ThingsBook/vendor/archive-libs.js', snippet: 'newWorker(Mn[r]', reason: 'third-party archive bundle spawns its own compression worker from a blob URL; it ships no first-party controls' },
  { file: 'outputs/ThingsBook/app.js', snippet: 'sc.src=f', reason: 'lazy loader whose only callers pass literal vendor filenames in the same file; every such file is discovered and scanned' },
  { file: 'outputs/ThingsBook/app.js', snippet: 'sc.src=src', reason: 'format-converter loader whose src comes from a literal filename map in the same file; every mapped file is discovered and scanned' },
  { file: 'outputs/ThingsBook/vendor/listening-ui.js', snippet: 'sc.src=f', reason: 'lazy loader over a literal vendor filename list in the same file; every listed file is discovered and scanned' },
  { file: 'outputs/ThingsBook/vendor/reader-note-tools.mjs', snippet: "core.src='vendor/'+coreName", reason: 'note-tools loader whose callers pass literal vendor filenames; every such file is discovered and scanned' },
  { file: 'outputs/ThingsBook/vendor/reader-note-tools.mjs', snippet: "ui.src='vendor/'+uiName", reason: 'note-tools loader whose callers pass literal vendor filenames; every such file is discovered and scanned' },
  { file: 'outputs/ThingsBook/vendor/ocr/controller.js', snippet: "script.src=root+'tesseract.min.js'", reason: 'third-party tesseract OCR bundle beside the scanned controller; it ships no first-party controls' },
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
const TAPPABLE_RE = /(^|[\s>+~,(|])(?:[\w*]+\|)?(button|input|select|textarea|summary|details|label|option|area|a)(?=[\s.:#\[\),]|$)|\[\s*(?:role\s*[~|^$*]?=\s*["']?(?:button|tab|switch|link|checkbox|radio|menuitem|option|slider|spinbutton|searchbox|textbox|combobox|listbox|treeitem)["']?|type\s*[~|^$*]?=\s*["']?(?:button|submit|reset|image|checkbox|radio|range|file|text|search|email|password|number|date|time|color|tel|url|month|week|datetime-local)["']?|tabindex|onclick|contenteditable|href|for|draggable)(?=[\s\]=~|^$*])|\.(close|nav-item|catalog-chip|catalog-borrow|free-shelf-check|free-shelf-import|primary|secondary|danger|book|view-toggle|reader-dock-toggle|clickable|cta)\b|#(pause-import|timeline-scrub|narrator-stop|narrator-play)\b|\.(btn|button|chip|toggle|tab)[-_a-z0-9]*|::part\(|\[\s*class\s*[~|^$*]?=\s*["']?(?:btn|button|chip|toggle|tab|primary|secondary|close)(?=[\s"'\]])/i;

/* :has()/:not() describe relatives/exclusions, not the styled box
 * itself (label:has(...) is the label, already tappable as label),
 * so their contents must not make a parent look like a control --
 * and a control inside :is()/:where() still counts. */
function stripRelationalPseudos(sel) {
  let out = ''; let i = 0;
  while (i < sel.length) {
    const m = sel.slice(i).match(/^:(has|not)\(/i);
    if (m) {
      let depth = 1; let j = i + m[0].length; let quote = null;
      while (j < sel.length && depth > 0) {
        const ch = sel[j];
        if (quote) { if (ch === quote) quote = null; }
        else if (ch === '"' || ch === "'") quote = ch;
        else if (ch === '(') depth++;
        else if (ch === ')') depth--;
        j++;
      }
      out += ':has()'; i = j; continue;
    }
    out += sel[i]; i++;
  }
  return out;
}

/* The styled box is the subject (rightmost compound): a glyph
 * span inside a button is not the target, the button is. */
function subjectOf(selector) {
  let depth = 0; let quote = null; let last = 0;
  for (let i = 0; i < selector.length; i++) {
    const ch = selector[i];
    if (quote) { if (ch === quote) quote = null; continue; }
    if (ch === '"' || ch === "'") quote = ch;
    else if (ch === '(' || ch === '[') depth++;
    else if (ch === ')' || ch === ']') depth--;
    else if (depth === 0 && (ch === ' ' || ch === '>' || ch === '+' || ch === '~')) last = i + 1;
  }
  return selector.slice(last);
}

/* Does a compound subject contain `token` (.class / #id / a whole
 * compound selector) at a compound boundary? .backup-ack-foo does
 * not contain .backup-ack; div.backup-ack:hover does. */
function compoundContains(subject, token) {
  let at = subject.indexOf(token);
  while (at !== -1) {
    const before = at === 0 ? '' : subject[at - 1];
    const after = subject[at + token.length] || '';
    /* An element name may precede a .class/#id token
     * (div.backup-ack); a bare element token (button) may not
     * hide inside a longer name (xbutton). */
    const beforeOk = !/[\w-]/.test(before) || token[0] === '.' || token[0] === '#';
    if (beforeOk && !/[\w-]/.test(after)) return true;
    at = subject.indexOf(token, at + 1);
  }
  return false;
}

function isTappableSelector(selector, body, context = null) {
  if (selector === null) return true;
  if (selector.startsWith('@keyframes')) return true;
  const subject = subjectOf(selector);
  if (TAPPABLE_RE.test(stripRelationalPseudos(subject))) return true;
  if (context) {
    /* cursor:pointer declared in a DIFFERENT rule for the same
     * selector (or an ancestor compound) still marks this box
     * tappable; splitting cursor and size across rules, or
     * inheriting the cursor from a clickable ancestor, cannot
     * launder a small cap. */
    for (const cursorSel of context.cursorSelectors) {
      if (selector === cursorSel ||
          selector.startsWith(`${cursorSel}>`) ||
          selector.startsWith(`${cursorSel} `) ||
          selector.startsWith(`${cursorSel}+`) ||
          selector.startsWith(`${cursorSel}~`) ||
          compoundContains(subject, cursorSel)) return true;
    }
    /* A generic class/id that shipped markup puts on a control
     * element (button/input/a/label/role/onclick/tabindex) is a
     * control selector whatever its name says. */
    for (const token of context.htmlControlSelectors) {
      if (compoundContains(subject, token)) return true;
    }
  }
  /* cursor:pointer anywhere in the fallback list, and a cursor the
   * gate cannot resolve (var/env), both mark a tappable box. */
  for (const { prop, value } of parseDecls(body || '')) {
    if (prop !== 'cursor') continue;
    const v = decodeCssEscapes(value).toLowerCase();
    if (/(^|[\s,])pointer\b/.test(v) || /\b(var|env)\(/.test(v)) return true;
  }
  return false;
}

const LOGICAL_PROPS = Object.assign(Object.create(null), {
  'block-size': 'height', 'inline-size': 'width',
  'min-block-size': 'min-height', 'min-inline-size': 'min-width',
  'max-block-size': 'max-height', 'max-inline-size': 'max-width',
  'contain-intrinsic-width': 'width', 'contain-intrinsic-height': 'height',
  'contain-intrinsic-block-size': 'height', 'contain-intrinsic-inline-size': 'width',
});
const SIZE_PROPS = new Set(['min-height', 'min-width', 'max-height', 'max-width', 'height', 'width', 'flex-basis']);
/* Absolute CSS lengths convert exactly. Font-relative lengths
 * (em/rem/ex/ch/lh/...) do NOT: em follows the element font size
 * (button{font-size:12px;min-height:3em} presents 36px, not the
 * 48px a 16px assumption claims) and rem follows a root font size
 * any rule can shrink, so both are unresolved and fail closed --
 * declare the proven px floor. Other relative lengths
 * (%/viewport/container/...) cannot be verified statically
 * either: full-bleed (>=100%, except on min-* where 100% of a
 * small parent proves no floor) and large-viewport (>=50vw/vh)
 * forms pass, anything smaller is unresolved and fails unless
 * allowlisted by exact file+selector+property+value. */
const ABS_UNITS = { px: 1, pt: 96 / 72, pc: 16, in: 96, cm: 96 / 2.54, mm: 96 / 25.4, q: 96 / 101.6 };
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

/* Brace-aware rule walk with parent context: @media/@supports/
 * @layer/@container/@scope nested INSIDE a style rule carry that
 * rule's selector, & nesting resolves against the parent, a bare
 * nested selector is a descendant, and @keyframes frames are gated
 * like inline styles (an animation can shrink any box). A parent
 * rule's own declarations beside nested blocks are yielded too, so
 * no declaration can hide behind nesting of any flavour. */
const NON_CONTROL_AT_RULES = new Set([
  'font-face', 'page', 'property', 'counter-style', 'font-feature-values',
  'color-profile', 'font-palette-values', 'viewport', '-ms-viewport',
]);
function cssRules(css) {
  const clean = css.replace(/\/\*[\s\S]*?\*\//g, '');
  const rules = [];
  /* Split a block body into its own declarations and nested blocks. */
  const splitInner = (inner) => {
    const blocks = []; let own = ''; let segStart = 0; let i = 0; let quote = null; let paren = 0;
    while (i < inner.length) {
      const ch = inner[i];
      if (quote) { if (ch === quote) quote = null; i++; continue; }
      if (ch === '"' || ch === "'") { quote = ch; i++; continue; }
      if (ch === '(' || ch === '[') paren++;
      if (ch === ')' || ch === ']') paren--;
      if (ch === '{' && paren === 0) {
        const seg = inner.slice(segStart, i);
        let semi = -1; { let q = null; let d = 0;
          for (let k = 0; k < seg.length; k++) {
            const c = seg[k];
            if (q) { if (c === q) q = null; continue; }
            if (c === '"' || c === "'") q = c;
            else if (c === '(' || c === '[') d++;
            else if (c === ')' || c === ']') d--;
            else if (c === ';' && d === 0) semi = k;
          } }
        own += semi === -1 ? '' : seg.slice(0, semi + 1);
        const prelude = (semi === -1 ? seg : seg.slice(semi + 1)).trim();
        let depth = 1; let j = i + 1; let q2 = null;
        while (j < inner.length && depth > 0) {
          const c2 = inner[j];
          if (q2) { if (c2 === q2) q2 = null; }
          else if (c2 === '"' || c2 === "'") q2 = c2;
          else if (c2 === '{') depth++;
          else if (c2 === '}') depth--;
          j++;
        }
        blocks.push({ prelude, inner: inner.slice(i + 1, j - 1) });
        i = j; segStart = j; continue;
      }
      i++;
    }
    own += inner.slice(segStart);
    return { own, blocks };
  };
  const process = (prelude, inner, parent) => {
    const p = prelude.trim();
    if (!p) return;
    if (p.startsWith('@')) {
      /* At-rule names decode CSS escapes too: @\69mport and
       * @\6b eyframes are @import/@keyframes to a browser. */
      const rawName = (p.match(/^@((?:\\[0-9a-f]{1,6}\s?|\\.|[-\w])+)/i) || [])[1] || '';
      const name = decodeCssEscapes(rawName).toLowerCase();
      if (name.endsWith('keyframes')) {
        const kfName = decodeCssEscapes(p.slice(1 + rawName.length).trim().split(/\s+/)[0] || '')
          .replace(/^["']|["']$/g, '');
        const { blocks } = splitInner(inner);
        for (const b of blocks) process(b.prelude, b.inner, `@keyframes ${kfName}`);
        return;
      }
      if (NON_CONTROL_AT_RULES.has(name)) return;
      /* Grouping/conditional/unknown at-rule: declarations inside
       * belong to the parent selector (null at top level, gated
       * like inline), nested rules keep the same parent. */
      const { own, blocks } = splitInner(inner);
      if (own.trim()) rules.push({ selector: parent, body: own });
      for (const b of blocks) process(b.prelude, b.inner, parent);
      return;
    }
    let selector = p;
    if (parent && parent.startsWith('@keyframes')) selector = parent;
    else if (parent) {
      /* Selector-list parents expand cartesianly, as a browser
       * resolves them: .a,.b{button{...}} styles both .a button
       * and .b button -- joining the lists textually would drop
       * the first parent into a bare .a rule. */
      const parents = splitTopLevel(parent, ',').map((s) => s.trim()).filter(Boolean);
      const sels = splitTopLevel(p, ',').map((s) => s.trim()).filter(Boolean);
      selector = parents.flatMap((par) => sels.map((sel) =>
        sel.includes('&') ? sel.replace(/&/g, par) : `${par} ${sel}`)).join(',');
    }
    const { own, blocks } = splitInner(inner);
    if (own.trim() || !blocks.length) rules.push({ selector, body: own });
    for (const b of blocks) process(b.prelude, b.inner, selector);
  };
  const { blocks } = splitInner(clean);
  for (const b of blocks) process(b.prelude, b.inner, null);
  return rules;
}

/* Comments are token separators everywhere CSS is parsed --
 * stylesheet, inline style attribute and cssText alike -- so a
 * comment between property and colon is one declaration to a browser and to
 * this gate. Quoted strings keep their comment-like text. */
function stripCssComments(s) {
  let out = ''; let quote = null;
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (quote) { out += ch; if (ch === quote) quote = null; continue; }
    if (ch === '"' || ch === "'") { quote = ch; out += ch; continue; }
    if (ch === '/' && s[i + 1] === '*') {
      const end = s.indexOf('*/', i + 2);
      i = end === -1 ? s.length : end + 1;
      continue;
    }
    out += ch;
  }
  return out;
}

function parseDecls(body) {
  const decls = [];
  for (const part of splitTopLevel(stripCssComments(body), ';')) {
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
  /* Keywords: auto/none/normal/initial/unset remove the cap/floor.
   * Content keywords size to the content (a short label is a small
   * target), inherit/revert take an unknown box, and stretch on a
   * max-* cap is the container -- all unresolved, fail closed. */
  if (/^(auto|none|normal|initial|unset)$/i.test(value)) {
    return { type: 'pass', important };
  }
  if (/^(max-content|min-content|fit-content|content|inherit|revert|revert-layer)$/i.test(value)) {
    return { type: 'unresolved', raw, important };
  }
  if (/^(stretch|fill-available|-webkit-fill-available)$/i.test(value)) {
    return prop.startsWith('max-')
      ? { type: 'unresolved', raw, important } : { type: 'pass', important };
  }
  const len = value.match(LENGTH_RE);
  if (len) {
    const num = Number(len[1]);
    const unit = (len[2] || '').toLowerCase();
    if (!unit) return num === 0 ? { type: 'px', px: 0, important } : { type: 'ignore', important };
    if (num < 0) return { type: 'ignore', important };
    if (unit in ABS_UNITS) return { type: 'px', px: num * ABS_UNITS[unit], important };
    /* A percentage min-size is a percentage of the parent, which
     * may itself be small: min-height:100% proves no floor. */
    if (unit === '%' && num >= 100 && !prop.startsWith('min-')) return { type: 'pass', important };
    if (/^[sdl]?(vw|vh|vi|vb|vmin|vmax)$/.test(unit) && num >= 50) return { type: 'pass', important };
    return { type: 'unresolved', raw, important };
  }
  /* Any other function (var/env/attr/round/mod/hypot/unknown) is a
   * size the gate cannot prove: unresolved, never ignored. */
  const fn = value.match(/^([a-z-]+)\(([\s\S]*)\)$/i);
  if (fn) {
    const name = fn[1].toLowerCase(); const inner = fn[2];
    if (name === 'calc') {
      const px = evalAbsoluteCalc(inner);
      return px === null ? { type: 'unresolved', raw, important } : { type: 'px', px, important };
    }
    if (name === 'fit-content') {
      const arg = classifyValue(prop, inner);
      /* fit-content(100%) is only a proven cap on max-*; as a floor
       * or exact size it can still present small. */
      return arg.type === 'pass' && !prop.startsWith('max-')
        ? { type: 'unresolved', raw, important } : { ...arg, important };
    }
    if (name === 'min' || name === 'max' || name === 'clamp') {
      const args = splitTopLevel(inner, ',').map((a) => classifyValue(prop, a));
      const proven = (a) => a.type === 'px' && a.px >= TARGET_PX;
      if (name === 'min') {
        const small = args.find((a) => a.type === 'px' && a.px < TARGET_PX);
        if (small) return { type: 'px', px: small.px, important };
        /* min() takes the smallest: a full-bleed argument proves a
         * responsive max-* cap (min(350px,70vw)) but never a floor
         * or exact size -- min(48px,100%) of a small parent is
         * small. Floors/exact sizes need every argument proven. */
        const ok = prop.startsWith('max-')
          ? args.every((a) => a.type === 'pass' || proven(a))
          : args.every(proven);
        return ok ? { type: 'pass', proven: args.every(proven), important } : { type: 'unresolved', raw, important };
      }
      if (name === 'max') {
        /* max() takes the largest: only a proven >=48px argument
         * proves the result; max(20px,100%) of a small parent is
         * 20px, so a full-bleed argument proves nothing here. */
        if (args.some(proven)) return { type: 'pass', proven: true, important };
        if (args.every((a) => a.type === 'px')) return { type: 'px', px: Math.max(...args.map((a) => a.px)), important };
        return { type: 'unresolved', raw, important };
      }
      /* clamp(lo, preferred, hi) is at least lo and at most hi, and
       * the preferred term decides in between: only a proven lo
       * proves every property (clamp(0,20px,100px) as a max-height
       * cap is 20px, whatever hi says). */
      const [lo] = args;
      return lo && proven(lo)
        ? { type: 'pass', proven: true, important } : { type: 'unresolved', raw, important };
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

function scanSources({ css = [], html = [], js = [], allowlist = ALLOWLIST, jsAllowlist = JS_ALLOWLIST, requiredFloors = REQUIRED_FLOORS, referenceAllowlist = REFERENCE_ALLOWLIST, codeExecAllowlist = CODE_EXEC_ALLOWLIST, computedReferenceAllowlist = COMPUTED_REFERENCE_ALLOWLIST }) {
  const failures = [];
  const reports = [];
  const counts = { declarations: 0, under48: 0, floor44: 0, under44: 0, allowlisted: 0 };
  const { map: allow, problems } = expandAllowlist(allowlist);
  failures.push(...problems);
  const scannedCss = new Set(css.map(({ file }) => file));
  const scannedJs = new Set(js.map(({ file }) => file));
  const scannedHtml = new Set(html.map(({ file }) => file));
  const floorSeen = new Set();
  const requiredFloorSelectors = new Set(
    requiredFloors.map((r) => `${r.file}|${normSelector(r.selector)}`));
  /* A cap on a VARIANT of a required-floor selector
   * (.backup-ack.x{max-height:20px}, div.backup-ack{height:20px})
   * defeats the same floor, so the subject compound containing
   * the required selector is gated on every size property too. */
  const isRequiredFloor = (file, selector) => {
    if (selector === null || selector.startsWith('@keyframes')) return false;
    if (requiredFloorSelectors.has(`${file}|${selector}`)) return true;
    const subject = subjectOf(selector);
    for (const req of requiredFloors) {
      if (req.file === file && compoundContains(subject, normSelector(req.selector))) return true;
    }
    return false;
  };
  /* Cross-rule/cross-file context, populated before the scan
   * loops below: selectors carrying cursor:pointer in any rule,
   * classes/ids shipped markup puts on control elements, and
   * keyframe names an animation keeps applied (fill forwards/
   * both or infinite), whose shrink is persistent, not transient. */
  const gateContext = {
    cursorSelectors: new Set(),
    htmlControlSelectors: new Set(),
    persistentKeyframes: new Set(),
  };

  const checkDecl = ({ file, selector, body, prop, classified, force = false }) => {
    if (classified.type === 'ignore') return;
    counts.declarations++;
    const tappable = isTappableSelector(selector, body, gateContext);
    const isMin = prop === 'min-height' || prop === 'min-width';
    /* min-width:0 is a flex-overflow guard, not a hit-area cap; the
     * width itself is set by flex/content and width/max-width caps
     * are checked. min-height:0 on a control is a shrink trap. */
    if (prop === 'min-width' && classified.type === 'px' && classified.px === 0) return;
    /* Required-floor selectors are gated on every size property: a
     * height/max-height cap on the label row would defeat the floor
     * the glyph allowlist relies on. */
    const gated = force || isMin || tappable || isRequiredFloor(file, selector);
    const hit = selector && !selector.startsWith('@keyframes')
      ? allow.get(`${file}|${selector}|${prop}`) : null;
    if (classified.type === 'pass') {
      /* Only a proven >=48px floor counts mechanically; a
       * full-bleed min-height:100% of a small parent proves none. */
      if (prop === 'min-height' && selector && classified.proven) {
        floorSeen.add(`${file}|${selector}`);
      }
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

  /* zoom/scale/transform/clip shrink or crop the presented (and
   * tappable) box without touching any size declaration; a shrink
   * factor the gate cannot resolve (var/env) fails closed. */
  const checkShrink = ({ file, selector, body, prop, value }) => {
    /* A keyframe scale/zoom is a transient entrance state only
     * while nothing keeps it applied: an animation with fill
     * forwards/both or infinite iteration presents the shrunk
     * box permanently, so its shrink is gated like a static one.
     * Size declarations in keyframes are always gated. */
    if (selector && selector.startsWith('@keyframes') && prop !== 'clip-path' && prop !== 'clip' &&
        !gateContext.persistentKeyframes.has(selector.slice('@keyframes '.length))) return;
    const gated = isTappableSelector(selector, body, gateContext) || isRequiredFloor(file, selector);
    if (!gated) return;
    const where = `${file}: ${selector || 'inline/injected'} { ${prop}: ${value} }`;
    const v = decodeCssEscapes(String(value)).trim()
      .replace(/\!\s*important\s*$/i, '').trim();
    if (prop === 'clip-path' || prop === 'clip') {
      if (/^(none|auto)$/i.test(v)) return;
      failures.push(`${where} -- clipping crops the tappable box the size declarations promise; keep tappable boxes unclipped or allowlist the exact selector in a reviewed change`);
      return;
    }
    if (/\b(var|env|attr)\(/i.test(v)) {
      failures.push(`${where} -- shrink factor the gate cannot verify; declare a plain scale/zoom >= 1 on tappable boxes`);
      return;
    }
    const factorOf = (token) => {
      const t = token.trim();
      const calc = t.match(/^calc\(([\s\S]*)\)$/i);
      if (calc) return evalAbsoluteCalc(calc[1]);
      const m = t.match(/^([+-]?(?:[0-9]+\.?[0-9]*|\.[0-9]+))(%?)$/);
      return m ? Number(m[1]) * (m[2] ? 0.01 : 1) : null;
    };
    let factor = null;
    if (prop === 'transform') {
      for (const m of v.matchAll(/\b(scale[xy]?|scale3d|matrix|matrix3d)\s*\(([^)]*)\)/gi)) {
        const args = splitTopLevel(m[2], ',').map(factorOf);
        const name = m[1].toLowerCase();
        const factors = name === 'matrix' ? [args[0], args[3]]
          : name === 'matrix3d' ? [args[0], args[5]]
          : name === 'scale' || name === 'scale3d' ? args.slice(0, 2) : args.slice(0, 1);
        for (const f of factors) {
          if (f === null || f === undefined) {
            failures.push(`${where} -- transform shrink factor the gate cannot verify; declare a plain scale >= 1 on tappable boxes`);
            return;
          }
          factor = factor === null ? f : Math.min(factor, f);
        }
      }
    } else {
      const tokens = v.split(/\s+/).filter(Boolean);
      const factors = tokens.map(factorOf);
      if (factors.some((f) => f === null)) {
        failures.push(`${where} -- shrink factor the gate cannot verify; declare a plain scale/zoom >= 1 on tappable boxes`);
        return;
      }
      if (factors.length) factor = Math.min(...factors);
    }
    if (factor !== null && Math.abs(factor) < 1) {
      failures.push(`${where} -- shrink factor ${factor} presents a smaller hit area than declared; keep tappable boxes at scale/zoom >= 1`);
    }
  };

  /* One declaration list (stylesheet rule, inline style, cssText,
   * setAttribute style): every size spelling is classified the
   * same. emit(prop, classified) defaults to the CSS checker; the
   * JS path passes its allowlist-aware emitter. A proven >=48px
   * min-size in the SAME block mechanically floors that axis, so a
   * content/responsive exact size beside it (width:max-content;
   * min-width:48px) is proven, not an evasion. */
  const scanDeclList = (file, selector, body, { skipMin = false, emit = null } = {}) => {
    const decls = parseDecls(body);
    const provenFloor = { 'min-height': false, 'min-width': false };
    for (const { prop, value } of decls) {
      if (!(prop in provenFloor)) continue;
      const c = classifyValue(prop, value);
      if ((c.type === 'px' && c.px >= TARGET_PX) || (c.type === 'pass' && c.proven)) {
        provenFloor[prop] = true;
      }
    }
    const axisFloor = (prop) => prop === 'height' || prop === 'max-height'
      ? provenFloor['min-height']
      : prop === 'width' || prop === 'max-width' || prop === 'flex-basis'
        ? provenFloor['min-width'] : false;
    const send = (prop, value, { force = false } = {}) => {
      const classified = classifyValue(prop, value);
      if (axisFloor(prop) && classified.type !== 'pass') {
        counts.declarations++;
        return;
      }
      if (emit) emit(prop, classified);
      else checkDecl({ file, selector, body, prop, classified, force });
    };
    const gatedBox = isTappableSelector(selector, body, gateContext) || isRequiredFloor(file, selector);
    decls.forEach(({ prop, value }, index) => {
      if (SIZE_PROPS.has(prop)) {
        if (skipMin && (prop === 'min-height' || prop === 'min-width')) return;
        send(prop, value);
      } else if (prop === 'flex') {
        /* flex shorthand: a length/%/function token is the basis
         * (flex:20px, flex:1 20px, flex:0 0 20px all cap the main
         * size); pure numbers are grow/shrink and basis keywords
         * (auto/content) size to content. */
        const tokens = value.trim().split(/\s+(?![^()]*\))/).filter(Boolean);
        const basis = [...tokens].reverse().find((t) =>
          !/^[+-]?[0-9]*\.?[0-9]+$/.test(t) && !/^(none|initial|inherit|unset|revert|revert-layer)$/i.test(t));
        if (basis) send('flex-basis', basis);
      } else if (prop === 'contain-intrinsic-size') {
        for (const token of value.trim().split(/\s+(?![^()]*\))/).filter(Boolean)) {
          if (!/^auto$/i.test(token)) send('height', token);
        }
      } else if (/^grid-(template|auto)-(rows|columns)$/.test(prop)) {
        /* A small absolute/%/function track caps whatever tappable
         * box lands in that row/column, on any container selector;
         * fr/auto/content tracks are relative layout. */
        const axis = prop.endsWith('rows') ? 'height' : 'width';
        const checkTrack = (track) => {
          const t = track.trim();
          const repeat = t.match(/^repeat\(\s*[^,]+,([\s\S]*)\)$/i);
          if (repeat) { splitTopLevel(repeat[1], ' ').forEach(checkTrack); return; }
          const minmax = t.match(/^minmax\(\s*[^,]+,([\s\S]*)\)$/i);
          if (minmax) { checkTrack(minmax[1]); return; }
          if (/^(auto|min-content|max-content|fit-content|[0-9]*\.?[0-9]+fr|\[.*\])$/i.test(t)) return;
          send(axis, t, { force: true });
        };
        value.trim().split(/\s+(?![^()[\]]*[)\]])/).filter(Boolean).forEach(checkTrack);
      } else if (prop === 'all') {
        /* all:unset/initial/revert resets the min-size floors; it
         * passes only when the same block redeclares a proven
         * min-height after it. */
        if (!gatedBox) return;
        if (!/^(unset|initial|revert|revert-layer)$/i.test(value.trim())) return;
        const redeclared = decls.slice(index + 1).some(({ prop: p, value: val }) => {
          if (p !== 'min-height') return false;
          const c = classifyValue(p, val);
          return (c.type === 'px' && c.px >= TARGET_PX) || (c.type === 'pass' && c.proven);
        });
        if (!redeclared) {
          failures.push(`${file}: ${selector || 'inline/injected'} { all: ${value} } -- resets the 48px min-size floors with no proven min-height redeclared after it in the same block`);
        }
      } else if (['zoom', 'scale', 'transform', 'clip-path', 'clip'].includes(prop)) {
        checkShrink({ file, selector, body, prop, value });
      }
    });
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
    for (const m of text.matchAll(/@((?:\\[0-9a-f]{1,6}\s?|\\.|[-\w])+)(?:\s|\/\*[\s\S]*?\*\/)*(?:url\(\s*)?["']?([^"')\s;]+)/gi)) {
      if (decodeCssEscapes(m[1]).toLowerCase() !== 'import') continue;
      checkReference(file, decodeCssEscapes(m[2]), 'stylesheet');
    }
    for (const rule of cssRules(text)) {
      if (rule.selector === null) { scanDeclList(file, null, rule.body); continue; }
      for (const part of splitTopLevel(rule.selector, ',')) {
        const selector = normSelector(part);
        if (!selector) continue;
        scanDeclList(file, selector, rule.body);
      }
    }
  };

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
   * '20'+'px', 20+'px', ('20px'), String('20px'), ['20px'][0],
   * sizes.h, a ternary/logical of literals, and identifiers bound
   * to such literals by const/let/var in the same file (every
   * binding value is kept, so reassignment cannot launder a small
   * literal). String escapes (\x32, \u0070) decode. A value that
   * is genuinely computed at runtime (canvas/selection geometry)
   * is the static gate's honest limit, named in docs -- but every
   * literal-provable spelling classifies like the plain string. */
  const WS = String.raw`(?:\s|\/\*[\s\S]*?\*\/)*`;
  const IDENT = String.raw`[A-Za-z_$][\w$]*(?:\\u[0-9a-fA-F]{4}[\w$]*)*`;
  const LIT0 = String.raw`(?:'(?:[^'\\]|\\.)*'|"(?:[^"\\]|\\.)*"|` + '`(?:[^`\\\\]|\\\\.)*`' +
    String.raw`|[0-9]*\.?[0-9]+|${IDENT}(?:\s*\.\s*(?!(?:style|cssText)\b)${IDENT}|\s*\[\s*(?:'(?:[^'\\]|\\.)*'|"(?:[^"\\]|\\.)*")\s*\])?)`;
  /* Encoded-literal alternatives take quoted strings only: an
   * identifier-item array alternative backtracks catastrophically
   * over minified bundles full of array literals. */
  const QSTR = String.raw`(?:'(?:[^'\\]|\\.)*'|"(?:[^"\\]|\\.)*")`;
  const LIT1 = String.raw`(?:String\(\s*${LIT0}\s*\)|atob\(\s*${QSTR}\s*\)|decodeURIComponent\(\s*${QSTR}\s*\)|String\.from(?:CharCode|CodePoint)\(\s*[0-9]+(?:\s*,\s*[0-9]+)*\s*\)|\[\s*${QSTR}(?:\s*,\s*${QSTR})*\s*\]\s*\.join\(\s*(?:${QSTR})?\s*\)|\(\s*${LIT0}(?:\s*\+\s*${LIT0})*\s*\)|\[\s*${LIT0}\s*\]\s*\[\s*0\s*\]|${LIT0}(?:\.toString\(\s*\))?)`;
  const VALUE_EXPR = `${LIT1}(?:\\s*\\+\\s*${LIT1})*` +
    `(?:\\s*(?:\\?|\\|\\||&&|\\?\\?)\\s*${LIT1}(?:\\s*\\+\\s*${LIT1})*(?:\\s*:\\s*${LIT1}(?:\\s*\\+\\s*${LIT1})*)?)?`;
  const decodeJsString = (inner) => inner
    .replace(/\\x([0-9a-fA-F]{2})/g, (_, h) => String.fromCharCode(parseInt(h, 16)))
    .replace(/\\u\{([0-9a-fA-F]+)\}/g, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/\\u([0-9a-fA-F]{4})/g, (_, h) => String.fromCharCode(parseInt(h, 16)))
    .replace(/\\n/g, '\n').replace(/\\t/g, '\t').replace(/\\r/g, '\r')
    .replace(/\\\r?\n/g, '')
    .replace(/\\(.)/g, '$1');
  const decodeIdent = (name) => name
    .replace(/\\u\{([0-9a-fA-F]+)\}/g, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/\\u([0-9a-fA-F]{4})/g, (_, h) => String.fromCharCode(parseInt(h, 16)));
  /* Possible literal values of an expression, or null when any
   * part is not literal-provable. Ternary/logical branches each
   * contribute their values: any small branch fails. */
  const literalValues = (expr, consts, objects) => {
    expr = expr.trim();
    for (const op of ['||', '&&', '??']) {
      if (!expr.includes(op)) continue;
      const segs = [];
      let depth = 0; let quote = null; let cur = '';
      for (let i = 0; i < expr.length; i++) {
        const ch = expr[i];
        if (quote) { cur += ch; if (ch === quote) quote = null; continue; }
        if (ch === '"' || ch === "'" || ch === '`') { quote = ch; cur += ch; continue; }
        if (ch === '(' || ch === '[' || ch === '{') depth++;
        if (ch === ')' || ch === ']' || ch === '}') depth--;
        if (depth === 0 && expr.startsWith(op, i)) { segs.push(cur); cur = ''; i++; continue; }
        cur += ch;
      }
      segs.push(cur);
      if (segs.length > 1) {
        const out = [];
        for (const seg of segs) {
          const vals = literalValues(seg, consts, objects);
          if (vals === null) return null;
          out.push(...vals);
        }
        return [...new Set(out)];
      }
    }
    /* Ternary: a top-level ? that is not ?. or ?? ; both branches
     * contribute values, the condition does not. */
    {
      let depth = 0; let quote = null; let qAt = -1;
      for (let i = 0; i < expr.length; i++) {
        const ch = expr[i];
        if (quote) { if (ch === quote) quote = null; continue; }
        if (ch === '"' || ch === "'" || ch === '`') { quote = ch; continue; }
        if (ch === '(' || ch === '[' || ch === '{') depth++;
        if (ch === ')' || ch === ']' || ch === '}') depth--;
        if (depth === 0 && ch === '?' && expr[i + 1] !== '.' && expr[i + 1] !== '?') { qAt = i; break; }
      }
      if (qAt !== -1) {
        const rest = expr.slice(qAt + 1);
        const colon = splitTopLevel(rest, ':');
        const branches = colon.length > 1 ? [colon[0], colon.slice(1).join(':')] : [rest];
        const out = [];
        for (const b of branches) {
          const vals = literalValues(b, consts, objects);
          if (vals === null) return null;
          out.push(...vals);
        }
        return [...new Set(out)];
      }
    }
    let combos = [''];
    for (const part of splitTopLevel(expr, '+').map((p) => p.trim())) {
      const vals = literalAtom(part, consts, objects);
      if (vals === null) return null;
      combos = combos.flatMap((c) => vals.map((v) => c + v));
      if (combos.length > 16) return null;
    }
    return [...new Set(combos)];
  };
  const literalAtom = (part, consts, objects) => {
    let m;
    if ((m = part.match(/^\(\s*([\s\S]*)\s*\)$/)) && splitTopLevel(part, '+').length === 1) {
      return literalValues(m[1], consts, objects);
    }
    if ((m = part.match(/^String\(\s*([\s\S]*)\s*\)$/))) return literalValues(m[1], consts, objects);
    /* Encoded literals decode to the same plain string:
     * atob('MjBweA=='), decodeURIComponent('%32%30px'),
     * String.fromCharCode(50,48,112,120), ['20','px'].join(''). */
    if ((m = part.match(/^atob\(\s*([\s\S]*)\s*\)$/))) {
      const vals = literalValues(m[1], consts, objects);
      return vals && vals.map((v) => Buffer.from(v, 'base64').toString('utf8'));
    }
    if ((m = part.match(/^decodeURIComponent\(\s*([\s\S]*)\s*\)$/))) {
      const vals = literalValues(m[1], consts, objects);
      try { return vals && vals.map((v) => decodeURIComponent(v)); } catch { return null; }
    }
    if ((m = part.match(/^String\.from(?:CharCode|CodePoint)\(\s*([0-9]+(?:\s*,\s*[0-9]+)*)\s*\)$/))) {
      return [String.fromCodePoint(...m[1].split(',').map((n) => Number(n.trim())))];
    }
    if ((m = part.match(/^\[\s*([\s\S]*)\s*\]\s*\.join\(\s*([\s\S]*?)\s*\)$/))) {
      const seps = m[2] ? literalValues(m[2], consts, objects) : [','];
      if (!seps) return null;
      let combos = [''];
      for (const item of splitTopLevel(m[1], ',')) {
        const vals = literalValues(item.trim(), consts, objects);
        if (vals === null) return null;
        combos = combos.flatMap((c) => vals.map((v) => (c ? `${c}\u0000${v}` : v)));
      }
      return seps.flatMap((sep) => combos.map((c) => c.split('\u0000').join(sep)));
    }
    if ((m = part.match(/^\[\s*([\s\S]*)\s*\]\s*\[\s*0\s*\]$/))) return literalValues(m[1], consts, objects);
    if ((m = part.match(/^([\s\S]*)\.toString\(\s*\)$/))) return literalAtom(m[1].trim(), consts, objects);
    const q = part.match(/^(['"`])([\s\S]*)\1$/);
    if (q) {
      let inner = q[2];
      if (q[1] === '`' && inner.includes('${')) {
        let combos = [''];
        const pieces = inner.split(/\$\{([^}]*)\}/);
        for (let i = 0; i < pieces.length; i++) {
          if (i % 2 === 0) {
            combos = combos.map((c) => c + decodeJsString(pieces[i]));
          } else {
            const vals = literalValues(pieces[i].trim(), consts, objects);
            if (vals === null) return null;
            combos = combos.flatMap((c) => vals.map((v) => c + v));
          }
        }
        return [...new Set(combos)];
      }
      return [decodeJsString(inner)];
    }
    if (/^[0-9]*\.?[0-9]+$/.test(part)) return [part];
    if ((m = part.match(new RegExp(`^(${IDENT})\\s*\\.\\s*(${IDENT})$`)))) {
      const obj = objects.get(decodeIdent(m[1]));
      const vals = obj && obj.get(decodeIdent(m[2]));
      return vals && vals.size <= 2 ? [...vals] : null;
    }
    if ((m = part.match(new RegExp(`^(${IDENT})\\s*\\[\\s*(['"])((?:[^\\\\]|\\\\.)*)\\2\\s*\\]$`)))) {
      const obj = objects.get(decodeIdent(m[1]));
      const vals = obj && obj.get(decodeJsString(m[3]));
      return vals && vals.size <= 2 ? [...vals] : null;
    }
    if (new RegExp(`^${IDENT}$`).test(part)) {
      const entry = consts.get(decodeIdent(part));
      return entry && entry.sites.size <= 3 && entry.vals.size <= 2
        ? [...entry.vals] : null;
    }
    return null;
  };

  const CAMEL_PROPS = Object.assign(Object.create(null), {
    minHeight: 'min-height', minWidth: 'min-width', maxHeight: 'max-height', maxWidth: 'max-width',
    height: 'height', width: 'width', blockSize: 'height', inlineSize: 'width',
    minBlockSize: 'min-height', minInlineSize: 'min-width',
    maxBlockSize: 'max-height', maxInlineSize: 'max-width', flexBasis: 'flex-basis',
  });
  const propFromName = (name) => {
    const n = decodeIdent(String(name)).trim();
    return CAMEL_PROPS[n] || LOGICAL_PROPS[n.toLowerCase()] ||
      (SIZE_PROPS.has(n.toLowerCase()) ? n.toLowerCase() : null);
  };
  const SHRINK_PROPS = ['zoom', 'scale', 'transform', 'clip-path', 'clip'];

  /* Computed code/module sites: exact file+snippet exceptions
   * for third-party bundles, stale-checked after the scan. */
  const codeExecAllow = codeExecAllowlist.map((e) => ({ ...e, used: false }));
  const computedRefAllow = computedReferenceAllowlist.map((e) => ({ ...e, used: false }));
  const seenComputedSites = new Set();
  const checkComputedSite = (file, callText, allow, what) => {
    const norm = callText.replace(/\s+/g, '');
    const seenKey = `${file}|${what}|${norm}`;
    if (seenComputedSites.has(seenKey)) return;
    seenComputedSites.add(seenKey);
    const hit = allow.find((e) => e.file === file && norm.includes(e.snippet.replace(/\s+/g, '')));
    if (hit) {
      hit.used = true;
      reports.push(`${file}: ${what} ${callText.slice(0, 80)} -- allowlisted: ${hit.reason}`);
      return;
    }
    failures.push(`${file}: ${what} with a computed argument (${callText.slice(0, 80)}) -- the gate cannot scan code/modules it cannot read; write it literally where the gate can check it, or allowlist the exact third-party bundle site with its reason`);
  };

  const scanJsText = (file, text, depth = 0) => {
    const consts = new Map();   /* name -> {vals:Set, sites:Set} */
    const objects = new Map();  /* name -> Map key -> Set of values */
    const styleAliases = new Set();
    const aliasSites = new Map();
    /* Scope-blind binding is only sound for a name bound a few
     * times to a few values; a minified bundle reuses one-letter
     * names in dozens of scopes, so a heavily rebound name is
     * poisoned (unknown) rather than a false literal. */
    const addBinding = (name, vals, site) => {
      if (!consts.has(name)) consts.set(name, { vals: new Set(), sites: new Set() });
      const entry = consts.get(name);
      entry.sites.add(site);
      vals.forEach((v) => entry.vals.add(v));
    };
    /* Bindings first (two passes so forward references resolve):
     * const/let/var, multi-declarator, ASI without semicolon,
     * object literals, and style aliases (const s = el.style,
     * const {style} = el, const {style: s} = el). */
    const collectBindings = () => {
      const declRe = /\b(?:const|let|var)\s+([\s\S]*?)(?:;|\n(?=\s*(?:const|let|var|function|return|if|for|while|[A-Za-z_$][\w$]*\s*[.(=]))|$)/g;
      for (const m of text.matchAll(declRe)) {
        for (const decl of splitTopLevel(m[1], ',')) {
          const d = decl.trim();
          let mm;
          if ((mm = d.match(new RegExp(`^\\{([^{}]*)\\}\\s*=\\s*[\\s\\S]*$`)))) {
            for (const entry of splitTopLevel(mm[1], ',')) {
              const kv = entry.trim().match(new RegExp(`^(${IDENT})\\s*(?::\\s*(${IDENT}))?`));
              if (kv && decodeIdent(kv[1]) === 'style') {
                const alias = decodeIdent(kv[2] || kv[1]);
                styleAliases.add(alias);
                if (!aliasSites.has(alias)) aliasSites.set(alias, new Set());
                aliasSites.get(alias).add(m.index);
              }
            }
            continue;
          }
          if (!(mm = d.match(new RegExp(`^(${IDENT})\\s*=\\s*([\\s\\S]*)$`)))) continue;
          const name = decodeIdent(mm[1]); const rhs = mm[2].trim();
          if (/\.style\s*$/.test(rhs) || styleAliases.has(rhs)) {
            styleAliases.add(name);
            if (!aliasSites.has(name)) aliasSites.set(name, new Set());
            aliasSites.get(name).add(m.index);
            continue;
          }
          if (rhs.startsWith('{') && rhs.endsWith('}')) {
            if (!objects.has(name)) objects.set(name, new Map());
            for (const entry of splitTopLevel(rhs.slice(1, -1), ',')) {
              const kv = entry.match(new RegExp(`^\\s*['"]?(${IDENT}|[a-z-]+)['"]?\\s*:\\s*([\\s\\S]*)$`));
              if (!kv) continue;
              const vals = literalValues(kv[2].trim(), consts, objects);
              if (vals === null) continue;
              const key = decodeIdent(kv[1]);
              if (!objects.get(name).has(key)) objects.get(name).set(key, new Set());
              vals.forEach((v) => objects.get(name).get(key).add(v));
            }
            continue;
          }
          const vals = literalValues(rhs, consts, objects);
          if (vals !== null) addBinding(name, vals, `decl@${m.index}:${name}`);
        }
      }
      /* Plain reassignment to a literal also binds (all values kept). */
      const assignRe = new RegExp(String.raw`(?<![\w$.])(${IDENT})\s*=(?![=>])\s*(${VALUE_EXPR})(?=\s*(?:;|,|\)|\n|$))`, 'g');
      for (const m of text.matchAll(assignRe)) {
        const vals = literalValues(m[2], consts, objects);
        if (vals !== null) addBinding(decodeIdent(m[1]), vals, `assign@${m.index}`);
      }
    };
    collectBindings(); collectBindings();
    for (const alias of [...styleAliases]) {
      if ((aliasSites.get(alias)?.size || 0) > 3) styleAliases.delete(alias);
    }

    const declFromValue = (prop, expr, { numericPx = false } = {}) => {
      const vals = literalValues(expr, consts, objects);
      if (vals === null) return;
      for (const v of vals) {
        if (SHRINK_PROPS.includes(prop)) {
          checkShrink({ file, selector: null, body: '', prop, value: v });
        } else if (prop === 'flex') {
          scanDeclList(file, null, `flex:${v}`, { emit: (p, c) => checkJsDecl(file, p, c) });
        } else {
          const value = numericPx && /^[0-9]*\.?[0-9]+$/.test(v.trim()) ? `${v.trim()}px` : v;
          checkJsDecl(file, prop, classifyValue(prop, value));
        }
      }
    };
    const declListFromValue = (expr) => {
      const vals = literalValues(expr, consts, objects);
      if (vals === null) return;
      for (const v of vals) {
        /* min-* in a string that appears verbatim in the source is
         * caught by the bare-declaration scan below; skip it here
         * so one declaration counts once. A concat/template/bound
         * string the bare scan cannot see is emitted in full. */
        scanDeclList(file, null, v, {
          skipMin: text.includes(v), emit: (p, c) => checkJsDecl(file, p, c),
        });
      }
    };
    const stylePropAssign = (name, expr) => {
      const n = decodeIdent(String(name)).trim();
      if (n === 'cssText') { declListFromValue(expr); return; }
      const prop = propFromName(n);
      if (prop) declFromValue(prop, expr);
      else if (SHRINK_PROPS.includes(n.toLowerCase())) declFromValue(n.toLowerCase(), expr);
      else if (n.toLowerCase() === 'flex') declFromValue('flex', expr);
    };
    /* A computed property name (style[name] = '20px',
     * setProperty(name, '20px')) can name any size property, so a
     * literal value that is a small/unprovable length fails
     * closed; a non-length value (a colour) or a proven >=48px
     * length cannot shrink a target through any name. */
    const computedStyleValue = (expr, { numericPx = false } = {}) => {
      /* Only a direct literal/concat value: a bare identifier in a
       * minified bundle is scope-blind binding noise, not proof. */
      if (!/^[\s('"`0-9]/.test(expr) && !expr.includes('+')) return;
      const vals = literalValues(expr, consts, objects);
      if (vals === null) return;
      for (const v of vals) {
        const value = numericPx && /^[0-9]*\.?[0-9]+$/.test(v.trim()) ? `${v.trim()}px` : v;
        const c = classifyValue('height', value);
        if ((c.type === 'px' && c.px < TARGET_PX) ||
            (c.type === 'unresolved' && /[0-9]/.test(c.raw))) {
          failures.push(`${file}: inline/injected computed style property = ${value} -- the gate cannot verify which property this small/unprovable length lands on; name the property literally so it can be checked against ${TARGET_PX}px`);
        }
      }
    };

    /* el.style.minHeight = ... in every spelling: optional chaining,
     * comments between tokens, bracket access with a literal/concat/
     * template property name, ||= / &&= / ??= / += assignment, and
     * through a style alias (const s = el.style; s.minHeight = ...). */
    const ASSIGN = String.raw`(?:\+=|\|\|=|&&=|\?\?=|=)`;
    const styleRe = new RegExp(
      String.raw`\.${WS}style${WS}(?:\?\.|\.)${WS}(${IDENT})${WS}${ASSIGN}${WS}(${VALUE_EXPR})` +
      String.raw`|\.${WS}style${WS}(?:\?\.)?${WS}\[${WS}(${VALUE_EXPR})${WS}\]${WS}${ASSIGN}${WS}(${VALUE_EXPR})`, 'g');
    for (const m of text.matchAll(styleRe)) {
      if (m[1]) { stylePropAssign(m[1], m[2]); continue; }
      const names = literalValues(m[3], consts, objects);
      if (names) names.forEach((n) => stylePropAssign(n, m[4]));
      else computedStyleValue(m[4]);
    }
    for (const alias of styleAliases) {
      const aliasRe = new RegExp(
        String.raw`(?<![\w$.])${alias}${WS}(?:\?\.|\.)${WS}(${IDENT})${WS}${ASSIGN}${WS}(${VALUE_EXPR})` +
        String.raw`|(?<![\w$.])${alias}${WS}(?:\?\.)?${WS}\[${WS}(${VALUE_EXPR})${WS}\]${WS}${ASSIGN}${WS}(${VALUE_EXPR})`, 'g');
      for (const m of text.matchAll(aliasRe)) {
        if (m[1]) { stylePropAssign(m[1], m[2]); continue; }
        const names = literalValues(m[3], consts, objects);
        if (names) names.forEach((n) => stylePropAssign(n, m[4]));
      }
    }
    /* style.setProperty('min-height', '20px') / .css('height','20px'):
     * property name is a literal expression too (case, surrounding
     * space, concat, template), value likewise. jQuery .css() adds
     * px to a numeric value; setProperty does not. */
    const setPropRe = new RegExp(
      String.raw`\.(setProperty|css)${WS}\(${WS}(${VALUE_EXPR})${WS},${WS}(${VALUE_EXPR})`, 'g');
    for (const m of text.matchAll(setPropRe)) {
      const names = literalValues(m[2], consts, objects);
      if (!names) { computedStyleValue(m[3], { numericPx: m[1] === 'css' }); continue; }
      for (const n of names) {
        const prop = propFromName(n);
        if (prop) declFromValue(prop, m[3], { numericPx: m[1] === 'css' });
        else if (SHRINK_PROPS.includes(n.trim().toLowerCase())) declFromValue(n.trim().toLowerCase(), m[3]);
        else if (n.trim().toLowerCase() === 'flex') declFromValue('flex', m[3]);
      }
    }
    /* setAttribute('style', ...) / setAttributeNS(ns,'style',...),
     * any case/concat/template for the attribute name. */
    const setAttrRe = new RegExp(
      String.raw`\.setAttribute(?:NS)?${WS}\(${WS}(?:${VALUE_EXPR}${WS},${WS})?(${VALUE_EXPR})${WS},${WS}(${VALUE_EXPR})`, 'g');
    for (const m of text.matchAll(setAttrRe)) {
      const names = literalValues(m[1], consts, objects);
      if (names && names.some((n) => n.trim().toLowerCase() === 'style')) declListFromValue(m[2]);
    }
    /* Object.assign(el.style, {...}) / .css({...}) / .animate([{...}]):
     * size keys in a style/keyframe object, numeric px for .css(). */
    const objectContexts = [
      { re: /Object\.assign\([^)]*\.style[^)]*?\)?\s*,\s*\{([^{}]*)\}/g, numericPx: false },
      { re: /\.css\(\s*\{([^{}]*)\}/g, numericPx: true },
      { re: /\.animate\(\s*(\[[\s\S]*?\]|\{[^{}]*\})/g, numericPx: false, multi: true },
    ];
    for (const { re, numericPx, multi } of objectContexts) {
      for (const m of text.matchAll(re)) {
        const bodies = multi
          ? [...m[1].matchAll(/\{([^{}]*)\}/g)].map((x) => x[1]) : [m[1]];
        for (const body of bodies) for (const entry of splitTopLevel(body, ',')) {
          const kv = entry.match(new RegExp(String.raw`^\s*['"]?([A-Za-z-]+)['"]?\s*:\s*(${VALUE_EXPR})\s*$`));
          if (!kv) continue;
          const prop = propFromName(kv[1]);
          if (prop) declFromValue(prop, kv[2], { numericPx });
          else if (SHRINK_PROPS.includes(kv[1].toLowerCase())) declFromValue(kv[1].toLowerCase(), kv[2]);
        }
      }
    }
    /* attributeStyleMap.set('height', CSS.px(20)) / Reflect.set(
     * el.style,'minHeight','20px') / Object.defineProperty(el.style,
     * 'minHeight',{value:'20px'}) */
    const typedRe = new RegExp(
      String.raw`\.attributeStyleMap${WS}\.${WS}set${WS}\(${WS}(${VALUE_EXPR})${WS},${WS}(?:CSS\.px\(\s*([0-9]*\.?[0-9]+)\s*\)|new\s+CSSUnitValue\(\s*([0-9]*\.?[0-9]+)\s*,\s*['"]([a-z%]+)['"]\s*\)|(${VALUE_EXPR}))`, 'g');
    for (const m of text.matchAll(typedRe)) {
      const names = literalValues(m[1], consts, objects);
      if (!names) continue;
      const value = m[2] ? `${m[2]}px` : m[3] ? `${m[3]}${m[4]}` : null;
      for (const n of names) {
        const prop = propFromName(n);
        if (!prop) continue;
        if (value) checkJsDecl(file, prop, classifyValue(prop, value));
        else if (m[5]) declFromValue(prop, m[5]);
      }
    }
    const reflectRe = new RegExp(
      String.raw`Reflect\.set\([^,]*\.style\s*,\s*(${VALUE_EXPR})\s*,\s*(${VALUE_EXPR})`, 'g');
    for (const m of text.matchAll(reflectRe)) {
      const names = literalValues(m[1], consts, objects);
      if (names) names.forEach((n) => stylePropAssign(n, m[2]));
    }
    const defineRe = new RegExp(
      String.raw`Object\.defineProperty\([^,]*\.style\s*,\s*(${VALUE_EXPR})\s*,\s*\{[^{}]*?\bvalue\s*:\s*(${VALUE_EXPR})`, 'g');
    for (const m of text.matchAll(defineRe)) {
      const names = literalValues(m[1], consts, objects);
      if (names) names.forEach((n) => stylePropAssign(n, m[2]));
    }
    /* Camel-case min/max keys in any style object (React-style
     * numeric values are px). Bare height/width keys stay ungated:
     * in JS they are usually canvas/object geometry, and
     * style-context height/width is gated above. */
    const camelRe = new RegExp(
      String.raw`\b(minHeight|minWidth|maxHeight|maxWidth|minBlockSize|minInlineSize|maxBlockSize|maxInlineSize)\s*:\s*(${VALUE_EXPR})(?=\s*(?:,|}|;|\n|$))`, 'g');
    for (const m of text.matchAll(camelRe)) {
      const prop = CAMEL_PROPS[m[1]];
      declFromValue(prop, m[2], { numericPx: true });
    }
    /* Bare kebab min-size declarations anywhere in JS strings
     * (cssText, injected <style> text, style objects): any case,
     * sign, exponent, absolute/relative unit, or function form. */
    const bareRe = /(?<![-\w])(min-height|min-width|min-block-size|min-inline-size)\s*:\s*([+-]?(?:[0-9]+\.?[0-9]*|\.[0-9]+)(?:e[+-]?[0-9]+)?[a-z%]+|(?:var|calc|clamp|min|max|round|mod|hypot|fit-content)\([^)]*\)|0(?![0-9a-z%]))/gi;
    for (const m of text.matchAll(bareRe)) {
      const prop = LOGICAL_PROPS[m[1].toLowerCase()] || m[1].toLowerCase();
      checkJsDecl(file, prop, classifyValue(prop, m[2]));
    }
    /* Injected markup/stylesheet text: innerHTML/outerHTML/
     * insertAdjacentHTML/document.write carry inline styles and
     * <style> blocks; textContent/createTextNode/insertRule/
     * replace/replaceSync carry stylesheet text. */
    const injectHtmlRe = new RegExp(
      String.raw`\.(?:innerHTML|outerHTML)${WS}${ASSIGN}${WS}(${VALUE_EXPR})` +
      String.raw`|\.insertAdjacentHTML${WS}\(${WS}['"][^'"]*['"]${WS},${WS}(${VALUE_EXPR})` +
      String.raw`|document\.write(?:ln)?${WS}\(${WS}(${VALUE_EXPR})`, 'g');
    for (const m of text.matchAll(injectHtmlRe)) {
      const vals = literalValues(m[1] || m[2] || m[3], consts, objects);
      if (vals) vals.forEach((v) => scanHtmlText(file, v));
    }
    const injectCssRe = new RegExp(
      String.raw`\.(?:textContent)${WS}${ASSIGN}${WS}(${VALUE_EXPR})` +
      String.raw`|\.(?:insertRule|replace|replaceSync)${WS}\(${WS}(${VALUE_EXPR})` +
      String.raw`|document\.createTextNode${WS}\(${WS}(${VALUE_EXPR})`, 'g');
    for (const m of text.matchAll(injectCssRe)) {
      const vals = literalValues(m[1] || m[2] || m[3], consts, objects);
      if (vals) vals.forEach((v) => { if (v.includes('{')) scanCssText(file, v); });
    }
    /* Indirect style writes: prototype call/apply, Reflect.apply,
     * descriptor objects, computed Object.assign keys, and style
     * attribute nodes all land on the same CSSStyleDeclaration. */
    const protoCallRe = new RegExp(
      String.raw`CSSStyleDeclaration\.prototype\.setProperty\.(?:call|apply)${WS}\([^,]*\.style${WS},${WS}(?:\[\s*)?(${VALUE_EXPR})${WS},${WS}(${VALUE_EXPR})` +
      String.raw`|Reflect\.apply${WS}\([^,]*setProperty[^,]*,[^,]*\.style${WS},${WS}\[\s*(${VALUE_EXPR})${WS},${WS}(${VALUE_EXPR})`, 'g');
    for (const m of text.matchAll(protoCallRe)) {
      const names = literalValues(m[1] || m[3], consts, objects);
      if (names) names.forEach((n) => stylePropAssign(n, m[2] || m[4]));
      else computedStyleValue(m[2] || m[4]);
    }
    const descriptorRe = new RegExp(
      String.raw`\b(minHeight|minWidth|maxHeight|maxWidth|minBlockSize|minInlineSize|maxBlockSize|maxInlineSize|height|width|blockSize|inlineSize|flexBasis)\s*:\s*\{\s*value\s*:\s*(${VALUE_EXPR})`, 'g');
    for (const m of text.matchAll(descriptorRe)) {
      /* Only inside a defineProperty/defineProperties call on a
       * style object; a plain data descriptor elsewhere is data. */
      const before = text.slice(Math.max(0, m.index - 200), m.index);
      if (!/Object\.definePropert(?:y|ies)\([^)]*\.style/.test(before)) continue;
      declFromValue(CAMEL_PROPS[m[1]] || m[1], m[2]);
    }
    const computedKeyRe = new RegExp(
      String.raw`(?:Object\.assign\([^)]*\.style[^)]*?\)?\s*,\s*\{|\.css\(\s*\{)\s*\[\s*(${VALUE_EXPR})\s*\]\s*:\s*(${VALUE_EXPR})`, 'g');
    for (const m of text.matchAll(computedKeyRe)) {
      const names = literalValues(m[1], consts, objects);
      if (names) names.forEach((n) => stylePropAssign(n, m[2]));
      else computedStyleValue(m[2]);
    }
    const attrNodeRe = new RegExp(
      String.raw`\.getAttributeNode(?:NS)?${WS}\(${WS}(?:${VALUE_EXPR}${WS},${WS})?['"]style['"]${WS}\)${WS}\.${WS}(?:value|nodeValue|textContent)${WS}=${WS}(${VALUE_EXPR})`, 'g');
    for (const m of text.matchAll(attrNodeRe)) declListFromValue(m[1]);
    for (const m of text.matchAll(new RegExp(
      String.raw`(?<![\w$.])(${IDENT})\s*=\s*document\.createAttribute\(\s*['"]style['"]\s*\)`, 'g'))) {
      const varRe = new RegExp(
        String.raw`(?<![\w$.])${decodeIdent(m[1])}${WS}\.${WS}(?:value|nodeValue|textContent)${WS}=${WS}(${VALUE_EXPR})`, 'g');
      for (const vm of text.matchAll(varRe)) declListFromValue(vm[1]);
    }
    /* Markup/stylesheet injection through the other DOM doors:
     * DOMParser, contextual fragments, setHTML, Blob payloads and
     * css/html/styled tagged templates carry the same inline
     * styles and style blocks as innerHTML. Literal payloads are
     * scanned; a computed payload is runtime content (book text)
     * and stays the static gate's named limit. */
    const injectApiRe = new RegExp(
      String.raw`\.(?:parseFromString|createContextualFragment|setHTML|setHTMLUnsafe)${WS}\(${WS}(${VALUE_EXPR})`, 'g');
    for (const m of text.matchAll(injectApiRe)) {
      const vals = literalValues(m[1], consts, objects);
      if (vals) vals.forEach((v) => scanHtmlText(file, v));
    }
    for (const m of text.matchAll(/new\s+Blob\(\s*\[\s*(['"`])((?:[^\\]|\\.)*?)\1/g)) {
      const payload = decodeJsString(m[2]);
      if (payload.includes('{') && payload.includes(':')) scanCssText(file, payload);
      else if (/<[a-z]/i.test(payload)) scanHtmlText(file, payload);
      else if (payload.includes('.style')) scanJsText(file, payload, depth + 1);
    }
    for (const m of text.matchAll(/(?<![\w$.])(css|html)\s*`([^`]*)`|(?<![\w$.])styled(?:\.\w+|\([^)]*\))\s*`([^`]*)`/g)) {
      const payload = m[2] !== undefined ? m[2] : m[3];
      if (m[1] === 'html' || /<[a-z]/i.test(payload)) scanHtmlText(file, payload);
      else if (payload.includes('{')) scanCssText(file, payload);
      else scanDeclList(file, null, payload, { emit: (p, c) => checkJsDecl(file, p, c) });
    }
    /* Code the gate cannot read cannot be checked: eval/Function
     * with a literal body is scanned as JS; a computed body
     * (atob/fromCharCode/concat of unknowns/a variable) fails
     * closed unless it is an exact allowlisted bundle site.
     * setTimeout/setInterval with a string first argument is
     * eval by another name. */
    if (depth < 2) {
      const callArgs = (openAt) => {
        let d = 0; let quote = null;
        for (let i = openAt; i < text.length; i++) {
          const ch = text[i];
          if (quote) { if (ch === '\\') i++; else if (ch === quote) quote = null; continue; }
          if (ch === '"' || ch === "'" || ch === '`') quote = ch;
          else if (ch === '(' || ch === '[' || ch === '{') d++;
          else if (ch === ')' || ch === ']' || ch === '}') { d--; if (d === 0) return text.slice(openAt + 1, i); }
        }
        return null;
      };
      for (const m of text.matchAll(/(?<![\w$])(?:new\s+)?(?:[\w$]+\s*\.\s*)?(eval|Function)\s*\(/g)) {
        const argsText = callArgs(m.index + m[0].length - 1);
        if (argsText === null) continue;
        const args = splitTopLevel(argsText, ',').map((a) => a.trim()).filter(Boolean);
        if (!args.length) continue;
        const body = m[1] === 'eval' ? args[0] : args[args.length - 1];
        /* An encoded body (atob/fromCharCode/join/decode) is
         * computed code even though the gate can decode a size
         * literal the same way: code must be written readable. */
        const vals = /\b(atob|decodeURIComponent|fromCharCode|fromCodePoint)\s*\(|\.join\s*\(/.test(body)
          ? null : literalValues(body, consts, objects);
        const paramsOk = m[1] === 'eval' ||
          args.slice(0, -1).every((a) => literalValues(a, consts, objects) !== null);
        if (vals !== null && paramsOk) vals.forEach((v) => scanJsText(file, v, depth + 1));
        else checkComputedSite(file, `${m[0]}${argsText})`, codeExecAllow, `${m[1]}() code execution`);
      }
      const timerRe = new RegExp(
        String.raw`\bset(?:Timeout|Interval)${WS}\(${WS}(${VALUE_EXPR})${WS},`, 'g');
      for (const m of text.matchAll(timerRe)) {
        const vals = literalValues(m[1], consts, objects);
        if (vals) vals.forEach((v) => { if (/[.;=()]/.test(v)) scanJsText(file, v, depth + 1); });
      }
    }
    /* Loading unscanned code/styles at runtime is the same evasion
     * as a <script src>/<link> to an unscanned file: literal
     * import()/Worker()/serviceWorker/importScripts/fetch() and
     * .src/.href to a .js/.mjs/.css file must resolve to a scanned
     * file (or an exact reference allowlist entry for a
     * third-party worker bundle), and a computed import()/worker
     * specifier fails closed unless it is an exact allowlisted
     * bundle-internal load. */
    const importRe = new RegExp(String.raw`\bimport${WS}\(${WS}(${VALUE_EXPR})${WS}\)`, 'g');
    for (const m of text.matchAll(importRe)) {
      /* "import(s) on this device" in a sentence is not a call:
       * a real dynamic import is followed by an operator,
       * punctuation or end of input, never a bare word, and is
       * preceded by an operator/keyword, not a sentence word. */
      const after = text.slice(m.index + m[0].length).trimStart();
      if (/^[A-Za-z_$]/.test(after)) continue;
      const before = text.slice(0, m.index).trimEnd();
      if (before && !/[=(:,;{[!&|?+\-*%<>~^]$/.test(before) &&
          !/\b(await|return|yield|else|do)$/.test(before)) continue;
      const vals = literalValues(m[1], consts, objects);
      if (vals) vals.forEach((v) => checkReference(file, v, 'script'));
      else checkComputedSite(file, m[0], computedRefAllow, 'dynamic import()');
    }
    const workerRe = new RegExp(
      String.raw`\bnew\s+(?:Worker|SharedWorker)${WS}\(${WS}(?:new\s+URL${WS}\(${WS})?(${VALUE_EXPR})`, 'g');
    for (const m of text.matchAll(workerRe)) {
      const vals = literalValues(m[1], consts, objects);
      if (vals) vals.forEach((v) => checkReference(file, v, 'script', { documentBase: true }));
      else {
        const close = text.indexOf(')', m.index);
        checkComputedSite(file, text.slice(m.index, close === -1 ? m.index + 80 : close + 1),
          computedRefAllow, 'worker load');
      }
    }
    const swRe = new RegExp(
      String.raw`serviceWorker${WS}\.${WS}register${WS}\(${WS}(${VALUE_EXPR})`, 'g');
    for (const m of text.matchAll(swRe)) {
      const vals = literalValues(m[1], consts, objects);
      if (vals) vals.forEach((v) => checkReference(file, v, 'script', { documentBase: true }));
      else checkComputedSite(file, m[0], computedRefAllow, 'service worker registration');
    }
    const importScriptsRe = new RegExp(
      String.raw`\bimportScripts${WS}\(${WS}(${VALUE_EXPR}(?:${WS},${WS}${VALUE_EXPR})*)${WS}\)`, 'g');
    for (const m of text.matchAll(importScriptsRe)) {
      for (const arg of splitTopLevel(m[1], ',')) {
        const vals = literalValues(arg.trim(), consts, objects);
        if (vals) vals.forEach((v) => checkReference(file, v, 'script', { documentBase: true }));
        else checkComputedSite(file, m[0], computedRefAllow, 'importScripts()');
      }
    }
    const fetchRe = new RegExp(String.raw`\bfetch${WS}\(${WS}(${VALUE_EXPR})`, 'g');
    for (const m of text.matchAll(fetchRe)) {
      const vals = literalValues(m[1], consts, objects);
      if (!vals) continue;
      for (const v of vals) {
        if (/\.css(?:[?#]|$)/i.test(v)) checkReference(file, v, 'stylesheet', { documentBase: true });
        else if (/\.(?:js|mjs|cjs)(?:[?#]|$)/i.test(v)) checkReference(file, v, 'script', { documentBase: true });
        else if (/\.html?(?:[?#]|$)/i.test(v)) checkReference(file, v, 'page', { documentBase: true });
      }
    }
    const srcRe = new RegExp(
      String.raw`\.(src|href|workerSrc)${WS}=${WS}(${VALUE_EXPR})(?=\s*(?:;|,|\)|\n|$))`, 'g');
    for (const m of text.matchAll(srcRe)) {
      const vals = literalValues(m[2], consts, objects);
      if (!vals) continue;
      for (const v of vals) {
        if (/\.css(?:[?#]|$)/i.test(v)) checkReference(file, v, 'stylesheet', { documentBase: true });
        else if (/\.(?:js|mjs|cjs)(?:[?#]|$)/i.test(v)) checkReference(file, v, 'script', { documentBase: true });
        else if (/\.html?(?:[?#]|$)/i.test(v)) checkReference(file, v, 'page', { documentBase: true });
      }
    }
    /* A script/link/iframe element built in JS and pointed at a
     * computed URL loads unscanned code/styles/page the same way. */
    for (const m of text.matchAll(new RegExp(
      String.raw`(?<![\w$.])(${IDENT})\s*=\s*document\.createElement\(\s*['"](script|link|iframe)['"]\s*\)`, 'g'))) {
      const varRe = new RegExp(
        String.raw`(?<![\w$.])${decodeIdent(m[1])}${WS}\.${WS}(?:src|href)${WS}=${WS}(${VALUE_EXPR})(?=\s*(?:;|,|\)|\n|$))`, 'g');
      for (const vm of text.matchAll(varRe)) {
        if (literalValues(vm[1], consts, objects) === null) {
          checkComputedSite(file, vm[0], computedRefAllow, `${m[2]} element load`);
        }
      }
    }
  };

  /* A reference to code/styles the gate does not scan -- local
   * unscanned file, external URL, or a data: payload it cannot
   * decode -- fails closed. data: payloads are decoded and
   * scanned. Exact third-party worker bundles are allowlisted by
   * file+target with a reason and stale-checked. */
  const refAllow = new Map(referenceAllowlist.map((e) => [
    `${e.file}|${e.target}`, { ...e, used: false },
  ]));
  const checkReference = (file, href, kind, { documentBase = false } = {}) => {
    const clean = String(href).trim();
    if (!clean || clean.startsWith('#')) return;
    if (/^data:/i.test(clean)) {
      const comma = clean.indexOf(',');
      if (comma === -1) return;
      let payload = clean.slice(comma + 1);
      try {
        payload = /;base64/i.test(clean.slice(0, comma))
          ? Buffer.from(payload, 'base64').toString('utf8')
          : decodeURIComponent(payload);
      } catch {
        failures.push(`${file}: data: ${kind} reference cannot be decoded for scanning; the gate must scan every shipped ${kind}`);
        return;
      }
      if (kind === 'stylesheet') scanCssText(file, payload);
      else if (kind === 'page') scanHtmlText(file, payload);
      else scanJsText(file, payload);
      return;
    }
    /* A value still carrying template/quote debris is a pattern
     * match inside a string literal, not a reference. */
    if (/[\s${}'"<>]/.test(clean)) return;
    const targets = [];
    const local = resolveRelative(file, clean);
    if (local) targets.push(local);
    if (documentBase) {
      const fromRoot = resolveRelative('outputs/ThingsBook/index.html', clean);
      if (fromRoot && !targets.includes(fromRoot)) targets.push(fromRoot);
    }
    const scanned = kind === 'stylesheet' ? scannedCss : kind === 'page' ? scannedHtml : scannedJs;
    if (targets.some((t) => scanned.has(t))) return;
    for (const t of targets) {
      const hit = refAllow.get(`${file}|${t}`);
      if (hit) {
        hit.used = true;
        reports.push(`${file}: ${kind} reference ${clean} -- allowlisted: ${hit.reason}`);
        return;
      }
    }
    failures.push(`${file}: ${kind} reference "${clean}" is not scanned by the gate` +
      `${targets.length ? ` (${targets.join(' or ')})` : ' (external)'}; ` +
      `add it to the scanned set in the same change or allowlist the exact third-party bundle with its reason`);
  };

  const decodeEntities = (s) => String(s)
    .replace(/&#x([0-9a-fA-F]+);?/g, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#([0-9]+);?/g, (_, d) => String.fromCodePoint(parseInt(d, 10)))
    .replace(/&(colon|quot|apos|amp|lt|gt|Tab|NewLine);/g, (_, n) =>
      ({ colon: ':', quot: '"', apos: "'", amp: '&', lt: '<', gt: '>', Tab: '\t', NewLine: '\n' }[n]));

  const scanHtmlText = (file, text) => {
    for (const m of text.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/gi)) scanCssText(file, m[1]);
    for (const m of text.matchAll(/<link\b[^>]*>/gi)) {
      const rel = m[0].match(/\brel\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i);
      const as = m[0].match(/\bas\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i);
      const relTokens = decodeEntities(rel ? rel[1] || rel[2] || rel[3] : '').toLowerCase().split(/\s+/);
      const asValue = decodeEntities(as ? as[1] || as[2] || as[3] : '').toLowerCase();
      const href = m[0].match(/\bhref\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i);
      if (!href) continue;
      const target = decodeEntities(href[1] || href[2] || href[3]);
      if (relTokens.includes('stylesheet') || asValue === 'style') {
        checkReference(file, target, 'stylesheet');
      } else if (relTokens.includes('modulepreload') || asValue === 'script' || asValue === 'worker') {
        checkReference(file, target, 'script');
      } else if (relTokens.includes('import')) {
        checkReference(file, target, 'page');
      }
    }
    for (const m of text.matchAll(/<script\b[^>]*>/gi)) {
      const src = m[0].match(/\bsrc\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i);
      if (src) checkReference(file, decodeEntities(src[1] || src[2] || src[3]), 'script');
    }
    /* An importmap remaps module specifiers to unscanned files. */
    for (const m of text.matchAll(/<script[^>]*\btype\s*=\s*["']?importmap["']?[^>]*>([\s\S]*?)<\/script>/gi)) {
      let map;
      try { map = JSON.parse(m[1]); } catch {
        failures.push(`${file}: importmap the gate cannot parse; module remapping must stay readable by the gate`);
        continue;
      }
      const targets = [...Object.values(map.imports || {}),
        ...Object.values(map.scopes || {}).flatMap((s) => Object.values(s || {}))];
      for (const target of targets) {
        if (typeof target === 'string') checkReference(file, target, 'script');
      }
    }
    /* Embedded documents carry their own controls: an iframe/
     * object/embed/frame pointed at an unscanned page is the
     * same evasion as an unscanned script. */
    for (const m of text.matchAll(/<(iframe|frame|embed)\b[^>]*?\bsrc\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/gi)) {
      const target = decodeEntities(m[2] || m[3] || m[4]);
      if (/^about:blank$/i.test(target.trim())) continue;
      checkReference(file, target, 'page');
    }
    for (const m of text.matchAll(/<object\b[^>]*?\bdata\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/gi)) {
      checkReference(file, decodeEntities(m[1] || m[2] || m[3]), 'page');
    }
    /* SVG shapes inside a link are the hit area of that link. */
    for (const a of text.matchAll(/<a\b[^>]*>([\s\S]*?)<\/a>/gi)) {
      for (const m of a[1].matchAll(/<(rect|circle|ellipse|image|use)\b[^>]*?\b(height|width)\s*=\s*["']?\s*([0-9]+(?:\.[0-9]+)?)(%|px)?/gi)) {
        const classified = m[4] === '%'
          ? (Number(m[3]) >= 100 ? { type: 'pass', important: false }
            : { type: 'unresolved', raw: `${m[3]}%`, important: false })
          : { type: 'px', px: Number(m[3]), important: false };
        checkDecl({ file, selector: null, body: '', prop: m[2].toLowerCase(), classified });
      }
    }
    /* Inline styles in every attribute form: double, single,
     * unquoted, spaced, entity-encoded. */
    for (const m of text.matchAll(/\bstyle\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/gi)) {
      scanDeclList(file, null, decodeEntities(m[1] || m[2] || m[3]));
    }
    /* height/width attributes on control elements. */
    for (const m of text.matchAll(/<(button|input|select|textarea|summary|a)\b[^>]*?\b(height|width)\s*=\s*["']?\s*([0-9]+(?:\.[0-9]+)?)(%|px)?/gi)) {
      const classified = m[4] === '%'
        ? (Number(m[3]) >= 100 ? { type: 'pass', important: false }
          : { type: 'unresolved', raw: `${m[3]}%`, important: false })
        : { type: 'px', px: Number(m[3]), important: false };
      checkDecl({ file, selector: null, body: '', prop: m[2].toLowerCase(), classified });
    }
    /* iframe srcdoc is a nested page with its own styles. */
    for (const m of text.matchAll(/\bsrcdoc\s*=\s*(?:"([^"]*)"|'([^']*)')/gi)) {
      scanHtmlText(file, decodeEntities(m[1] || m[2]));
    }
    /* Inline scripts and event handlers are JS like any other. */
    for (const m of text.matchAll(/<script(?![^>]*\bsrc\s*=)[^>]*>([\s\S]*?)<\/script>/gi)) {
      scanJsText(file, m[1]);
    }
    for (const m of text.matchAll(/\bon[a-z]+\s*=\s*(?:"([^"]*)"|'([^']*)')/gi)) {
      scanJsText(file, decodeEntities(m[1] || m[2]));
    }
  };

  /* Populate the cross-rule/cross-file context before scanning:
   * cursor:pointer selectors from every stylesheet and <style>
   * block, classes/ids markup puts on control elements, and
   * keyframe names kept applied by fill/infinite animations. */
  const collectContext = (cssText) => {
    for (const rule of cssRules(cssText)) {
      if (!rule.selector || rule.selector.startsWith('@keyframes')) continue;
      const decls = parseDecls(rule.body);
      const cursorPointer = decls.some(({ prop, value }) => prop === 'cursor' &&
        (/(^|[\s,])pointer\b/.test(decodeCssEscapes(value).toLowerCase()) ||
         /\b(var|env)\(/.test(value.toLowerCase())));
      if (cursorPointer) {
        for (const part of splitTopLevel(rule.selector, ',')) {
          gateContext.cursorSelectors.add(normSelector(part));
        }
      }
      const fillPersistent = decls.some(({ prop, value }) =>
        (prop === 'animation-fill-mode' && /\b(forwards|both)\b/i.test(value)) ||
        (prop === 'animation' && /\b(forwards|both|infinite)\b/i.test(value)));
      if (fillPersistent) {
        const keywords = new Set(['none', 'forwards', 'backwards', 'both', 'infinite',
          'normal', 'reverse', 'alternate', 'alternate-reverse', 'running', 'paused',
          'ease', 'linear', 'ease-in', 'ease-out', 'ease-in-out', 'step-start', 'step-end',
          'initial', 'inherit', 'unset', 'revert']);
        for (const { prop, value } of decls) {
          if (prop !== 'animation' && prop !== 'animation-name') continue;
          for (const token of value.split(/[\s,]+/)) {
            const name = decodeCssEscapes(token).trim();
            if (name && !keywords.has(name.toLowerCase()) &&
                !/^[0-9.]+m?s$/i.test(name) && !/^(cubic-bezier|steps|var|env)\(/i.test(name)) {
              gateContext.persistentKeyframes.add(name);
            }
          }
        }
      }
    }
  };
  for (const { text } of css) collectContext(text);
  for (const { text } of html) {
    for (const m of text.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/gi)) collectContext(m[1]);
    for (const m of text.matchAll(/<([a-z][\w-]*)\b([^>]*)>/gi)) {
      const tag = m[1].toLowerCase(); const attrs = m[2];
      const control = ['button', 'input', 'select', 'textarea', 'summary', 'a', 'label'].includes(tag) ||
        /\b(role\s*=\s*["']?(?:button|tab|switch|link|checkbox|radio|menuitem|option|slider)|onclick\s*=|tabindex\s*=|contenteditable)/i.test(attrs);
      if (!control) continue;
      const cls = attrs.match(/\bclass\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i);
      if (cls) {
        for (const name of decodeEntities(cls[1] || cls[2] || cls[3]).split(/\s+/).filter(Boolean)) {
          gateContext.htmlControlSelectors.add(`.${name}`);
        }
      }
      const id = attrs.match(/\bid\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i);
      if (id) gateContext.htmlControlSelectors.add(`#${decodeEntities(id[1] || id[2] || id[3])}`);
    }
  }

  for (const { file, text } of css) scanCssText(file, text);
  for (const { file, text } of html) scanHtmlText(file, text);
  for (const { file, text } of js) scanJsText(file, text);

  for (const [allow, what] of [[codeExecAllow, 'code-execution'], [computedRefAllow, 'computed-reference']]) {
    for (const entry of allow) {
      if (!entry.used && js.some(({ file }) => file === entry.file)) {
        failures.push(`stale ${what} allowlist entry ${entry.file}: ${entry.snippet} matches no computed site; remove it so exceptions cannot rot into a blanket pass`);
      }
    }
  }

  for (const entry of refAllow.values()) {
    if (!entry.used && (js.some(({ file }) => file === entry.file) ||
        html.some(({ file }) => file === entry.file) ||
        css.some(({ file }) => file === entry.file))) {
      failures.push(`stale reference allowlist entry ${entry.file}: ${entry.target} matches no reference; remove it so exceptions cannot rot into a blanket pass`);
    }
  }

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
  const noAllow = { allowlist: [], jsAllowlist: [], requiredFloors: [], referenceAllowlist: [], codeExecAllowlist: [], computedReferenceAllowlist: [] };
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
    /* Second hostile round (review BLOCK on c0d2a16): composition,
     * nesting, shorthand, alias and reference evasions. */
    ['rem floor fails', failsCss('.x button{min-height:2.75rem}')],
    ['em small fails', failsCss('.x button{min-height:1.25em}')],
    ['svh small fails', failsCss('.x button{min-height:3svh}')],
    ['cqw small fails', failsCss('.x button{min-width:3cqw}')],
    ['ch/lh small fail', failsCss('.x button{min-width:3ch}') && failsCss('.x button{min-height:1lh}')],
    ['calc nested/subtract fails', failsCss('.x button{min-height:calc(48px - 2rem)}')],
    ['var fallback fails closed', failsCss('.x button{min-height:var(--h,48px)}')],
    ['min(48px,100%) floor fails', failsCss('.x button{min-height:min(48px,100%)}')],
    ['max(20px,100%) cap fails', failsCss('.x button{max-height:max(20px,100%)}')],
    ['clamp preferred-small cap fails', failsCss('.x button{max-height:clamp(0px,20px,100px)}')],
    ['round/mod/hypot fail closed', failsCss('.x button{min-height:round(20px,1px)}') &&
      failsCss('.x button{min-height:mod(68px,48px)}') && failsCss('.x button{min-height:hypot(12px,16px)}')],
    ['unknown function fails closed', failsCss('.x button{min-height:foo(20px)}')],
    ['content keywords fail', failsCss('.x button{width:max-content}') &&
      failsCss('.x button{max-height:fit-content}') && failsCss('.x button{flex-basis:content}')],
    ['inherit fails closed', failsCss('.x button{min-height:inherit}')],
    ['content size beside proven floor passes',
      passesCss('.x button{width:max-content;min-width:48px}')],
    ['small height beside proven floor passes',
      passesCss('.x button{height:20px;min-height:48px}')],
    ['logical inline-size fails', failsCss('.x button{inline-size:20px}')],
    ['contain-intrinsic fails', failsCss('.x button{contain-intrinsic-size:auto 20px}')],
    ['flex single-token basis fails', failsCss('.x button{flex:20px}')],
    ['flex grow+basis fails', failsCss('.x button{flex:1 20px}')],
    ['grid small track fails on any container',
      failsCss('.x{display:grid;grid-auto-rows:20px}')],
    ['grid repeat/minmax small tracks fail',
      failsCss('.x{display:grid;grid-template-rows:repeat(2,20px)}') &&
      failsCss('.x{display:grid;grid-template-rows:minmax(0,20px)}')],
    ['grid fr tracks pass', passesCss('.x{display:grid;grid-template-columns:1fr 2fr auto}')],
    ['all:unset reset fails', failsCss('.x button{min-height:48px;all:unset}')],
    ['all:unset redeclared floor passes', passesCss('.x button{all:unset;min-height:48px}')],
    ['!important spaced/caps/comment fails',
      failsCss('.x button{min-height:20px ! IMPORTANT}') &&
      failsCss('.x button{min-height:20px !/**/important}')],
    ['comment in property fails', failsCss('.x button{min-/**/height:20px}')],
    ['@media inside rule fails', failsCss('.x button{@media (max-width:600px){min-height:20px}}')],
    ['@supports inside rule fails', failsCss('.x button{@supports (display:grid){height:20px}}')],
    ['@layer/@container inside rule fail',
      failsCss('.x button{@layer a{height:20px}}') &&
      failsCss('.x button{@container (max-width:600px){height:20px}}')],
    ['nested @media in @media in rule fails',
      failsCss('.x button{@media (a){@media (b){height:20px}}}')],
    ['nested & height in button fails', failsCss('button{&:hover{height:20px}}')],
    ['glyph span inside button passes', passesCss('button span{height:20px}')],
    ['@keyframes height fails', failsCss('@keyframes k{from{height:20px}}')],
    ['label/option/area caps fail', failsCss('label{height:20px}') &&
      failsCss('option{height:20px}') && failsCss('area{height:20px}')],
    ['namespace-less |button fails', failsCss('|button{height:20px}')],
    ['role~= / type~= selectors fail', failsCss('[role~=button]{height:20px}') &&
      failsCss('[type~=submit]{height:20px}')],
    ['cursor fallback-list pointer fails', failsCss('.x{cursor:url(a.cur),pointer;height:20px}')],
    ['cursor var fails closed', failsCss('.x{cursor:var(--c);height:20px}')],
    [':has parent is not the control', passesCss('.x:has(>button){height:20px}')],
    ['scale3d/matrix shrink fail', failsCss('.x button{transform:scale3d(.4,.4,1)}') &&
      failsCss('.x button{transform:matrix(.4,0,0,.4,0,0)}')],
    ['transform/zoom var fail closed', failsCss('.x button{transform:var(--t)}') &&
      failsCss('.x button{zoom:var(--z)}')],
    ['clip-path/clip crop fails', failsCss('.x button{clip-path:inset(40%)}') &&
      failsCss('.x button{clip:rect(0,20px,20px,0)}')],
    ['@import comment/external/data fail', failsCss('@import /*c*/ "small.css";') &&
      failsCss('@import "https://example.com/x.css";') &&
      failsCss('@import "data:text/css,button{height:20px}";')],
    ['required floor cap in another rule fails',
      scanSources({ css: css('.primary{min-height:48px}.primary{max-height:20px}'),
        allowlist: [], jsAllowlist: [], referenceAllowlist: [],
        requiredFloors: [{ file: 'outputs/ThingsBook/style.css', selector: '.primary', why: 'primary buttons' }] }).failures.length >= 1],
    ['required floor full-bleed only fails',
      scanSources({ css: css('.primary{min-height:100%}'),
        allowlist: [], jsAllowlist: [], referenceAllowlist: [],
        requiredFloors: [{ file: 'outputs/ThingsBook/style.css', selector: '.primary', why: 'primary buttons' }] }).failures.length >= 1],
    ['JS setProperty upper/spaced/concat prop fails',
      failsJs("b.style.setProperty('MIN-HEIGHT','20px')") &&
      failsJs("b.style.setProperty(' min-height ','20px')") &&
      failsJs("b.style.setProperty('min-'+'height','20px')")],
    ['JS bracket concat/template prop fails',
      failsJs("b.style['min'+'Height']='20px'") &&
      failsJs("b.style[`min${'Height'}`]='20px'")],
    ['JS optional chaining fails', failsJs("b.style?.minHeight='20px'")],
    ['JS logical assignment fails', failsJs("b.style.minHeight ||= '20px'") &&
      failsJs("b.style.minHeight &&= '20px'") && failsJs("b.style.minHeight ??= '20px'")],
    ['JS style alias fails', failsJs("const s=b.style;s.minHeight='20px'") &&
      failsJs("const {style:s}=b;s['minHeight']='20px'")],
    ['JS comment between tokens fails', failsJs("b/*x*/.style/*x*/.minHeight/*x*/=/*x*/'20px'")],
    ['JS let/var/multi/no-semicolon bindings fail',
      failsJs("let h='20px';b.style.minHeight=h;") &&
      failsJs("var h='20px';b.style.minHeight=h;") &&
      failsJs("const a=1,h='20px';b.style.minHeight=h;") &&
      failsJs("const h='20px'\nb.style.minHeight=h")],
    ['JS reassigned small literal fails', failsJs("let h='48px';h='20px';b.style.minHeight=h;")],
    ['JS object/array member fails', failsJs("const s={h:'20px'};b.style.minHeight=s.h;") &&
      failsJs("const s={h:'20px'};b.style.minHeight=s['h'];") &&
      failsJs("b.style.minHeight=['20px'][0];")],
    ['JS ternary/paren/String fails', failsJs("b.style.minHeight=c?'20px':'48px';") &&
      failsJs("b.style.minHeight=('20px');") && failsJs("b.style.minHeight=String('20px');")],
    ['JS string escapes fail', failsJs(String.raw`b.style.minHeight='\x32\x30px'`) &&
      failsJs(String.raw`b.style.minHeight='20\u0070x'`)],
    ['JS identifier escape fails', failsJs(String.raw`b.style.min\u0048eight='20px'`)],
    ['JS chained assignment fails', failsJs('b.style.width=b.style.height="10px"')],
    ['JS cssText flex/grid/clip fails', failsJs("b.style.cssText='flex:0 0 20px'") &&
      failsJs("b.style.cssText='display:grid;grid-template-rows:20px'") &&
      failsJs("b.style.cssText='clip-path:inset(40%)'")],
    ['JS cssText concat min fails', failsJs("b.style.cssText='min-'+'height:20px'")],
    ['JS setAttribute upper/concat/NS fails',
      failsJs("b.setAttribute('STYLE','height:20px')") &&
      failsJs("b.setAttribute('sty'+'le','height:20px')") &&
      failsJs("b.setAttributeNS(null,'style','height:20px')")],
    ['JS innerHTML/outerHTML/insertAdjacentHTML style fails',
      failsJs(`b.innerHTML='<button style="height:20px">x</button>'`) &&
      failsJs(`b.outerHTML='<button style="height:20px">x</button>'`) &&
      failsJs(`b.insertAdjacentHTML('beforeend','<button style="height:20px">x</button>')`)],
    ['JS insertRule/replaceSync/createTextNode fails',
      failsJs("sheet.insertRule('button{height:20px}',0)") &&
      failsJs("sheet.replaceSync('button{height:20px}')") &&
      failsJs("s.appendChild(document.createTextNode('button{height:20px}'))")],
    ['JS .css numeric fails', failsJs("$(b).css('height',20)") && failsJs('$(b).css({height:20})')],
    ['JS animate keyframes fail', failsJs("b.animate([{height:'48px'},{height:'20px'}],100)") &&
      failsJs("b.animate([{transform:'scale(.4)'}],100)")],
    ['JS attributeStyleMap fails', failsJs("b.attributeStyleMap.set('height',CSS.px(20))")],
    ['JS Reflect/defineProperty fails',
      failsJs("Reflect.set(b.style,'minHeight','20px')") &&
      failsJs("Object.defineProperty(b.style,'minHeight',{value:'20px'})")],
    ['JS dynamic import unscanned fails', failsJs("import('./sub/evil.js')") &&
      failsJs('import(`./sub/evil.js`)')],
    ['JS script src unscanned/external fails',
      failsJs("const s=document.createElement('script');s.src='sub/evil.js';") &&
      failsJs("s.src='https://example.com/x.js';")],
    ['JS link href unscanned fails', failsJs("l.href='small.css';")],
    ['HTML entity-encoded style fails', failsHtml('<button style="min-height&#58;20px">x</button>') &&
      failsHtml('<button style="height:&#50;0px">x</button>')],
    ['HTML alternate/preload stylesheet fails',
      failsHtml('<link rel="alternate stylesheet" href="small.css">') &&
      failsHtml('<link rel="preload" as="style" href="small.css">')],
    ['HTML script src unscanned/external/data fails',
      failsHtml('<script src="sub/evil.js"></script>') &&
      failsHtml('<script src="https://example.com/x.js"></script>') &&
      failsHtml("<script src=\"data:text/javascript,b.style.minHeight='20px'\"></script>")],
    ['HTML srcdoc style fails',
      failsHtml('<iframe srcdoc="<button style=&quot;height:20px&quot;>x</button>"></iframe>')],
    ['HTML handler entity quote fails',
      failsHtml('<button onclick="this.style.height=&#39;20px&#39;">x</button>')],
    ['HTML height attribute space/percent fails',
      failsHtml('<input type="image" height=" 20">') && failsHtml('<button width="10%">x</button>')],
    /* Third hostile round (review BLOCK on d064664): font-relative
     * units, cross-rule/cross-file signals, encoded/computed code,
     * and embedded-document references. */
    ['em at a small font size fails', failsCss('button{font-size:12px;min-height:3em}')],
    ['em/rem floors fail closed at any count',
      failsCss('button{min-height:3em}') && failsCss('html{font-size:10px}button{min-height:3rem}') &&
      failsCss('button{min-height:calc(3em)}') && failsCss('button{min-height:max(3em,20px)}') &&
      failsJs("b.style.minHeight='3rem'")],
    ['percentage min-size proves no floor',
      failsCss('button{min-height:100%}') && failsCss('button{min-width:100%}')],
    ['full-bleed width still passes', passesCss('button{width:100%;min-height:48px}')],
    ['cursor split across rules fails',
      failsCss('.x{cursor:pointer}.x{height:20px}') &&
      failsCss('.x{height:20px}.x{cursor:pointer}') &&
      failsCss('.x{cursor:pointer}.x .y{height:20px}')],
    ['markup control class/id gates CSS cap',
      scanSources({ css: css('.evil{height:20px}#evil2{height:20px}'),
        html: html('<button class="evil">x</button><div id="evil2" role="button">y</div>'),
        ...noAllow }).failures.length >= 2],
    ['required-floor variant cap fails',
      scanSources({ css: css('.backup-ack{min-height:48px}.backup-ack.x{max-height:20px}div.backup-ack{height:20px}'),
        allowlist: [], jsAllowlist: [], referenceAllowlist: [],
        codeExecAllowlist: [], computedReferenceAllowlist: [],
        requiredFloors: [{ file: 'outputs/ThingsBook/style.css', selector: '.backup-ack', why: 'label row' }] }).failures.length >= 2],
    ['comma-parent nesting expands',
      failsCss('.a,.b{button{height:20px}}') &&
      scanSources({ css: css('.a,.b{span{height:20px}}'), ...noAllow }).failures.length === 0],
    ['comment-split inline/cssText declaration fails',
      failsHtml('<button style="min-height/*x*/:20px">x</button>') &&
      failsJs("b.style.cssText='height/*x*/:20px'")],
    ['escaped @import/@keyframes fail',
      failsCss('@\\69mport "small.css";') &&
      failsCss('button{animation:k 1s forwards}@\\6b eyframes k{to{height:20px}}')],
    ['::part and class-attribute selectors fail',
      failsCss('x-foo::part(btn){height:20px}') && failsCss('[class~=btn]{height:20px}')],
    ['persistent keyframe shrink fails, transient passes',
      failsCss('button{animation:k 1s forwards;min-height:48px}@keyframes k{to{transform:scale(.4)}}') &&
      failsCss('button{animation:k 1s infinite}@keyframes k{to{zoom:.4}}') &&
      passesCss('@keyframes k{from{transform:scale(.4)}}')],
    ['JS eval/Function computed body fails',
      failsJs("eval(atob('eA=='))") && failsJs("new Function(atob('eA=='))()") &&
      failsJs('eval(String.fromCharCode(98,46))') &&
      failsJs("eval('b.style.'+'minHeight=\\'20px\\'')")],
    ['JS setTimeout string code fails',
      failsJs('setTimeout("b.style.height=\'20px\'",0)')],
    ['JS computed import/worker/service-worker fails',
      failsJs('import(name);') && failsJs('import(`./sub/${x}.js`);') &&
      failsJs("new Worker('evil.js')") && failsJs("new SharedWorker('evil.js')") &&
      failsJs("navigator.serviceWorker.register('sw.js')") &&
      failsJs("importScripts('evil.js')") && failsJs("fetch('small.css')")],
    ['JS computed style property name fails',
      failsJs("b.style[name]='20px'") && failsJs("b.style.setProperty(name,'20px')") &&
      scanSources({ js: js("b.style[name]='red'"), ...noAllow }).failures.length === 0],
    ['JS prototype/Reflect/descriptor/computed-key fails',
      failsJs("CSSStyleDeclaration.prototype.setProperty.call(b.style,'min-height','20px')") &&
      failsJs("Reflect.apply(CSSStyleDeclaration.prototype.setProperty,b.style,['min-height','20px'])") &&
      failsJs("Object.defineProperties(b.style,{minHeight:{value:'20px'}})") &&
      failsJs("Object.assign(b.style,{['min'+'Height']:'20px'})")],
    ['JS style attribute node fails',
      failsJs("const a=document.createAttribute('style');a.value='height:20px';b.setAttributeNode(a)") &&
      failsJs("b.getAttributeNode('style').value='height:20px'")],
    ['JS encoded literal values fail',
      failsJs("b.style.minHeight=atob('MjBweA==')") &&
      failsJs("b.style.minHeight=['20','px'].join('')") &&
      failsJs('b.style.minHeight=String.fromCharCode(50,48,112,120)') &&
      failsJs("b.style.minHeight=decodeURIComponent('%32%30px')")],
    ['JS injection APIs fail',
      failsJs(`new DOMParser().parseFromString('<button style="height:20px">x</button>','text/html')`) &&
      failsJs(`r.createContextualFragment('<button style="height:20px">x</button>')`) &&
      failsJs(`b.setHTMLUnsafe('<button style="height:20px">x</button>')`) &&
      failsJs(`URL.createObjectURL(new Blob(['button{height:20px}'],{type:'text/css'}))`) &&
      failsJs('css`button{height:20px}`') &&
      failsJs('styled.button`height:20px`')],
    ['JS computed script element load fails',
      failsJs("const s=document.createElement('script');s.src=name;")],
    ['HTML embedded document references fail',
      failsHtml('<iframe src="small.html"></iframe>') &&
      failsHtml('<object data="small.html"></object>') &&
      failsHtml('<embed src="small.html">') &&
      failsHtml('<link rel="modulepreload" href="evil.js">') &&
      failsHtml('<script type="importmap">{"imports":{"x":"./evil.js"}}</script>')],
    ['HTML SVG shape inside a link fails',
      failsHtml('<svg><a href="#"><rect height="20" width="20"/></a></svg>')],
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
   * Extensions match case-insensitively. The first-party OCR
   * controller under vendor/ocr/ is scanned explicitly; the
   * third-party bundles beside it (tesseract, pdf.worker.mjs) are
   * reached only through exact reference-allowlist entries, and
   * any other reference to an unscanned file fails. */
  const discover = (dir, exts) => fs.readdirSync(path.join(root, dir)).sort()
    .filter((name) => exts.some((ext) => name.toLowerCase().endsWith(ext)) &&
      name.toLowerCase() !== 'pdf.worker.mjs')
    .map((name) => `${dir}/${name}`);
  const top = 'outputs/ThingsBook';
  const vendor = 'outputs/ThingsBook/vendor';
  return {
    css: [...discover(top, ['.css']), ...discover(vendor, ['.css'])].map(read),
    html: discover(top, ['.html', '.htm']).map(read),
    js: [...discover(top, ['.js', '.mjs', '.cjs']),
      ...discover(vendor, ['.js', '.mjs', '.cjs']),
      'outputs/ThingsBook/vendor/ocr/controller.js'].map(read),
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
