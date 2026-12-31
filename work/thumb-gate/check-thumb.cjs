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
 * ~= role, type and class selectors, ::part, label/legend/
 * option/area subjects, audio/video[controls] native media controls
 * (switched on by toggleAttribute/setAttribute in any case or
 * namespace spelling), an <area> whose coords present a small
 * hit area (rect/circle/poly, markup or JS-assigned),
 * a generic class/id shipped markup or JS-built markup
 * (innerHTML/createElement in any tag case/quote/receiver
 * spelling -- window.document, document?.createElement,
 * document['createElement'], a document alias
 * (const d = document; d.createElement(...)), a window alias,
 * el.ownerDocument, nested destructuring, an object-property
 * or array-slot document, an IIFE returning/receiving the
 * document, Reflect.get(window,'document'), or a createElement
 * function alias (bound, destructured, Reflect.get) -- or a
 * control found by querySelector/querySelectorAll/
 * getElementsByTagName/closest -- + className/classList) puts on a
 * control (template-interpolation/concat tag and class
 * spellings, setAttributeNS class, Object.assign/Reflect.set/
 * defineProperty className, document.links, and a markup
 * button found by getElementById/getElementsByClassName
 * included), an element JS makes tappable (role, onclick and
 * the pointer/touch handler family, addEventListener('click'),
 * tabIndex >= 0, contentEditable, draggable -- dot, bracket,
 * setAttribute, Object.assign/Reflect.set/defineProperty and
 * found-by-selector spellings) carrying that class/id, a data-*
 * attribute markup or JS (dataset in camelCase, a dataset
 * alias/destructured dataset/Object.assign/Reflect.set on
 * either, setAttribute/setAttributeNS/toggleAttribute) puts
 * on a control gating an attribute selector that names it
 * ([*|data-...]/[|data-...] namespace spellings included;
 * presence and =, ~=, |=, ^=, $=, *= value conditions matched
 * with their real semantics; a computed value matches any; a
 * named-namespace selector does not match a no-namespace
 * attribute), a class/id attribute selector naming that
 * class/id with any operator or namespace spelling
 * ([class~="evil"], [*|id="evil"], [class^="ev"]; a named
 * namespace, a value mismatch and a plain div still pass),
 * classList.value and a classList alias/
 * destructured classList (value, add/toggle/replace, a bound
 * or destructured add method, Object.assign/Reflect.set on
 * the alias) putting the class on like className, a dataset/
 * classList alias held in a container (object/array slot,
 * Map/WeakMap value in dot or bracket/concat set spelling,
 * mutated container), arriving as an IIFE parameter, through
 * iteration (for-of/for-await, forEach/map/filter/find and
 * the callback family, Array.from, Map/Set values and
 * Symbol.iterator reads), through a Proxy/Object.create
 * wrapper (fail-closed), or as a CustomEvent detail /
 * MessageChannel/postMessage data payload (event names match
 * when both are literal), or spelled with a bracket-concat member
 * (b['data'+'set'].evil, b['class'+'List'].add, c['val'+'ue']),
 * and a
 * unicode escape spelling any letter of a DOM/style identifier
 * (b.styl\u0065, create\u0045lement, class\u004cist),
 * cursor:pointer split into another rule, assigned
 * from JS, or declared on a markup ancestor the capped box
 * sits inside (cursor is inherited), a cap on a variant of
 * a required-floor selector, CSS escapes (including escaped
 * at-rule names), comments (including inside an inline-style or
 * cssText property name), @media/@supports/@layer/@container
 * nested inside a rule, & and selector-list nesting, @keyframes
 * sizes and persistent keyframe shrink (fill/infinite split
 * across rules or behind var() still counts persistent),
 * zoom/scale/transform/clip/rotateX shrink on the control, an
 * ancestor wrapper (a :has() ancestor naming a control
 * included: div:has(>button){zoom:.4}), or a universal/body/
 * root box, a bare :not(span)/:is(:not(span)) cap (it can match
 * a button), an ancestor overflow:hidden cap (split across rules
 * in overlapping spellings: div:has(>button) overflow with a
 * div:has(button) cap, :has() argument subsets either way,
 * whitespace/case variants included),
 * all:unset/inherit and
 * min-size keyword floor resets (CSS, cssText
 * 'min-height:inherit'/'min-content', JS setProperty/
 * minHeight='unset'/'initial'/'inherit'), floor removal (removeProperty/
 * cssText='' or null/undefined/void clearing in every spelling
 * (void(0), void 1, (null)), cssText=false or any non-string
 * value (true/{}/[]/NaN/Symbol(), bound names included)/
 * removeAttribute('style')/stylesheet disabled/deleteRule), and
 * JS backtick/bracket style access (el['style']['setProperty'],
 * concat, optional chaining, attributes.style.value,
 * Reflect.get(el,'style')/Reflect?.get direct or bound,
 * a style object through a nested array/object container, a
 * Map/Set/Array.from/at/pop/shift container, a bound container
 * alias or mutation, destructuring, an IIFE return/parameter,
 * or a ternary/logical/comma branch, and a style element's
 * innerHTML/append/replaceChildren stylesheet text),
 * every style/DOM method (setProperty/removeProperty/
 * removeAttribute/setAttribute) in optional/bracket/concat/
 * backtick spellings, through bind/call/apply chains, bound
 * and unbound aliases, Reflect.apply, Function.prototype
 * apply/call chains of any length (apply.call, call.apply,
 * apply.apply) and parenthesised method .call/.apply,
 * computed-name setProperty
 * (spread and bound-alias forms included)/cssText/
 * object (computed key anywhere, getter, shorthand, spread)/
 * concat/template/ternary/let-var-bound/alias/animate/
 * attributeStyleMap/innerHTML, sheet.insertRule/replace/
 * replaceSync stylesheet text and the legacy
 * sheet.addRule(selector, declarations) in dot/bracket/
 * call/apply/bind-chain, Reflect.apply, Function.prototype
 * chain and bound/unbound/destructured/Reflect.get alias
 * spellings/DOMParser/fragment/
 * setHTML/Blob (concat/items/bound payloads)/tagged-template/
 * prototype-call/descriptor/attribute-node forms, plus
 * literal-provable values (arithmetic (10+10)+'px',
 * (20).toString()+'px', (20).toString?.()+'px',
 * (20)['toString']()+'px' and 20..toString()+'px',
 * (20).toLocaleString()+'px', (20).toFixed()+'px' and the
 * toPrecision/toExponential twins, [2,0].join('')+'px' and a
 * bound array join, String?.(20)/window.String(20)/a bound
 * String alias, Number/parseInt in the same spellings, at(0),
 * String.raw, atob/fromCharCode/decodeURIComponent, 20n and
 * BigInt(20), (20).valueOf(), [20].toString(), hex/binary/
 * octal/separator numerals, Math.floor/min/round (alias and
 * destructured included), 'x20'.substring(1)/slice forms,
 * unary +'20'/~~20.9 chains, a regex-literal exec/match
 * read (/20px/.exec('20px')[0], RegExp and string-match
 * twins), new String(20), [[2,0]].flat().join('') and
 * bound-array flat joins, Number.parseInt/parseFloat,
 * '20'.concat('px'), ({v:'20px'}).v, bitwise (20|0)/(20&31),
 * Array.of(2,0).join(''), unescape, JSON.parse,
 * Object.values/entries, structuredClone, spread object/array
 * and Reflect.get of a literal), are all
 * classified the same as a plain
 * px declaration. A reference to unscanned code, styles or
 * embedded pages (@import, stylesheet link, script src, static
 * import/export-from, require, dynamic import, Worker/
 * serviceWorker (bracket forms included)/importScripts/fetch/
 * XMLHttpRequest/setAttribute src-href computed loaders,
 * script/link/iframe element loads, iframe/object/embed src,
 * modulepreload, importmap, .src/.href/workerSrc, <base href>,
 * a location/window.open/href navigation to a data:text/html
 * payload (decoded and scanned as a page), external URL)
 * fails closed, as does computed code
 * (eval/Function bracket/alias/indirect forms, setTimeout with
 * a computed code argument) and a computed module/worker
 * specifier; data: payloads are decoded and scanned. Viewport
 * initial-scale below 1 (markup, or a JS-created/found
 * viewport meta in property/bracket/setAttribute/Object.assign
 * spelling) and @viewport zoom shrink fail, as do native
 * pseudo-element hit areas (range/file-selector/calendar/
 * spin/search-cancel/scrollbar/resizer thumbs and buttons,
 * bare or element-qualified; the range track is not a thumb),
 * iframe/object/embed/frame CSS caps, and
 * SVG shapes (rect/image/use, circle/ellipse diameters, the
 * bounding box a path/polygon/polyline/line presents) inside
 * a link/button, a role/onclick/tabindex/contenteditable
 * ancestor, or a cursor:pointer ancestor/<svg>/<g>/shape,
 * read at presented size under transform
 * scale/matrix/<g> ancestors, a stylesheet transform/scale/
 * zoom rule or CSS geometry property matching the shape, its
 * <svg>/<g> or an ancestor (.icon{transform:scale(.4)},
 * .evil{width:20px} on a 48-unit rect, .evil{r:10px}), and
 * viewBox-to-viewport scaling (a viewBox with no provable
 * viewport fails closed); geometry attribute units convert
 * exactly (36pt/1.27cm present 48px) and font-relative units
 * (1em/3em) fail closed, and
 * iframe height/width attributes inside the hit area. Relative/var/function sizes that cannot be proven
 * >= 48px fail unless allowlisted by exact value or floored by
 * a proven min-size in the same block. Third-party worker/wasm
 * ancestor perspective (property, perspective() transform,
 * :has()/universal/inline/JS-set) with a negative or
 * unprovable translateZ/translate3d/matrix3d/translate z on
 * the tappable box, a foreignObject clipping a control
 * descendant below 48px (overflow:visible passes),
 * speculationrules prerender/prefetch references in markup
 * or JS-built scripts and prerender/prefetch links (listed
 * URLs must be scanned; document-source rules and unparsable
 * rules fail closed), alias delivery through
 * Promise.withResolvers, thenables, WeakRef.deref(), object
 * and defineProperty getters, class fields/static fields/
 * getters/constructor slots, default parameters, arguments,
 * rest and rest-destructured parameters, Object.freeze/seal
 * containers, Object.create descriptor value/get slots, Set
 * symmetricDifference/union/intersection/difference,
 * toReversed/toSorted/toSpliced/with, Object/Map groupBy,
 * and cloneNode/importNode/adoptNode, KeyframeEffect/
 * Animation/setKeyframes keyframes including
 * property-indexed arrays, literal-provable
 * JSON.stringify/Object.fromEntries/reduce/string-replace/
 * DataView/typed-array/regex-source/named-group/
 * Intl.Segmenter size values, and adoptedStyleSheets
 * clearing (assign [], length, pop/shift/splice, delete,
 * document or shadow root, bound alias; adding sheets
 * passes). Third-party worker/wasm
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
  { file: 'outputs/ThingsBook/vendor/fb2.js', target: 'outputs/ThingsBook/styles/fb2.css', reason: 'stylesheet name written into the generated EPUB document being exported, not a stylesheet the app page loads' },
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
  { file: 'outputs/ThingsBook/vendor/epub-writer.js', snippet: 'removeAttribute(name)', reason: 'exported-book document sanitiser removing event/drop-listed attributes from book content being written to an EPUB, not app controls or their floors' },
  { file: 'outputs/ThingsBook/vendor/account-sync.js', snippet: 'node.setAttribute(name,value)', reason: 'element-builder helper applying attribute objects whose names are literal at call sites in the same file, not a computed loader' },
  { file: 'outputs/ThingsBook/vendor/epub-writer.js', snippet: 'el.setAttribute(name,cleanCss(el.getAttribute(name)))', reason: 'exported-book document sanitiser cleaning book-content style attributes, not app controls' },
  { file: 'outputs/ThingsBook/vendor/epub-writer.js', snippet: 'el.setAttribute(name,url)', reason: 'exported-book document sanitiser writing safeUrl-checked book-content links, not app controls' },
  { file: 'outputs/ThingsBook/vendor/epub-writer.js', snippet: "link.setAttribute('href',href)", reason: 'stylesheet link written into the generated EPUB document with generated stylesheet names, not a stylesheet the app page loads' },
  { file: 'outputs/ThingsBook/vendor/kindle.js', snippet: "link.setAttribute('href',href)", reason: 'stylesheet link written into the generated EPUB document with generated stylesheet names, not a stylesheet the app page loads' },
  { file: 'outputs/ThingsBook/vendor/odt.js', snippet: "el.setAttribute('src',pictures.get(href))", reason: 'book-content image element pointing at an extracted ODT picture, not a code/style loader' },
  { file: 'outputs/ThingsBook/vendor/reader-libs.js', snippet: 'e.setAttribute(l,c.join(" "))', reason: 'third-party pdf.js annotation-layer attribute helper inside the vendored bundle, not a first-party loader' },
  { file: 'outputs/ThingsBook/vendor/reader-libs.js', snippet: 'e.setAttribute(l,c)', reason: 'third-party pdf.js annotation-layer attribute helper inside the vendored bundle, not a first-party loader' },
  { file: 'outputs/ThingsBook/vendor/reader-libs.js', snippet: 'i.setAttribute(o,l)', reason: 'third-party pdf.js annotation-layer attribute helper inside the vendored bundle, not a first-party loader' },
  { file: 'outputs/ThingsBook/vendor/reader-libs.js', snippet: 'e.setAttribute(s,i)', reason: 'third-party pdf.js annotation-layer attribute helper inside the vendored bundle, not a first-party loader' },
  { file: 'outputs/ThingsBook/vendor/research.js', snippet: 'line.setAttribute(k,v)', reason: 'knowledge-graph SVG line element applying geometry attributes from a literal object, not a loader' },
  { file: 'outputs/ThingsBook/vendor/webdoc.js', snippet: 'el.setAttribute(name,url)', reason: 'imported-document sanitiser writing safeUrl-checked book-content links from an attribute allowlist, not app controls' },
  { file: 'outputs/ThingsBook/vendor/webdoc.js', snippet: 'el.setAttribute(name,value)', reason: 'imported-document sanitiser copying allowlisted book-content attributes, not app controls' },
  { file: 'outputs/ThingsBook/vendor/account-sync.js', snippet: 'fetch(...args)', reason: 'account-sync server API wrapper forwarding caller arguments to the user-configured sync server data endpoint, not code/styles' },
  { file: 'outputs/ThingsBook/vendor/android-neural.js', snippet: 'fetch(url)', reason: 'neural voice/model asset bytes download from the in-app download URL, not code/styles' },
  { file: 'outputs/ThingsBook/vendor/foliate-fb2.js', snippet: 'fetch(src)', reason: 'book cover image blob fetch inside the FB2 parser, not code/styles' },
  { file: 'outputs/ThingsBook/vendor/pdf-main-thread.js', snippet: 'fetch(t)', reason: 'third-party pdf.js bundle document/data loading, not first-party code/styles' },
  { file: 'outputs/ThingsBook/vendor/pdf-main-thread.js', snippet: 'fetch(te)', reason: 'third-party pdf.js bundle document/data loading, not first-party code/styles' },
  { file: 'outputs/ThingsBook/vendor/pdf-main-thread.js', snippet: 'XMLHttpRequest.open(t)', reason: 'third-party pdf.js bundle synchronous data loading, not first-party code/styles' },
  { file: 'outputs/ThingsBook/vendor/reader-libs.js', snippet: 'fetch(h)', reason: 'third-party pdf.js bundle document/data loading, not first-party code/styles' },
  { file: 'outputs/ThingsBook/vendor/reader-libs.js', snippet: 'fetch(i)', reason: 'third-party pdf.js bundle document/data loading, not first-party code/styles' },
  { file: 'outputs/ThingsBook/vendor/reader-libs.js', snippet: 'fetch(a)', reason: 'third-party pdf.js bundle document/data loading, not first-party code/styles' },
  { file: 'outputs/ThingsBook/vendor/reader-libs.js', snippet: 'XMLHttpRequest.open(h)', reason: 'third-party pdf.js bundle document/data loading, not first-party code/styles' },
  { file: 'outputs/ThingsBook/vendor/reader-libs.js', snippet: 'XMLHttpRequest.open(this.url)', reason: 'third-party pdf.js bundle document/data loading, not first-party code/styles' },
  { file: 'outputs/ThingsBook/app.js', snippet: 'setTimeout(resolve,', reason: 'Promise executor resolve callback passed as the timer function, not a code string' },
  { file: 'outputs/ThingsBook/vendor/inapp-fetch.js', snippet: 'setTimeout(resolve,', reason: 'Promise executor resolve callback passed as the timer function, not a code string' },
  { file: 'outputs/ThingsBook/vendor/native-search.js', snippet: 'setTimeout(resolve,', reason: 'Promise executor resolve callback passed as the timer function, not a code string' },
  { file: 'outputs/ThingsBook/vendor/sanctuary.js', snippet: 'setTimeout(resolve,', reason: 'Promise executor resolve callback passed as the timer function, not a code string' },
  { file: 'outputs/ThingsBook/vendor/shared-files.js', snippet: 'setTimeout(resolve,', reason: 'Promise executor resolve callback passed as the timer function, not a code string' },
  { file: 'outputs/ThingsBook/vendor/portable-search.js', snippet: 'setTimeout(r,', reason: 'Promise executor resolve callback (renamed) passed as the timer function, not a code string' },
  { file: 'outputs/ThingsBook/vendor/providers.js', snippet: 'setTimeout(r,', reason: 'Promise executor resolve callback (renamed) passed as the timer function, not a code string' },
  { file: 'outputs/ThingsBook/vendor/mammoth.browser.min.js', snippet: 'setTimeout(fun,', reason: 'third-party mammoth bundle callback parameter passed as the timer function, not a code string' },
  { file: 'outputs/ThingsBook/vendor/reader-libs.js', snippet: 'setTimeout(r.callback,', reason: 'third-party pdf.js bundle stored callback passed as the timer function, not a code string' },
  { file: 'outputs/ThingsBook/vendor/reader-libs.js', snippet: 'setTimeout(u.bind(null,T,S),', reason: 'third-party pdf.js bundle bound function passed as the timer function, not a code string' },
  { file: 'outputs/ThingsBook/vendor/reader-libs.js', snippet: 'removeAttribute(s)', reason: 'third-party pdf.js annotation-layer attribute helper inside the vendored bundle; it sets/removes annotation attributes, not first-party control floors' },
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
const TAPPABLE_RE = /(^|[\s>+~,(|])(?:[\w*]+\|)?(button|input|select|textarea|summary|details|label|legend|option|area|a|iframe|object|embed|frame)(?=[\s.:#\[\),]|$)|::(?:-webkit-|-moz-|-ms-)?[a-z-]*(?:thumb|file-selector-button|file-upload-button|calendar-picker-indicator|spin-button|search-cancel-button|clear-button|scrollbar(?:-thumb|-button)?|resizer|media-controls[a-z-]*)\b|\[\s*(?:\*\s*\|\s*|\|\s*)?(?:role\s*[~|^$*]?=\s*["']?(?:button|tab|switch|link|checkbox|radio|menuitem|option|slider|spinbutton|searchbox|textbox|combobox|listbox|treeitem)["']?|type\s*[~|^$*]?=\s*["']?(?:button|submit|reset|image|checkbox|radio|range|file|text|search|email|password|number|date|time|color|tel|url|month|week|datetime-local)["']?|tabindex|onclick|contenteditable|controls|href|for|draggable)(?=[\s\]=~|^$*])|\.(close|nav-item|catalog-chip|catalog-borrow|free-shelf-check|free-shelf-import|primary|secondary|danger|book|view-toggle|reader-dock-toggle|clickable|cta)\b|#(pause-import|timeline-scrub|narrator-stop|narrator-play)\b|\.(btn|button|chip|toggle|tab)[-_a-z0-9]*|::part\(|\[\s*(?:\*\s*\|\s*|\|\s*)?class\s*[~|^$*]?=\s*["']?(?:btn|button|chip|toggle|tab|primary|secondary|close)(?=[\s"'\]])/i;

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

/* A bare/universal subject restricted only by relational or
 * state pseudos can still BE a control: :not(span) and
 * :is(:not(span)) match a button, so a height cap on them caps
 * the button. A specific non-control element (div:not(span),
 * span:not(.x)) or a generic class/id/attribute restriction
 * (.x:has(>button), the markup/cursor routes decide those)
 * cannot, and a :not() list excluding every control tag
 * (:not(button,input,...)) cannot either. */
const CONTROL_TAGS_CSS = new Set(['button', 'input', 'select', 'textarea',
  'summary', 'details', 'label', 'legend', 'option', 'area', 'a',
  'iframe', 'object', 'embed', 'frame']);
function topLevelPseudos(s) {
  const out = []; let rest = ''; let i = 0;
  while (i < s.length) {
    const m = s.slice(i).match(/^:([a-zA-Z][\w-]*)\(/);
    if (!m) { rest += s[i]; i++; continue; }
    let depth = 1; let j = i + m[0].length; let quote = null;
    while (j < s.length && depth > 0) {
      const ch = s[j];
      if (quote) { if (ch === quote) quote = null; }
      else if (ch === '"' || ch === "'") quote = ch;
      else if (ch === '(') depth++;
      else if (ch === ')') depth--;
      j++;
    }
    out.push({ name: m[1].toLowerCase(), inner: s.slice(i + m[0].length, j - 1) });
    i = j;
  }
  return { pseudos: out, rest };
}
function excludedControlTags(inner, into) {
  for (const arg of splitTopLevel(inner, ',')) {
    const a = arg.trim();
    if (a === '*') { CONTROL_TAGS_CSS.forEach((t) => into.add(t)); continue; }
    if (/^[a-zA-Z][\w-]*$/.test(a)) { into.add(a.toLowerCase()); continue; }
    const m = a.match(/^:(?:is|where|matches)\(([\s\S]*)\)$/i);
    if (m) excludedControlTags(m[1], into);
  }
  return into;
}
function canMatchControlSubject(subject) {
  const s = String(subject || '').trim();
  if (!s || s.includes('::')) return false;
  if (splitTopLevel(s, ',').length > 1) {
    return splitTopLevel(s, ',').some((part) => canMatchControlSubject(part));
  }
  const subj = subjectOf(s);
  if (subj !== s) return canMatchControlSubject(subj);
  if (TAPPABLE_RE.test(stripRelationalPseudos(s))) return true;
  const el = s.match(/^(?:[\w*]+\|)?(\*|[a-zA-Z][\w-]*)?/);
  const element = el && el[1] ? el[1].toLowerCase() : null;
  if (element && element !== '*') return CONTROL_TAGS_CSS.has(element);
  const rest = s.slice(el ? el[0].length : 0);
  const { pseudos, rest: outside } = topLevelPseudos(rest);
  /* A class/id/attribute restriction is decided by the markup
   * and cursor routes, not by possibility alone. */
  if (/[.#\[]/.test(outside)) return false;
  if (/:(root|host)\b/i.test(outside)) return false;
  if (!pseudos.length) return element === '*' || /:[a-zA-Z]/.test(outside);
  const excluded = new Set();
  for (const pseudo of pseudos) {
    if (pseudo.name === 'not') excludedControlTags(pseudo.inner, excluded);
    else if (['is', 'where', 'matches'].includes(pseudo.name)) {
      if (!splitTopLevel(pseudo.inner, ',')
        .some((arg) => canMatchControlSubject(arg))) return false;
    }
    /* :has()/nth/state pseudos restrict relatives or state,
     * not the element kind: the box can still be a control. */
  }
  return ![...CONTROL_TAGS_CSS].every((t) => excluded.has(t));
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

/* A data-*, class or id attribute shipped markup or JS puts on
 * a control makes an attribute selector naming it a control
 * selector: [data-evil]{height:20px} caps the button carrying
 * data-evil exactly like .evil caps its class, and
 * [class~="evil"] / [id^="ev"] cap the button carrying that
 * class/id exactly like .evil / #evil do. The namespace
 * spellings [*|data-evil] (any namespace) and [|data-evil]
 * (no namespace) name the same attribute; a named namespace
 * [x|data-evil] does not match it. Entries
 * are "name=value" for a known value and bare "name" when the
 * value is computed at runtime (it can be any value the selector
 * names, so it matches every value condition -- fail closed).
 * Presence, =, ~=, |=, ^=, $= and *= conditions are matched with
 * their real semantics, so [data-mode="off"] does not gate a
 * control JS only ever puts data-mode="on" on. */
function controlAttributeMatches(subject, controlAttributes) {
  if (!controlAttributes || !controlAttributes.size) return false;
  if (!String(subject).includes('[')) return false;
  const stripped = stripRelationalPseudos(subject);
  for (const m of stripped.matchAll(/\[\s*(?:\*\s*\|\s*|\|\s*)?([a-zA-Z][\w-]*)\s*(?:([~|^$*]?=)\s*(?:"([^"]*)"|'([^']*)'|([^\s\]]+))\s*([isIS])?\s*)?\]/g)) {
    const name = decodeCssEscapes(m[1]).toLowerCase();
    const op = m[2] || null;
    const wanted = op ? decodeCssEscapes(m[3] ?? m[4] ?? m[5] ?? '') : null;
    const insensitive = m[6] && m[6].toLowerCase() === 'i';
    for (const entry of controlAttributes) {
      const eq = entry.indexOf('=');
      const entryName = eq === -1 ? entry : entry.slice(0, eq);
      if (entryName !== name) continue;
      if (!op || eq === -1) return true;
      let value = entry.slice(eq + 1);
      let want = wanted;
      if (insensitive) { value = value.toLowerCase(); want = want.toLowerCase(); }
      if (op === '=' && value === want) return true;
      if (op === '~=' && want && value.split(/\s+/).includes(want)) return true;
      if (op === '|=' && (value === want || value.startsWith(`${want}-`))) return true;
      if (op === '^=' && want && value.startsWith(want)) return true;
      if (op === '$=' && want && value.endsWith(want)) return true;
      if (op === '*=' && want && value.includes(want)) return true;
    }
  }
  return false;
}

/* Does a subject compound name this token (.class / #id / tag),
 * either as the token itself or through an attribute selector
 * on class/id ([class~="evil"] names the .evil box, [id="evil"]
 * the #evil box, namespace spellings included)? */
function subjectNamesToken(subject, token) {
  if (compoundContains(subject, token)) return true;
  if (token[0] === '.') {
    return controlAttributeMatches(subject,
      new Set([`class=${token.slice(1)}`]));
  }
  if (token[0] === '#') {
    return controlAttributeMatches(subject,
      new Set([`id=${token.slice(1)}`]));
  }
  return false;
}

/* Split a selector into compounds with the combinator that
 * precedes each (descendant space, child >, sibling +/~). */
function selectorCompounds(selector) {
  const parts = []; let depth = 0; let quote = null; let cur = '';
  let combinator = ' ';
  const push = () => {
    if (cur.trim()) parts.push({ compound: cur.trim(), combinator });
    cur = '';
  };
  for (let i = 0; i < selector.length; i++) {
    const ch = selector[i];
    if (quote) { cur += ch; if (ch === quote) quote = null; continue; }
    if (ch === '"' || ch === "'") { quote = ch; cur += ch; continue; }
    if (ch === '(' || ch === '[') depth++;
    if (ch === ')' || ch === ']') depth--;
    if (depth === 0 && (ch === '>' || ch === '+' || ch === '~')) {
      push(); combinator = ch; continue;
    }
    if (depth === 0 && /\s/.test(ch)) {
      if (cur.trim()) { push(); combinator = ' '; }
      continue;
    }
    cur += ch;
  }
  push();
  return parts;
}

/* One compound against one element ({tag, classes, id, attrs}):
 * tag (namespace prefix ignored, a named namespace still names
 * that element kind in an SVG tree), .class, #id and attribute
 * conditions with their real operator semantics. State pseudos
 * (:hover/:focus) can apply, so they do not unmatch; :not() and
 * :is()/:where() are read; a pseudo-element styles a generated
 * box, not this element. */
function compoundMatchesElement(compound, element) {
  let s = String(compound || '').trim();
  if (!s || s.includes('::')) return false;
  /* :has() describes a relative, not this element; drop it
   * (balanced) but keep :not()/:is() for the checks below. */
  for (;;) {
    const at = s.search(/:has\(/i);
    if (at === -1) break;
    let depth = 0; let quote = null; let end = s.length;
    for (let i = s.indexOf('(', at); i < s.length; i++) {
      const ch = s[i];
      if (quote) { if (ch === quote) quote = null; continue; }
      if (ch === '"' || ch === "'") quote = ch;
      else if (ch === '(') depth++;
      else if (ch === ')') { depth--; if (depth === 0) { end = i + 1; break; } }
    }
    s = s.slice(0, at) + s.slice(end);
  }
  for (const pseudo of topLevelPseudos(s).pseudos) {
    if (pseudo.name === 'not') {
      if (splitTopLevel(pseudo.inner, ',')
        .some((arg) => compoundMatchesElement(arg.trim(), element))) {
        return false;
      }
    } else if (['is', 'where', 'matches'].includes(pseudo.name)) {
      if (!splitTopLevel(pseudo.inner, ',')
        .some((arg) => compoundMatchesElement(arg.trim(), element))) {
        return false;
      }
    }
  }
  const outside = topLevelPseudos(s).rest;
  const tagHit = outside.match(/^(?:[\w*]+\|)?(\*|[a-zA-Z][\w-]*)?/);
  const tag = tagHit && tagHit[1] ? tagHit[1].toLowerCase() : null;
  if (tag && tag !== '*' && tag !== element.tag) return false;
  const noAttrs = outside.replace(/\[[^\]]*\]/g, '');
  for (const m of noAttrs.matchAll(/([.#])([\w-]+)/g)) {
    if (m[1] === '.' && !element.classes.has(m[2])) return false;
    if (m[1] === '#' && element.id !== m[2]) return false;
  }
  for (const m of outside.matchAll(/\[\s*(?:(\*|[\w-]+)?\s*\|\s*)?([a-zA-Z][\w-]*)\s*(?:([~|^$*]?=)\s*(?:"([^"]*)"|'([^']*)'|([^\s\]]+))\s*([isIS])?\s*)?\]/g)) {
    const ns = m[1];
    const name = decodeCssEscapes(m[2]).toLowerCase();
    /* A named namespace does not name the no-namespace
     * class/id/data-* attribute markup carries. */
    if (ns && ns !== '*' && (name === 'class' || name === 'id' ||
        name.startsWith('data-'))) return false;
    if (!element.attrs.has(name)) return false;
    const op = m[3] || null;
    if (!op) continue;
    let value = element.attrs.get(name);
    let want = decodeCssEscapes(m[4] ?? m[5] ?? m[6] ?? '');
    if (m[7] && m[7].toLowerCase() === 'i') {
      value = value.toLowerCase(); want = want.toLowerCase();
    }
    if (op === '=' && value !== want) return false;
    if (op === '~=' && !(want && value.split(/\s+/).includes(want))) return false;
    if (op === '|=' && !(value === want || value.startsWith(`${want}-`))) return false;
    if (op === '^=' && !(want && value.startsWith(want))) return false;
    if (op === '$=' && !(want && value.endsWith(want))) return false;
    if (op === '*=' && !(want && value.includes(want))) return false;
  }
  return true;
}

/* A whole selector against an element chain (outermost first,
 * the element itself last): the subject compound matches the
 * element, ancestor compounds match ancestors in order (child
 * means the immediate parent; a sibling combinator names a box
 * beside an ancestor, read fail-closed as that ancestor). */
function selectorMatchesChain(selector, chain) {
  if (!chain.length) return false;
  const parts = selectorCompounds(normSelector(selector));
  if (!parts.length) return false;
  let at = chain.length - 1;
  if (!compoundMatchesElement(parts[parts.length - 1].compound, chain[at])) {
    return false;
  }
  for (let i = parts.length - 1; i > 0; i--) {
    const combinator = parts[i].combinator;
    const wanted = parts[i - 1].compound;
    if (combinator === '>') {
      at--;
      if (at < 0 || !compoundMatchesElement(wanted, chain[at])) return false;
    } else {
      let found = -1;
      for (let j = at - 1; j >= 0; j--) {
        if (compoundMatchesElement(wanted, chain[j])) { found = j; break; }
      }
      if (found === -1) return false;
      at = found;
    }
  }
  return true;
}

function isTappableSelector(selector, body, context = null) {
  if (selector === null) return true;
  if (selector.startsWith('@keyframes')) return true;
  const subject = subjectOf(selector);
  if (TAPPABLE_RE.test(stripRelationalPseudos(subject))) return true;
  if (canMatchControlSubject(subject)) return true;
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
    if (controlAttributeMatches(subject, context.controlAttributes)) return true;
    /* cursor:pointer on a markup ANCESTOR is inherited by the
     * box inside it: .wrap{cursor:pointer} with shipped markup
     * .wrap > .evil makes .evil{height:20px} a cap on a
     * clickable box even though no CSS selector spells the
     * ancestry. The descendant is named by class/id/tag or by a
     * class/id attribute selector; the ancestor by its compound,
     * a complex cursor selector matching its chain, or an inline
     * cursor:pointer style. */
    if (context.markupAncestors && context.markupAncestors.size) {
      const keys = new Set();
      for (const m of subject.matchAll(/([.#])([\w-]+)/g)) {
        keys.add(`${m[1]}${m[2]}`);
      }
      const tagHit = subject.match(/^(?:[\w*]+\|)?([a-zA-Z][\w-]*)/);
      if (tagHit) keys.add(tagHit[1].toLowerCase());
      for (const m of subject.matchAll(
          /\[\s*(?:\*\s*\|\s*|\|\s*)?(class|id)\s*(?:[~|^$*]?=\s*(?:"([^"]*)"|'([^']*)'|([^\s\]]+)))?/gi)) {
        const value = decodeCssEscapes(m[2] ?? m[3] ?? m[4] ?? '');
        for (const token of value.split(/\s+/).filter(Boolean)) {
          keys.add(`${m[1].toLowerCase() === 'class' ? '.' : '#'}${token}`);
        }
      }
      for (const key of keys) {
        const chains = context.markupAncestors.get(key);
        if (!chains) continue;
        for (const chain of chains) {
          if (chain.some((el) => el.inlineCursor)) return true;
          for (const cursorSel of context.cursorSelectors) {
            if (selectorMatchesChain(cursorSel, chain)) return true;
          }
        }
      }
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
    .replace(/\[\s*([^\]\s]+?)\s*([~|^$*]?=)\s*(?:"([^"]*)"|'([^']*)'|([^\s\]]+))\s*([isIS])?\s*\]/g,
      (_, name, op, dq, sq, bare, flag) => {
        const value = dq ?? sq ?? bare ?? '';
        /* A quoted value carrying whitespace ([class="evil other"])
         * or a case flag keeps its quotes, or the value would be
         * read as two tokens and the condition would never match. */
        return flag || /\s/.test(value)
          ? `[${name}${op}"${value}"${flag ? ` ${flag.toLowerCase()}` : ''}]`
          : `[${name}${op}${value}]`;
      });
}

/* Cross-rule pairing key: overflow:hidden in one rule and the cap
 * in another crop the control whenever the two selectors can match
 * the same box, so spellings that overlap pair together --
 * div:has(>button) with div:has(button) (a child is also a
 * descendant), whitespace inside the parens, element/pseudo case
 * (DIV:has(>BUTTON)), :has() argument order, and a child
 * combinator with its descendant spelling. Sibling combinators
 * (+/~) stay distinct: that box is outside the subject. */
function selectorPairKey(sel) {
  let s = normSelector(sel);
  s = s.replace(/::?([a-zA-Z][\w-]*)/g, (m, name) =>
    m.slice(0, m.length - name.length) + name.toLowerCase());
  s = s.replace(/(^|[\s>+~,(])([a-zA-Z][\w-]*)/g, (_, pre, tag) =>
    pre + tag.toLowerCase());
  let out = ''; let i = 0;
  while (i < s.length) {
    const m = s.slice(i).match(/^:has\(/);
    if (!m) { out += s[i]; i++; continue; }
    let depth = 1; let j = i + m[0].length; let quote = null;
    while (j < s.length && depth > 0) {
      const ch = s[j];
      if (quote) { if (ch === quote) quote = null; }
      else if (ch === '"' || ch === "'") quote = ch;
      else if (ch === '(') depth++;
      else if (ch === ')') depth--;
      j++;
    }
    const inner = s.slice(i + m[0].length, j - 1);
    const parts = splitTopLevel(inner, ',').map((part) =>
      selectorPairKey(part.trim().replace(/^>\s*/, ''))).sort();
    out += `:has(${parts.join(',')})`;
    i = j;
  }
  return out.replace(/>/g, ' ').replace(/\(\s+/g, '(')
    .replace(/\s+\)/g, ')').replace(/\s+/g, ' ').trim();
}

/* Overflow/cap pairing across :has() argument subsets: a box
 * matching div:has(>button,>span) also matches div:has(>button),
 * so overflow:hidden under either spelling crops the control
 * capped under the other. Pair when the bases are compatible
 * (same prefix, last-compound tokens subset either way) and the
 * :has() arguments overlap (equal, same control tag with extra
 * qualifiers, or a can-be-control argument like * / :not(span)
 * against a control argument). A sibling argument (+/~) names a
 * box outside the subject and never pairs with a child one. */
function parseHasSelector(sel) {
  const s = normSelector(sel);
  const args = []; let base = ''; let i = 0;
  while (i < s.length) {
    const m = s.slice(i).match(/^:has\(/i);
    if (!m) { base += s[i]; i++; continue; }
    let depth = 1; let j = i + m[0].length; let quote = null;
    while (j < s.length && depth > 0) {
      const ch = s[j];
      if (quote) { if (ch === quote) quote = null; }
      else if (ch === '"' || ch === "'") quote = ch;
      else if (ch === '(') depth++;
      else if (ch === ')') depth--;
      j++;
    }
    for (const part of splitTopLevel(s.slice(i + m[0].length, j - 1), ',')) {
      const arg = part.trim();
      const sibling = /^[+~]/.test(arg) ? arg[0] : '';
      args.push(sibling + selectorPairKey(arg.replace(/^[>+~]\s*/, '')));
    }
    i = j;
  }
  return { base: selectorPairKey(base), args: args.length ? args : null };
}
function compoundTokens(compound) {
  return compound.match(/\*|[a-zA-Z][\w-]*|[.#][\w-]+|\[[^\]]*\]|::?[a-zA-Z][\w-]*(?:\([^)]*\))?/g) || [];
}
function hasBaseCompatible(a, b) {
  const pa = a.split(' ').filter(Boolean); const pb = b.split(' ').filter(Boolean);
  if (!pa.length || !pb.length) return a === b;
  if (pa.slice(0, -1).join(' ') !== pb.slice(0, -1).join(' ')) return false;
  const ta = compoundTokens(pa[pa.length - 1].toLowerCase());
  const tb = compoundTokens(pb[pb.length - 1].toLowerCase());
  const subset = (x, y) => x.every((t) => t === '*' || y.includes(t));
  return subset(ta, tb) || subset(tb, ta);
}
function hasArgOverlap(a, b) {
  const sibA = /^[+~]/.test(a) ? a[0] : ''; const sibB = /^[+~]/.test(b) ? b[0] : '';
  if (sibA !== sibB) return false;
  const x = a.slice(sibA.length); const y = b.slice(sibB.length);
  if (x === y) return true;
  const sx = subjectOf(x); const sy = subjectOf(y);
  const tagOf = (subj) => {
    const m = subj.match(/^(?:[\w*]+\|)?([a-zA-Z][\w-]*)/);
    return m ? m[1].toLowerCase() : null;
  };
  const tx = tagOf(sx); const ty = tagOf(sy);
  if (tx && ty) return tx === ty;
  return canMatchControlSubject(sx) && canMatchControlSubject(sy);
}
function overflowPairsWith(overflowSel, capSel) {
  const o = parseHasSelector(overflowSel); const c = parseHasSelector(capSel);
  if (!hasBaseCompatible(o.base, c.base)) return false;
  if (!o.args || !c.args) return true;
  return o.args.some((a) => c.args.some((b) => hasArgOverlap(a, b)));
}

/* Compiled-regex cache: the value-expression patterns are
 * large and rebuilt for every file/case otherwise. matchAll
 * clones its regex, so sharing the compiled form is safe. */
const REGEX_CACHE = new Map();
function cachedRegExp(pattern, flags = '') {
  const key = `${flags}\u0000${pattern}`;
  const hit = REGEX_CACHE.get(key);
  if (hit) {
    /* LRU refresh: generic patterns stay, one-off
     * alias-specific patterns from a bundle age out
     * instead of retaining thousands of compiled
     * large patterns for the whole census. */
    REGEX_CACHE.delete(key);
    REGEX_CACHE.set(key, hit);
    return hit;
  }
  const compiled = new RegExp(pattern, flags);
  if (REGEX_CACHE.size >= 128) {
    REGEX_CACHE.delete(REGEX_CACHE.keys().next().value);
  }
  REGEX_CACHE.set(key, compiled);
  return compiled;
}

function splitTopLevel(s, sep) {
  const parts = [];
  let depth = 0; let quote = null; let cur = '';
  for (const ch of s) {
    if (quote) { cur += ch; if (ch === quote) quote = null; continue; }
    if (ch === '"' || ch === "'") { quote = ch; cur += ch; continue; }
    if (ch === '(' || ch === '[' || ch === '{') depth++;
    if (ch === ')' || ch === ']' || ch === '}') depth--;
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
  'color-profile', 'font-palette-values',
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
    return { type: 'pass', raw, important };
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

/* JS identifiers may spell any letter as a unicode escape:
 * b.styl\u0065.minHeight, document.create\u0045lement('button')
 * and b.class\u004cist.add('evil') are the same members as their
 * plain spellings, so identifier escapes are decoded before any
 * JS scan. Only escapes inside code, decoding to an identifier
 * character and touching an identifier or member dot, are
 * rewritten: string/template/comment/regex contents keep their
 * bytes (a '\u0065' string value is decoded by the literal
 * reader, exactly as the engine decodes it). */
function normalizeJsIdentifierEscapes(text) {
  const src = String(text);
  if (!src.includes('\\u')) return src;
  let out = '';
  let i = 0;
  /* Template literal nesting: each entry is the brace depth at
   * which a } returns to template text. */
  const templateDepths = [];
  let braceDepth = 0;
  let prevSignificant = '';
  const isIdChar = (ch) => /[A-Za-z0-9_$]/.test(ch || '');
  while (i < src.length) {
    const ch = src[i];
    const next = src[i + 1] || '';
    if (ch === '/' && next === '/') {
      const end = src.indexOf('\n', i);
      const stop = end === -1 ? src.length : end;
      out += src.slice(i, stop); i = stop; continue;
    }
    if (ch === '/' && next === '*') {
      const end = src.indexOf('*/', i + 2);
      const stop = end === -1 ? src.length : end + 2;
      out += src.slice(i, stop); i = stop; continue;
    }
    if (ch === "'" || ch === '"') {
      let j = i + 1;
      while (j < src.length && src[j] !== ch && src[j] !== '\n') {
        if (src[j] === '\\') j++;
        j++;
      }
      const stop = Math.min(j + 1, src.length);
      out += src.slice(i, stop); i = stop;
      prevSignificant = ch; continue;
    }
    if (ch === '`') {
      let j = i + 1;
      while (j < src.length) {
        if (src[j] === '\\') { j += 2; continue; }
        if (src[j] === '`') { j++; break; }
        if (src[j] === '$' && src[j + 1] === '{') break;
        j++;
      }
      out += src.slice(i, j); i = j;
      if (src[i - 1] !== '`' && src[i] === '$') {
        out += '${'; i += 2;
        templateDepths.push(braceDepth);
        braceDepth++;
        prevSignificant = '{';
      } else prevSignificant = '`';
      continue;
    }
    if (ch === '/' && !isIdChar(prevSignificant) &&
        ![')', ']', '}'].includes(prevSignificant)) {
      /* Regex literal (division follows a value): copy it whole,
       * character classes included, so a quote or \u inside the
       * pattern is never read as code. */
      let j = i + 1; let inClass = false; let closed = false;
      while (j < src.length && src[j] !== '\n') {
        if (src[j] === '\\') { j += 2; continue; }
        if (src[j] === '[') inClass = true;
        else if (src[j] === ']') inClass = false;
        else if (src[j] === '/' && !inClass) { closed = true; j++; break; }
        j++;
      }
      if (closed) {
        while (j < src.length && /[a-z]/i.test(src[j])) j++;
        out += src.slice(i, j); i = j;
        prevSignificant = '/'; continue;
      }
    }
    if (ch === '\\' && next === 'u') {
      const m = src.slice(i).match(/^\\u(?:\{([0-9a-fA-F]+)\}|([0-9a-fA-F]{4}))/);
      if (m) {
        const decoded = String.fromCodePoint(parseInt(m[1] || m[2], 16));
        const after = src[i + m[0].length] || '';
        const touchesId = isIdChar(prevSignificant) || prevSignificant === '.' ||
          isIdChar(after) || src.startsWith('\\u', i + m[0].length);
        if (isIdChar(decoded) && touchesId) {
          out += decoded; i += m[0].length;
          prevSignificant = decoded; continue;
        }
      }
    }
    if (ch === '{') braceDepth++;
    if (ch === '}') {
      braceDepth--;
      out += ch; i++;
      if (templateDepths.length &&
          braceDepth === templateDepths[templateDepths.length - 1]) {
        templateDepths.pop();
        /* Back in template text until its closing backtick or
         * the next interpolation. */
        let j = i;
        while (j < src.length) {
          if (src[j] === '\\') { j += 2; continue; }
          if (src[j] === '`') { j++; break; }
          if (src[j] === '$' && src[j + 1] === '{') break;
          j++;
        }
        out += src.slice(i, j); i = j;
        if (src[i] === '$' && src[i + 1] === '{') {
          out += '${'; i += 2;
          templateDepths.push(braceDepth);
          braceDepth++;
          prevSignificant = '{';
        } else prevSignificant = '`';
      } else prevSignificant = ch;
      continue;
    }
    out += ch; i++;
    if (!/\s/.test(ch)) prevSignificant = ch;
  }
  return out;
}

/* Points an SVG path presents: segment endpoints plus sampled
 * curve/arc points (64 steps, so the sampled box is the drawn
 * box to well under a pixel). Absolute and relative commands,
 * implicit repeats, H/V, smooth S/T reflection and elliptical
 * arcs (centre conversion per the SVG spec) are all read; a
 * path the parser cannot follow yields the points read so far,
 * never a silent pass on a small box already proven. */
function svgPathPoints(d) {
  const tokens = String(d).match(/[MmLlHhVvCcSsQqTtAaZz]|[+-]?(?:[0-9]+\.?[0-9]*|\.[0-9]+)(?:e[+-]?[0-9]+)?%?/g) || [];
  const points = [];
  const push = (x, y, pct = false) => points.push(Object.assign([x, y], { pct }));
  let i = 0; let cmd = null;
  let cx = 0; let cy = 0; let startX = 0; let startY = 0;
  let prevCubic = null; let prevQuad = null;
  const num = () => {
    if (i >= tokens.length || /[A-Za-z]/.test(tokens[i])) return null;
    const raw = tokens[i++];
    return { n: parseFloat(raw), pct: raw.endsWith('%') };
  };
  const cubicAt = (p0, p1, p2, p3, t) => {
    const u = 1 - t;
    return [u * u * u * p0[0] + 3 * u * u * t * p1[0] + 3 * u * t * t * p2[0] + t * t * t * p3[0],
      u * u * u * p0[1] + 3 * u * u * t * p1[1] + 3 * u * t * t * p2[1] + t * t * t * p3[1]];
  };
  const quadAt = (p0, p1, p2, t) => {
    const u = 1 - t;
    return [u * u * p0[0] + 2 * u * t * p1[0] + t * t * p2[0],
      u * u * p0[1] + 2 * u * t * p1[1] + t * t * p2[1]];
  };
  while (i < tokens.length) {
    if (/[A-Za-z]/.test(tokens[i])) cmd = tokens[i++];
    if (!cmd) break;
    const rel = cmd === cmd.toLowerCase();
    const op = cmd.toUpperCase();
    if (op === 'Z') {
      cx = startX; cy = startY; push(cx, cy);
      prevCubic = prevQuad = null; cmd = null; continue;
    }
    const arity = { M: 2, L: 2, T: 2, H: 1, V: 1, S: 4, Q: 4, C: 6, A: 7 }[op];
    if (!arity) break;
    const args = [];
    for (let k = 0; k < arity; k++) {
      const v = num();
      if (v === null) break;
      args.push(v);
    }
    if (args.length < arity) break;
    const pct = args.some((a) => a.pct);
    const X = (v) => (rel ? cx + v : v);
    const Y = (v) => (rel ? cy + v : v);
    if (op === 'M' || op === 'L') {
      cx = X(args[0].n); cy = Y(args[1].n);
      if (op === 'M') { startX = cx; startY = cy; cmd = rel ? 'l' : 'L'; }
      push(cx, cy, pct); prevCubic = prevQuad = null;
    } else if (op === 'H') {
      cx = X(args[0].n); push(cx, cy, pct); prevCubic = prevQuad = null;
    } else if (op === 'V') {
      cy = Y(args[0].n); push(cx, cy, pct); prevCubic = prevQuad = null;
    } else if (op === 'C' || op === 'S') {
      const p0 = [cx, cy];
      const p1 = op === 'C' ? [X(args[0].n), Y(args[1].n)]
        : prevCubic ? [2 * cx - prevCubic[0], 2 * cy - prevCubic[1]] : [cx, cy];
      const off = op === 'C' ? 2 : 0;
      const p2 = [X(args[off].n), Y(args[off + 1].n)];
      const p3 = [X(args[off + 2].n), Y(args[off + 3].n)];
      for (let k = 0; k <= 64; k++) {
        const [x, y] = cubicAt(p0, p1, p2, p3, k / 64);
        push(x, y, pct);
      }
      prevCubic = p2; prevQuad = null; cx = p3[0]; cy = p3[1];
    } else if (op === 'Q' || op === 'T') {
      const p0 = [cx, cy];
      const p1 = op === 'Q' ? [X(args[0].n), Y(args[1].n)]
        : prevQuad ? [2 * cx - prevQuad[0], 2 * cy - prevQuad[1]] : [cx, cy];
      const off = op === 'Q' ? 2 : 0;
      const p2 = [X(args[off].n), Y(args[off + 1].n)];
      for (let k = 0; k <= 64; k++) {
        const [x, y] = quadAt(p0, p1, p2, k / 64);
        push(x, y, pct);
      }
      prevQuad = p1; prevCubic = null; cx = p2[0]; cy = p2[1];
    } else if (op === 'A') {
      let rx = Math.abs(args[0].n); let ry = Math.abs(args[1].n);
      const rot = (args[2].n % 360) * Math.PI / 180;
      const large = args[3].n !== 0; const sweep = args[4].n !== 0;
      const x2 = X(args[5].n); const y2 = Y(args[6].n);
      if (rx === 0 || ry === 0 || (x2 === cx && y2 === cy)) {
        push(x2, y2, pct);
      } else {
        const cosR = Math.cos(rot); const sinR = Math.sin(rot);
        const dx = (cx - x2) / 2; const dy = (cy - y2) / 2;
        const x1p = cosR * dx + sinR * dy;
        const y1p = -sinR * dx + cosR * dy;
        const lambda = (x1p * x1p) / (rx * rx) + (y1p * y1p) / (ry * ry);
        if (lambda > 1) { rx *= Math.sqrt(lambda); ry *= Math.sqrt(lambda); }
        const numC = rx * rx * ry * ry - rx * rx * y1p * y1p - ry * ry * x1p * x1p;
        const denC = rx * rx * y1p * y1p + ry * ry * x1p * x1p;
        const co = (large !== sweep ? 1 : -1) * Math.sqrt(Math.max(0, numC / denC));
        const cxp = co * rx * y1p / ry;
        const cyp = -co * ry * x1p / rx;
        const ccx = cosR * cxp - sinR * cyp + (cx + x2) / 2;
        const ccy = sinR * cxp + cosR * cyp + (cy + y2) / 2;
        const angle = (ux, uy, vx, vy) => {
          const dot = ux * vx + uy * vy;
          const len = Math.hypot(ux, uy) * Math.hypot(vx, vy);
          let a = Math.acos(Math.min(1, Math.max(-1, dot / len)));
          if (ux * vy - uy * vx < 0) a = -a;
          return a;
        };
        const start = angle(1, 0, (x1p - cxp) / rx, (y1p - cyp) / ry);
        let sweepAngle = angle((x1p - cxp) / rx, (y1p - cyp) / ry,
          (-x1p - cxp) / rx, (-y1p - cyp) / ry);
        if (!sweep && sweepAngle > 0) sweepAngle -= 2 * Math.PI;
        if (sweep && sweepAngle < 0) sweepAngle += 2 * Math.PI;
        for (let k = 0; k <= 64; k++) {
          const t = start + sweepAngle * k / 64;
          const ex = rx * Math.cos(t); const ey = ry * Math.sin(t);
          push(ccx + cosR * ex - sinR * ey, ccy + sinR * ex + cosR * ey, pct);
        }
      }
      prevCubic = prevQuad = null; cx = x2; cy = y2;
    }
  }
  return points;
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
    /* data, class and id attributes markup/JS puts on a control
     * (see controlAttributeMatches): an attribute selector
     * naming one is a control selector. */
    controlAttributes: new Set(),
    /* Full class-attribute values seen in markup/JS, so a
     * derived class=<token> entry never claims [class="evil"]
     * matches a box whose class is really "evil other". */
    classFullValues: new Set(),
    /* Descendant token/tag -> ancestor element chains shipped
     * or JS-built markup puts it inside: a cursor:pointer
     * ancestor is inherited by the box inside it. */
    markupAncestors: new Map(),
    /* Stylesheet rules carrying a transform/scale/zoom or an
     * SVG geometry property, matched against the element chain
     * an SVG shape presents in (CSS beats presentation
     * attributes: .evil{width:20px} on a 48-unit rect, or
     * .icon{transform:scale(.4)} on its <svg>/<g>, presents
     * the small box the attributes deny). */
    svgCssRules: [],
    persistentKeyframes: new Set(),
    /* Compounds/tokens known to wrap a control (ancestor compound
     * in a CSS selector, ancestor element in shipped markup or in
     * JS-built markup): shrink/clip on the wrapper shrinks/clips
     * the control inside it. */
    ancestorSelectors: new Set(),
    ancestorTokens: new Set(),
    /* Selectors carrying overflow:hidden/clip, and selectors
     * carrying a small/unprovable cap, in any rule: together on
     * an ancestor (or universal) box they crop the control. */
    overflowHiddenSelectors: new Set(),
    overflowHiddenList: [],
    animationNames: new Set(),
    keyframeNames: new Set(),
    /* Selectors carrying a perspective (property or transform
     * function): a negative translateZ under one presents the
     * box at perspective/(perspective-translateZ) of declared. */
    perspectiveSelectors: new Set(),
    perspectiveGlobal: false,
    persistentSignal: false,
    varAnimation: false,
  };
  const isUniversalSubject = (selector) => {
    if (!selector || selector.startsWith('@keyframes')) return false;
    const subject = subjectOf(selector);
    return subject === '*' || /^(html|body|:root|:host)(?=[.#:\[]|$)/i.test(subject) ||
      subject.startsWith('*:');
  };
  /* A :has() argument naming a control makes the styled box that
   * control's ancestor: div:has(>button){zoom:.4} shrinks the
   * button exactly like a wrapper compound does, and an
   * overflow:hidden cap on it crops the button. The argument is
   * read recursively (nested :has), a :not() exclusion does not
   * count, and a universal descendant (div:has(>*)) can be a
   * control, so it fails closed too. */
  const selectorMentionsControl = (sel) => {
    let i = 0;
    while (i < sel.length) {
      const m = sel.slice(i).match(/^:has\(/i);
      if (!m) { i++; continue; }
      let depth = 1; let j = i + m[0].length; let quote = null;
      while (j < sel.length && depth > 0) {
        const ch = sel[j];
        if (quote) { if (ch === quote) quote = null; }
        else if (ch === '"' || ch === "'") quote = ch;
        else if (ch === '(') depth++;
        else if (ch === ')') depth--;
        j++;
      }
      const inner = sel.slice(i + m[0].length, j - 1);
      for (const part of splitTopLevel(inner, ',')) {
        if (selectorMentionsControl(part.trim().replace(/^[>+~]\s*/, ''))) return true;
      }
      i = j;
    }
    const stripped = stripRelationalPseudos(sel);
    if (TAPPABLE_RE.test(stripped)) return true;
    if (/(^|[\s>+~,(])\*(?=[\s.:#\[),]|$)/.test(stripped)) return true;
    for (const token of gateContext.htmlControlSelectors) {
      if (compoundContains(stripped, token)) return true;
    }
    if (controlAttributeMatches(stripped, gateContext.controlAttributes)) return true;
    for (const token of gateContext.cursorSelectors) {
      if (compoundContains(stripped, token)) return true;
    }
    return false;
  };
  const hasControlDescendant = (selector) => {
    const subject = subjectOf(selector);
    if (!/:has\(/i.test(subject)) return false;
    /* Only the :has() arguments count: the subject itself
     * (label:has(...)) is already tappable as a label. */
    let i = 0;
    while (i < subject.length) {
      const m = subject.slice(i).match(/^:has\(/i);
      if (!m) { i++; continue; }
      let depth = 1; let j = i + m[0].length; let quote = null;
      while (j < subject.length && depth > 0) {
        const ch = subject[j];
        if (quote) { if (ch === quote) quote = null; }
        else if (ch === '"' || ch === "'") quote = ch;
        else if (ch === '(') depth++;
        else if (ch === ')') depth--;
        j++;
      }
      const inner = subject.slice(i + m[0].length, j - 1);
      for (const part of splitTopLevel(inner, ',')) {
        /* A sibling argument (:has(+button)) names a box outside
         * the styled subject; shrinking the subject does not
         * shrink its sibling. Only child/descendant arguments
         * make the subject a control ancestor. */
        const arg = part.trim();
        if (/^[+~]/.test(arg)) continue;
        if (selectorMentionsControl(arg.replace(/^>\s*/, ''))) return true;
      }
      i = j;
    }
    return false;
  };
  const isAncestorSelector = (file, selector) => {
    if (!selector || selector.startsWith('@keyframes')) return false;
    if (isUniversalSubject(selector)) return true;
    if (hasControlDescendant(selector)) return true;
    if (gateContext.ancestorSelectors.has(selector)) return true;
    const subject = subjectOf(selector);
    if (gateContext.ancestorSelectors.has(subject)) return true;
    for (const token of gateContext.ancestorTokens) {
      if (compoundContains(subject, token)) return true;
    }
    return false;
  };
  /* Hidden chrome (allowlisted kind "hidden" for its height) is
   * presented as nothing on purpose; its clip/overflow/shrink is
   * not a presented hit area. */
  const isHiddenAllowlisted = (file, selector) => {
    if (!selector) return false;
    for (const prop of ['height', 'min-height', 'width', 'min-width']) {
      const hit = allow.get(`${file}|${selector}|${prop}`);
      if (hit && hit.kind === 'hidden') return true;
    }
    /* A hidden-state variant of an allowlisted hidden subject
     * (#reader-dialog[data-focus=true][data-chrome=hidden]>.x
     * beside the allowlisted [data-chrome=hidden]>.x) is the same
     * collapsed chrome. */
    if (/\[[\w-]+=hidden\]/.test(selector)) {
      const subject = subjectOf(selector);
      for (const entry of allow.values()) {
        if (entry.file === file && entry.kind === 'hidden' &&
            subjectOf(entry.selector) === subject) return true;
      }
    }
    return false;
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
      /* min-height:unset/initial/none/auto removes the floor
       * itself (initial min-height is auto = no floor); on a
       * gated box that is floor removal, not a pass. */
      if (isMin && (tappable || isRequiredFloor(file, selector) || isAncestorSelector(file, selector)) &&
          /^(auto|none|normal|initial|unset)$/.test(classified.raw || '')) {
        counts.under48++; counts.under44++;
        failures.push(`${selector ? `${file}: ${selector}` : `${file}: inline/injected`} { ${prop}: ${classified.raw} } -- removes the ${TARGET_PX}px floor; declare a proven min-size instead of resetting it`);
        return;
      }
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
    /* Shrink/clip on an ANCESTOR or universal box (body, *, :root,
     * a wrapper compound shipped markup/CSS puts around a control)
     * shrinks/clips every control inside it exactly like shrink on
     * the control itself. */
    const gated = isTappableSelector(selector, body, gateContext) || isRequiredFloor(file, selector) ||
      isAncestorSelector(file, selector);
    if (!gated) return;
    if (isHiddenAllowlisted(file, selector)) return;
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
    /* rotateX/rotateY foreshorten the presented box by cos(angle):
     * rotateX(60deg) presents half the declared height. */
    const angleFactor = (token) => {
      const m = String(token).trim().match(/^([+-]?(?:[0-9]+\.?[0-9]*|\.[0-9]+))(deg|rad|turn|grad)?$/i);
      if (!m) return null;
      const n = Number(m[1]);
      const rad = (m[2] || 'deg').toLowerCase() === 'rad' ? n
        : (m[2] || 'deg').toLowerCase() === 'turn' ? n * 2 * Math.PI
        : (m[2] || 'deg').toLowerCase() === 'grad' ? n * Math.PI / 200
        : n * Math.PI / 180;
      return Math.cos(rad);
    };
    let factor = null;
    /* Perspective shrink: translateZ(-100px) under an ancestor
     * perspective:100px (or a perspective() earlier in the same
     * transform list) presents the box at half size; without a
     * perspective a translateZ moves nothing on screen, and a
     * positive translateZ under one only enlarges. The pairing
     * is selector-aware like overflow: the perspective selector
     * must wrap this selector (ancestor compound, universal,
     * :has() control ancestor), or be inline/JS (global), or
     * this declaration is inline/JS under any perspective. */
    const perspectiveApplies = () => {
      if (/\bperspective\s*\(/i.test(v)) return true;
      if (gateContext.perspectiveGlobal) return true;
      if (!selector) return gateContext.perspectiveSelectors.size > 0;
      for (const p of gateContext.perspectiveSelectors) {
        if (isUniversalSubject(p) || hasControlDescendant(p)) return true;
        const subject = subjectOf(p);
        const compounds = selector.split(/\s*[>+~]\s*|\s+/).filter(Boolean);
        if (compounds.slice(0, -1).some((c) =>
          c === subject || compoundContains(c, subject))) return true;
        if (selector === p) return false;
      }
      return false;
    };
    const zLength = (token) => {
      const t = String(token || '').trim();
      const calc = t.match(/^calc\(([\s\S]*)\)$/i);
      if (calc) {
        const inner = calc[1].trim();
        const len = inner.match(/^([+-]?(?:[0-9]+\.?[0-9]*|\.[0-9]+))(px|pt|pc|in|cm|mm|q)?$/i);
        return len ? Number(len[1]) * (ABS_UNITS[(len[2] || 'px').toLowerCase()] || 1) : null;
      }
      const len = t.match(/^([+-]?(?:[0-9]+\.?[0-9]*|\.[0-9]+))(px|pt|pc|in|cm|mm|q)?$/i);
      return len ? Number(len[1]) * (ABS_UNITS[(len[2] || 'px').toLowerCase()] || 1) : null;
    };
    if (prop === 'transform' || prop === 'translate') {
      const zValues = [];
      if (prop === 'translate') {
        const tokens = v.split(/\s+/).filter(Boolean);
        if (tokens.length >= 3) zValues.push(zLength(tokens[2]));
      } else {
        for (const m of v.matchAll(/\b(translatez|translate3d|matrix3d)\s*\(([^)]*)\)/gi)) {
          const args = splitTopLevel(m[2], ',').map((a) => a.trim());
          const z = m[1].toLowerCase() === 'translatez' ? args[0]
            : m[1].toLowerCase() === 'translate3d' ? args[2] : args[14];
          if (z !== undefined) zValues.push(zLength(z));
        }
      }
      if (zValues.length && perspectiveApplies()) {
        if (zValues.some((z) => z === null || z < 0)) {
          failures.push(`${where} -- negative/unprovable translateZ under a perspective presents a smaller hit area than declared; keep tappable boxes at translateZ >= 0 under perspective`);
          return;
        }
      }
    }
    if (prop === 'transform') {
      for (const m of v.matchAll(/\b(scale[xy]?|scale3d|matrix|matrix3d|rotatex|rotatey|rotate3d)\s*\(([^)]*)\)/gi)) {
        const rawArgs = splitTopLevel(m[2], ',');
        const args = rawArgs.map(factorOf);
        const name = m[1].toLowerCase();
        const factors = name === 'matrix' ? [args[0], args[3]]
          : name === 'matrix3d' ? [args[0], args[5]]
          : name === 'rotatex' || name === 'rotatey' ? [angleFactor(rawArgs[0])]
          : name === 'rotate3d'
            ? [(args[0] || args[1]) ? angleFactor(rawArgs[3]) : 1]
            : name === 'scale' || name === 'scale3d' ? args.slice(0, 2) : args.slice(0, 1);
        for (const f of factors) {
          if (f === null || f === undefined) {
            failures.push(`${where} -- transform shrink factor the gate cannot verify; declare a plain scale >= 1 on tappable boxes`);
            return;
          }
          factor = factor === null ? f : Math.min(factor, f);
        }
      }
    } else if (prop === 'translate') {
      /* x/y translation moves the box; only the z component
       * under perspective (handled above) shrinks it. */
      factor = 1;
    } else if (prop === 'rotate') {
      const tokens = v.split(/\s+/).filter(Boolean);
      if (/^(x|y)$/i.test(tokens[0] || '')) factor = angleFactor(tokens[1]);
      else if (tokens.length === 4) factor = (Number(tokens[0]) || Number(tokens[1]))
        ? angleFactor(tokens[3]) : 1;
      else if (!/^(none|[+-]?[0-9.]+(?:deg|rad|turn|grad)?)$/i.test(v)) factor = null;
      else factor = 1;
      if (factor === null) {
        failures.push(`${where} -- rotate shrink factor the gate cannot verify; declare a plain rotate on tappable boxes`);
        return;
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
    const gatedBox = isTappableSelector(selector, body, gateContext) || isRequiredFloor(file, selector) ||
      isAncestorSelector(file, selector);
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
        if (!/^(unset|initial|inherit|revert|revert-layer)$/i.test(value.trim())) return;
        const redeclared = decls.slice(index + 1).some(({ prop: p, value: val }) => {
          if (p !== 'min-height') return false;
          const c = classifyValue(p, val);
          return (c.type === 'px' && c.px >= TARGET_PX) || (c.type === 'pass' && c.proven);
        });
        if (!redeclared) {
          failures.push(`${file}: ${selector || 'inline/injected'} { all: ${value} } -- resets the 48px min-size floors with no proven min-height redeclared after it in the same block`);
        }
      } else if (['zoom', 'scale', 'transform', 'clip-path', 'clip', 'rotate', 'translate'].includes(prop)) {
        checkShrink({ file, selector, body, prop, value });
      }
    });
    /* overflow:hidden/clip on an ancestor/universal box with a
     * small cap (same block, or overflow and cap split across
     * rules for the same selector) crops the control inside to
     * the cap, whatever floor the control declares. Overflow
     * alone (rounded corners, scroll regions) is not a shrink. */
    if (selector && !selector.startsWith('@keyframes') &&
        isAncestorSelector(file, selector) && !isHiddenAllowlisted(file, selector)) {
      const overflowHere = decls.some(({ prop, value }) =>
        /^overflow(-[xy])?$/.test(prop) && /\b(hidden|clip)\b/i.test(decodeCssEscapes(value)));
      const overflowExact = overflowHere ||
        gateContext.overflowHiddenSelectors.has(selectorPairKey(selector));
      const overflowSubset = !overflowExact &&
        gateContext.overflowHiddenList.some((o) => overflowPairsWith(o, selector));
      if (overflowExact || overflowSubset) {
        for (const { prop, value } of decls) {
          if (!['height', 'width', 'max-height', 'max-width', 'flex-basis'].includes(prop)) continue;
          if (axisFloor(prop)) continue;
          const c = classifyValue(prop, value);
          /* An unresolved cap is a crop risk when it is var/env
           * (unknown) or carries a small length token; a large
           * responsive container width (min(1120px,100vw-48px))
           * is not a small cap. */
          const unresolvedSmall = c.type === 'unresolved' &&
            (/\b(var|env|attr)\(/.test(c.raw || '') ||
             [...String(value).matchAll(/([0-9]*\.?[0-9]+)(px|pt|pc|in|cm|mm|q|em|rem|ex|ch|lh|%|vw|vh|vi|vb|vmin|vmax|svw|svh|dvw|dvh|cqw|cqh)?/gi)]
               .some((t) => {
                 const n = Number(t[1]); const unit = (t[2] || '').toLowerCase();
                 if (!unit) return false;
                 /* calc(100vw - 20px): the subtracted gutter is
                  * not the cap; the viewport term is. */
                 if (unit in ABS_UNITS && /-\s*$/.test(String(value).slice(0, t.index)) &&
                     /(?:[5-9][0-9]|[0-9]{3,})(?:vw|vh|%)/i.test(String(value))) return false;
                 if (unit in ABS_UNITS) return n * ABS_UNITS[unit] < TARGET_PX;
                 if (unit === '%' || /vw|vh|vi|vb|vmin|vmax/.test(unit)) return n < 50;
                 return n < TARGET_PX;
               }));
          const small = (c.type === 'px' && c.px < TARGET_PX) ||
            (unresolvedSmall && !overflowSubset);
          if (!small) continue;
          const hit = allow.get(`${file}|${selector}|${prop}`);
          if (hit) continue;
          failures.push(`${file}: ${selector} { ${prop}: ${value}; overflow: hidden } -- ancestor cap with overflow hidden crops the tappable box inside below ${TARGET_PX}px; grow the ancestor cap or let the control present its full hit area`);
        }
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
    /* A min-size reset to a keyword (unset/initial/auto/none/
     * normal/inherit/revert) or '' through JS -- setProperty, direct
     * minHeight assignment, a style object, cssText -- removes
     * the floor exactly like removeProperty; it is not the pass
     * the same keyword is on a height/max-* cap. */
    if ((prop === 'min-height' || prop === 'min-width') &&
        (classified.type === 'pass' || classified.type === 'ignore' ||
         classified.type === 'unresolved') &&
        /^(|auto|none|normal|initial|unset|inherit|revert|revert-layer)$/.test(classified.raw || '')) {
      counts.declarations++; counts.under48++; counts.under44++;
      failures.push(`${file}: inline/injected ${prop}: ${classified.raw || "''"} -- removes the ${TARGET_PX}px floor; declare a proven min-size instead of resetting it`);
      return;
    }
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
  const NUM = String.raw`(?:0[xX][0-9a-fA-F_]+|0[bB][01_]+|0[oO][0-7_]+|[0-9][0-9_]*(?:\.[0-9_]*)?(?:[eE][+-]?[0-9_]+)?|\.[0-9]+)n?`;
  const LIT0 = String.raw`(?:'(?:[^'\\]|\\.)*'|"(?:[^"\\]|\\.)*"|` + '`(?:[^`\\\\]|\\\\.)*`' +
    String.raw`|${NUM}|${IDENT}(?:\s*\.\s*at\(\s*-?[0-9]+\s*\)|\s*\.\s*(?!(?:style|cssText|at)\b)${IDENT}|\s*\[\s*(?:'(?:[^'\\]|\\.)*'|\"(?:[^\"\\]|\\.)*\"|-?[0-9]+)\s*\])?)`;
  /* Encoded-literal alternatives take quoted strings only: an
   * identifier-item array alternative backtracks catastrophically
   * over minified bundles full of array literals. The numeric
   * join alternative is item-capped for the same reason: a long
   * numeric array in a bundle is not a literal size spelling. */
  const QSTR = String.raw`(?:'(?:[^'\\]|\\.)*'|"(?:[^"\\]|\\.)*")`;
  /* Numeric-to-string methods in every access spelling: dot,
   * optional chain, bracket literal/concat/backtick name, and an
   * optional call -- (20).toFixed(), (20)['to'+'Fixed']?.(),
   * (20).toLocaleString() all spell the literal 20. The bracket
   * name is decoded and validated in literalAtom, so an unknown
   * bracket method still resolves to no literal value. */
  const NUMMETHOD = String.raw`(?:\s*(?:\?\.|\.)\s*(?:toString|toLocaleString|toFixed|toPrecision|toExponential|valueOf)|\s*(?:\?\.)?\s*\[\s*['"\x60][^'"\x60]{0,16}['"\x60](?:\s*\+\s*['"\x60][^'"\x60]{0,16}['"\x60]){0,2}\s*\])\s*(?:\?\.)?\s*\(\s*(?:[0-9]+|${QSTR})?\s*\)`;
  const LIT1 = String.raw`(?:/(?:[^\/\\\n]|\\.)+\/[a-z]*\s*(?:\?\.)?\.\s*(?:exec|match)\s*\(\s*(?:'(?:[^'\\]|\\.)*'|"(?:[^"\\]|\\.)*")\s*\)\s*(?:\?\.)?\.\s*groups\s*(?:\.\s*[A-Za-z_$][\w$]*|\[\s*(?:'[^']*'|"[^"]*")\s*\])|(?:'(?:[^'\\]|\\.)*'|"(?:[^"\\]|\\.)*")\s*(?:\?\.)?\.\s*match\s*\(\s*/(?:[^\/\\\n]|\\.)+\/[a-z]*\s*\)\s*(?:\?\.)?\.\s*groups\s*(?:\.\s*[A-Za-z_$][\w$]*|\[\s*(?:'[^']*'|"[^"]*")\s*\])|(?:'(?:[^'\\]|\\.)*'|"(?:[^"\\]|\\.)*"|\x60(?:[^\x60\\]|\\.)*\x60)\s*(?:\?\.)?\.\s*(?:replace|replaceAll)\s*\(\s*(?:'(?:[^'\\]|\\.)*'|"(?:[^"\\]|\\.)*")\s*,\s*(?:'(?:[^'\\]|\\.)*'|"(?:[^"\\]|\\.)*"|(?:\([^()]*\)|[A-Za-z_$][\w$]*)\s*=>\s*(?:'(?:[^'\\]|\\.)*'|"(?:[^"\\]|\\.)*"))\s*\)|(?:\[[^\]]{0,80}\]|[A-Za-z_$][\w$]*)\s*(?:\?\.)?\.\s*(?:reduce|reduceRight)\s*\((?:[^()]|\([^()]*\)){0,200}\)|/(?:[^\/\\\n]|\\.)+\/[a-z]*\s*(?:\?\.)?\.\s*(?:exec|match)\s*\(\s*(?:'(?:[^'\\]|\\.)*'|\"(?:[^\"\\]|\\.)*\")\s*\)\s*\[\s*[0-9]+\s*\]|new\s+(?:(?:window|globalThis|self)\s*\.\s*)?RegExp\s*\(\s*(?:'(?:[^'\\]|\\.)*'|\"(?:[^\"\\]|\\.)*\")(?:\s*,\s*(?:'(?:[^'\\]|\\.)*'|\"(?:[^\"\\]|\\.)*\"))?\s*\)\s*(?:\?\.)?\.\s*(?:exec|match)\s*\(\s*(?:'(?:[^'\\]|\\.)*'|\"(?:[^\"\\]|\\.)*\")\s*\)\s*\[\s*[0-9]+\s*\]|(?:'(?:[^'\\]|\\.)*'|\"(?:[^\"\\]|\\.)*\")\s*(?:\?\.)?\.\s*(?:match|replace)\s*\(\s*/(?:[^\/\\\n]|\\.)+\/[a-z]*\s*(?:,\s*(?:'(?:[^'\\]|\\.)*'|\"(?:[^\"\\]|\\.)*\"))?\s*\)(?:\s*\[\s*[0-9]+\s*\])?|(?:(?:window|globalThis|self)\s*\.\s*)?structuredClone\s*(?:\?\.)?\s*\(\s*(?:\{(?:[^{}]|\{[^{}]*\}){0,100}\}|\[[^\]]{0,60}\]|${QSTR}|${NUM}|${IDENT})\s*\)(?:\s*(?:\.\s*(?:join|at|toString|valueOf)\s*(?:\?\.)?\s*\([^)]{0,24}\)|\.\s*${IDENT}|\[\s*(?:${QSTR}|[0-9]+)\s*\])){0,2}|Reflect\s*(?:(?:\?\.)?\.\s*get|(?:\?\.)?\s*\[\s*['\x60]get['\x60]\s*\])\s*(?:\?\.)?\s*\(\s*(?:\{(?:[^{}]|\{[^{}]*\}){0,100}\}|\[[^\]]{0,60}\]|${IDENT})\s*,\s*(?:${QSTR}|[0-9]+|${IDENT})\s*\)|(?:window\.)?Number\s*(?:\.\s*(?:parseInt|parseFloat)|\[\s*['\x60](?:parseInt|parseFloat)['\x60]\s*\])\s*\(\s*${LIT0}(?:\s*,\s*[0-9]+)?\s*\)|(?:unescape|decodeURI)\s*\(\s*${QSTR}\s*\)|JSON\s*(?:\.\s*parse|\[\s*['\x60]parse['\x60]\s*\])\s*\(\s*${QSTR}\s*\)(?:\s*(?:\.\s*${IDENT}|\[\s*(?:${QSTR}|[0-9]+)\s*\])){0,2}|Object\s*(?:\.\s*(?:values|entries|keys)|\[\s*['\x60](?:values|entries|keys)['\x60]\s*\])\s*\(\s*(?:\{[^{}]{0,100}\}|${IDENT})\s*\)(?:\s*\[\s*[0-9]+\s*\]){0,2}|Array\s*(?:\.\s*(?:of|from)|\[\s*['\x60](?:of|from)['\x60]\s*\])\s*\(\s*(?:${QSTR}|[0-9][\w.]*|\[[^\]]{0,40}\])(?:\s*,\s*(?:${QSTR}|[0-9][\w.]*)){0,7}\s*\)(?:\s*\[\s*[0-9]+\s*\]|\s*\.\s*(?:join|at)\s*\([^)]{0,24}\))?|\(\s*\{(?:[^{}]|\{[^{}]*\}){0,120}\}\s*\)(?:\s*(?:\.\s*${IDENT}|\[\s*${QSTR}\s*\])){1,2}|(?:\(\s*){1,2}(?:null|undefined|void(?:\s*\(\s*[^()]*\s*\)|\s+[0-9]+))(?:\s*\)){1,2}|void(?:\s*\(\s*[^()]*\s*\)|\s+(?:[0-9]+|'(?:[^'\\]|\\.)*'|"(?:[^"\\]|\\.)*"|${IDENT}))|(?:(?:window|globalThis|self)\s*(?:(?:\?\.|\.)\s*|(?:\?\.)?\s*\[\s*['\x60]))?(?:String|Number|parseInt|parseFloat|BigInt)(?:['\x60]\s*\])?\s*(?:\?\.)?\s*\(\s*${LIT0}(?:\s*,\s*[0-9]+)?\s*\)|new\s+(?:(?:window|globalThis|self)\s*\.\s*)?(?:String|Number|BigInt|${IDENT})\s*\(\s*${LIT0}\s*\)|String\s*(?:\?\.|\.)\s*raw\s*\x60(?:[^\x60\\]|\\.)*\x60|String\s*(?:\?\.|\.)\s*raw\s*(?:\?\.)?\s*\(\s*\{[^{}]*\}\s*(?:,\s*${LIT0}\s*)*\)|(?:(?:window|globalThis|self)\s*\.\s*)?Math\s*(?:\?\.|\.)\s*(?:floor|ceil|round|trunc|min|max|abs|sign|pow|sqrt|cbrt|hypot)\s*(?:\?\.)?\s*\(\s*(?:${QSTR}|-?[0-9][\w.]*)(?:\s*,\s*(?:${QSTR}|-?[0-9][\w.]*)){0,3}\s*\)|atob\s*(?:\?\.)?\s*\(\s*${QSTR}\s*\)|decodeURIComponent\s*(?:\?\.)?\s*\(\s*${QSTR}\s*\)|String\s*(?:(?:\?\.|\.)\s*from(?:CharCode|CodePoint)|(?:\?\.)?\s*\[\s*['\x60]from(?:CharCode|CodePoint)['\x60]\s*\])\s*(?:\?\.)?\s*\(\s*[0-9]+(?:\s*,\s*[0-9]+)*\s*\)|\[[\w\s,'"\x60.\[\]]{0,60}\]\s*(?:\?\.|\.)\s*(?:flat|join|toString|valueOf|slice|concat)\s*(?:\?\.)?\s*\([^)]{0,24}\)(?:\s*(?:\?\.|\.)\s*(?:join|toString|valueOf|slice)\s*(?:\?\.)?\s*\([^)]{0,24}\))?|\[\s*(?:${QSTR}|[0-9]{1,6}(?:\.[0-9]{1,6})?)(?:\s*,\s*(?:${QSTR}|[0-9]{1,6}(?:\.[0-9]{1,6})?)){0,7}\s*\](?:\s*(?:(?:\?\.|\.)\s*(?:join|at|toString|valueOf|flat|slice)|(?:\?\.)?\s*\[\s*['\x60](?:join|at|toString|valueOf|flat|slice)['\x60]\s*\])\s*(?:\?\.)?\s*\(\s*(?:${QSTR}|\x60[^\x60]*\x60|-?[0-9]+)?(?:\s*,\s*-?[0-9]+)?\s*\)){1,2}|(?:${QSTR}|\x60(?:[^\x60\\]|\\.)*\x60)(?:\s*(?:(?:\?\.|\.)\s*(?:slice|substring|substr|toString|valueOf|trim|at|split|join|flat|concat)|(?:\?\.)?\s*\[\s*['\x60](?:slice|substring|toString|valueOf|split|join|concat)['\x60]\s*\])\s*(?:\?\.)?\s*\(\s*(?:${QSTR}|-?[0-9]+)?(?:\s*,\s*(?:${QSTR}|-?[0-9]+))?\s*\)){1,2}|${IDENT}(?:\s*(?:(?:\?\.|\.)\s*(?:join|flat|slice|substring|substr|toString|valueOf|trim|split|concat|floor|ceil|round|trunc|min|max|abs|pow|sqrt)|(?:\?\.)?\s*\[\s*['\x60](?:join|flat|slice|substring|toString|valueOf|floor|ceil|round|trunc|min|max)['\x60]\s*\])\s*(?:\?\.)?\s*\(\s*(?:${QSTR}|-?[0-9][\w.]*|${IDENT})?(?:\s*,\s*(?:${QSTR}|-?[0-9][\w.]*|${IDENT})){0,3}\s*\)){1,2}|${IDENT}\s*(?:\?\.)?\s*\(\s*(?:${QSTR}|[0-9]*\.?[0-9]+)(?:\s*,\s*[0-9]+)?\s*\)|\(\s*${LIT0}(?:\s*(?:<<|>>>|>>|[+\-*/%|&^])\s*${LIT0})*\s*\)${NUMMETHOD}|[0-9]+\.${NUMMETHOD}|\(\s*${LIT0}(?:\s*(?:<<|>>>|>>|[+\-*/%|&^])\s*${LIT0})*\s*\)|\[\s*${LIT0}\s*\]\s*\[\s*0\s*\]|${LIT0}(?:${NUMMETHOD})?)`;
  const VALUE_EXPR = `${LIT1}(?:\\s*\\+\\s*${LIT1})*` +
    `(?:\\s*(?:\\?|\\|\\||&&|\\?\\?)\\s*${LIT1}(?:\\s*\\+\\s*${LIT1})*(?:\\s*:\\s*${LIT1}(?:\\s*\\+\\s*${LIT1})*)?)?`;
  /* Arithmetic value in a style context only (20*1+'px',
   * 30-10+'px', +'20'+'px'): the general VALUE_EXPR stays
   * plus-only so minified bundles do not backtrack. */
  const VALUE_OR_ARITH = `(?:(?:[+~!-]${WS}){0,4}${LIT0}(?:\\s*(?:<<|>>>|>>|[+\\-*/%|&^])\\s*${LIT0})+|${VALUE_EXPR})`;
  /* Document aliases: const d = document; d.createElement(...)
   * builds the same control/loader as document.createElement,
   * and so do window/globalThis/self aliases, alias chains,
   * el.ownerDocument (direct, aliased, destructured), nested
   * destructuring ({x:{document:d}}, {document:{createElement:
   * ce}}), an object property (const o = {d:document};
   * o.d.createElement(...), {d:document}.d...), an array slot
   * (const [d] = [document], const a = [document]; a[0]...),
   * an IIFE returning or receiving the document
   * ((() => document)().createElement(...),
   * ((d) => ...)(document)), Reflect.get(window, 'document')
   * and Reflect.get(document, 'createElement'), and a bound
   * createElement (const ce = d.createElement.bind(d)).
   * Scope-blind like every binding here, so a name assigned
   * more than a few times (a minified bundle reusing one-letter
   * names) is poisoned rather than trusted. */
  const documentAliasesCache = new Map();
  const documentAliases = (text) => {
    if (documentAliasesCache.has(text)) return documentAliasesCache.get(text);
    const win = new Set(); const doc = new Set(); const create = new Set();
    const objProps = new Map(); /* name -> Map prop -> kind */
    const arrItems = new Map(); /* name -> Map index -> kind */
    const access = (name) =>
      String.raw`(?:(?:\?\.|\.)\s*${name}|(?:\?\.)?\s*\[\s*['"\x60]${name}['"\x60]\s*\])`;
    const alt = (set) => [...set].map((n) => n.replace(/[$]/g, '\\$')).join('|');
    const esc = (n) => n.replace(/[$]/g, '\\$');
    const unwrap = (expr) => {
      let e = String(expr).trim();
      while (/^\([\s\S]*\)$/.test(e)) {
        let depth = 0; let wraps = true;
        for (let i = 0; i < e.length; i++) {
          if (e[i] === '(') depth++;
          if (e[i] === ')') depth--;
          if (depth === 0 && i < e.length - 1) { wraps = false; break; }
        }
        if (!wraps) break;
        e = e.slice(1, -1).trim();
      }
      return e;
    };
    const quotedName = (expr) => {
      const parts = splitTopLevel(String(expr), '+').map((x) => x.trim());
      if (!parts.every((x) => /^['"`][^'"`]*['"`]$/.test(x))) return null;
      return parts.map((x) => x.slice(1, -1)).join('');
    };
    const classify = (expr) => {
      const e = unwrap(expr);
      if (win.has(e)) return 'win';
      if (doc.has(e)) return 'doc';
      if (create.has(e)) return 'create';
      if (/^(?:window|globalThis|self)$/.test(e)) return 'win';
      let tracked = e.match(/^([A-Za-z_$][\w$]*)\s*(?:\.\s*([A-Za-z_$][\w$]*)|\[\s*['"`]([^'"`]+)['"`]\s*\])$/);
      if (tracked && objProps.has(tracked[1])) {
        return objProps.get(tracked[1]).get(tracked[2] || tracked[3]) || null;
      }
      tracked = e.match(/^([A-Za-z_$][\w$]*)\s*\[\s*([0-9]+)\s*\]$/);
      if (tracked && arrItems.has(tracked[1])) {
        return arrItems.get(tracked[1]).get(tracked[2]) || null;
      }
      if (!/(?:document|window|globalThis|ownerDocument|createElement|Reflect|=>|function|self)/.test(e) &&
          !e.startsWith('{') && !e.startsWith('[')) return null;
      const winAlt = alt(win); const docAlt = alt(doc);
      const cacheKey = `${winAlt}|${docAlt}`;
      if (classify.cacheKey !== cacheKey) {
        classify.cacheKey = cacheKey;
        const winReceiver = `(?:window|globalThis|self${winAlt ? `|${winAlt}` : ''})`;
        const docReceiver = String.raw`(?:document|${winReceiver}\s*${access('document')}${docAlt ? `|${docAlt}` : ''})`;
        classify.docRe = cachedRegExp(`^${docReceiver}$`);
        classify.createRe = cachedRegExp(
          String.raw`^${docReceiver}\s*${access('createElement(?:NS)?')}` +
          String.raw`(?:\s*${access('bind')}\s*(?:\?\.)?\s*\([^()]*\))?$`);
      }
      if (classify.docRe.test(e)) return 'doc';
      if (classify.createRe.test(e)) return 'create';
      /* Any member chain ending in .document/.ownerDocument is
       * the document it names (el.ownerDocument, o.x.document). */
      if (/(?:\?\.|\.)\s*(?:document|ownerDocument)$/.test(e) ||
          /(?:\?\.)?\s*\[\s*['"`](?:document|ownerDocument)['"`]\s*\]$/.test(e)) {
        return 'doc';
      }
      const reflectGet = e.match(/^Reflect\s*(?:(?:\?\.|\.)\s*get|(?:\?\.)?\s*\[\s*['"`]get['"`]\s*\])\s*(?:\?\.)?\s*\(([\s\S]*)\)$/);
      if (reflectGet) {
        const args = splitTopLevel(reflectGet[1], ',').map((a) => a.trim());
        const name = args.length >= 2 ? quotedName(args[1]) : null;
        if (name === 'document' || name === 'ownerDocument') return 'doc';
        if (name === 'window' || name === 'globalThis' || name === 'self') return 'win';
        if (/^createElement(?:NS)?$/.test(name || '') &&
            classify(args[0]) === 'doc') return 'create';
        return null;
      }
      /* IIFE returning the document/window/createElement. */
      const iife = e.match(/^\(?\s*(?:\(\s*\)\s*=>\s*(?:\{\s*return\s+)?|function\s*\(\s*\)\s*\{\s*return\s+)([\s\S]+?)(?:\s*;?\s*\})?\s*\)?\s*\(\s*\)$/);
      if (iife) return classify(iife[1]);
      const bindHead = e.match(/^([\s\S]*?)(?:(?:\?\.|\.)\s*bind|(?:\?\.)?\s*\[\s*['"`]bind['"`]\s*\])\s*(?:\?\.)?\s*\([^()]*\)$/);
      if (bindHead && classify(bindHead[1]) === 'create') return 'create';
      let m = e.match(/^([A-Za-z_$][\w$]*)\s*(?:\.\s*([A-Za-z_$][\w$]*)|\[\s*['"`]([^'"`]+)['"`]\s*\])$/);
      if (m && objProps.has(m[1])) return objProps.get(m[1]).get(m[2] || m[3]) || null;
      m = e.match(/^([A-Za-z_$][\w$]*)\s*\[\s*([0-9]+)\s*\]$/);
      if (m && arrItems.has(m[1])) return arrItems.get(m[1]).get(m[2]) || null;
      if (e.startsWith('{')) {
        const close = e.lastIndexOf('}');
        const tail = close === -1 ? '' : e.slice(close + 1).trim();
        const prop = tail.match(/^(?:\.\s*([A-Za-z_$][\w$]*)|\[\s*['"`]([^'"`]+)['"`]\s*\])$/);
        if (prop) {
          for (const entry of splitTopLevel(e.slice(1, close), ',')) {
            const kv = entry.trim().match(/^['"`]?([A-Za-z_$][\w$-]*)['"`]?\s*:\s*([\s\S]*)$/);
            if (kv && kv[1] === (prop[1] || prop[2])) return classify(kv[2]);
          }
        }
        return null;
      }
      if (e.startsWith('[')) {
        const idx = e.match(/\]\s*\[\s*([0-9]+)\s*\]$/);
        if (idx) {
          const items = splitTopLevel(e.slice(1, e.lastIndexOf(']', idx.index)), ',');
          const item = items[Number(idx[1])];
          return item ? classify(item) : null;
        }
      }
      return null;
    };
    const addKind = (kind, name) => {
      if (kind === 'win') win.add(name);
      else if (kind === 'doc') doc.add(name);
      else if (kind === 'create') create.add(name);
    };
    const noteObject = (name, literal) => {
      for (const entry of splitTopLevel(literal.slice(1, -1), ',')) {
        const kv = entry.trim().match(/^['"`]?([A-Za-z_$][\w$-]*)['"`]?\s*:\s*([\s\S]*)$/);
        if (!kv) continue;
        const kind = classify(kv[2]);
        if (!kind) continue;
        if (!objProps.has(name)) objProps.set(name, new Map());
        objProps.get(name).set(kv[1], kind);
      }
    };
    const noteArray = (name, literal) => {
      splitTopLevel(literal.slice(1, -1), ',').forEach((item, index) => {
        const kind = classify(item);
        if (!kind) return;
        if (!arrItems.has(name)) arrItems.set(name, new Map());
        arrItems.get(name).set(String(index), kind);
      });
    };
    const balancedAt = (start) => {
      let depth = 0; let quote = null;
      for (let i = start; i < text.length; i++) {
        const ch = text[i];
        if (quote) {
          if (ch === '\\') i++;
          else if (ch === quote) quote = null;
          continue;
        }
        if (ch === '"' || ch === "'" || ch === '`') { quote = ch; continue; }
        if (ch === '{' || ch === '[' || ch === '(') depth++;
        if (ch === '}' || ch === ']' || ch === ')') {
          depth--;
          if (depth === 0) return text.slice(start, i + 1);
        }
      }
      return null;
    };
    const parsePattern = (pattern, sourceExpr) => {
      const pat = pattern.trim();
      const source = sourceExpr ? unwrap(sourceExpr) : '';
      if (pat.startsWith('{') && pat.endsWith('}')) {
        for (const entry of splitTopLevel(pat.slice(1, -1), ',')) {
          const e = entry.trim();
          if (!e || e.startsWith('...')) continue;
          const kv = e.match(/^['"`]?([A-Za-z_$][\w$-]*)['"`]?\s*(?::\s*([\s\S]*))?$/);
          if (!kv) continue;
          const key = kv[1];
          const target = (kv[2] || key).trim();
          if (target.startsWith('{') || target.startsWith('[')) {
            parsePattern(target, null);
            continue;
          }
          const aliasMatch = target.match(/^([A-Za-z_$][\w$]*)\s*(?:=\s*([\s\S]*))?$/);
          if (!aliasMatch) continue;
          const alias = aliasMatch[1];
          if (key === 'document' || key === 'ownerDocument') doc.add(alias);
          else if (/^createElement(?:NS)?$/.test(key)) create.add(alias);
          else if (['window', 'globalThis', 'self'].includes(key)) win.add(alias);
          else if (aliasMatch[2]) addKind(classify(aliasMatch[2]), alias);
          else if (source.startsWith('{')) {
            addKind(classify(`${source}.${key}`), alias);
          } else if (/^[A-Za-z_$][\w$]*$/.test(source) && objProps.has(source)) {
            addKind(objProps.get(source).get(key), alias);
          }
        }
        return;
      }
      if (pat.startsWith('[') && pat.endsWith(']')) {
        splitTopLevel(pat.slice(1, -1), ',').forEach((entry, index) => {
          const e = entry.trim();
          if (!e || e.startsWith('...')) return;
          if (e.startsWith('{') || e.startsWith('[')) {
            parsePattern(e, null);
            return;
          }
          const aliasMatch = e.match(/^([A-Za-z_$][\w$]*)\s*(?:=\s*([\s\S]*))?$/);
          if (!aliasMatch) return;
          const alias = aliasMatch[1];
          if (aliasMatch[2]) { addKind(classify(aliasMatch[2]), alias); return; }
          if (source.startsWith('[')) {
            const items = splitTopLevel(source.slice(1, -1), ',');
            if (items[index]) addKind(classify(items[index]), alias);
          } else if (/^[A-Za-z_$][\w$]*$/.test(source) && arrItems.has(source)) {
            addKind(arrItems.get(source).get(String(index)), alias);
          }
        });
      }
    };
    for (let pass = 0; pass < 4; pass++) {
      for (const m of text.matchAll(/(?<![\w$.])([A-Za-z_$][\w$]*)\s*=(?![=>])\s*([^\n;]{1,200}?)(?=\s*(?:;|\n|$))/g)) {
        const name = m[1];
        const segments = splitTopLevel(m[2], ',');
        const rhs = segments[0].trim();
        addKind(classify(rhs), name);
        if (rhs.startsWith('{') && rhs.endsWith('}')) noteObject(name, rhs);
        if (rhs.startsWith('[') && rhs.endsWith(']')) noteArray(name, rhs);
        /* Multi-declarator tail (const d = document, e = d):
         * the capture consumed it, so classify each declarator. */
        for (const segment of segments.slice(1)) {
          const decl = segment.trim().match(/^([A-Za-z_$][\w$]*)\s*=\s*([\s\S]*)$/);
          if (!decl) continue;
          addKind(classify(decl[2]), decl[1]);
          const tail = decl[2].trim();
          if (tail.startsWith('{') && tail.endsWith('}')) noteObject(decl[1], tail);
          if (tail.startsWith('[') && tail.endsWith(']')) noteArray(decl[1], tail);
        }
      }
      for (const m of text.matchAll(/(?<![\w$.])([A-Za-z_$][\w$]*)\s*(?:\.\s*([A-Za-z_$][\w$]*)|\[\s*['"`]([^'"`]+)['"`]\s*\]|\[\s*([0-9]+)\s*\])\s*=(?![=>])\s*([^\n;]{1,120}?)(?=\s*(?:;|\n|$))/g)) {
        const kind = classify(splitTopLevel(m[5], ',')[0].trim());
        if (!kind) continue;
        if (m[4] !== undefined) {
          if (!arrItems.has(m[1])) arrItems.set(m[1], new Map());
          arrItems.get(m[1]).set(m[4], kind);
        } else {
          if (!objProps.has(m[1])) objProps.set(m[1], new Map());
          objProps.get(m[1]).set(m[2] || m[3], kind);
        }
      }
      for (const m of text.matchAll(/\b(?:const|let|var)\s*([\[{])/g)) {
        const at = m.index + m[0].length - 1;
        const pattern = balancedAt(at);
        if (!pattern) continue;
        const tail = text.slice(at + pattern.length);
        const eq = tail.match(/^\s*=\s*([^\n;]{1,200})/);
        if (eq && (/(?:document|ownerDocument|createElement|window|globalThis)/.test(pattern + eq[1]) ||
            objProps.has(eq[1].trim()) || arrItems.has(eq[1].trim()))) {
          parsePattern(pattern, splitTopLevel(eq[1], ',')[0]);
        }
      }
      for (const m of text.matchAll(/\(\s*(\{)/g)) {
        const at = m.index + m[0].length - 1;
        const pattern = balancedAt(at);
        if (!pattern || !/\b(?:document|ownerDocument|createElement)\b/.test(pattern)) continue;
        const tail = text.slice(at + pattern.length);
        const eq = tail.match(/^\s*=\s*([^\n;)]{1,160})/);
        if (eq) parsePattern(pattern, splitTopLevel(eq[1], ',')[0]);
      }
      /* IIFE receiving the document/window/createElement. */
      for (const m of text.matchAll(/\(\s*\(?\s*([A-Za-z_$][\w$]*)\s*\)?\s*=>[\s\S]{0,600}?\)\s*\(\s*((?:[^()]|\([^()]*\)){1,120})\)/g)) {
        addKind(classify(m[2]), m[1]);
      }
      for (const m of text.matchAll(/\(\s*function\s*\(\s*([A-Za-z_$][\w$]*)\s*\)\s*\{[\s\S]{0,600}?\}\s*\)\s*\(\s*((?:[^()]|\([^()]*\)){1,120})\)/g)) {
        addKind(classify(m[2]), m[1]);
      }
    }
    for (const set of [win, doc, create]) {
      for (const name of [...set]) {
        const count = [...text.matchAll(cachedRegExp(
          String.raw`(?<![\w$.])${esc(name)}\s*=(?![=>])`, 'g'))].length;
        if (count > 3) set.delete(name);
      }
    }
    for (const map of [objProps, arrItems]) {
      for (const name of [...map.keys()]) {
        const count = [...text.matchAll(cachedRegExp(
          String.raw`(?<![\w$.])${esc(name)}\s*=(?![=>])`, 'g'))].length;
        if (count > 3) map.delete(name);
      }
    }
    const winAlt = alt(win); const docAlt = alt(doc); const createAlt = alt(create);
    const winReceiver = `(?:window|globalThis|self${winAlt ? `|${winAlt}` : ''})`;
    const genericDoc = String.raw`[A-Za-z_$][\w$]*(?:\s*(?:\?\.)?\s*(?:\.\s*[A-Za-z_$][\w$]*|\[\s*[^\]]{1,40}\s*\])){0,4}\s*(?:(?:\?\.|\.)\s*(?:document|ownerDocument)|(?:\?\.)?\s*\[\s*['"\x60](?:document|ownerDocument)['"\x60]\s*\])`;
    const reflectDoc = String.raw`Reflect\s*(?:(?:\?\.|\.)\s*get|(?:\?\.)?\s*\[\s*['"\x60]get['"\x60]\s*\])\s*(?:\?\.)?\s*\(\s*[^()]{1,60}?,\s*(?:['"\x60](?:document|ownerDocument)['"\x60]|['"\x60]doc['"\x60]\s*\+\s*['"\x60]ument['"\x60]|['"\x60]owner['"\x60]\s*\+\s*['"\x60]Document['"\x60])\s*\)`;
    const iifeDoc = String.raw`\(\s*(?:\(\s*\)\s*=>\s*(?:document|${winReceiver}\s*${access('document')}|${genericDoc})|function\s*\(\s*\)\s*\{\s*return\s+(?:document|${winReceiver}\s*${access('document')})\s*;?\s*\})\s*\)\s*\(\s*\)|\(\s*\(\s*\)\s*=>\s*(?:window|globalThis|self)\s*\)\s*\(\s*\)\s*\.\s*document`;
    const propReceivers = (kind) => {
      const out = [];
      for (const [name, props] of objProps) {
        for (const [prop, k] of props) {
          if (k === kind) {
            out.push(String.raw`${esc(name)}\s*(?:\.\s*${esc(prop)}|\[\s*['"\x60]${esc(prop)}['"\x60]\s*\])`);
          }
        }
      }
      for (const [name, items] of arrItems) {
        for (const [index, k] of items) {
          if (k === kind) out.push(String.raw`${esc(name)}\s*\[\s*${index}\s*\]`);
        }
      }
      return out;
    };
    const docReceiver = `(?:document|${winReceiver}\\s*${access('document')}` +
      `${docAlt ? `|${docAlt}` : ''}|${genericDoc}|${reflectDoc}|${iifeDoc}` +
      `${propReceivers('doc').length ? `|${propReceivers('doc').join('|')}` : ''}` +
      String.raw`|\{[^{}]{0,160}?\b(?:document|ownerDocument)\b[^{}]{0,160}?\}\s*(?:\.\s*[A-Za-z_$][\w$]*|\[\s*['"\x60][^'"\x60]+['"\x60]\s*\])` +
      String.raw`|\[[^\]]{0,120}?\bdocument\b[^\]]{0,120}?\]\s*\[\s*[0-9]+\s*\])`;
    const reflectCreate = String.raw`Reflect\s*(?:(?:\?\.|\.)\s*get|(?:\?\.)?\s*\[\s*['"\x60]get['"\x60]\s*\])\s*(?:\?\.)?\s*\(\s*(?:document|${docAlt || 'document'})\s*,\s*['"\x60]createElement(?:NS)?['"\x60]\s*\)`;
    const createReceiver = `(?:createElement(?:NS)?` +
      `${createAlt ? `|${createAlt}` : ''}|${reflectCreate}` +
      `${propReceivers('create').length ? `|${propReceivers('create').join('|')}` : ''})`;
    const result = { win, doc, create, docReceiver, createReceiver };
    documentAliasesCache.set(text, result);
    return result;
  };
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
  /* Delivered aliases: a dataset/classList/style/element can
   * arrive through Promise resolution (Promise.resolve/all/
   * race/any/allSettled, new Promise executor, a bound promise
   * variable, a .then callback parameter or return, an async
   * function return), through a generator yield
   * (g().next().value, an iterator variable, destructuring
   * {value: d}), through a named function return or parameter,
   * or an IIFE return/parameter. Every delivery is the same
   * object as the direct spelling, so the delivered expression
   * is resolved exactly like the expression it delivers. A
   * plain div delivered the same way still passes: only the
   * delivered expression decides. */
  const deliveryToolsCache = new Map();
  const deliveryTools = (text) => {
    if (deliveryToolsCache.has(text)) return deliveryToolsCache.get(text);
    const stripParens = (expr) => {
      let e = String(expr).trim();
      while (e.startsWith('(') && e.endsWith(')')) {
        let depth = 0; let wraps = true; let quote = null;
        for (let i = 0; i < e.length; i++) {
          const ch = e[i];
          if (quote) { if (ch === quote && e[i - 1] !== '\\') quote = null; continue; }
          if (ch === '"' || ch === "'" || ch === '`') { quote = ch; continue; }
          if (ch === '(' || ch === '[' || ch === '{') depth++;
          else if (ch === ')' || ch === ']' || ch === '}') depth--;
          if (depth === 0 && i < e.length - 1) { wraps = false; break; }
        }
        if (!wraps) break;
        e = e.slice(1, -1).trim();
      }
      return e;
    };
    const balancedInner = (source, openAt, cap = 6000) => {
      let depth = 0; let quote = null;
      for (let i = openAt; i < Math.min(source.length, openAt + cap); i++) {
        const ch = source[i];
        if (quote) { if (ch === quote && source[i - 1] !== '\\') quote = null; continue; }
        if (ch === '"' || ch === "'" || ch === '`') { quote = ch; continue; }
        if (ch === '(' || ch === '[' || ch === '{') depth++;
        else if (ch === ')' || ch === ']' || ch === '}') {
          depth--;
          if (depth === 0) return { inner: source.slice(openAt + 1, i), end: i };
        }
      }
      return null;
    };
    const parseCall = (expr) => {
      const e = String(expr).trim();
      if (!e.endsWith(')')) return null;
      const stack = []; let quote = null; let openAt = -1;
      for (let i = 0; i < e.length; i++) {
        const ch = e[i];
        if (quote) { if (ch === quote && e[i - 1] !== '\\') quote = null; continue; }
        if (ch === '"' || ch === "'" || ch === '`') { quote = ch; continue; }
        if (ch === '(') stack.push(i);
        else if (ch === ')') { const at = stack.pop(); if (i === e.length - 1) openAt = at; }
      }
      if (openAt <= 0) return null;
      const head = e.slice(0, openAt).replace(/\?\.\s*$/, '').trimEnd();
      const argsText = e.slice(openAt + 1, -1);
      return { head, argsText,
        args: argsText.trim() ? splitTopLevel(argsText, ',').map((a) => a.trim()) : [] };
    };
    const trailingMember = (expr) => {
      const e = String(expr).trim();
      let m = e.match(/^([\s\S]*?)\s*(?:\?\.)?\.\s*([A-Za-z_$][\w$]*)$/);
      if (m && m[1].trim()) return { base: m[1].trim(), key: m[2] };
      m = e.match(/^([\s\S]*?)\s*(?:\?\.)?\s*\[\s*(?:([0-9]+)|['"`]([^'"`]+)['"`])\s*\]$/);
      if (m && m[1].trim()) return { base: m[1].trim(), key: m[2] || m[3] };
      return null;
    };
    const paramList = (paramsText) => splitTopLevel(String(paramsText), ',')
      .map((p) => p.trim()).filter(Boolean);
    const bareParam = (param) => {
      const p = param.replace(/^\.\.\./, '').replace(/\s*=[^=][\s\S]*$/, '').trim();
      return /^[A-Za-z_$][\w$]*$/.test(p) ? p : null;
    };
    /* Name -> expression bindings a parameter pattern makes
     * against an argument expression: bare, array slots and
     * object keys (dataset/classList/style keys included). */
    const splitDefault = (param) => {
      const p = String(param).trim();
      let depth = 0; let quote = null;
      for (let i = 0; i < p.length; i++) {
        const ch = p[i];
        if (quote) { if (ch === quote && p[i - 1] !== '\\') quote = null; continue; }
        if (ch === '"' || ch === "'" || ch === '`') { quote = ch; continue; }
        if (ch === '(' || ch === '[' || ch === '{') depth++;
        else if (ch === ')' || ch === ']' || ch === '}') depth--;
        else if (depth === 0 && ch === '=' && p[i + 1] !== '=' &&
            p[i + 1] !== '>' && !/[<>=!+\-*/%&|^]/.test(p[i - 1] || '')) {
          return [p.slice(0, i).trim(), p.slice(i + 1).trim()];
        }
      }
      return [p, null];
    };
    const patternBindings = (param, arg, into = new Map()) => {
      const [pattern, dflt] = splitDefault(param);
      const p = pattern.replace(/^\.\.\./, '').trim();
      const a = stripParens(
        (arg === undefined || String(arg).trim() === 'undefined') && dflt
          ? dflt : arg);
      const bare = bareParam(p);
      if (bare) { into.set(bare, a); return into; }
      if (p.startsWith('[') && p.endsWith(']')) {
        const items = a.startsWith('[') && a.endsWith(']')
          ? splitTopLevel(a.slice(1, -1), ',').map((x) => x.trim()) : null;
        paramList(p.slice(1, -1)).forEach((name, i) => {
          patternBindings(name, items && items[i] !== undefined ? items[i] : `${a}[${i}]`, into);
        });
        return into;
      }
      if (p.startsWith('{') && p.endsWith('}')) {
        let entries = null;
        if (a.startsWith('{') && a.endsWith('}')) {
          entries = new Map();
          for (const raw of splitTopLevel(a.slice(1, -1), ',')) {
            const kv = raw.trim().match(
              /^(?:([A-Za-z_$][\w$]*)|['"`]([^'"`]+)['"`])\s*:\s*([\s\S]*)$/);
            if (kv) entries.set(kv[1] || kv[2], kv[3].trim());
            else if (/^[A-Za-z_$][\w$]*$/.test(raw.trim())) {
              entries.set(raw.trim(), raw.trim());
            }
          }
        }
        for (const raw of paramList(p.slice(1, -1))) {
          const kv = raw.match(
            /^(?:([A-Za-z_$][\w$]*)|['"`]([^'"`]+)['"`])\s*(?::\s*([\s\S]*))?$/);
          if (!kv) continue;
          const key = kv[1] || kv[2];
          const target = (kv[3] || key).trim();
          patternBindings(target,
            entries && entries.has(key) ? entries.get(key)
              : splitDefault(target)[1] ? undefined : `${a}.${key}`, into);
        }
      }
      return into;
    };
    const substituteParams = (expr, paramsText, args) => {
      const bindings = new Map();
      const params = paramList(paramsText);
      params.forEach((param, i) => {
        if (param.trim().startsWith('...')) {
          patternBindings(param, `[${args.slice(i).join(',')}]`, bindings);
        } else if (args[i] !== undefined || splitDefault(param)[1]) {
          patternBindings(param, args[i], bindings);
        }
      });
      let withArguments = String(expr)
        .replace(/(?<![\w$.])arguments\s*\[\s*([0-9]+)\s*\]/g,
          (whole, index) => args[Number(index)] !== undefined
            ? `(${args[Number(index)]})` : whole)
        .replace(/(?<![\w$.])arguments(?![\w$])/g,
          `[${args.join(',')}]`);
      let out = withArguments;
      for (const [name, value] of bindings) {
        const esc = name.replace(/\$/g, '\\$');
        const replacement =
          /^[A-Za-z_$][\w$]*(?:\s*\.\s*[A-Za-z_$][\w$]*)*$/.test(value.trim())
            ? value.trim() : `(${value})`;
        out = out.replace(new RegExp(`(?<![\\w$.])${esc}(?![\\w$])`, 'g'),
          replacement);
      }
      return out;
    };
    const bodyValues = (body, kind) => {
      const values = [];
      if (kind === 'generator') {
        for (const m of body.matchAll(/\byield\s*\*?\s*([^;\n}]{1,240})/g)) {
          const v = m[1].trim().replace(/,$/, '');
          if (v) values.push(v);
        }
      }
      for (const m of body.matchAll(/\breturn\s+([^;\n}]{1,240})/g)) {
        const v = m[1].trim().replace(/,$/, '');
        if (v) values.push(v);
      }
      return values;
    };
    /* A delivered value worth expanding: it spells the
     * alias/element, is a bare variable or member read, a
     * container literal, or a call into the registry. Other
     * return values in a bundle (arithmetic, strings, fresh
     * objects) cannot carry the alias and only multiply
     * scope-blind one-letter registry entries. Expansion is
     * capped: a name with hundreds of same-named functions
     * is not a delivery route the gate can read, and the
     * unexpanded owner is still noted exactly as before. */
    const relevantValue = (entry, v) => {
      const t = String(v).trim();
      if (/dataset|classList|\.style\b|Promise|\byield\b|\.next\s*\(|querySelector|createElement|getElementById|WeakRef|withResolvers|freeze|seal|groupBy|toReversed|toSorted|toSpliced|symmetricDifference|cloneNode|importNode|adoptNode|arguments\s*\[/.test(t)) return true;
      if (/^[A-Za-z_$][\w$]*$/.test(t)) return true;
      if (/^[A-Za-z_$][\w$]*(?:\s*(?:\?\.)?\.\s*[A-Za-z_$][\w$]*|\s*(?:\?\.)?\s*\[[^\]]+\])+$/.test(t)) return true;
      if (/^[[{]/.test(t)) return true;
      const params = paramList(entry.paramsText).map(bareParam).filter(Boolean);
      if (params.some((p) => new RegExp(`(?<![\\w$.])${p.replace(/\$/g, '\\$')}(?![\\w$])`).test(t))) return true;
      const call = parseCall(stripParens(t));
      return Boolean(call && /^[A-Za-z_$][\w$]*$/.test(call.head) &&
        registry.has(call.head));
    };
    const cappedValues = (entries, args) => {
      const out = [];
      for (const f of entries) {
        for (const v of f.values) {
          if (out.length >= 32) return out;
          if (relevantValue(f, v)) {
            out.push(substituteParams(v, f.paramsText, args));
          }
        }
      }
      return out;
    };
    const thenNames = new Set();
    for (const m of text.matchAll(/\.\s*then\s*(?:\?\.)?\s*\(\s*([A-Za-z_$][\w$]*)\s*[,)]/g)) {
      thenNames.add(m[1]);
    }
    const registry = new Map();
    const addFunction = (name, paramsText, kind, values, body) => {
      if (!name) return;
      const params = paramList(paramsText).map(bareParam).filter(Boolean);
      const relevant = kind !== 'plain' || thenNames.has(name) ||
        /arguments\s*\[|dataset|classList|\.style\b/.test(body) ||
        /\.\.\.|[[{]/.test(paramsText) ||
        values.some((v) => /dataset|classList|\.style\b|Promise|\byield\b|\.next\s*\(|WeakRef|freeze|seal|groupBy|toReversed|symmetricDifference|cloneNode|importNode|adoptNode|arguments\s*\[/.test(v) ||
          /^[A-Za-z_$][\w$]*$/.test(v.trim()) ||
          params.some((p) => new RegExp(`(?<![\\w$.])${p.replace(/\$/g, '\\$')}(?![\\w$])`).test(v))) ||
        params.some((p) => body.includes(`${p}.`) || body.includes(`${p}[`));
      if (!relevant) return;
      if (!registry.has(name)) registry.set(name, []);
      registry.get(name).push({ paramsText, kind, values, body });
    };
    for (const m of text.matchAll(
        /(?:^|[^\w$])(async\s+)?function\s*(\*)?\s*([A-Za-z_$][\w$]*)?\s*\(([^()]*)\)\s*\{/g)) {
      const body = balancedInner(text, m.index + m[0].length - 1, 8000);
      if (!body) continue;
      let name = m[3] || null;
      if (!name) {
        const before = text.slice(Math.max(0, m.index - 90), m.index + 1);
        const assigned = before.match(/([A-Za-z_$][\w$]*)\s*=\s*(?:async\s*)?$/);
        if (assigned) name = assigned[1];
      }
      const kind = m[2] ? 'generator' : m[1] ? 'async' : 'plain';
      addFunction(name, m[4], kind, bodyValues(body.inner, kind), body.inner);
    }
    for (const m of text.matchAll(
        /(?:^|[{,;])\s*(async\s*)?\*\s*([A-Za-z_$][\w$]*)\s*\(([^()]*)\)\s*\{/g)) {
      const body = balancedInner(text, m.index + m[0].length - 1, 8000);
      if (!body) continue;
      addFunction(m[2], m[3], 'generator',
        bodyValues(body.inner, 'generator'), body.inner);
    }
    for (const m of text.matchAll(
        /(?<![\w$.])([A-Za-z_$][\w$]*)\s*=\s*(async\s*)?(?:\(([^()]*)\)|([A-Za-z_$][\w$]*))\s*=>\s*/g)) {
      const paramsText = m[3] !== undefined ? m[3] : m[4];
      const restAt = m.index + m[0].length;
      let values = []; let body = '';
      if (text[restAt] === '{') {
        const balanced = balancedInner(text, restAt, 8000);
        if (!balanced) continue;
        body = balanced.inner;
        values = bodyValues(body, m[2] ? 'async' : 'plain');
      } else {
        let depth = 0; let quote = null; let end = restAt;
        for (; end < Math.min(text.length, restAt + 400); end++) {
          const ch = text[end];
          if (quote) { if (ch === quote && text[end - 1] !== '\\') quote = null; continue; }
          if (ch === '"' || ch === "'" || ch === '`') { quote = ch; continue; }
          if (ch === '(' || ch === '[' || ch === '{') depth++;
          else if (ch === ')' || ch === ']' || ch === '}') {
            if (depth === 0) break;
            depth--;
          } else if (depth === 0 && (ch === ';' || ch === ',' || ch === '\n')) break;
        }
        body = text.slice(restAt, end).trim();
        if (body) values = [body];
      }
      addFunction(m[1], paramsText, m[2] ? 'async' : 'plain', values, body);
    }
    const parseFunctionExpr = (expr) => {
      const e = stripParens(expr);
      let m = e.match(/^(async\s*)?(?:\(([^()]*)\)|([A-Za-z_$][\w$]*))\s*=>\s*([\s\S]*)$/);
      if (m) {
        const body = m[4].trim();
        const isBlock = body.startsWith('{') && body.endsWith('}');
        return { paramsText: m[2] !== undefined ? m[2] : m[3],
          kind: m[1] ? 'async' : 'plain',
          values: isBlock ? bodyValues(body.slice(1, -1), m[1] ? 'async' : 'plain')
            : body ? [body] : [],
          body };
      }
      m = e.match(/^(async\s+)?function\s*(\*)?\s*(?:[A-Za-z_$][\w$]*)?\s*\(([^()]*)\)\s*\{([\s\S]*)\}$/);
      if (m) {
        const kind = m[2] ? 'generator' : m[1] ? 'async' : 'plain';
        return { paramsText: m[3], kind, values: bodyValues(m[4], kind), body: m[4] };
      }
      return null;
    };
    const promiseVars = new Map();
    const iteratorVars = new Map();
    const containerVars = new Map(); /* name -> container exprs it was bound to */
    const noteVar = (map, name, source) => {
      if (!map.has(name)) map.set(name, []);
      if (!map.get(name).includes(source)) map.get(name).push(source);
    };
    const isPromiseExpr = (expr) => {
      const e = stripParens(expr);
      if (/^(?:(?:window|globalThis|self)\s*\.\s*)?Promise\s*(?:\?\.)?\s*(?:\.\s*(?:resolve|all|race|any|allSettled)|\[\s*['"`](?:resolve|all|race|any|allSettled)['"`]\s*\])\s*(?:\?\.)?\s*\(/.test(e)) return true;
      if (/^new\s+(?:(?:window|globalThis|self)\s*\.\s*)?Promise\s*\(/.test(e)) return true;
      const call = parseCall(e);
      if (!call) return promiseVars.has(e);
      const member = trailingMember(call.head);
      if (member && member.key === 'then') return true;
      if (/^[A-Za-z_$][\w$]*$/.test(call.head) &&
          (registry.get(call.head) || []).some((f) => f.kind === 'async')) return true;
      const fn = parseFunctionExpr(call.head);
      return Boolean(fn && fn.kind === 'async');
    };
    for (const m of text.matchAll(
        /(?<![\w$.])([A-Za-z_$][\w$]*)\s*=(?![=>])\s*([^\n;]{1,320})/g)) {
      const rhs = splitTopLevel(m[2], ',')[0].trim();
      if (/Promise|\.then\s*\(/.test(rhs) || isPromiseExpr(rhs)) {
        if (isPromiseExpr(rhs)) noteVar(promiseVars, m[1], rhs);
      }
      const call = parseCall(stripParens(rhs));
      if (call) {
        const member = trailingMember(call.head);
        const fnName = /^[A-Za-z_$][\w$]*$/.test(call.head) ? call.head
          : member ? member.key : null;
        if (fnName && (registry.get(fnName) || []).some((f) => f.kind === 'generator')) {
          noteVar(iteratorVars, m[1], rhs);
        }
      }
      if ((/^(?:\[|new\s+(?:Map|WeakMap|Set)\b|Array\s*\.\s*from\b|Object\s*\.\s*(?:values|entries|keys)\b)/.test(rhs) ||
          /groupBy|toReversed|toSorted|toSpliced|symmetricDifference|\.\s*(?:union|intersection|difference|with)\s*\(|Object\s*\.\s*(?:freeze|seal|preventExtensions|create)\s*\(/.test(rhs)) &&
          (containerVars.get(m[1]) || []).length < 4) {
        noteVar(containerVars, m[1], rhs);
      }
      if (/^[A-Za-z_$][\w$]*$/.test(rhs)) {
        if (containerVars.has(rhs)) {
          containerVars.get(rhs).forEach((src) => noteVar(containerVars, m[1], src));
        }
        if (promiseVars.has(rhs)) {
          promiseVars.get(rhs).forEach((s) => noteVar(promiseVars, m[1], s));
        }
        if (iteratorVars.has(rhs)) {
          iteratorVars.get(rhs).forEach((s) => noteVar(iteratorVars, m[1], s));
        }
      }
    }

    /* Round-16 delivery registries: class fields/getters/
     * constructor assignments, Promise.withResolvers pairs,
     * thenables, WeakRef targets. A field/getter/constructor
     * slot, a withResolvers promise resolved with the alias, a
     * thenable resolving it, and WeakRef.deref() all deliver
     * the same object as the direct spelling. */
    const classes = new Map();
    const parseClassBody = (body) => {
      const fields = new Map(); const methods = new Map();
      let ctor = null;
      let i = 0;
      const skipWs = () => { while (i < body.length && /[\s;]/.test(body[i])) i++; };
      while (i < body.length) {
        skipWs();
        if (i >= body.length) break;
        let isStatic = false; let isGetter = false;
        for (;;) {
          const mod = body.slice(i).match(/^(static|get|set|async)\s+(?=[A-Za-z_$#'"`])/);
          if (!mod) break;
          if (mod[1] === 'static') isStatic = true;
          if (mod[1] === 'get') isGetter = true;
          i += mod[0].length;
        }
        if (body[i] === '*') { i++; skipWs(); }
        const nameMatch = body.slice(i).match(
          /^(#?[A-Za-z_$][\w$]*)|^['"`]([^'"`]+)['"`]/);
        if (!nameMatch) { i++; continue; }
        const memberName = nameMatch[1] || nameMatch[2];
        i += nameMatch[0].length;
        while (i < body.length && /\s/.test(body[i])) i++;
        if (body[i] === '(') {
          const params = balancedInner(body, i, 600);
          if (!params) break;
          i = params.end + 1;
          while (i < body.length && /\s/.test(body[i])) i++;
          let methodBody = '';
          if (body[i] === '{') {
            const balanced = balancedInner(body, i, 6000);
            if (!balanced) break;
            methodBody = balanced.inner;
            i = balanced.end + 1;
          }
          if (memberName === 'constructor') {
            ctor = { paramsText: params.inner, body: methodBody };
          } else {
            methods.set(`${isStatic ? 'static:' : ''}${memberName}`,
              { paramsText: params.inner, body: methodBody, getter: isGetter });
          }
          continue;
        }
        if (body[i] === '=') {
          i++;
          const start = i;
          let depth = 0; let quote = null;
          for (; i < body.length; i++) {
            const ch = body[i];
            if (quote) { if (ch === quote && body[i - 1] !== '\\') quote = null; continue; }
            if (ch === '"' || ch === "'" || ch === '`') { quote = ch; continue; }
            if (ch === '(' || ch === '[' || ch === '{') depth++;
            else if (ch === ')' || ch === ']' || ch === '}') depth--;
            else if (depth === 0 && (ch === ';' || ch === '\n')) break;
          }
          fields.set(`${isStatic ? 'static:' : ''}${memberName}`,
            body.slice(start, i).trim());
          continue;
        }
        /* Bare field declaration: no value to deliver. */
      }
      return { fields, methods, ctor };
    };
    const noteClass = (name, extendsName, body) => {
      if (!name || classes.size > 200) return;
      const parsed = parseClassBody(body);
      parsed.extendsName = extendsName || null;
      if (!classes.has(name)) classes.set(name, []);
      if (classes.get(name).length < 4) classes.get(name).push(parsed);
    };
    for (const m of text.matchAll(
        /(?<![\w$.])class\s+([A-Za-z_$][\w$]*)(?:\s+extends\s+([A-Za-z_$][\w$]*))?\s*\{/g)) {
      const body = balancedInner(text, m.index + m[0].length - 1, 9000);
      if (body) noteClass(m[1], m[2], body.inner);
    }
    for (const m of text.matchAll(
        /(?<![\w$.])([A-Za-z_$][\w$]*)\s*=(?![=>])\s*class(?:\s+[A-Za-z_$][\w$]*)?(?:\s+extends\s+([A-Za-z_$][\w$]*))?\s*\{/g)) {
      const body = balancedInner(text, m.index + m[0].length - 1, 9000);
      if (body) noteClass(m[1], m[2], body.inner);
    }
    const instanceVars = new Map(); /* name -> [className] */
    for (const m of text.matchAll(
        /(?<![\w$.])([A-Za-z_$][\w$]*)\s*=(?![=>])\s*new\s+([A-Za-z_$][\w$]*)\s*\(/g)) {
      if (!classes.has(m[2])) continue;
      if (!instanceVars.has(m[1])) instanceVars.set(m[1], []);
      if (!instanceVars.get(m[1]).includes(m[2])) {
        instanceVars.get(m[1]).push(m[2]);
      }
    }
    const classMemberExprs = (baseExpr, key, depth = 0) => {
      if (depth > 4) return [];
      const base = stripParens(baseExpr);
      const out = [];
      const readClass = (className, isStatic, ctorArgs) => {
        for (const cls of classes.get(className) || []) {
          const slot = `${isStatic ? 'static:' : ''}${key}`;
          if (cls.fields.has(slot)) {
            out.push(cls.fields.get(slot));
          }
          const method = cls.methods.get(slot);
          if (method && method.getter) {
            for (const v of bodyValues(method.body, 'plain')) out.push(v);
          }
          if (!isStatic && cls.ctor) {
            const escKey = key.replace(/\$/g, '\\$');
            for (const am of cls.ctor.body.matchAll(new RegExp(
                `this\\s*\\.\\s*${escKey}\\s*=(?![=>])\\s*([^;\\n]{1,300})`, 'g'))) {
              out.push(substituteParams(
                splitTopLevel(am[1], ',')[0].trim(),
                cls.ctor.paramsText, ctorArgs || []));
            }
            /* Field initializers may read constructor params
             * through a parameter property spelling only via
             * this.*; direct field values above stand. */
          }
          if (cls.extendsName) readClass(cls.extendsName, isStatic, ctorArgs);
        }
      };
      let m = base.match(/^new\s+([A-Za-z_$][\w$]*)\s*\(([\s\S]*)\)$/);
      if (m && classes.has(m[1])) {
        readClass(m[1], false,
          m[2].trim() ? splitTopLevel(m[2], ',').map((a) => a.trim()) : []);
        return out;
      }
      if (/^[A-Za-z_$][\w$]*$/.test(base)) {
        if (instanceVars.has(base)) {
          instanceVars.get(base).forEach((c) => readClass(c, false, []));
          return out;
        }
        if (classes.has(base)) {
          readClass(base, true, []);
          return out;
        }
      }
      return out;
    };
    const withResolversPairs = [];
    for (const m of text.matchAll(
        /\{([^{}]{0,240})\}\s*=(?![=>])\s*(?:(?:window|globalThis|self)\s*\.\s*)?Promise\s*(?:(?:\?\.)?\.\s*withResolvers|(?:\?\.)?\s*\[\s*['"`]withResolvers['"`]\s*\])\s*(?:\?\.)?\s*\(\s*\)/g)) {
      const pair = { promiseNames: new Set(), resolveNames: new Set(),
        objectNames: new Set(), values: [] };
      for (const raw of splitTopLevel(m[1], ',')) {
        const kv = raw.trim().match(
          /^(promise|resolve|reject)\s*(?::\s*([A-Za-z_$][\w$]*))?$/);
        if (!kv) continue;
        const name = kv[2] || kv[1];
        if (kv[1] === 'promise') pair.promiseNames.add(name);
        if (kv[1] === 'resolve') pair.resolveNames.add(name);
      }
      if (pair.promiseNames.size) withResolversPairs.push(pair);
    }
    for (const m of text.matchAll(
        /(?<![\w$.])([A-Za-z_$][\w$]*)\s*=(?![=>])\s*(?:(?:window|globalThis|self)\s*\.\s*)?Promise\s*(?:(?:\?\.)?\.\s*withResolvers|(?:\?\.)?\s*\[\s*['"`]withResolvers['"`]\s*\])\s*(?:\?\.)?\s*\(\s*\)/g)) {
      withResolversPairs.push({ promiseNames: new Set(),
        resolveNames: new Set(), objectNames: new Set([m[1]]), values: [] });
    }
    for (const pair of withResolversPairs) {
      const collectResolve = (pattern) => {
        for (const m of text.matchAll(pattern)) {
          const args = balancedInner(text, m.index + m[0].length - 1, 800);
          if (!args) continue;
          const arg = splitTopLevel(args.inner, ',')[0].trim();
          if (arg && !pair.values.includes(arg)) pair.values.push(arg);
        }
      };
      for (const name of pair.resolveNames) {
        collectResolve(new RegExp(
          `(?<![\\w$.])${name.replace(/\$/g, '\\$')}\\s*(?:\\?\\.)?\\s*\\(`, 'g'));
      }
      for (const name of pair.objectNames) {
        collectResolve(new RegExp(
          `(?<![\\w$.])${name.replace(/\$/g, '\\$')}\\s*(?:\\?\\.)?\\.\\s*resolve\\s*(?:\\?\\.)?\\s*\\(`, 'g'));
      }
    }
    const weakRefVars = new Map(); /* name -> [target expr] */
    for (const m of text.matchAll(
        /(?<![\w$.])([A-Za-z_$][\w$]*)\s*=(?![=>])\s*new\s+(?:(?:window|globalThis|self)\s*\.\s*)?WeakRef\s*\(/g)) {
      const args = balancedInner(text, m.index + m[0].length - 1, 800);
      if (!args) continue;
      const target = splitTopLevel(args.inner, ',')[0].trim();
      if (!target) continue;
      if (!weakRefVars.has(m[1])) weakRefVars.set(m[1], []);
      if (!weakRefVars.get(m[1]).includes(target)) {
        weakRefVars.get(m[1]).push(target);
      }
    }
    const thenableVars = new Map(); /* name -> [object/class expr] */
    for (const m of text.matchAll(
        /(?<![\w$.])([A-Za-z_$][\w$]*)\s*=(?![=>])\s*\(?\s*(\{|new\s+[A-Za-z_$][\w$]*\s*\()/g)) {
      const near = text.slice(m.index, m.index + 900);
      if (!/\bthen\s*(?:\(|:)/.test(near) &&
          !(m[2].startsWith('new') &&
            classes.has(m[2].match(/new\s+([A-Za-z_$][\w$]*)/)[1]))) continue;
      const openAt = m.index + m[0].length - 1;
      const balanced = balancedInner(text, openAt, 1600);
      if (!balanced) continue;
      const expr = m[2] === '{'
        ? text.slice(openAt, balanced.end + 1)
        : text.slice(m.index + m[0].indexOf('new'), balanced.end + 1);
      if (m[2] === '{' && !/\bthen\s*(?:\(|:)/.test(expr)) continue;
      if (!thenableVars.has(m[1])) thenableVars.set(m[1], []);
      if (!thenableVars.get(m[1]).includes(expr)) {
        thenableVars.get(m[1]).push(expr);
      }
    }
    const thenableValues = (expr, depth = 0) => {
      if (depth > 4) return null;
      const e = stripParens(expr);
      if (/^[A-Za-z_$][\w$]*$/.test(e) && thenableVars.has(e)) {
        const out = thenableVars.get(e)
          .flatMap((s) => thenableValues(s, depth + 1) || []);
        return out.length ? out : null;
      }
      const resolveCalls = (paramsText, body) => {
        const resolveName = bareParam(paramList(paramsText)[0] || '');
        if (!resolveName) return [];
        const out = [];
        const esc = resolveName.replace(/\$/g, '\\$');
        for (const m of body.matchAll(new RegExp(
            `(?<![\\w$.])${esc}\\s*(?:\\?\\.)?\\s*\\(`, 'g'))) {
          const args = balancedInner(body, m.index + m[0].length - 1, 800);
          if (!args) continue;
          const arg = splitTopLevel(args.inner, ',')[0].trim();
          if (arg) out.push(arg);
        }
        return out;
      };
      if (e.startsWith('{') && e.endsWith('}')) {
        for (const raw of splitTopLevel(e.slice(1, -1), ',')) {
          const entry = raw.trim();
          let tm = entry.match(
            /^(?:async\s+)?then\s*\(\s*([^()]*)\s*\)\s*\{([\s\S]*)\}$/);
          if (tm) {
            const out = resolveCalls(tm[1], tm[2]);
            if (out.length) return out;
            continue;
          }
          tm = entry.match(/^then\s*:\s*([\s\S]*)$/);
          if (tm) {
            const fn = parseFunctionExpr(tm[1].trim());
            if (fn) {
              const out = resolveCalls(fn.paramsText, fn.body);
              if (out.length) return out;
            }
          }
        }
        return null;
      }
      const newClass = e.match(/^new\s+([A-Za-z_$][\w$]*)\s*\(/);
      const classNames = newClass ? [newClass[1]]
        : instanceVars.get(e) || [];
      const out = [];
      for (const className of classNames) {
        for (const cls of classes.get(className) || []) {
          const method = cls.methods.get('then');
          if (method && !method.getter) {
            out.push(...resolveCalls(method.paramsText, method.body));
          }
        }
      }
      return out.length ? out : null;
    };
    for (const pair of withResolversPairs) {
      for (const name of pair.promiseNames) {
        noteVar(promiseVars, name, `__withResolvers:${name}`);
      }
      for (const name of pair.objectNames) {
        noteVar(promiseVars, `${name}.promise`, `__withResolvers:${name}`);
      }
    }
    for (const m of text.matchAll(
        /(?<![\w$.])([A-Za-z_$][\w$]*)\s*=(?![=>])\s*([A-Za-z_$][\w$]*)\s*(?:\?\.)?\.\s*promise(?![\w$])/g)) {
      if (withResolversPairs.some((pair) => pair.objectNames.has(m[2]))) {
        noteVar(promiseVars, m[1], `__withResolvers:${m[2]}`);
      }
    }
    const callbackValues = (cb, inputExprs, depth) => {
      const e = stripParens(cb);
      let entries = [];
      if (/^[A-Za-z_$][\w$]*$/.test(e)) {
        entries = (registry.get(e) || []).filter((f) => f.kind !== 'generator');
      } else {
        const fn = parseFunctionExpr(e);
        if (fn && fn.kind !== 'generator') entries = [fn];
      }
      const out = [];
      for (const entry of entries) {
        for (const input of inputExprs.slice(0, 8)) {
          for (const value of entry.values) {
            if (out.length >= 32) return out;
            if (relevantValue(entry, value)) {
              out.push(substituteParams(value, entry.paramsText, [input]));
            }
          }
        }
      }
      return out;
    };
    const generatorYieldsOf = (baseExpr, depth = 0) => {
      if (depth > 4) return [];
      const base = stripParens(baseExpr);
      /* A receiver capture can carry the preceding generator
       * declaration (function* g() { yield b.style; }g()):
       * the call after the block close is the generator. */
      if (/function\s*\*/.test(base) && base.includes('}')) {
        const tail = base.slice(base.lastIndexOf('}') + 1).trim();
        if (tail && tail !== base) {
          const yields = generatorYieldsOf(tail, depth + 1);
          if (yields.length) return yields;
        }
      }
      if (/^[A-Za-z_$][\w$]*$/.test(base) && iteratorVars.has(base)) {
        return iteratorVars.get(base)
          .flatMap((s) => generatorYieldsOf(s, depth + 1));
      }
      const call = parseCall(base);
      if (!call) return [];
      const fn = parseFunctionExpr(call.head);
      if (fn && fn.kind === 'generator') {
        return fn.values.map((v) => substituteParams(v, fn.paramsText, call.args));
      }
      const member = trailingMember(call.head);
      const fnName = /^[A-Za-z_$][\w$]*$/.test(call.head) ? call.head
        : member ? member.key : null;
      if (!fnName) return [];
      return (registry.get(fnName) || [])
        .filter((f) => f.kind === 'generator').slice(0, 8)
        .flatMap((f) => f.values.filter((v) => relevantValue(f, v)).slice(0, 8).flatMap((v) => {
          const value = substituteParams(v, f.paramsText, call.args);
          /* yield* h() / yield* [b.dataset] yield the inner
           * iterable's values, not the iterable itself. */
          const inner = generatorYieldsOf(value, depth + 1);
          if (inner.length) return inner;
          const bare = stripParens(value);
          if (bare.startsWith('[') && bare.endsWith(']')) {
            return splitTopLevel(bare.slice(1, -1), ',')
              .map((x) => x.trim()).filter(Boolean);
          }
          return [value];
        }));
    };
    /* Items an iterable expression yields: an array/Set literal,
     * a Map's values (or [key, value] pairs in pair mode), a
     * bound container variable, .values()/.keys()/.entries(),
     * [Symbol.iterator]()/[Symbol.asyncIterator](), a generator
     * yield, Array.from (with its mapping callback), Object
     * .values/.entries, and map/filter/flatMap/slice/concat
     * results. Iteration delivers the same alias/element the
     * container holds, however it is spelled. */
    const iterableItems = (expr, mode = 'pair', depth = 0) => {
      if (depth > 5) return [];
      let e = stripParens(String(expr).trim().replace(/^await\s+/, ''));
      if (!e) return [];
      const unwrap = unwrapDelivery(e);
      if (unwrap) return iterableItems(unwrap, mode, depth + 1);
      if (/^[A-Za-z_$][\w$]*$/.test(e) && containerVars.has(e)) {
        return containerVars.get(e).slice(0, 4)
          .flatMap((src) => iterableItems(src, mode, depth + 1));
      }
      if (e.startsWith('[') && e.endsWith(']')) {
        const out = [];
        for (const raw of splitTopLevel(e.slice(1, -1), ',')) {
          const item = raw.trim();
          if (!item) continue;
          if (item.startsWith('...')) out.push(...iterableItems(item.slice(3), mode, depth + 1));
          else out.push(item);
        }
        return out.slice(0, 32);
      }
      let m = e.match(/^new\s+(?:(?:window|globalThis|self)\s*\.\s*)?(Map|WeakMap|Set)\s*\(\s*([\s\S]*)\s*\)$/);
      if (m) {
        const openAt = e.indexOf('(', e.indexOf(m[1]));
        const balanced = balancedInner(e, openAt, 6000);
        if (!balanced || balanced.end !== e.length - 1) m = null;
      }
      if (m) {
        const arg = stripParens(m[2].trim());
        if (!arg) return [];
        if (m[1] === 'Set') return iterableItems(arg, 'value', depth + 1);
        const pairs = iterableItems(arg, 'pair', depth + 1);
        if (mode === 'pair') return pairs;
        return pairs.map((pair) => {
          const bare = stripParens(pair);
          if (bare.startsWith('[') && bare.endsWith(']')) {
            const parts = splitTopLevel(bare.slice(1, -1), ',').map((x) => x.trim());
            if (parts.length >= 2) return mode === 'key' ? parts[0] : parts[1];
          }
          return pair;
        });
      }
      m = e.match(/^(?:(?:window|globalThis|self)\s*\.\s*)?Array\s*(?:(?:\?\.)?\.\s*from|(?:\?\.)?\s*\[\s*['"`]from['"`]\s*\])\s*(?:\?\.)?\s*\(\s*([\s\S]*)\s*\)$/);
      if (m) {
        const args = splitTopLevel(m[1], ',').map((a) => a.trim());
        const items = iterableItems(args[0] || '', 'value', depth + 1);
        if (args[1]) {
          const mapped = callbackValues(args[1], items, depth + 1);
          if (mapped.length) return mapped;
        }
        return items;
      }
      m = e.match(/^(?:(?:window|globalThis|self)\s*\.\s*)?Object\s*(?:(?:\?\.)?\.\s*(values|entries|keys)|(?:\?\.)?\s*\[\s*['"`](values|entries|keys)['"`]\s*\])\s*(?:\?\.)?\s*\(\s*([\s\S]*)\s*\)$/);
      if (m) {
        const kind = m[1] || m[2];
        const obj = stripParens(m[3].trim());
        if (obj.startsWith('{') && obj.endsWith('}')) {
          const out = [];
          for (const raw of splitTopLevel(obj.slice(1, -1), ',')) {
            const kv = raw.trim().match(/^(?:([A-Za-z_$][\w$]*)|['"`]([^'"`]+)['"`])\s*:\s*([\s\S]*)$/);
            if (!kv) continue;
            const key = kv[1] || kv[2];
            out.push(kind === 'keys' ? JSON.stringify(key)
              : kind === 'entries' ? `[${JSON.stringify(key)},${kv[3].trim()}]`
              : kv[3].trim());
          }
          return out;
        }
        return [];
      }
      const call = parseCall(e);
      if (call) {
        const member = trailingMember(call.head);
        if (member) {
          if (['symmetricDifference', 'union', 'intersection',
              'difference'].includes(member.key)) {
            const baseItems = iterableItems(member.base, 'value', depth + 1);
            const argItems = call.args.length
              ? iterableItems(call.args[0], 'value', depth + 1) : [];
            return [...baseItems, ...argItems].slice(0, 32);
          }
          if (['toReversed', 'toSorted'].includes(member.key)) {
            return iterableItems(member.base, 'value', depth + 1);
          }
          if (member.key === 'with' && call.args.length >= 2) {
            const items = iterableItems(member.base, 'value', depth + 1);
            const idx = Number(call.args[0].trim());
            if (Number.isInteger(idx) && items.length) {
              const copy = [...items];
              copy[idx < 0 ? copy.length + idx : idx] = call.args[1];
              return copy;
            }
            return [...items, call.args[1]];
          }
          if (member.key === 'toSpliced') {
            return [...iterableItems(member.base, 'value', depth + 1),
              ...call.args.slice(2)].slice(0, 32);
          }
          if (['values', 'keys', 'entries'].includes(member.key) && !call.args.length) {
            const want = member.key === 'values' ? 'value'
              : member.key === 'keys' ? 'key' : 'pair';
            const base = stripParens(member.base);
            /* An array's entries are [index, item]; its keys are
             * indices. A Map/Set/object container reads through
             * its own mode handling above. */
            if (base.startsWith('[') && base.endsWith(']')) {
              const items = iterableItems(base, 'value', depth + 1);
              return want === 'value' ? items
                : want === 'key' ? items.map((_, i) => String(i))
                : items.map((item, i) => `[${i},${item}]`);
            }
            return iterableItems(member.base, want, depth + 1);
          }
          if (['map', 'flatMap'].includes(member.key) && call.args.length) {
            const items = iterableItems(member.base, 'value', depth + 1);
            const mapped = callbackValues(call.args[0], items, depth + 1);
            if (member.key === 'map') return mapped;
            return mapped.flatMap((v) => {
              const bare = stripParens(v);
              return bare.startsWith('[') && bare.endsWith(']')
                ? iterableItems(bare, 'value', depth + 1) : [v];
            });
          }
          if (member.key === 'filter') {
            return iterableItems(member.base, 'value', depth + 1);
          }
          if (member.key === 'slice') {
            return iterableItems(member.base, 'value', depth + 1);
          }
          if (member.key === 'concat') {
            return [...iterableItems(member.base, 'value', depth + 1),
              ...call.args.flatMap((a) => iterableItems(a, 'value', depth + 1))];
          }
        }
        /* [Symbol.iterator]() / x[Symbol.asyncIterator]() */
        const iterHead = call.head.match(/^([\s\S]*?)\s*(?:\?\.)?\s*\[\s*Symbol\s*\.\s*(?:async)?[Ii]terator\s*\]$/);
        if (iterHead) return iterableItems(iterHead[1], mode, depth + 1);
      }
      const yields = generatorYieldsOf(e, depth + 1);
      if (yields.length) return yields;
      return [];
    };
    /* A Proxy forwards to its target and Object.create(proto)
     * reads/writes through the prototype object for this gate's
     * fail-closed reading (the review BLOCK form): the delivered
     * object is the target/proto expression. Proxy.revocable
     * (...).proxy likewise. */
    const unwrapDelivery = (expr) => {
      const e = stripParens(String(expr).trim());
      let m = e.match(/^new\s+(?:(?:window|globalThis|self)\s*\.\s*)?Proxy\s*\(\s*([\s\S]*)\s*\)$/);
      if (m) return splitTopLevel(m[1], ',')[0].trim();
      m = e.match(/^(?:(?:window|globalThis|self)\s*\.\s*)?Proxy\s*(?:\?\.)?\.\s*revocable\s*\(\s*([\s\S]*)\s*\)\s*(?:\?\.)?\.\s*proxy$/);
      if (m) return splitTopLevel(m[1], ',')[0].trim();
      m = e.match(/^(?:(?:window|globalThis|self)\s*(?:\?\.|\.))?Object\s*(?:(?:\?\.|\.)\s*(?:freeze|seal|preventExtensions)|(?:\?\.)?\s*\[\s*['"`](?:freeze|seal|preventExtensions)['"`]\s*\])\s*(?:\?\.)?\s*\(\s*([\s\S]*)\s*\)$/);
      if (m) return splitTopLevel(m[1], ',')[0].trim();
      m = e.match(/^(?:(?:window|globalThis|self)\s*\.\s*)?Object\s*(?:(?:\?\.)?\.\s*create|(?:\?\.)?\s*\[\s*['"`]create['"`]\s*\])\s*(?:\?\.)?\s*\(\s*([\s\S]*)\s*\)$/);
      if (m) {
        const args = splitTopLevel(m[1], ',').map((a) => a.trim());
        /* With a descriptor map the slots live in the second
         * argument; containerSlot reads them, so the whole
         * expression stays the container. */
        return args.length >= 2 ? e : args[0];
      }
      return null;
    };
    const promiseValueExprs = (expr, depth = 0) => {
      if (depth > 5) return null;
      const e = stripParens(expr);
      for (const pair of withResolversPairs) {
        if (pair.promiseNames.has(e) ||
            [...pair.objectNames].some((n) => e === `${n}.promise`)) {
          const out = pair.values.flatMap((v) =>
            promiseValueExprs(v, depth + 1) || [v]);
          return out.length ? out : null;
        }
      }
      const thenable = thenableValues(e, depth + 1);
      if (thenable) {
        return thenable.flatMap((v) =>
          promiseValueExprs(v, depth + 1) || [v]);
      }
      if (/^[A-Za-z_$][\w$]*$/.test(e) && promiseVars.has(e)) {
        const out = promiseVars.get(e).flatMap((src) => {
          if (src.startsWith('__withResolvers:')) {
            const name = src.slice('__withResolvers:'.length);
            const pair = withResolversPairs.find((x) =>
              x.promiseNames.has(name) || x.objectNames.has(name));
            return pair ? pair.values.flatMap((v) =>
              promiseValueExprs(v, depth + 1) || [v]) : [];
          }
          return promiseValueExprs(src, depth + 1) || [];
        });
        return out.length ? out : null;
      }
      const call = parseCall(e);
      if (!call) return null;
      const promiseMethod = call.head.match(
        /^(?:(?:window|globalThis|self)\s*\.\s*)?Promise\s*(?:\?\.)?\s*(?:\.\s*(resolve|all|race|any|allSettled)|\[\s*['"`](resolve|all|race|any|allSettled)['"`]\s*\])$/);
      if (promiseMethod) {
        const method = promiseMethod[1] || promiseMethod[2];
        const arg = call.args[0] || '';
        if (method === 'resolve') {
          return promiseValueExprs(arg, depth + 1) || [arg];
        }
        if (method === 'all') return [arg];
        if (method === 'allSettled') {
          const a = stripParens(arg);
          if (a.startsWith('[') && a.endsWith(']')) {
            const items = splitTopLevel(a.slice(1, -1), ',').map((x) => x.trim());
            return [`[${items.map((item) => `{value:${item}}`).join(',')}]`];
          }
          return [arg];
        }
        const a = stripParens(arg);
        if (a.startsWith('[') && a.endsWith(']')) {
          return splitTopLevel(a.slice(1, -1), ',').map((x) => x.trim())
            .flatMap((item) => promiseValueExprs(item, depth + 1) || [item]);
        }
        return [arg];
      }
      if (/^new\s+(?:(?:window|globalThis|self)\s*\.\s*)?Promise$/.test(call.head)) {
        const executor = parseFunctionExpr(call.args[0] || '');
        if (!executor) return null;
        const resolveName = bareParam(paramList(executor.paramsText)[0] || '');
        if (!resolveName) return null;
        const out = [];
        const esc = resolveName.replace(/\$/g, '\\$');
        for (const m of executor.body.matchAll(
            new RegExp(`(?<![\\w$.])${esc}\\s*(?:\\?\\.)?\\s*\\(`, 'g'))) {
          const args = balancedInner(executor.body, m.index + m[0].length - 1, 800);
          if (!args) continue;
          const arg = splitTopLevel(args.inner, ',')[0].trim();
          if (arg) out.push(...(promiseValueExprs(arg, depth + 1) || [arg]));
        }
        return out.length ? out : null;
      }
      const member = trailingMember(call.head);
      if (member && member.key === 'then') {
        const baseValues = promiseValueExprs(member.base, depth + 1);
        if (!baseValues || !call.args.length) return null;
        const out = callbackValues(call.args[0], baseValues, depth + 1);
        return out.length ? out : null;
      }
      if (/^[A-Za-z_$][\w$]*$/.test(call.head)) {
        const entries = (registry.get(call.head) || [])
          .filter((f) => f.kind === 'async');
        if (entries.length) return cappedValues(entries, call.args);
      }
      const fn = parseFunctionExpr(call.head);
      if (fn && fn.kind === 'async') {
        return fn.values.map((v) => substituteParams(v, fn.paramsText, call.args));
      }
      return null;
    };
    const containerSlot = (containerExpr, key) => {
      const c = stripParens(containerExpr);
      if (c.startsWith('[') && c.endsWith(']')) {
        const items = splitTopLevel(c.slice(1, -1), ',').map((x) => x.trim());
        const index = key === '-1' ? items.length - 1 : Number(key);
        return items[index] !== undefined ? items[index] : null;
      }
      if (c.startsWith('{') && c.endsWith('}')) {
        for (const raw of splitTopLevel(c.slice(1, -1), ',')) {
          const entry = raw.trim();
          const getter = entry.match(
            /^get\s+(?:([A-Za-z_$][\w$]*)|['"`]([^'"`]+)['"`])\s*\(\s*\)\s*\{\s*return\s+([\s\S]*?);?\s*\}$/);
          if (getter && (getter[1] || getter[2]) === key) {
            return getter[3].trim();
          }
          const kv = entry.match(
            /^(?:([A-Za-z_$][\w$]*)|['"`]([^'"`]+)['"`])\s*:\s*([\s\S]*)$/);
          if (kv && (kv[1] || kv[2]) === key) return kv[3].trim();
          if (/^[A-Za-z_$][\w$]*$/.test(entry) && entry === key) {
            return entry;
          }
        }
      }
      /* Object.create(proto, {d:{value:x}} / {d:{get(){return x}}}) */
      let m = c.match(/^(?:(?:window|globalThis|self)\s*\.\s*)?Object\s*(?:(?:\?\.)?\.\s*create|(?:\?\.)?\s*\[\s*['"`]create['"`]\s*\])\s*(?:\?\.)?\s*\(([\s\S]*)\)$/);
      if (m) {
        const args = splitTopLevel(m[1], ',').map((a) => a.trim());
        if (args.length >= 2) {
          const descriptors = stripParens(args[1]);
          if (descriptors.startsWith('{') && descriptors.endsWith('}')) {
            for (const raw of splitTopLevel(descriptors.slice(1, -1), ',')) {
              const kv = raw.trim().match(
                /^(?:([A-Za-z_$][\w$]*)|['"`]([^'"`]+)['"`])\s*:\s*([\s\S]*)$/);
              if (!kv || (kv[1] || kv[2]) !== key) continue;
              const descriptor = stripParens(kv[3].trim());
              if (descriptor.startsWith('{') && descriptor.endsWith('}')) {
                for (const draw of splitTopLevel(descriptor.slice(1, -1), ',')) {
                  const dentry = draw.trim();
                  const dgetter = dentry.match(
                    /^get\s*\(\s*\)\s*\{\s*return\s+([\s\S]*?);?\s*\}$/) ||
                    dentry.match(/^get\s*:\s*(?:function\s*)?\(\s*\)\s*(?:=>\s*)?\{?\s*(?:return\s+)?([\s\S]*?);?\s*\}?$/);
                  if (dgetter) return dgetter[1].trim();
                  const dkv = dentry.match(
                    /^(?:value|['"`]value['"`])\s*:\s*([\s\S]*)$/);
                  if (dkv) return dkv[1].trim();
                }
              }
            }
          }
        }
        return containerSlot(args[0], key);
      }
      /* Object.groupBy([x], () => 'k').k is the grouped array. */
      m = c.match(/^(?:(?:window|globalThis|self)\s*(?:\?\.|\.))?Object\s*(?:(?:\?\.|\.)\s*groupBy|(?:\?\.)?\s*\[\s*['"`]groupBy['"`]\s*\])\s*(?:\?\.)?\s*\(([\s\S]*)\)$/);
      if (m) {
        const items = iterableItems(
          splitTopLevel(m[1], ',')[0].trim(), 'value');
        if (items.length) return `[${items.join(',')}]`;
      }
      const classHits = classMemberExprs(c, key);
      if (classHits.length) return classHits[0];
      return null;
    };
    const deliveredExprs = (expr, depth = 0) => {
      if (depth > 5) return [];
      const e = stripParens(expr);
      if (!e) return [];
      if (/^await\s+/.test(e)) {
        const inner = e.replace(/^await\s+/, '').trim();
        const promised = promiseValueExprs(inner, depth + 1);
        if (promised) return promised;
        const innerDelivered = deliveredExprs(inner, depth + 1);
        return innerDelivered.length ? innerDelivered : [inner];
      }
      const nextValue = e.match(
        /^([\s\S]*?)\s*(?:\?\.)?\.\s*next\s*(?:\?\.)?\s*\(\s*\)\s*(?:(?:\?\.)?\.\s*value|(?:\?\.)?\s*\[\s*['"`]value['"`]\s*\])$/);
      if (nextValue) {
        const items = iterableItems(nextValue[1], 'pair', depth + 1);
        if (items.length) return items;
        return generatorYieldsOf(nextValue[1], depth + 1);
      }
      const unwrapped = unwrapDelivery(e);
      if (unwrapped) {
        const inner = deliveredExprs(unwrapped, depth + 1);
        return inner.length ? inner : [unwrapped];
      }
      const nextCall = e.match(
        /^([\s\S]*?)\s*(?:\?\.)?\.\s*next\s*(?:\?\.)?\s*\(\s*\)$/);
      if (nextCall) {
        const items = iterableItems(nextCall[1], 'pair', depth + 1);
        const yields = items.length ? items
          : generatorYieldsOf(nextCall[1], depth + 1);
        if (yields.length) return yields.map((y) => `{value:${y}}`);
      }
      if (e.startsWith('[') && e.endsWith(']')) {
        const items = splitTopLevel(e.slice(1, -1), ',').map((x) => x.trim());
        if (items.length === 1 && items[0].startsWith('...')) {
          const yields = generatorYieldsOf(items[0].slice(3), depth + 1);
          if (yields.length) return [`[${yields.join(',')}]`];
        }
      }
      const call = parseCall(e);
      if (call) {
        if (isPromiseExpr(e)) return [];
        if (/^(?:(?:window|globalThis|self)\s*\.\s*)?Array\s*(?:\.\s*from|\[\s*['"`]from['"`]\s*\])$/.test(call.head)) {
          const items = iterableItems(e, 'value', depth + 1);
          if (items.length) return [`[${items.join(',')}]`];
          const yields = generatorYieldsOf(call.args[0] || '', depth + 1);
          if (yields.length) return [`[${yields.join(',')}]`];
          const inner = deliveredExprs(call.args[0] || '', depth + 1);
          if (inner.length) return inner;
        }
        const iterMember = trailingMember(call.head);
        if (iterMember && iterMember.key === 'deref') {
          const base = stripParens(iterMember.base);
          const weak = base.match(
            /^new\s+(?:(?:window|globalThis|self)\s*\.\s*)?WeakRef\s*\(([\s\S]*)\)$/);
          if (weak) return [splitTopLevel(weak[1], ',')[0].trim()];
          if (/^[A-Za-z_$][\w$]*$/.test(base) && weakRefVars.has(base)) {
            return weakRefVars.get(base);
          }
          const bases = deliveredExprs(iterMember.base, depth + 1);
          if (bases.length) return bases;
        }
        if (iterMember && iterMember.key === 'cloneNode') {
          return [iterMember.base];
        }
        if (iterMember && ['importNode', 'adoptNode'].includes(iterMember.key)) {
          return call.args.length ? [call.args[0]] : [];
        }
        if (iterMember && ['symmetricDifference', 'union', 'intersection',
            'difference', 'toReversed', 'toSorted', 'toSpliced',
            'with'].includes(iterMember.key)) {
          const items = iterableItems(e, 'value', depth + 1);
          if (items.length) return [`[${items.join(',')}]`];
        }
        if (iterMember && iterMember.key === 'get' &&
            /groupBy/.test(iterMember.base)) {
          const groupCall = parseCall(stripParens(iterMember.base));
          if (groupCall && groupCall.args.length) {
            const items = iterableItems(groupCall.args[0], 'value', depth + 1);
            if (items.length) return [`[${items.join(',')}]`];
          }
        }
        if (iterMember && ['find', 'findLast'].includes(iterMember.key)) {
          const items = iterableItems(iterMember.base, 'value', depth + 1);
          if (items.length) return items;
        }
        if (iterMember && ['map', 'filter', 'flatMap', 'slice', 'concat',
            'values', 'keys', 'entries'].includes(iterMember.key)) {
          const items = iterableItems(e, 'pair', depth + 1);
          if (items.length) return [`[${items.join(',')}]`];
        }
        const member = trailingMember(call.head);
        if (member && ['at', 'pop', 'shift'].includes(member.key)) {
          const plainItems = iterableItems(member.base, 'value', depth + 1);
          if (plainItems.length) {
            if (member.key === 'at') {
              const idx = Number((call.args[0] || '0').trim());
              const hit = plainItems.at(idx);
              return hit !== undefined ? [hit] : plainItems;
            }
            return plainItems;
          }
          const bases = deliveredExprs(member.base, depth + 1);
          const out = [];
          for (const base of bases) {
            if (member.key === 'at') {
              const slot = containerSlot(base, (call.args[0] || '0').trim());
              if (slot) out.push(slot);
            } else {
              const c = stripParens(base);
              if (c.startsWith('[') && c.endsWith(']')) {
                const items = splitTopLevel(c.slice(1, -1), ',')
                  .map((x) => x.trim()).filter(Boolean);
                out.push(...items);
              }
            }
          }
          if (out.length) return out;
        }
        if (/^[A-Za-z_$][\w$]*$/.test(call.head)) {
          const entries = (registry.get(call.head) || [])
            .filter((f) => f.kind === 'plain');
          if (entries.length) return cappedValues(entries, call.args);
        }
        const fn = parseFunctionExpr(call.head);
        if (fn && fn.kind === 'plain') {
          return fn.values.map((v) =>
            substituteParams(v, fn.paramsText, call.args));
        }
      }
      const member = trailingMember(e);
      if (member) {
        const classHits = classMemberExprs(member.base, member.key);
        if (classHits.length) return classHits;
        const directSlot = containerSlot(member.base, member.key);
        if (directSlot && /groupBy|Object\s*\.\s*create/.test(member.base)) {
          return [directSlot];
        }
        const bases = deliveredExprs(member.base, depth + 1);
        const out = [];
        for (const base of bases) {
          const slot = containerSlot(base, member.key);
          if (slot) out.push(slot);
          else if (/^[A-Za-z_$][\w$]*$/.test(stripParens(base))) {
            out.push(`${stripParens(base)}.${member.key}`);
          }
        }
        if (out.length) return out;
      }
      return [];
    };
    const receiverBefore = (index) => {
      let pos = index;
      for (let guard = 0; guard < 12; guard++) {
        while (pos > 0 && /\s/.test(text[pos - 1])) pos--;
        if (pos > 0 && (text[pos - 1] === ')' || text[pos - 1] === ']')) {
          let depth = 0; let quote = null; let openAt = -1;
          for (let k = pos - 1; k >= 0 && k >= index - 900; k--) {
            const ch = text[k];
            if (quote) {
              if (ch === quote && text[k - 1] !== '\\') quote = null;
              continue;
            }
            if (ch === '"' || ch === "'" || ch === '`') { quote = ch; continue; }
            if (ch === ')' || ch === ']') depth++;
            else if (ch === '(' || ch === '[') {
              depth--;
              if (depth === 0) { openAt = k; break; }
            }
          }
          if (openAt === -1) break;
          pos = openAt;
        }
        let extended = false;
        while (pos > 0 && /[\w$.]/.test(text[pos - 1])) { pos--; extended = true; }
        if (pos > 0 && text[pos - 1] === ']') {
          let depth = 0; let quote = null; let openAt = -1;
          for (let k = pos - 1; k >= 0 && k >= index - 900; k--) {
            const ch = text[k];
            if (quote) {
              if (ch === quote && text[k - 1] !== '\\') quote = null;
              continue;
            }
            if (ch === '"' || ch === "'" || ch === '`') { quote = ch; continue; }
            if (ch === ']') depth++;
            else if (ch === '[') {
              depth--;
              if (depth === 0) { openAt = k; break; }
            }
          }
          if (openAt !== -1) {
            pos = openAt;
            while (pos > 0 && /[\w$.]/.test(text[pos - 1])) pos--;
            extended = true;
          }
        }
        if (pos >= 2 && text.slice(pos - 2, pos) === '?.') { pos -= 2; extended = true; }
        if (text.slice(Math.max(0, pos - 4), pos) === 'new ') pos -= 4;
        if (!extended) break;
        while (pos > 0 && /\s/.test(text[pos - 1])) pos--;
        if (!(pos > 0 && (text[pos - 1] === ')' || text[pos - 1] === ']'))) break;
      }
      return text.slice(pos, index).trim();
    };
    let thenBindingsCache = null;
    const thenBindings = () => {
      if (thenBindingsCache) return thenBindingsCache;
      const out = [];
      const seen = new Set();
      const pushBinding = (paramsText, argExprs) => {
        const key = `${paramsText}\0${argExprs.join('\0')}`;
        if (seen.has(key)) return;
        seen.add(key);
        out.push({ paramsText, argExprs });
      };
      for (const m of text.matchAll(
          /\s*(?:\?\.)?\.\s*then\s*(?:\?\.)?\s*\(|\s*(?:\?\.)?\s*\[\s*['"`]then['"`]\s*\]\s*(?:\?\.)?\s*\(/g)) {
        const receiver = receiverBefore(m.index);
        if (!receiver) continue;
        const values = promiseValueExprs(receiver);
        if (!values || !values.length) continue;
        const args = balancedInner(text, m.index + m[0].length - 1, 1600);
        if (!args) continue;
        const cb = splitTopLevel(args.inner, ',')[0].trim();
        if (/^[A-Za-z_$][\w$]*$/.test(cb)) {
          for (const entry of registry.get(cb) || []) {
            if (entry.kind !== 'generator') {
              pushBinding(entry.paramsText, values);
            }
          }
          continue;
        }
        const fn = parseFunctionExpr(cb);
        if (fn && fn.kind !== 'generator') {
          pushBinding(fn.paramsText, values);
        }
      }
      thenBindingsCache = out;
      return out;
    };
    let callBindingsCache = null;
    const callBindings = () => {
      if (callBindingsCache) return callBindingsCache;
      const out = [];
      /* Scope-blind one-letter names in a bundle have many
       * same-shaped entries; identical param/arg bindings
       * bind identically, so keep one. */
      const seen = new Set();
      for (const m of text.matchAll(/(?<![\w$.])([A-Za-z_$][\w$]*)\s*(?:\?\.)?\s*\(/g)) {
        const entries = registry.get(m[1]);
        if (!entries) continue;
        const before = text.slice(Math.max(0, m.index - 24), m.index);
        if (/\bfunction\s*\*?\s*$/.test(before) || /\basync\s+$/.test(before)) continue;
        const args = balancedInner(text, m.index + m[0].length - 1, 700);
        if (!args) continue;
        const after = text.slice(args.end + 1, args.end + 24);
        if (/^\s*\{/.test(after) && /[{,;]\s*$/.test(before)) continue;
        for (const entry of entries) {
          if (entry.kind !== 'generator') {
            const key = `${entry.paramsText}\0${args.inner}`;
            if (seen.has(key)) continue;
            seen.add(key);
            out.push({ paramsText: entry.paramsText, argsText: args.inner,
              body: entry.body || '' });
          }
        }
      }
      callBindingsCache = out;
      return out;
    };
    /* Iteration/callback parameter bindings: for-of/for-await
     * over a container or generator, Array/Map/Set forEach and
     * the map/filter/find/some/every/flatMap callback family,
     * Array.from's mapping callback, and reduce's item
     * parameter. The parameter is the held alias/element
     * exactly like a .then parameter is. */
    let iterationBindingsCache = null;
    const iterationBindings = () => {
      if (iterationBindingsCache) return iterationBindingsCache;
      const out = []; const seen = new Set();
      const relevant = (item) =>
        /dataset|classList|\.style\b|Proxy|Object\s*\.\s*(?:create|freeze|seal)|WeakRef|cloneNode|importNode|adoptNode/.test(item) ||
        /^[A-Za-z_$][\w$]*$/.test(item.trim()) ||
        /^[A-Za-z_$][\w$]*(?:\s*(?:\?\.)?\.\s*[A-Za-z_$][\w$]*)+$/.test(item.trim()) ||
        /^\[/.test(item.trim());
      const pushBinding = (paramsText, argExprs) => {
        const items = [...new Set(argExprs.filter((x) => x && relevant(x)))].slice(0, 16);
        if (!items.length || !paramsText) return;
        const key = `${paramsText}\0${items.join('\0')}`;
        if (seen.has(key)) return;
        seen.add(key);
        out.push({ paramsText, argExprs: items });
      };
      const cbParams = (cb) => {
        const e = stripParens(String(cb || '').trim());
        if (/^[A-Za-z_$][\w$]*$/.test(e)) {
          return (registry.get(e) || []).filter((f) => f.kind !== 'generator')
            .map((f) => f.paramsText);
        }
        const fn = parseFunctionExpr(e);
        return fn && fn.kind !== 'generator' ? [fn.paramsText] : [];
      };
      /* for (const d of [b.dataset]) / for await (const d of g()) */
      for (const m of text.matchAll(/\bfor\s*(?:await\s*)?\(/g)) {
        const openAt = m.index + m[0].length - 1;
        const balanced = balancedInner(text, openAt, 900);
        if (!balanced) continue;
        const head = balanced.inner;
        const ofMatch = head.match(/^\s*(?:(?:const|let|var)\s+)?([\s\S]*?)\s+of\s+([\s\S]*)$/);
        if (!ofMatch) continue;
        const pattern = ofMatch[1].trim();
        if (!/^(?:[A-Za-z_$][\w$]*|\{[\s\S]*\}|\[[\s\S]*\])$/.test(pattern)) continue;
        pushBinding(pattern, iterableItems(ofMatch[2], 'pair'));
      }
      /* [b.dataset].forEach(d => ...) and the callback family */
      for (const m of text.matchAll(
          /\s*(?:\?\.)?\.\s*(forEach|map|filter|flatMap|find|findLast|some|every|reduce|reduceRight)\s*(?:\?\.)?\s*\(|\s*(?:\?\.)?\s*\[\s*['"`](forEach|map|filter|flatMap|find|findLast|some|every|reduce|reduceRight)['"`]\s*\]\s*(?:\?\.)?\s*\(/g)) {
        const method = m[1] || m[2];
        const receiver = receiverBefore(m.index);
        if (!receiver || receiver.length > 500) continue;
        if (!/dataset|classList|\.style\b|\[|Map|Set|values|entries|Array|Object|symmetricDifference|union|intersection|difference|toReversed|toSorted|toSpliced|groupBy/.test(receiver) &&
            !containerVars.has(receiver.trim())) continue;
        const items = [...iterableItems(receiver, 'value'),
          ...iterableItems(receiver, 'pair')];
        if (!items.length) continue;
        const args = balancedInner(text, m.index + m[0].length - 1, 1600);
        if (!args) continue;
        const cb = splitTopLevel(args.inner, ',')[0].trim();
        for (const paramsText of cbParams(cb)) {
          if (method === 'reduce' || method === 'reduceRight') {
            pushBinding(paramsText, items.map((item) => `null,${item}`));
          } else {
            pushBinding(paramsText, items);
          }
        }
      }
      /* Array.from([b.dataset], d => ...) */
      for (const m of text.matchAll(
          /(?:(?:window|globalThis|self)\s*\.\s*)?Array\s*(?:(?:\?\.)?\.\s*from|(?:\?\.)?\s*\[\s*['"`]from['"`]\s*\])\s*(?:\?\.)?\s*\(/g)) {
        const args = balancedInner(text, m.index + m[0].length - 1, 1600);
        if (!args) continue;
        const parts = splitTopLevel(args.inner, ',').map((a) => a.trim());
        if (parts.length < 2) continue;
        const items = iterableItems(parts[0], 'value');
        for (const paramsText of cbParams(parts[1])) pushBinding(paramsText, items);
      }
      iterationBindingsCache = out;
      return out;
    };
    /* Event/message parameter bindings: a CustomEvent detail
     * and a MessageChannel/postMessage data payload deliver
     * the same alias/element to the listener parameter:
     * addEventListener('x', e => { e.detail.evil = '1' }) with
     * dispatchEvent(new CustomEvent('x', {detail: b.dataset})),
     * port.onmessage = e => { e.data.evil = '1' } with
     * port.postMessage(b.dataset). Event names match when both
     * are literal; a computed name binds fail-closed. */
    let eventBindingsCache = null;
    const eventBindings = () => {
      if (eventBindingsCache) return eventBindingsCache;
      const out = []; const seen = new Set();
      if (!/CustomEvent|MessageEvent|MessageChannel|postMessage|onmessage/.test(text)) {
        eventBindingsCache = out; return out;
      }
      const relevant = (item) =>
        /dataset|classList|\.style\b|Proxy|Object\s*\.\s*create/.test(item) ||
        /^[A-Za-z_$][\w$]*$/.test(item.trim());
      const pushBinding = (paramsText, argExprs) => {
        const items = [...new Set(argExprs)].slice(0, 16);
        if (!items.length || !paramsText) return;
        const key = `${paramsText}\0${items.join('\0')}`;
        if (seen.has(key)) return;
        seen.add(key);
        out.push({ paramsText, argExprs: items });
      };
      const cbParams = (cb) => {
        const e = stripParens(String(cb || '').trim());
        if (/^[A-Za-z_$][\w$]*$/.test(e)) {
          return (registry.get(e) || []).filter((f) => f.kind !== 'generator')
            .map((f) => f.paramsText);
        }
        const fn = parseFunctionExpr(e);
        return fn && fn.kind !== 'generator' ? [fn.paramsText] : [];
      };
      const literalName = (expr) => {
        const q = String(expr || '').trim().match(/^(['"`])((?:(?!\1)[^\\]|\\.)*)\1$/);
        return q ? q[2] : null;
      };
      const detailByEvent = new Map(); /* name|null -> [expr] */
      const dataExprs = [];
      for (const m of text.matchAll(
          /new\s+(?:(?:window|globalThis|self)\s*\.\s*)?(CustomEvent|MessageEvent)\s*(?:\?\.)?\s*\(/g)) {
        const args = balancedInner(text, m.index + m[0].length - 1, 900);
        if (!args) continue;
        const parts = splitTopLevel(args.inner, ',').map((a) => a.trim());
        const name = literalName(parts[0]);
        const init = stripParens(parts[1] || '');
        if (!init.startsWith('{')) continue;
        for (const raw of splitTopLevel(init.slice(1, -1), ',')) {
          const kv = raw.trim().match(/^(?:(detail|data)|['"`](detail|data)['"`])\s*:\s*([\s\S]*)$/);
          if (!kv || !relevant(kv[3].trim())) continue;
          const key = kv[1] || kv[2];
          if (m[1] === 'MessageEvent' || key === 'data') dataExprs.push(kv[3].trim());
          else {
            if (!detailByEvent.has(name)) detailByEvent.set(name, []);
            detailByEvent.get(name).push(kv[3].trim());
          }
        }
      }
      for (const m of text.matchAll(/\s*(?:\?\.)?\.\s*postMessage\s*(?:\?\.)?\s*\(|\s*(?:\?\.)?\s*\[\s*['"`]postMessage['"`]\s*\]\s*(?:\?\.)?\s*\(|(?<![\w$.])postMessage\s*(?:\?\.)?\s*\(/g)) {
        const args = balancedInner(text, m.index + m[0].length - 1, 900);
        if (!args) continue;
        const arg = splitTopLevel(args.inner, ',')[0].trim();
        if (arg && relevant(arg)) dataExprs.push(arg);
      }
      const bindListener = (name, cb) => {
        const argExprs = [];
        if (name === 'message' || name === null) {
          dataExprs.forEach((d) => argExprs.push(`{data:${d}}`));
        }
        for (const [eventName, details] of detailByEvent) {
          if (name === null || eventName === null || eventName === name) {
            details.forEach((d) => argExprs.push(`{detail:${d}}`));
          }
        }
        if (!argExprs.length) return;
        for (const paramsText of cbParams(cb)) pushBinding(paramsText, argExprs);
      };
      for (const m of text.matchAll(
          /\s*(?:\?\.)?\.\s*addEventListener\s*(?:\?\.)?\s*\(|\s*(?:\?\.)?\s*\[\s*['"`]addEventListener['"`]\s*\]\s*(?:\?\.)?\s*\(|(?<![\w$.])addEventListener\s*(?:\?\.)?\s*\(/g)) {
        const args = balancedInner(text, m.index + m[0].length - 1, 1600);
        if (!args) continue;
        const parts = splitTopLevel(args.inner, ',').map((a) => a.trim());
        if (parts.length < 2) continue;
        bindListener(literalName(parts[0]), parts[1]);
      }
      for (const m of text.matchAll(
          /(?:\s*(?:\?\.)?\.\s*on(message|[A-Za-z_$][\w$]*)|(?<![\w$.])on(message|[A-Za-z_$][\w$]*))\s*=(?!=)\s*/g)) {
        const rest = text.slice(m.index + m[0].length, m.index + m[0].length + 700);
        const cbMatch = rest.match(/^(?:async\s*)?(?:\([^()]*\)|[A-Za-z_$][\w$]*)\s*=>|^function\s*(?:[A-Za-z_$][\w$]*)?\s*\([^()]*\)\s*\{|^[A-Za-z_$][\w$]*/);
        if (!cbMatch) continue;
        /* Capture the whole callback expression text. */
        let cb = rest;
        const semi = rest.search(/;\s*(?:\n|$)/);
        if (semi !== -1) cb = rest.slice(0, semi);
        const handlerName = m[1] || m[2];
        bindListener(handlerName === 'message' ? 'message' : handlerName, cb.trim());
      }
      eventBindingsCache = out;
      return out;
    };
    const deliveredSignal = (expr) => {
      const e = String(expr);
      if (/Promise|\bawait\b|\.next\s*\(|^\[\s*\.\.\./.test(e)) return true;
      if (/Proxy|Object\s*\.\s*(?:create|freeze|seal|preventExtensions)|Symbol\s*\.\s*(?:async)?[Ii]terator|\.\s*(?:find|findLast)\s*\(/.test(e)) return true;
      if (/WeakRef|\.\s*deref\s*\(|groupBy|toReversed|toSorted|toSpliced|symmetricDifference|\.\s*(?:union|intersection|difference|with|cloneNode|importNode|adoptNode)\s*\(|arguments\s*\[/.test(e)) return true;
      if (/\bArray\s*\.\s*from\s*\(|\bObject\s*\.\s*(?:values|entries|keys)\s*\(|new\s+(?:(?:window|globalThis|self)\s*\.\s*)?(?:Set|Map|WeakMap)\s*\(|\.\s*(?:map|flatMap|filter|slice|concat|values|keys|entries)\s*\(/.test(e)) return true;
      const member = trailingMember(stripParens(e));
      if (member && classMemberExprs(member.base, member.key).length) {
        return true;
      }
      if (/^[A-Za-z_$][\w$]*$/.test(stripParens(e)) &&
          (thenableVars.has(stripParens(e)) ||
            withResolversPairs.some((pair) =>
              pair.promiseNames.has(stripParens(e))))) return true;
      const call = parseCall(stripParens(e));
      return Boolean(call && /^[A-Za-z_$][\w$]*$/.test(call.head) &&
        registry.has(call.head));
    };
    const result = { deliveredExprs, promiseValueExprs, thenBindings,
      callBindings, iterationBindings, eventBindings, deliveredSignal,
      hasFunction: (name) => registry.has(name),
      hasClass: (name) => classes.has(name),
      hasInstance: (name) => instanceVars.has(name),
      classMemberExprs };
    /* Bounded hard: a bundle registry plus its call
     * bindings is tens of MB, and a census collect/scan
     * pair must not retain a shelf of them. Rebuilding a
     * registry is cheaper than the heap it would hold. */
    if (deliveryToolsCache.size >= 2) {
      deliveryToolsCache.delete(deliveryToolsCache.keys().next().value);
    }
    deliveryToolsCache.set(text, result);
    return result;
  };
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
    /* A regex-literal read starts with / and must not be
     * tokenised as division: /20px/.exec('20px')[0]. */
    if (/^\//.test(expr) || /^new\s+(?:(?:window|globalThis|self)\s*\.\s*)?RegExp\b/.test(expr)) {
      const vals = literalAtom(expr, consts, objects);
      if (vals !== null) return [...new Set(vals)];
      /* /20/.source + 'px': the regex read is the head atom of
       * a concat, not division. */
      const head = expr.match(/^(\/(?:\\.|[^\/\\\n])+\/[a-z]*(?:\s*(?:\?\.)?\.\s*(?:source|flags)|\s*(?:\?\.)?\.\s*(?:exec|match)\s*\([^()]*\)\s*(?:\[\s*[0-9]+\s*\]|\s*(?:\?\.)?\.\s*groups\s*(?:\.\s*[A-Za-z_$][\w$]*|\[\s*(?:'[^']*'|"[^"]*")\s*\]))))\s*\+([\s\S]*)$/);
      if (head) {
        const headVals = literalAtom(head[1], consts, objects);
        const restVals = literalValues(head[2].trim(), consts, objects);
        if (headVals && restVals) {
          return [...new Set(headVals.flatMap((a) =>
            restVals.map((b) => String(a) + String(b))))];
        }
      }
      return null;
    }
    /* Binary arithmetic with JS semantics: (10+10)+'px' and
     * 10+10+'px' are '20px', not '1010px'; '20'+'px' concatenates.
     * A bound numeric-looking value is treated as a number in
     * arithmetic (the smaller, fail-closed reading). */
    const typedAtom = (part) => {
      const vals = literalAtom(part.trim(), consts, objects);
      if (vals === null) return null;
      const stringForm = /^String\s*\(/.test(part.trim());
      const numericForm = !stringForm && (/^[+-]?(?:0[xX][0-9a-fA-F_]+|0[bB][01_]+|0[oO][0-7_]+|[0-9][0-9_]*(?:\.[0-9_]*)?(?:[eE][+-]?[0-9_]+)?|\.[0-9]+)n?$/.test(part.trim()) ||
        /^(?:Number|parseInt|parseFloat|BigInt|Math\.|new\s+(?:Number|BigInt)\b)/.test(part.trim()) ||
        /^\(\s*[+-]?[0-9]/.test(part.trim()));
      return vals.map((v) => ({
        v,
        num: !stringForm && (numericForm ||
          /^[+-]?[0-9]*\.?[0-9]+(?:e[+-]?[0-9]+)?$/.test(String(v).trim())),
      }));
    };
    const tokens = [];
    {
      let depth = 0; let quote = null; let cur = '';
      const pushAtom = () => { if (cur.trim()) tokens.push({ atom: cur.trim() }); cur = ''; };
      for (let i = 0; i < expr.length; i++) {
        const ch = expr[i];
        if (quote) { cur += ch; if (ch === '\\') { cur += expr[++i] || ''; } else if (ch === quote) quote = null; continue; }
        if (ch === '"' || ch === "'" || ch === '`') { quote = ch; cur += ch; continue; }
        if (ch === '(' || ch === '[' || ch === '{') depth++;
        if (ch === ')' || ch === ']' || ch === '}') depth--;
        if (depth === 0 && cur.trim() && !/[eE]$/.test(cur.trim()) &&
            !/[+\-*/%|&^(,~]$/.test(cur.trim())) {
          const multi = expr.startsWith('>>>', i) ? '>>>'
            : expr.startsWith('<<', i) ? '<<'
            : expr.startsWith('>>', i) ? '>>' : null;
          if (multi) { pushAtom(); tokens.push({ op: multi }); i += multi.length - 1; continue; }
          if ('+-*/%|&^'.includes(ch) &&
              !(ch === '|' && expr[i + 1] === '|') &&
              !(ch === '&' && expr[i + 1] === '&')) {
            pushAtom(); tokens.push({ op: ch }); continue;
          }
        }
        cur += ch;
      }
      pushAtom();
    }
    if (!tokens.some((t) => t.op) && !/^[+~!-]/.test(expr)) {
      const vals = literalAtom(expr, consts, objects);
      return vals === null ? null : [...new Set(vals)];
    }
    let pos = 0;
    const combine = (left, op, right) => {
      const out = [];
      for (const a of left) for (const b of right) {
        if (op === '+' && (!a.num || !b.num)) out.push({ v: String(a.v) + String(b.v), num: false });
        else {
          const n = op === '+' ? Number(a.v) + Number(b.v)
            : op === '-' ? Number(a.v) - Number(b.v)
            : op === '*' ? Number(a.v) * Number(b.v)
            : op === '/' ? Number(a.v) / Number(b.v)
            : op === '%' ? Number(a.v) % Number(b.v)
            : op === '|' ? Number(a.v) | Number(b.v)
            : op === '&' ? Number(a.v) & Number(b.v)
            : op === '^' ? Number(a.v) ^ Number(b.v)
            : op === '<<' ? Number(a.v) << Number(b.v)
            : op === '>>' ? Number(a.v) >> Number(b.v)
            : Number(a.v) >>> Number(b.v);
          if (!Number.isFinite(n)) return null;
          out.push({ v: String(n), num: true });
        }
      }
      return out.length > 16 ? null : out;
    };
    const parseFactor = () => {
      const t = tokens[pos++];
      if (!t || !t.atom) return null;
      let part = t.atom;
      /* A unary chain converts right-to-left: +'20' is 20,
       * ~-21 is 20, ~~20.9 is 20, -~19 is 20. */
      const unaryOps = [];
      for (;;) {
        const unary = part.match(/^([+\-~!])\s*([\s\S]*)$/);
        if (!unary || !unary[2].trim()) break;
        unaryOps.push(unary[1]);
        part = unary[2];
      }
      const vals = typedAtom(part);
      if (vals === null) return null;
      if (!unaryOps.length) return vals;
      return vals.map((x) => {
        let cur = x;
        for (let i = unaryOps.length - 1; i >= 0; i--) {
          const op = unaryOps[i];
          if (op === '!') {
            const truthy = cur.num ? Number(cur.v) !== 0 : String(cur.v) !== '';
            cur = { v: String(!truthy), num: false };
          } else if (op === '~') {
            cur = { v: String(~Number(cur.v)), num: true };
          } else {
            cur = { v: String((op === '-' ? -1 : 1) * Number(cur.v)), num: true };
          }
        }
        return cur;
      });
    };
    const parseTerm = () => {
      let left = parseFactor();
      while (left && tokens[pos] && ['*', '/', '%'].includes(tokens[pos].op)) {
        const op = tokens[pos++].op;
        const right = parseFactor();
        left = right && combine(left, op, right);
      }
      return left;
    };
    const parseAdd = () => {
      let left = parseTerm();
      while (left && tokens[pos] && ['+', '-'].includes(tokens[pos].op)) {
        const op = tokens[pos++].op;
        const right = parseTerm();
        left = right && combine(left, op, right);
      }
      return left;
    };
    const parseLevel = (next, ops) => () => {
      let left = next();
      while (left && tokens[pos] && ops.includes(tokens[pos].op)) {
        const op = tokens[pos++].op;
        const right = next();
        left = right && combine(left, op, right);
      }
      return left;
    };
    const parseExpr = parseLevel(
      parseLevel(parseLevel(parseLevel(parseAdd, ['<<', '>>', '>>>']), ['&']), ['^']), ['|']);
    const result = parseExpr();
    if (!result || pos !== tokens.length) return null;
    return [...new Set(result.map((x) => String(x.v)))];
  };
  /* Trailing method call of an expression, decoded:
   * [[2,0]].flat().join('') ends in join, '20px'.slice(0,2)
   * ends in slice, (20)['to'+'String']() ends in toString. */
  const TRAILING_METHODS = ['toString', 'toLocaleString', 'toFixed',
    'toPrecision', 'toExponential', 'valueOf', 'slice', 'substring',
    'substr', 'at', 'join', 'flat', 'trim', 'trimStart', 'trimEnd',
    'concat', 'split', 'bind', 'replace', 'replaceAll', 'reduce',
    'reduceRight', 'floor', 'ceil', 'round', 'trunc', 'min',
    'max', 'abs', 'sign', 'pow', 'sqrt', 'cbrt', 'hypot'];
  const parseTrailingMethod = (part, consts, objects) => {
    const e = String(part).trim();
    if (!e.endsWith(')')) return null;
    /* Matching open paren for the final close, quote-aware, so a
     * chain like [[2,0]].flat().join('') ends in join with the
     * flat() call as its inner expression. */
    const stack = []; let quote = null; let openAt = -1;
    for (let i = 0; i < e.length; i++) {
      const ch = e[i];
      if (quote) {
        if (ch === '\\') i++;
        else if (ch === quote) quote = null;
        continue;
      }
      if (ch === '"' || ch === "'" || ch === '`') { quote = ch; continue; }
      if (ch === '(') stack.push(i);
      else if (ch === ')') {
        const at = stack.pop();
        if (i === e.length - 1) openAt = at;
      }
    }
    if (openAt === undefined || openAt < 0) return null;
    const head = e.slice(0, openAt).replace(/\?\.\s*$/, '').trimEnd();
    const argsText = e.slice(openAt + 1, -1);
    let m = head.match(/(?:\?\.|\.)\s*([A-Za-z_$][\w$]*)$/);
    if (m) {
      const method = decodeIdent(m[1]);
      if (!TRAILING_METHODS.includes(method)) return null;
      return { inner: head.slice(0, m.index).trim(), method, argsText };
    }
    if (head.endsWith(']')) {
      const bracketAt = head.lastIndexOf('[');
      if (bracketAt > 0) {
        const method = (literalValues(
          head.slice(bracketAt + 1, -1).trim(), consts, objects) || [])
          .find((n) => TRAILING_METHODS.includes(n));
        if (!method) return null;
        return { inner: head.slice(0, bracketAt).replace(/\?\.\s*$/, '').trim(),
          method, argsText };
      }
    }
    return null;
  };
  /* Possible literal arrays of an expression (nested items kept
   * nested), or null: [2,[0]], a bound array (its stored item
   * structure), .flat()/.slice()/.concat() chains and a string
   * .split(). Capped combos, like every literal route here. */
  const evalArrayExpr = (expr, consts, objects) => {
    const e = String(expr).trim();
    const cartesian = (lists) => {
      let combos = [[]];
      for (const list of lists) {
        combos = combos.flatMap((c) => list.map((v) => [...c, v]));
        if (combos.length > 16) return null;
      }
      return combos;
    };
    const cloneInner = e.match(/^(?:(?:window|globalThis|self)\s*\.\s*)?structuredClone\s*(?:\?\.)?\s*\(\s*([\s\S]*)\s*\)$/);
    if (cloneInner) return evalArrayExpr(cloneInner[1], consts, objects);
    const setInner = e.match(/^new\s+(?:(?:window|globalThis|self)\s*\.\s*)?Set\s*\(\s*([\s\S]*)\s*\)$/);
    if (setInner) {
      const arrays = evalArrayExpr(setInner[1], consts, objects);
      return arrays ? arrays.map((arr) => [...new Set(arr)]) : null;
    }
    if (e.startsWith('[') && e.endsWith(']')) {
      const items = splitTopLevel(e.slice(1, -1), ',')
        .map((x) => x.trim()).filter(Boolean);
      const lists = []; const spreadFlags = [];
      for (const item of items) {
        if (item.startsWith('...')) {
          const src = item.slice(3).trim();
          const sub = evalArrayExpr(src, consts, objects) ||
            (literalValues(src, consts, objects) || []).map((v) => [...String(v)]);
          if (!sub.length) return null;
          lists.push(sub); spreadFlags.push(true); continue;
        }
        spreadFlags.push(false);
        const nested = (item.startsWith('[') && item.endsWith(']')) ||
          parseTrailingMethod(item, consts, objects)?.method === 'flat'
          ? evalArrayExpr(item, consts, objects) : null;
        if (nested) { lists.push(nested); continue; }
        const vals = literalValues(item, consts, objects);
        if (vals === null) return null;
        lists.push(vals);
      }
      const combos = cartesian(lists);
      return combos && combos.map((combo) =>
        combo.flatMap((v, i) => spreadFlags[i] ? v : [v]));
    }
    if (/^[A-Za-z_$][\w$]*$/.test(e)) {
      const bound = objects.get(decodeIdent(e));
      if (!bound) return null;
      if (bound.has('\u0002items')) {
        try { return [JSON.parse([...bound.get('\u0002items')][0])]; }
        catch { return null; }
      }
      if (!bound.has('0')) return null;
      const lists = [];
      for (let i = 0; bound.has(String(i)); i++) {
        const vals = [...bound.get(String(i))];
        if (vals.length > 2) return null;
        lists.push(vals);
      }
      return cartesian(lists);
    }
    /* Array.of(2,0) / Array.from('20') / Object.values({v:'20px'})
     * / Object.entries({v:'20px'}) are literal arrays too. */
    const factory = e.match(/^(?:(?:window|globalThis|self)\s*(?:\?\.|\.))?(Array|Object)\s*(?:(?:\?\.|\.)\s*(of|from|values|entries|keys)|(?:\?\.)?\s*\[\s*['"`](of|from|values|entries|keys)['"`]\s*\])\s*(?:\?\.)?\s*\(([\s\S]*)\)$/);
    if (factory) {
      const kind = factory[2] || factory[3];
      const args = splitTopLevel(factory[4], ',').map((a) => a.trim()).filter(Boolean);
      if (factory[1] === 'Array' && kind === 'of') {
        const lists = args.map((a) => literalValues(a, consts, objects));
        return lists.some((v) => v === null) ? null : cartesian(lists);
      }
      if (factory[1] === 'Array' && kind === 'from' && args.length) {
        const arrays = evalArrayExpr(args[0], consts, objects);
        if (arrays) return arrays;
        const vals = literalValues(args[0], consts, objects);
        return vals ? vals.map((v) => [...String(v)]) : null;
      }
      if (factory[1] === 'Object' && args.length) {
        const entries = objectLiteralEntries(args[0], consts, objects);
        if (!entries) return null;
        if (kind === 'keys') return [entries.map(([k]) => k)];
        const lists = entries.map(([, vals]) => vals);
        if (lists.some((v) => v === null)) return null;
        const combos = cartesian(lists);
        if (!combos) return null;
        return kind === 'values' ? combos
          : combos.map((vals) => entries.map(([k], i) => [k, vals[i]]));
      }
      return null;
    }
    const call = parseTrailingMethod(e, consts, objects);
    if (!call) return null;
    const argVals = call.argsText.trim()
      ? splitTopLevel(call.argsText, ',').map((a) => literalValues(a.trim(), consts, objects))
      : [];
    if (argVals.some((v) => v === null)) return null;
    if (call.method === 'split') {
      const vals = literalValues(call.inner, consts, objects);
      if (!vals) return null;
      const seps = argVals[0] || [undefined];
      return vals.flatMap((v) => seps.map((sep) => String(v).split(sep)));
    }
    if (!['flat', 'slice', 'concat'].includes(call.method)) return null;
    const inner = evalArrayExpr(call.inner, consts, objects);
    if (!inner) return null;
    if (call.method === 'flat') {
      const depths = argVals[0] ? argVals[0].map((v) => Number(v)) : [1];
      return inner.flatMap((arr) => depths.map((d) => arr.flat(d)));
    }
    if (call.method === 'slice') {
      const starts = argVals[0] ? argVals[0].map(Number) : [undefined];
      const ends = argVals[1] ? argVals[1].map(Number) : [undefined];
      return inner.flatMap((arr) => starts.flatMap((a) =>
        ends.map((b) => arr.slice(a, b))));
    }
    const extra = splitTopLevel(call.argsText, ',').map((a) => a.trim())
      .filter(Boolean)
      .map((a) => evalArrayExpr(a, consts, objects) ||
        (literalValues(a, consts, objects) || []).map((v) => [v]));
    if (extra.some((v) => !v.length)) return null;
    let combos = inner;
    for (const list of extra) {
      combos = combos.flatMap((arr) => list.map((add) => arr.concat(add)));
      if (combos.length > 16) return null;
    }
    return combos;
  };
  /* Entries of an object literal / bound object as
   * [[key, [values...]], ...], or null. */
  const objectLiteralEntries = (expr, consts, objects) => {
    let e = String(expr).trim();
    while (/^\([\s\S]*\)$/.test(e)) {
      let depth = 0; let wraps = true;
      for (let i = 0; i < e.length; i++) {
        if (e[i] === '(') depth++;
        if (e[i] === ')') depth--;
        if (depth === 0 && i < e.length - 1) { wraps = false; break; }
      }
      if (!wraps) break;
      e = e.slice(1, -1).trim();
    }
    if (/^[A-Za-z_$][\w$]*$/.test(e)) {
      const bound = objects.get(decodeIdent(e));
      if (!bound) return null;
      const out = [];
      for (const [k, vals] of bound) {
        if (k.startsWith('\u0002')) continue;
        out.push([k, [...vals]]);
      }
      return out.length ? out : null;
    }
    const clone = e.match(/^(?:(?:window|globalThis|self)\s*\.\s*)?structuredClone\s*(?:\?\.)?\s*\(\s*([\s\S]*)\s*\)$/);
    if (clone) return objectLiteralEntries(clone[1], consts, objects);
    /* Object.fromEntries([['v','20px']]) / new Map([['v','20px']])
     * carry the literal entries they were built from. */
    const fromEntries = e.match(/^(?:(?:window|globalThis|self)\s*(?:\?\.|\.))?(?:Object\s*(?:(?:\?\.|\.)\s*fromEntries|(?:\?\.)?\s*\[\s*['"`]fromEntries['"`]\s*\])\s*(?:\?\.)?\s*\(([\s\S]*)\)|new\s+Map\s*\(\s*([\s\S]*)\s*\))$/);
    if (fromEntries) {
      const arg = splitTopLevel(fromEntries[1] ?? fromEntries[2], ',')[0].trim();
      const arrays = evalArrayExpr(arg, consts, objects);
      if (!arrays || arrays.length !== 1) return null;
      const out = [];
      for (const pair of arrays[0]) {
        if (!Array.isArray(pair) || pair.length < 2) return null;
        out.push([String(pair[0]), [String(pair[1])]]);
      }
      return out;
    }
    if (!e.startsWith('{') || !e.endsWith('}')) return null;
    const out = [];
    for (const raw of splitTopLevel(e.slice(1, -1), ',')) {
      const entry = raw.trim();
      if (!entry) continue;
      if (entry.startsWith('...')) {
        const sub = objectLiteralEntries(entry.slice(3).trim(), consts, objects);
        if (!sub) return null;
        out.push(...sub); continue;
      }
      const getter = entry.match(/^get\s+['"`]?([A-Za-z_$][\w$-]*)['"`]?\s*\(\s*\)\s*\{\s*return\s+([\s\S]*?);?\s*\}$/);
      if (getter) {
        out.push([decodeIdent(getter[1]), literalValues(getter[2].trim(), consts, objects)]);
        continue;
      }
      if (/^[A-Za-z_$][\w$]*$/.test(entry)) {
        out.push([decodeIdent(entry), literalValues(entry, consts, objects)]);
        continue;
      }
      let m = entry.match(/^['"`]?([A-Za-z_$][\w$-]*)['"`]?\s*:\s*([\s\S]*)$/);
      if (!m) {
        m = entry.match(/^\[\s*([\s\S]*?)\s*\]\s*:\s*([\s\S]*)$/);
        if (!m) return null;
        const keys = literalValues(m[1].trim(), consts, objects);
        if (!keys || keys.length !== 1) return null;
        out.push([keys[0], literalValues(m[2].trim(), consts, objects)]);
        continue;
      }
      out.push([decodeIdent(m[1]), literalValues(m[2].trim(), consts, objects)]);
    }
    return out;
  };
  /* Member read of a literal container, however wrapped:
   * structuredClone({v:'20px'}).v, ({...{v:'20px'}}).v,
   * Reflect.get({v:'20px'},'v'), Reflect.get(['20px'],0), a
   * bound object/array. Keys are literal strings/numbers. */
  const readLiteralMember = (expr, keys, consts, objects, depth = 0) => {
    if (depth > 4 || !keys.length) return null;
    let e = String(expr).trim();
    while (/^\([\s\S]*\)$/.test(e)) {
      let d = 0; let wraps = true;
      for (let i = 0; i < e.length; i++) {
        if (e[i] === '(') d++;
        if (e[i] === ')') d--;
        if (d === 0 && i < e.length - 1) { wraps = false; break; }
      }
      if (!wraps) break;
      e = e.slice(1, -1).trim();
    }
    const clone = e.match(/^(?:(?:window|globalThis|self)\s*\.\s*)?structuredClone\s*(?:\?\.)?\s*\(\s*([\s\S]*)\s*\)$/);
    if (clone) return readLiteralMember(clone[1], keys, consts, objects, depth + 1);
    const reflect = e.match(/^Reflect\s*(?:(?:\?\.|\.)\s*get|(?:\?\.)?\s*\[\s*['"`]get['"`]\s*\])\s*(?:\?\.)?\s*\(\s*([\s\S]*)\)$/);
    if (reflect) {
      const args = splitTopLevel(reflect[1], ',').map((a) => a.trim());
      if (args.length < 2) return null;
      const ks = literalValues(args[1], consts, objects);
      if (!ks || ks.length !== 1) return null;
      return readLiteralMember(args[0], [ks[0], ...keys], consts, objects, depth + 1);
    }
    const [key, ...rest] = keys;
    const entries = objectLiteralEntries(e, consts, objects);
    if (entries) {
      const hits = entries.filter(([k]) => k === String(key));
      if (!hits.length) return null;
      if (!rest.length) {
        const vals = hits.flatMap(([, v]) => v || []);
        return vals.length ? [...new Set(vals)] : null;
      }
      /* Nested container: re-read the raw entry expression. */
      if (e.startsWith('{') && e.endsWith('}')) {
        for (const raw of splitTopLevel(e.slice(1, -1), ',')) {
          const entry = raw.trim();
          if (entry.startsWith('...')) {
            const sub = readLiteralMember(entry.slice(3).trim(), keys, consts, objects, depth + 1);
            if (sub) return sub;
            continue;
          }
          const kv = entry.match(/^['"`]?([A-Za-z_$][\w$-]*)['"`]?\s*:\s*([\s\S]*)$/);
          if (kv && decodeIdent(kv[1]) === String(key)) {
            return readLiteralMember(kv[2], rest, consts, objects, depth + 1);
          }
        }
      }
      return null;
    }
    const arrays = evalArrayExpr(e, consts, objects);
    if (arrays && /^[0-9]+$/.test(String(key))) {
      const out = [];
      for (const arr of arrays) {
        const cur = arr[Number(key)];
        if (cur === undefined) return null;
        if (!rest.length) out.push(Array.isArray(cur) ? cur.join(',') : String(cur));
        else if (Array.isArray(cur)) {
          let v = cur;
          for (const k of rest) v = Array.isArray(v) ? v[Number(k)] : undefined;
          if (v === undefined) return null;
          out.push(Array.isArray(v) ? v.join(',') : String(v));
        } else return null;
      }
      return [...new Set(out)];
    }
    return null;
  };
  const literalAtom = (part, consts, objects) => {
    let m;
    if ((m = part.match(/^\(\s*([\s\S]*)\s*\)$/))) {
      let depth = 0; let wraps = true;
      for (let i = 0; i < part.length; i++) {
        if (part[i] === '(') depth++;
        if (part[i] === ')') depth--;
        if (depth === 0 && i < part.length - 1) { wraps = false; break; }
      }
      if (wraps) return literalValues(m[1], consts, objects);
    }
    /* void<anything> is undefined, and null/undefined coerce to
     * their names: cssText=void(0)/void 1/(null) clears exactly
     * like cssText=null, in every spelling. */
    if (/^void(?:\s|\()/.test(part)) return ['undefined'];
    if (/^(?:null|undefined)$/.test(part)) return [part];
    /* A regex literal read is the literal it matches:
     * /20px/.exec('20px')[0], /(20)px/.exec('20px')[1],
     * new RegExp('20px').exec('20px')[0],
     * '20px'.match(/20px/)[0], and a literal replace
     * '48px'.replace(/48/, '20'). Pattern and input are
     * length-capped; a non-match is no literal value. */
    {
      const runRegex = (pattern, flags, input, index) => {
        if (pattern.length > 200 || input.length > 500) return null;
        let match;
        try { match = new RegExp(pattern, flags).exec(input); }
        catch { return null; }
        if (!match || match[index] === undefined) return null;
        return [match[index]];
      };
      let rm = part.match(/^\/((?:\\.|[^\/\\\n])+)\/([a-z]*)\s*(?:\?\.)?\.\s*(?:exec|match)\s*\(\s*([\s\S]*)\s*\)\s*\[\s*([0-9]+)\s*\]$/);
      if (rm) {
        const inputs = literalValues(rm[3].trim(), consts, objects);
        if (!inputs) return null;
        const out = inputs.flatMap((input) =>
          runRegex(rm[1], rm[2], String(input), Number(rm[4])) || []);
        return out.length ? [...new Set(out)] : null;
      }
      rm = part.match(/^new\s+(?:(?:window|globalThis|self)\s*\.\s*)?RegExp\s*\(\s*([\s\S]*)\s*\)\s*(?:\?\.)?\.\s*(?:exec|match)\s*\(\s*([\s\S]*)\s*\)\s*\[\s*([0-9]+)\s*\]$/);
      if (rm) {
        const ctorArgs = splitTopLevel(rm[1], ',').map((a) => a.trim());
        const patterns = literalValues(ctorArgs[0], consts, objects);
        const flagVals = ctorArgs[1]
          ? literalValues(ctorArgs[1], consts, objects) : [''];
        const inputs = literalValues(rm[2].trim(), consts, objects);
        if (!patterns || !flagVals || !inputs) return null;
        const out = [];
        for (const pattern of patterns) {
          for (const flags of flagVals) {
            for (const input of inputs) {
              const hit = runRegex(String(pattern), String(flags),
                String(input), Number(rm[3]));
              if (hit) out.push(...hit);
            }
          }
        }
        return out.length ? [...new Set(out)] : null;
      }
      rm = part.match(/^([\s\S]*?)\s*(?:\?\.)?\.\s*match\s*\(\s*\/((?:\\.|[^\/\\\n])+)\/([a-z]*)\s*\)\s*\[\s*([0-9]+)\s*\]$/);
      if (rm) {
        const inputs = literalValues(rm[1].trim(), consts, objects);
        if (!inputs) return null;
        const out = inputs.flatMap((input) =>
          runRegex(rm[2], rm[3], String(input), Number(rm[4])) || []);
        return out.length ? [...new Set(out)] : null;
      }
      rm = part.match(/^([\s\S]*?)\s*(?:\?\.)?\.\s*replace\s*\(\s*\/((?:\\.|[^\/\\\n])+)\/([a-z]*)\s*,\s*([\s\S]*)\s*\)$/);
      if (rm) {
        const inputs = literalValues(rm[1].trim(), consts, objects);
        const replacements = literalValues(rm[4].trim(), consts, objects);
        if (!inputs || !replacements || rm[2].length > 200) return null;
        try {
          const re = new RegExp(rm[2], rm[3]);
          return [...new Set(inputs.flatMap((input) =>
            replacements.map((rep) => String(input).replace(re, String(rep)))))];
        } catch { return null; }
      }
    }

    /* Round-16 literal spellings: JSON.stringify(20),
     * Object.fromEntries([['v','20px']]).v, [2,0].reduce(...),
     * '2xpx'.replace('x','0'), DataView byte reads, regex
     * .source / named groups, Intl.Segmenter segments. Each is
     * evaluated with the same semantics the browser applies,
     * so the 48px spelling passes and the 20px one classifies
     * like the plain string. */
    {
      const renderLit = (v) => /^-?(?:[0-9]+\.?[0-9]*|\.[0-9]+)(?:[eE][+-]?[0-9]+)?$/.test(String(v).trim())
        ? String(v).trim() : JSON.stringify(String(v));
      let lm;
      if ((lm = part.match(/^(?:(?:window|globalThis|self)\s*(?:\?\.|\.))?JSON\s*(?:(?:\?\.|\.)\s*stringify|(?:\?\.)?\s*\[\s*['"`]stringify['"`]\s*\])\s*(?:\?\.)?\s*\(([\s\S]*)\)$/))) {
        const arg = splitTopLevel(lm[1], ',')[0].trim();
        if (/^(?:true|false|null)$/.test(arg)) return [arg];
        const entries = objectLiteralEntries(arg, consts, objects);
        if (entries && (arg.startsWith('{') || /fromEntries/.test(arg))) {
          const obj = {};
          for (const [k, vals] of entries) {
            if (!vals || vals.length !== 1) return null;
            obj[k] = vals[0];
          }
          return [JSON.stringify(obj)];
        }
        const arrays = evalArrayExpr(arg, consts, objects);
        if (arrays && arg.startsWith('[')) return arrays.map((a) => JSON.stringify(a));
        const vals = literalValues(arg, consts, objects);
        if (!vals) return null;
        const numericArg = /^-?[0-9][\w.]*$/.test(arg) ||
          /^[0-9\s+\-*/%().]+$/.test(arg);
        return [...new Set(vals.map((v) => numericArg
          ? JSON.stringify(Number(v)) : JSON.stringify(String(v))))];
      }
      if (/^(?:(?:window|globalThis|self)\s*(?:\?\.|\.))?Object\s*(?:(?:\?\.|\.)\s*fromEntries|(?:\?\.)?\s*\[\s*['"`]fromEntries['"`]\s*\])/.test(part)) {
        const tail = part.match(/^([\s\S]*?)((?:\s*(?:\.\s*[A-Za-z_$][\w$]*|\[\s*(?:'[^']*'|"[^"]*"|[0-9]+)\s*\]))+)$/);
        if (!tail) return ['[object Object]'];
        const steps = [...tail[2].matchAll(/\.\s*([A-Za-z_$][\w$]*)|\[\s*(?:'([^']*)'|"([^"]*)"|([0-9]+))\s*\]/g)]
          .map((x) => x[1] ?? x[2] ?? x[3] ?? x[4]);
        return readLiteralMember(tail[1].trim(), steps, consts, objects);
      }
      /* Regex .source/.flags and named groups. */
      if ((lm = part.match(/^\/((?:\\.|[^\/\\\n])+)\/([a-z]*)\s*(?:\?\.)?\.\s*(source|flags)$/))) {
        try {
          const re = new RegExp(lm[1], lm[2]);
          return [lm[3] === 'source' ? re.source : re.flags];
        } catch { return null; }
      }
      if ((lm = part.match(/^new\s+(?:(?:window|globalThis|self)\s*\.\s*)?RegExp\s*\(([\s\S]*)\)\s*(?:\?\.)?\.\s*(source|flags)$/))) {
        const ctorArgs = splitTopLevel(lm[1], ',').map((a) => a.trim());
        const patterns = literalValues(ctorArgs[0], consts, objects);
        const flagVals = ctorArgs[1] ? literalValues(ctorArgs[1], consts, objects) : [''];
        if (!patterns || !flagVals) return null;
        const out = [];
        for (const pattern of patterns) for (const flags of flagVals) {
          try {
            const re = new RegExp(String(pattern), String(flags));
            out.push(lm[2] === 'source' ? re.source : re.flags);
          } catch { return null; }
        }
        return [...new Set(out)];
      }
      const groupRead = (pattern, flags, inputs, name) => {
        if (!inputs || pattern.length > 200) return null;
        const out = [];
        for (const input of inputs) {
          let match;
          try { match = new RegExp(pattern, flags).exec(String(input)); }
          catch { return null; }
          if (!match || !match.groups || match.groups[name] === undefined) return null;
          out.push(match.groups[name]);
        }
        return [...new Set(out)];
      };
      if ((lm = part.match(/^\/((?:\\.|[^\/\\\n])+)\/([a-z]*)\s*(?:\?\.)?\.\s*(?:exec|match)\s*\(\s*([\s\S]*)\s*\)\s*(?:\?\.)?\.\s*groups\s*(?:\.\s*([A-Za-z_$][\w$]*)|\[\s*(?:'([^']*)'|"([^"]*)")\s*\])$/))) {
        return groupRead(lm[1], lm[2],
          literalValues(lm[3].trim(), consts, objects), lm[4] ?? lm[5] ?? lm[6]);
      }
      if ((lm = part.match(/^([\s\S]*?)\s*(?:\?\.)?\.\s*match\s*\(\s*\/((?:\\.|[^\/\\\n])+)\/([a-z]*)\s*\)\s*(?:\?\.)?\.\s*groups\s*(?:\.\s*([A-Za-z_$][\w$]*)|\[\s*(?:'([^']*)'|"([^"]*)")\s*\])$/))) {
        return groupRead(lm[2], lm[3],
          literalValues(lm[1].trim(), consts, objects), lm[4] ?? lm[5] ?? lm[6]);
      }
      if ((lm = part.match(/^new\s+(?:(?:window|globalThis|self)\s*\.\s*)?RegExp\s*\(([\s\S]*?)\)\s*(?:\?\.)?\.\s*(?:exec|match)\s*\(\s*([\s\S]*)\s*\)\s*(?:\?\.)?\.\s*groups\s*(?:\.\s*([A-Za-z_$][\w$]*)|\[\s*(?:'([^']*)'|"([^"]*)")\s*\])$/))) {
        const ctorArgs = splitTopLevel(lm[1], ',').map((a) => a.trim());
        const patterns = literalValues(ctorArgs[0], consts, objects);
        const flagVals = ctorArgs[1] ? literalValues(ctorArgs[1], consts, objects) : [''];
        const inputs = literalValues(lm[2].trim(), consts, objects);
        if (!patterns || !flagVals || !inputs) return null;
        const out = [];
        for (const pattern of patterns) for (const flags of flagVals) {
          const hit = groupRead(String(pattern), String(flags), inputs,
            lm[3] ?? lm[4] ?? lm[5]);
          if (!hit) return null;
          out.push(...hit);
        }
        return [...new Set(out)];
      }
      /* String-pattern replace/replaceAll, literal or callback
       * replacement. */
      if ((lm = part.match(/^([\s\S]*?)\s*(?:\?\.)?\.\s*(replace|replaceAll)\s*\(([\s\S]*)\)$/)) &&
          !/^\//.test(lm[1].trim())) {
        const args = splitTopLevel(lm[3], ',').map((a) => a.trim());
        if (args.length >= 2 && !args[0].startsWith('/')) {
          const inputs = literalValues(lm[1].trim(), consts, objects);
          const patterns = literalValues(args[0], consts, objects);
          let replacements = literalValues(args[1], consts, objects);
          let callback = false;
          if (!replacements) {
            const cb = args[1].match(/^(?:\([^()]*\)|[A-Za-z_$][\w$]*)\s*=>\s*([\s\S]*)$/) ||
              args[1].match(/^function\s*(?:[A-Za-z_$][\w$]*)?\s*\([^()]*\)\s*\{\s*return\s+([\s\S]*?);?\s*\}$/);
            if (cb) {
              replacements = literalValues(cb[1].trim(), consts, objects);
              callback = true;
            }
          }
          if (inputs && patterns && replacements) {
            const out = [];
            for (const input of inputs) for (const pattern of patterns) {
              for (const rep of replacements) {
                out.push(callback
                  ? String(input)[lm[2]](String(pattern), () => String(rep))
                  : String(input)[lm[2]](String(pattern), String(rep)));
              }
            }
            return [...new Set(out)];
          }
          return null;
        }
      }
      /* reduce/reduceRight over a literal/bound array with a
       * literal callback body. */
      if ((lm = part.match(/^([\s\S]*?)\s*(?:\?\.)?\.\s*(reduce|reduceRight)\s*\(([\s\S]*)\)$/))) {
        const arrays = evalArrayExpr(lm[1].trim(), consts, objects);
        const args = splitTopLevel(lm[3], ',').map((a) => a.trim());
        if (arrays && args.length >= 1) {
          const cb = args[0].match(/^(?:async\s*)?\(\s*([^()]*)\)\s*=>\s*([\s\S]*)$/) ||
            args[0].match(/^(?:async\s*)?([A-Za-z_$][\w$]*)\s*=>\s*([\s\S]*)$/) ||
            args[0].match(/^(?:async\s+)?function\s*(?:[A-Za-z_$][\w$]*)?\s*\(\s*([^()]*)\)\s*\{([\s\S]*)\}$/);
          if (!cb) return null;
          const params = cb[1].split(',').map((x) => x.trim().split('=')[0].trim())
            .filter((x) => /^[A-Za-z_$][\w$]*$/.test(x));
          let body = cb[2].trim();
          const ret = body.match(/^\{\s*return\s+([\s\S]*?);?\s*\}$/);
          if (ret) body = ret[1].trim();
          if (!params.length || body.length > 300) return null;
          const inits = args.length >= 2
            ? literalValues(args[1], consts, objects) : null;
          if (args.length >= 2 && !inits) return null;
          const out = [];
          for (const arr of arrays) {
            const items = lm[2] === 'reduceRight' ? [...arr].reverse() : arr;
            if (items.length > 32) return null;
            const initIsString = args.length >= 2 &&
              /^['"`]/.test(args[1].trim());
            const starts = inits ? inits.map((v) => [v, 0, initIsString])
              : items.length ? [[items[0], 1, false]] : [];
            for (let [acc, from, accIsString] of starts) {
              let ok = true;
              for (let i = from; i < items.length; i++) {
                let expr = body;
                const bind = (name, value, asString) => {
                  if (name) expr = expr.replace(
                    new RegExp(`(?<![\\w$.])${name.replace(/\$/g, '\\$')}(?![\\w$])`, 'g'),
                    asString ? `String(${JSON.stringify(String(value))})`
                      : renderLit(value));
                };
                bind(params[0], acc, accIsString);
                bind(params[1], items[i], accIsString);
                bind(params[2], i, false);
                const vals = literalValues(expr, consts, objects);
                if (!vals || vals.length !== 1) { ok = false; break; }
                acc = vals[0];
                if (/['"`]|\.concat\s*\(/.test(body)) accIsString = true;
                else if (/[*\/%]|-(?![->])/.test(body)) accIsString = false;
              }
              if (ok) out.push(String(acc));
            }
          }
          return out.length ? [...new Set(out)] : null;
        }
      }
      /* DataView / typed-array byte reads. */
      const TYPED = { Uint8Array, Int8Array, Uint8ClampedArray, Uint16Array,
        Int16Array, Uint32Array, Int32Array, Float32Array, Float64Array };
      const typedBytes = (expr) => {
        const e = String(expr).trim();
        let tm = e.match(/^new\s+(?:(?:window|globalThis|self)\s*\.\s*)?(Uint8Array|Int8Array|Uint8ClampedArray|Uint16Array|Int16Array|Uint32Array|Int32Array|Float32Array|Float64Array)\s*\(([\s\S]*)\)\s*(?:\?\.)?\.\s*buffer$/);
        if (tm) {
          const arrays = evalArrayExpr(splitTopLevel(tm[2], ',')[0].trim(), consts, objects);
          if (!arrays || arrays.length !== 1) return null;
          try { return new TYPED[tm[1]](arrays[0].map(Number)).buffer; }
          catch { return null; }
        }
        tm = e.match(/^new\s+(?:(?:window|globalThis|self)\s*\.\s*)?ArrayBuffer\s*\(([\s\S]*)\)$/);
        if (tm) {
          const vals = literalValues(splitTopLevel(tm[1], ',')[0].trim(), consts, objects);
          if (!vals || vals.length !== 1 || Number(vals[0]) > 4096) return null;
          return new ArrayBuffer(Number(vals[0]));
        }
        tm = e.match(/^(Uint8Array|Int8Array|Uint8ClampedArray|Uint16Array|Int16Array|Uint32Array|Int32Array|Float32Array|Float64Array)\s*\.\s*from\s*\(([\s\S]*)\)\s*(?:\?\.)?\.\s*buffer$/);
        if (tm) {
          const arrays = evalArrayExpr(splitTopLevel(tm[2], ',')[0].trim(), consts, objects);
          if (!arrays || arrays.length !== 1) return null;
          try { return new TYPED[tm[1]](arrays[0].map(Number)).buffer; }
          catch { return null; }
        }
        return null;
      };
      if ((lm = part.match(/^new\s+(?:(?:window|globalThis|self)\s*\.\s*)?DataView\s*\(([\s\S]*)\)\s*(?:\?\.)?\.\s*(getUint8|getInt8|getUint16|getInt16|getUint32|getInt32|getFloat32|getFloat64|getBigUint64|getBigInt64)\s*\(([^()]*)\)$/))) {
        const ctorArgs = splitTopLevel(lm[1], ',').map((a) => a.trim());
        const buffer = typedBytes(ctorArgs[0]);
        if (!buffer) return null;
        const numArg = (a, dflt) => {
          if (a === undefined) return dflt;
          const vals = literalValues(a, consts, objects);
          return vals && vals.length === 1 ? Number(vals[0]) : null;
        };
        const byteOffset = numArg(ctorArgs[1], 0);
        const byteLength = numArg(ctorArgs[2], undefined);
        const getArgs = lm[3].trim() ? splitTopLevel(lm[3], ',').map((a) => a.trim()) : [];
        const at = numArg(getArgs[0], 0);
        const little = getArgs[1] ? /^(?:true|1)$/.test(getArgs[1]) : false;
        if (byteOffset === null || byteLength === null || at === null) return null;
        try {
          const view = new DataView(buffer, byteOffset, byteLength);
          return [String(view[lm[2]](at, little))];
        } catch { return null; }
      }
      if ((lm = part.match(/^new\s+(?:(?:window|globalThis|self)\s*\.\s*)?(Uint8Array|Int8Array|Uint8ClampedArray|Uint16Array|Int16Array|Uint32Array|Uint32Array|Float32Array|Float64Array)\s*\(([\s\S]*)\)\s*\[\s*([0-9]+)\s*\]$/))) {
        const arrays = evalArrayExpr(splitTopLevel(lm[2], ',')[0].trim(), consts, objects);
        if (!arrays || arrays.length !== 1) return null;
        try {
          const arr = new TYPED[lm[1]](arrays[0].map(Number));
          return arr[Number(lm[3])] === undefined ? null : [String(arr[Number(lm[3])])];
        } catch { return null; }
      }
      /* Intl.Segmenter literal segments. */
      if (/Intl\s*\.\s*Segmenter/.test(part)) {
        const seg = part.match(/new\s+(?:(?:window|globalThis|self)\s*\.\s*)?Intl\s*\.\s*Segmenter\s*\(([^()]*)\)\s*(?:\?\.)?\.\s*segment\s*\(([\s\S]*?)\)(\s*(?:\?\.)?\.\s*containing\s*\(([^()]*)\)\s*(?:\?\.)?\.\s*segment|\s*\[\s*Symbol\s*\.\s*iterator\s*\]\s*\(\s*\)\s*(?:\?\.)?\.\s*next\s*\(\s*\)\s*(?:\?\.)?\.\s*value\s*(?:\?\.)?\.\s*segment)?\s*(?:\]\s*(?:\?\.)?\.\s*map\s*\(([\s\S]*?)\)\s*(?:\?\.)?\.\s*join\s*\(([^()]*)\)|\)\s*(?:\?\.)?\.\s*join\s*\(([^()]*)\)|\)\s*$|$)/);
        if (seg) {
          const inputs = literalValues(splitTopLevel(seg[2], ',')[0].trim(), consts, objects);
          if (!inputs) return null;
          const gran = seg[1].match(/granularity\s*:\s*['"`](\w+)['"`]/);
          let segmenter;
          try {
            segmenter = new Intl.Segmenter(undefined,
              gran ? { granularity: gran[1] } : undefined);
          } catch { return null; }
          const joinArg = seg[6] ?? seg[7];
          const seps = joinArg !== undefined && joinArg.trim()
            ? literalValues(joinArg.trim(), consts, objects) : [''];
          if (!seps) return null;
          const out = [];
          for (const input of inputs) {
            const segments = [...segmenter.segment(String(input))];
            if (seg[4] !== undefined) {
              const atVals = literalValues(seg[4].trim(), consts, objects);
              if (!atVals || atVals.length !== 1) return null;
              const hit = segmenter.segment(String(input)).containing(Number(atVals[0]));
              if (!hit) return null;
              out.push(hit.segment);
            } else if (/next\s*\(/.test(part)) {
              if (!segments.length) return null;
              out.push(segments[0].segment);
            } else {
              if (seg[5] !== undefined && !/\.segment\b/.test(seg[5])) return null;
              for (const sep of seps) {
                out.push(segments.map((x) => x.segment).join(String(sep)));
              }
            }
          }
          return [...new Set(out)];
        }
      }
    }
    /* new String(20) / new Number('20') / new BigInt(20) wrap
     * the same literal; a bound alias (const s = String;
     * new s(20)) likewise. */
    if ((m = part.match(/^new\s+(?:(?:window|globalThis|self)\s*\.\s*)?(String|Number|BigInt)\s*(?:\?\.)?\s*\(\s*([\s\S]*)\s*\)$/))) {
      const vals = literalValues(m[2], consts, objects);
      if (!vals) return null;
      try {
        return vals.map((v) => m[1] === 'String' ? String(v)
          : m[1] === 'Number' ? String(Number(v)) : BigInt(v).toString());
      } catch { return null; }
    }
    if ((m = part.match(cachedRegExp(`^new\\s+(${IDENT})\\s*\\(\\s*([\\s\\S]*)\\s*\\)$`)))) {
      const entry = consts.get(decodeIdent(m[1]));
      const marker = entry && [...entry.vals].find((v) => v.startsWith('\u0001'));
      if (!marker || !['String', 'Number', 'BigInt'].includes(marker.slice(1))) return null;
      const vals = literalValues(m[2], consts, objects);
      if (!vals) return null;
      try {
        return vals.map((v) => marker.slice(1) === 'String' ? String(v)
          : marker.slice(1) === 'Number' ? String(Number(v)) : BigInt(v).toString());
      } catch { return null; }
    }
    /* structuredClone('20px') is the literal it clones;
     * structuredClone({v:'20px'}).v / (['20px'])[0] read the
     * cloned member. Reflect.get({v:'20px'},'v') /
     * Reflect.get(['20px'],0) / Reflect.get(bound,'v') likewise. */
    if ((m = part.match(/^(?:(?:window|globalThis|self)\s*\.\s*)?structuredClone\s*(?:\?\.)?\s*\(/))) {
      const openAt = m[0].length - 1;
      let d = 0; let quote = null; let closeAt = -1;
      for (let i = openAt; i < part.length; i++) {
        const ch = part[i];
        if (quote) { if (ch === '\\') i++; else if (ch === quote) quote = null; continue; }
        if (ch === '"' || ch === "'" || ch === '`') { quote = ch; continue; }
        if (ch === '(' || ch === '[' || ch === '{') d++;
        if (ch === ')' || ch === ']' || ch === '}') { d--; if (d === 0) { closeAt = i; break; } }
      }
      if (closeAt === -1) return null;
      const inner = part.slice(openAt + 1, closeAt);
      const tail = part.slice(closeAt + 1).trim();
      if (!tail) return literalValues(inner, consts, objects);
      const steps = [...tail.matchAll(/\.\s*([A-Za-z_$][\w$]*)|\[\s*(?:'([^']*)'|"([^"]*)"|([0-9]+))\s*\]/g)];
      if (steps.length && tail.replace(/\.\s*[A-Za-z_$][\w$]*|\[\s*(?:'[^']*'|"[^"]*"|[0-9]+)\s*\]/g, '').trim() === '') {
        return readLiteralMember(inner,
          steps.map((x) => x[1] ?? x[2] ?? x[3] ?? x[4]), consts, objects);
      }
      /* .join/.at chains fall through to trailing-method handling. */
    }
    if (/^Reflect\s*(?:(?:\?\.|\.)\s*get|(?:\?\.)?\s*\[\s*['"`]get['"`]\s*\])/.test(part)) {
      const openAt = part.indexOf('(');
      let d = 0; let quote = null; let closeAt = -1;
      for (let i = openAt; i < part.length; i++) {
        const ch = part[i];
        if (quote) { if (ch === '\\') i++; else if (ch === quote) quote = null; continue; }
        if (ch === '"' || ch === "'" || ch === '`') { quote = ch; continue; }
        if (ch === '(' || ch === '[' || ch === '{') d++;
        if (ch === ')' || ch === ']' || ch === '}') { d--; if (d === 0) { closeAt = i; break; } }
      }
      if (closeAt !== -1 && !part.slice(closeAt + 1).trim()) {
        const args = splitTopLevel(part.slice(openAt + 1, closeAt), ',')
          .map((a) => a.trim());
        if (args.length >= 2) {
          const ks = literalValues(args[1], consts, objects);
          if (ks && ks.length === 1) {
            return readLiteralMember(args[0], [ks[0]], consts, objects);
          }
        }
        return null;
      }
    }
    /* Number.parseInt('20') / Number['parseFloat']('20') /
     * window.Number.parseInt('20',10) parse like the globals. */
    if ((m = part.match(/^(?:(?:window|globalThis|self)\s*(?:\?\.|\.))?Number\s*(?:(?:\?\.|\.)\s*(parseInt|parseFloat)|(?:\?\.)?\s*\[\s*['"`](parseInt|parseFloat)['"`]\s*\])\s*(?:\?\.)?\s*\(\s*([\s\S]*?)\s*(?:,\s*([0-9]+)\s*)?\)$/))) {
      const vals = literalValues(m[3], consts, objects);
      if (!vals) return null;
      const kind = m[1] || m[2];
      return vals.map((v) => String(kind === 'parseInt'
        ? parseInt(v, m[4] ? Number(m[4]) : 10) : parseFloat(v)));
    }
    /* unescape('%32%30px') / decodeURI('%32%30px') decode the
     * same literal as decodeURIComponent. */
    if ((m = part.match(/^(?:(?:window|globalThis|self)\s*(?:\?\.|\.))?(unescape|decodeURI)\s*(?:\?\.)?\s*\(\s*([\s\S]*)\s*\)$/))) {
      const vals = literalValues(m[2], consts, objects);
      if (!vals) return null;
      try {
        return vals.map((v) => m[1] === 'decodeURI' ? decodeURI(v)
          : String(v).replace(/%u([0-9a-fA-F]{4})/g, (_, h) => String.fromCharCode(parseInt(h, 16)))
            .replace(/%([0-9a-fA-F]{2})/g, (_, h) => String.fromCharCode(parseInt(h, 16))));
      } catch { return null; }
    }
    /* JSON.parse('"20px"') / JSON.parse('20') /
     * JSON.parse('{"v":"20px"}').v read the literal they parse. */
    if ((m = part.match(/^(?:(?:window|globalThis|self)\s*(?:\?\.|\.))?JSON\s*(?:(?:\?\.|\.)\s*parse|(?:\?\.)?\s*\[\s*['"`]parse['"`]\s*\])\s*(?:\?\.)?\s*\(\s*([\s\S]*?)\s*\)((?:\s*(?:\.\s*[A-Za-z_$][\w$]*|\[\s*(?:'(?:[^'\\]|\\.)*'|"(?:[^"\\]|\\.)*"|[0-9]+)\s*\]))*)$/))) {
      const vals = literalValues(m[1], consts, objects);
      if (!vals) return null;
      const out = [];
      for (const v of vals) {
        let cur;
        try { cur = JSON.parse(v); } catch { return null; }
        for (const step of (m[2] || '').matchAll(/\.\s*([A-Za-z_$][\w$]*)|\[\s*(?:'([^']*)'|"([^"]*)"|([0-9]+))\s*\]/g)) {
          if (cur === null || typeof cur !== 'object') return null;
          cur = cur[step[1] ?? step[2] ?? step[3] ?? step[4]];
        }
        if (cur === undefined || (cur !== null && typeof cur === 'object')) return null;
        out.push(String(cur));
      }
      return [...new Set(out)];
    }
    /* Object.values({v:'20px'})[0] / Object.entries(...)[0][1] /
     * Object.keys(...).join('') read the literal entries. */
    if (/^(?:(?:window|globalThis|self)\s*(?:\?\.|\.))?Object\s*(?:(?:\?\.|\.)\s*(?:values|entries|keys)|(?:\?\.)?\s*\[\s*['"`](?:values|entries|keys)['"`]\s*\])/.test(part)) {
      const indexed = part.match(/^([\s\S]*?)((?:\s*\[\s*[0-9]+\s*\])+)$/);
      if (indexed) {
        const arrays = evalArrayExpr(indexed[1].trim(), consts, objects);
        if (!arrays) return null;
        const idxs = [...indexed[2].matchAll(/\[\s*([0-9]+)\s*\]/g)].map((x) => Number(x[1]));
        const out = [];
        for (const arr of arrays) {
          let cur = arr;
          for (const i of idxs) cur = Array.isArray(cur) ? cur[i] : undefined;
          if (cur === undefined) return null;
          out.push(Array.isArray(cur) ? cur.join(',') : String(cur));
        }
        return [...new Set(out)];
      }
      const arrays = evalArrayExpr(part, consts, objects);
      if (arrays) return [...new Set(arrays.map((arr) => arr.join(',')))];
      /* join/at/... chains fall through to the trailing-method
       * handling below, which reads evalArrayExpr(inner). */
    }
    /* ({v:'20px'}).v / ({v:'20px'})['v'] / a nested member read
     * the literal they hold, like a bound object does. */
    if (/^\(\s*\{/.test(part)) {
      const openAt = part.indexOf('{');
      let depth = 0; let quote = null; let closeAt = -1;
      for (let i = openAt; i < part.length; i++) {
        const ch = part[i];
        if (quote) { if (ch === '\\') i++; else if (ch === quote) quote = null; continue; }
        if (ch === '"' || ch === "'" || ch === '`') { quote = ch; continue; }
        if (ch === '{' || ch === '[' || ch === '(') depth++;
        if (ch === '}' || ch === ']' || ch === ')') { depth--; if (depth === 0) { closeAt = i; break; } }
      }
      if (closeAt !== -1) {
        const tail = part.slice(closeAt + 1).trim().replace(/^\)\s*/, '');
        const steps = [...tail.matchAll(/\.\s*([A-Za-z_$][\w$]*)|\[\s*(?:'([^']*)'|"([^"]*)")\s*\]/g)];
        if (steps.length && tail.replace(/\.\s*[A-Za-z_$][\w$]*|\[\s*(?:'[^']*'|"[^"]*")\s*\]/g, '').trim() === '') {
          let expr = part.slice(openAt, closeAt + 1);
          for (const step of steps) {
            const key = decodeIdent(step[1] ?? step[2] ?? step[3]);
            const entries = objectLiteralEntries(expr, consts, objects);
            if (!entries) return null;
            const hit = entries.find(([k]) => k === key);
            if (!hit) return null;
            /* A nested object value is kept as its source text by
             * re-reading the entry; literalValues already resolved
             * scalar values, so only the final step may be scalar. */
            if (step !== steps[steps.length - 1]) {
              const rawEntries = splitTopLevel(expr.slice(1, -1), ',')
                .map((x) => x.trim())
                .map((x) => x.match(/^['"`]?([A-Za-z_$][\w$-]*)['"`]?\s*:\s*([\s\S]*)$/))
                .filter(Boolean);
              const raw = rawEntries.find((x) => decodeIdent(x[1]) === key);
              if (!raw) return null;
              expr = raw[2].trim();
              continue;
            }
            return hit[1];
          }
        }
      }
    }
    /* Math.floor(20.9) / Math.min(48,20) / Math['round'](20.4) /
     * window.Math.trunc(20.9) compute the same literal 20. */
    if ((m = part.match(/^(?:(?:window|globalThis|self)\s*(?:(?:\?\.|\.)\s*|(?:\?\.)?\s*\[\s*['"`]))?Math(?:['"`]\s*\])?\s*(?:(?:\?\.|\.)\s*(floor|ceil|round|trunc|min|max|abs|sign|pow|sqrt|cbrt|hypot)|(?:\?\.)?\s*\[\s*([\s\S]*?)\s*\])\s*(?:\?\.)?\s*\(([\s\S]*)\)$/))) {
      const method = m[1] || (literalValues(m[2].trim(), consts, objects) || [])
        .find((n) => typeof Math[n] === 'function');
      if (!method) return null;
      const argLists = splitTopLevel(m[3], ',').map((a) =>
        literalValues(a.trim(), consts, objects));
      if (argLists.some((v) => v === null)) return null;
      let combos = [[]];
      for (const list of argLists) {
        combos = combos.flatMap((c) => list.map((v) => [...c, Number(v)]));
        if (combos.length > 16) return null;
      }
      try {
        return [...new Set(combos.map((args) => String(Math[method](...args))))];
      } catch { return null; }
    }
    /* String(20) / String?.(20) / window.String(20) /
     * globalThis['Number']('20'): the receiver and optional-call
     * spellings convert exactly like the bare globals. */
    if ((m = part.match(/^(?:(?:window|globalThis|self)\s*(?:(?:\?\.|\.)\s*|(?:\?\.)?\s*\[\s*['"`]))?String(?:['"`]\s*\])?\s*(?:\?\.)?\s*\(\s*([\s\S]*)\s*\)$/))) return literalValues(m[1], consts, objects);
    if ((m = part.match(/^(?:(?:window|globalThis|self)\s*(?:(?:\?\.|\.)\s*|(?:\?\.)?\s*\[\s*['"`]))?(Number|parseInt|parseFloat|BigInt)(?:['"`]\s*\])?\s*(?:\?\.)?\s*\(\s*([\s\S]*?)\s*(?:,\s*([0-9]+)\s*)?\)$/))) {
      const vals = literalValues(m[2], consts, objects);
      if (!vals) return null;
      try {
        return vals.map((v) => m[1] === 'BigInt' ? BigInt(v).toString()
          : String(m[1] === 'Number' ? Number(v)
            : m[1] === 'parseInt' ? parseInt(v, m[3] ? Number(m[3]) : 10)
            : parseFloat(v)));
      } catch { return null; }
    }
    if ((m = part.match(/^String\s*(?:\?\.|\.)\s*raw\s*`([\s\S]*)`$/))) {
      let combos = [''];
      const pieces = m[1].split(/\$\{([^}]*)\}/);
      for (let i = 0; i < pieces.length; i++) {
        if (i % 2 === 0) combos = combos.map((c) => c + pieces[i]);
        else {
          const vals = literalValues(pieces[i].trim(), consts, objects);
          if (vals === null) return null;
          combos = combos.flatMap((c) => vals.map((v) => c + v));
        }
      }
      return [...new Set(combos)];
    }
    if ((m = part.match(/^String\s*(?:\?\.|\.)\s*raw\s*(?:\?\.)?\s*\(\s*\{\s*raw\s*:\s*\[([\s\S]*)\]\s*\}\s*(?:,([\s\S]*))?\)$/))) {
      const rawItems = splitTopLevel(m[1], ',').map((x) => literalValues(x.trim(), consts, objects));
      const subs = m[2] ? splitTopLevel(m[2], ',').map((x) => literalValues(x.trim(), consts, objects)) : [];
      if (rawItems.some((v) => v === null) || subs.some((v) => v === null)) return null;
      let combos = [''];
      rawItems.forEach((vals, i) => {
        combos = combos.flatMap((c) => vals.map((v) => c + v));
        if (subs[i]) combos = combos.flatMap((c) => subs[i].map((v) => c + v));
      });
      return [...new Set(combos)];
    }
    if ((m = part.match(/^\[\s*([\s\S]*)\s*\]\s*\.\s*at\(\s*(-?[0-9]+)\s*\)$/))) {
      const items = splitTopLevel(m[1], ',').map((x) => literalValues(x.trim(), consts, objects));
      const at = Number(m[2]) < 0 ? items.length + Number(m[2]) : Number(m[2]);
      return items[at] || null;
    }
    /* Encoded literals decode to the same plain string:
     * atob('MjBweA=='), decodeURIComponent('%32%30px'),
     * String.fromCharCode(50,48,112,120), ['20','px'].join(''). */
    if ((m = part.match(/^atob\s*(?:\?\.)?\s*\(\s*([\s\S]*)\s*\)$/))) {
      const vals = literalValues(m[1], consts, objects);
      return vals && vals.map((v) => Buffer.from(v, 'base64').toString('utf8'));
    }
    if ((m = part.match(/^decodeURIComponent\s*(?:\?\.)?\s*\(\s*([\s\S]*)\s*\)$/))) {
      const vals = literalValues(m[1], consts, objects);
      try { return vals && vals.map((v) => decodeURIComponent(v)); } catch { return null; }
    }
    if ((m = part.match(/^String\s*(?:(?:\?\.|\.)\s*from(?:CharCode|CodePoint)|(?:\?\.)?\s*\[\s*['"`]from(?:CharCode|CodePoint)['"`]\s*\])\s*(?:\?\.)?\s*\(\s*([0-9]+(?:\s*,\s*[0-9]+)*)\s*\)$/))) {
      return [String.fromCodePoint(...m[1].split(',').map((n) => Number(n.trim())))];
    }
    /* Array/string literal methods compute the same string:
     * [2,0].join(''), [[2,0]].flat().join(''), [2,[0]].flat(1)
     * .join(''), [20].toString(), [20].valueOf(), a bound array
     * join/flat, '20px'.slice(0,2), 'x20'.substring(1), a bound
     * string slice, '2,0'.split(',').join(''). */
    {
      const call = parseTrailingMethod(part, consts, objects);
      if (call && ['join', 'flat', 'at', 'slice', 'concat', 'split',
        'substring', 'substr', 'trim', 'trimStart', 'trimEnd',
        'valueOf', 'toString', 'floor', 'ceil', 'round', 'trunc',
        'min', 'max', 'abs', 'sign', 'pow', 'sqrt', 'cbrt',
        'hypot'].includes(call.method)) {
        const argLists = call.argsText.trim()
          ? splitTopLevel(call.argsText, ',')
            .map((a) => literalValues(a.trim(), consts, objects))
          : [];
        if (['floor', 'ceil', 'round', 'trunc', 'min', 'max', 'abs',
          'sign', 'pow', 'sqrt', 'cbrt', 'hypot'].includes(call.method)) {
          const entry = consts.get(decodeIdent(call.inner));
          const isMath = entry && [...entry.vals].includes('\u0001Math');
          if (!isMath) return null;
          if (argLists.some((v) => v === null)) return null;
          let combos = [[]];
          for (const list of argLists) {
            combos = combos.flatMap((c) => list.map((v) => [...c, Number(v)]));
            if (combos.length > 16) return null;
          }
          try {
            return [...new Set(combos.map((args) =>
              String(Math[call.method](...args))))];
          } catch { return null; }
        }
        const arrays = evalArrayExpr(call.inner, consts, objects) ||
          (['flat', 'slice', 'concat', 'split'].includes(call.method)
            ? evalArrayExpr(part, consts, objects) : null);
        if (arrays && !argLists.some((v) => v === null)) {
          if (call.method === 'join') {
            const seps = argLists[0] || [','];
            return [...new Set(arrays.flatMap((arr) =>
              seps.map((sep) => arr.join(sep))))];
          }
          if (call.method === 'at') {
            const idxs = (argLists[0] || []).map(Number);
            const out = arrays.flatMap((arr) => idxs.map((i) => arr.at(i)))
              .filter((v) => v !== undefined)
              .map((v) => Array.isArray(v) ? v.join(',') : String(v));
            return out.length ? [...new Set(out)] : null;
          }
          if (['flat', 'slice', 'concat', 'split'].includes(call.method)) {
            const whole = evalArrayExpr(part, consts, objects);
            if (whole) return [...new Set(whole.map((arr) => arr.join(',')))];
          }
          if (call.method === 'valueOf' || call.method === 'toString') {
            return [...new Set(arrays.map((arr) => arr.join(',')))];
          }
        }
        if (['slice', 'substring', 'substr', 'trim', 'trimStart',
          'trimEnd', 'at', 'valueOf', 'concat'].includes(call.method) &&
            !argLists.some((v) => v === null)) {
          /* Object literal with a literal valueOf/toString. */
          let vals = null;
          const innerTrim = call.inner.trim();
          if (innerTrim.startsWith('{') && innerTrim.endsWith('}')) {
            const ret = innerTrim.match(/\b(?:toString|valueOf)\s*(?::\s*(?:\(\s*\)\s*=>|function\s*\(\s*\)\s*\{\s*return)|\(\s*\)\s*\{\s*return)\s*([\s\S]*?)(?:;|\})?\s*\}?\s*$/);
            if (ret) vals = literalValues(ret[1].trim(), consts, objects);
          } else {
            vals = literalAtom(call.inner, consts, objects);
          }
          if (vals) {
            let combos = [[]];
            for (const list of argLists) {
              combos = combos.flatMap((c) => list.map((v) => [...c, v]));
              if (combos.length > 16) { combos = null; break; }
            }
            if (combos) {
              try {
                return [...new Set(vals.flatMap((v) => combos.map((args) =>
                  String(String(v)[call.method](
                    ...args.map((a) => call.method === 'at' ||
                      ['slice', 'substring', 'substr'].includes(call.method)
                      ? Number(a) : a))))))];
              } catch { return null; }
            }
          }
        }
        if (call.method === 'valueOf' || call.method === 'toString') {
          /* Fall through to the numeric-method handling below:
           * (20).valueOf() / (20).toString() spell the literal. */
        } else if (arrays || call.method !== 'at') {
          return null;
        }
      }
    }
    if ((m = part.match(/^([\s\S]*)\s*\[\s*(-?[0-9]+)\s*\]$/)) &&
        evalArrayExpr(m[1].trim(), consts, objects)) {
      const out = evalArrayExpr(m[1].trim(), consts, objects)
        .map((arr) => arr.at(Number(m[2])))
        .filter((v) => v !== undefined)
        .map((v) => Array.isArray(v) ? v.join(',') : String(v));
      return out.length ? [...new Set(out)] : null;
    }
    /* (20).toString() / (20).toString?.() / (20)['toString']() /
     * 20..toString() / 20 .toString(10) and the same spellings of
     * toLocaleString/toFixed/toPrecision/toExponential --
     * (20).toFixed(), (20)['to'+'Fixed']?.(),
     * (20).toLocaleString() -- are the same literal 20: the
     * parenthesised and trailing-dot numeric spellings do not
     * change the value. A radix argument converts a numeric
     * inner value ((71).toString(16) is '47'); a string inner
     * ignores it, exactly as JS does. toFixed/toPrecision/
     * toExponential exist only on numbers, so a numeric-looking
     * inner converts the same way. */
    if ((m = part.match(/^([\s\S]*?)\s*(?:(?:\?\.|\.)\s*(toString|toLocaleString|toFixed|toPrecision|toExponential|valueOf)|(?:\?\.)?\s*\[\s*([\s\S]*?)\s*\])\s*(?:\?\.)?\s*\(\s*([0-9]+|'(?:[^'\\]|\\.)*'|"(?:[^"\\]|\\.)*")?\s*\)$/))) {
      const method = m[2] || (literalValues(m[3].trim(), consts, objects) || [])
        .find((n) => ['toString', 'toLocaleString', 'toFixed', 'toPrecision', 'toExponential', 'valueOf'].includes(n));
      if (!method) return null;
      const inner = m[1].trim();
      const vals = literalAtom(inner, consts, objects);
      if (!vals) return null;
      const numericInner = /^\(.*\)$/.test(inner) || /^[+-]?[0-9]/.test(inner) ||
        /^(?:(?:window|globalThis|self)\s*(?:\?\.|\.))?(?:Number|parseInt|parseFloat)\s*(?:\?\.)?\s*\(/.test(inner) ||
        (/^[A-Za-z_$][\w$]*$/.test(inner) &&
          vals.every((v) => /^[+-]?[0-9]*\.?[0-9]+(?:e[+-]?[0-9]+)?$/i.test(String(v).trim())));
      if (!numericInner) return ['toString', 'toLocaleString', 'valueOf'].includes(method) ? vals : null;
      const arg = m[4] === undefined ? undefined
        : /^[0-9]+$/.test(m[4]) ? Number(m[4])
        : (literalValues(m[4], consts, objects) || [])[0];
      try {
        return vals.map((v) => {
          const n = Number(v);
          if (!Number.isFinite(n)) return String(v);
          if (method === 'valueOf') return String(v);
          if (method === 'toString') {
            if (arg === undefined) return String(v);
            const radix = Number(arg);
            if (radix < 2 || radix > 36) throw new RangeError('radix');
            return n.toString(radix);
          }
          if (method === 'toLocaleString') return n.toLocaleString(arg);
          if (method === 'toFixed') return n.toFixed(arg);
          if (method === 'toPrecision') return n.toPrecision(arg);
          return n.toExponential(arg);
        });
      } catch { return null; }
    }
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
    if (/^[+-]?(?:0[xX][0-9a-fA-F_]+|0[bB][01_]+|0[oO][0-7_]+|(?:[0-9][0-9_]*)?\.[0-9][0-9_]*(?:[eE][+-]?[0-9_]+)?|[0-9][0-9_]*(?:\.[0-9_]*)?(?:[eE][+-]?[0-9_]+)?)(n)?$/.test(part)) {
      const clean = part.replace(/_/g, '').replace(/n$/, '').replace(/^\+/, '');
      try {
        return [part.endsWith('n') ? BigInt(clean).toString()
          : String(Number(clean))];
      } catch { return null; }
    }
    /* An array/object literal coerces to the string it joins /
     * returns: [20] + 'px' and {valueOf:() => 20} + 'px'. */
    if (part.startsWith('[') && part.endsWith(']')) {
      const arrays = evalArrayExpr(part, consts, objects);
      if (arrays) return [...new Set(arrays.map((arr) => arr.join(',')))];
    }
    if (part.startsWith('{') && part.endsWith('}')) {
      const ret = part.match(/\b(?:toString|valueOf)\s*(?::\s*(?:\(\s*\)\s*=>|function\s*\(\s*\)\s*\{\s*return)|\(\s*\)\s*\{\s*return)\s*([\s\S]*?)(?:;|\})?\s*\}?\s*$/);
      if (ret) return literalValues(ret[1].trim(), consts, objects);
    }
    if ((m = part.match(cachedRegExp(`^(${IDENT})\\s*(?:\\[\\s*(-?[0-9]+)\\s*\\]|\\.\\s*at\\(\\s*(-?[0-9]+)\\s*\\))$`)))) {
      const obj = objects.get(decodeIdent(m[1]));
      if (!obj) return null;
      let index = Number(m[2] !== undefined ? m[2] : m[3]);
      if (index < 0) index = obj.size + index;
      const vals = obj.get(String(index));
      return vals && vals.size <= 2 ? [...vals] : null;
    }
    if ((m = part.match(cachedRegExp(`^(${IDENT})\\s*\\.\\s*(${IDENT})$`)))) {
      const obj = objects.get(decodeIdent(m[1]));
      const vals = obj && obj.get(decodeIdent(m[2]));
      return vals && vals.size <= 2 ? [...vals] : null;
    }
    if ((m = part.match(cachedRegExp(`^(${IDENT})\\s*\\[\\s*(['"])((?:[^\\\\]|\\\\.)*)\\2\\s*\\]$`)))) {
      const obj = objects.get(decodeIdent(m[1]));
      const vals = obj && obj.get(decodeJsString(m[3]));
      return vals && vals.size <= 2 ? [...vals] : null;
    }
    /* A bound String/Number alias: const s = String; s(20) and
     * const n = window.Number; n('20') convert exactly like
     * the globals they alias (marker binding in collectBindings). */
    if ((m = part.match(cachedRegExp(`^(${IDENT})\\s*(?:\\?\\.)?\\s*\\(\\s*([\\s\\S]*?)\\s*(?:,\\s*([0-9]+)\\s*)?\\)$`)))) {
      const entry = consts.get(decodeIdent(m[1]));
      const marker = entry && [...entry.vals].find((v) => v.startsWith('\u0001'));
      if (!marker) return null;
      const kind = marker.slice(1);
      const vals = literalValues(m[2], consts, objects);
      if (!vals) return null;
      if (kind.startsWith('Math.')) {
        const method = kind.slice(5);
        const argLists = splitTopLevel(m[2], ',')
          .map((a) => literalValues(a.trim(), consts, objects));
        if (argLists.some((v) => v === null)) return null;
        let combos = [[]];
        for (const list of argLists) {
          combos = combos.flatMap((c) => list.map((v) => [...c, Number(v)]));
          if (combos.length > 16) return null;
        }
        try {
          return [...new Set(combos.map((args) => String(Math[method](...args))))];
        } catch { return null; }
      }
      try {
        return kind === 'String' ? vals
          : vals.map((v) => kind === 'BigInt' ? BigInt(v).toString()
            : String(kind === 'Number' ? Number(v)
              : kind === 'parseInt' ? parseInt(v, m[3] ? Number(m[3]) : 10)
              : parseFloat(v)));
      } catch { return null; }
    }
    if (cachedRegExp(`^${IDENT}$`).test(part)) {
      const entry = consts.get(decodeIdent(part));
      if (!entry || entry.sites.size > 3) return null;
      const vals = [...entry.vals].filter((v) => !v.startsWith('\u0001'));
      return vals.length && vals.length <= 2 ? vals : null;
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
  const SHRINK_PROPS = ['zoom', 'scale', 'transform', 'clip-path', 'clip', 'rotate', 'translate'];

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

  /* Style-object entries in every spelling: plain, quoted,
   * computed-key (first or later), getter, shorthand, spread.
   * Returns [{key, keyExpr, valueExpr} | {spread}]. */
  const parseObjectEntries = (body) => {
    const entries = [];
    for (const raw of splitTopLevel(body, ',')) {
      const entry = raw.trim();
      if (!entry) continue;
      let m;
      if ((m = entry.match(/^\.\.\.([\s\S]*)$/))) { entries.push({ spread: m[1].trim() }); continue; }
      if ((m = entry.match(/^get\s+(?:\[\s*([\s\S]*?)\s*\]|['"]([^'"]+)['"]|([A-Za-z_$][\w$]*))\s*\(\s*\)\s*\{([\s\S]*)\}$/))) {
        const ret = m[4].match(/\breturn\s+([\s\S]*?);?\s*$/);
        entries.push({ key: m[2] || m[3] || null, keyExpr: m[1] || null,
          valueExpr: ret ? ret[1].trim() : null });
        continue;
      }
      if ((m = entry.match(/^\[\s*([\s\S]*?)\s*\]\s*:\s*([\s\S]*)$/))) {
        entries.push({ key: null, keyExpr: m[1], valueExpr: m[2].trim() });
        continue;
      }
      if ((m = entry.match(/^['"]?([A-Za-z_$][\w$-]*)['"]?\s*:\s*([\s\S]*)$/))) {
        entries.push({ key: m[1], keyExpr: null, valueExpr: m[2].trim() });
        continue;
      }
      if ((m = entry.match(/^([A-Za-z_$][\w$]*)$/))) {
        entries.push({ key: m[1], keyExpr: null, valueExpr: m[1] });
      }
    }
    return entries;
  };

  /* An <area> hit area is its coords box: rect/default takes
   * x1,y1,x2,y2, circle takes cx,cy,r (diameter 2r), poly the
   * bounding box of its points. A small box is a small target
   * whatever the stylesheet declares; percentage coords prove
   * no px floor and fail closed under 100%. */
  const checkAreaCoords = (file, coordsText, shapeText) => {
    const shape = String(shapeText || '').trim().toLowerCase();
    const tokens = String(coordsText).split(/[\s,]+/).filter(Boolean);
    const nums = tokens.map((t) => {
      const m = t.match(/^([+-]?(?:[0-9]+\.?[0-9]*|\.[0-9]+))(%|px)?$/i);
      return m ? { n: Number(m[1]), pct: m[2] === '%' } : null;
    });
    if (!nums.length || nums.some((x) => x === null)) return;
    const dim = (a, b) => (a.pct || b.pct)
      ? { type: 'unresolved', raw: `${Math.abs(a.n - b.n)}%`, important: false }
      : { type: 'px', px: Math.abs(a.n - b.n), important: false };
    const diam = (r) => r.pct
      ? { type: 'unresolved', raw: `${r.n * 2}%`, important: false }
      : { type: 'px', px: r.n * 2, important: false };
    let width = null; let height = null;
    if (shape === 'circle' || shape === 'circ' || (!shape && nums.length === 3)) {
      if (nums.length < 3) return;
      width = diam(nums[2]); height = diam(nums[2]);
    } else if (shape === 'poly' || shape === 'polygon' || nums.length > 4) {
      const xs = nums.filter((_, i) => i % 2 === 0);
      const ys = nums.filter((_, i) => i % 2 === 1);
      if (!xs.length || !ys.length) return;
      const span = (list) => dim(
        list.reduce((a, b) => (b.n < a.n ? b : a)),
        list.reduce((a, b) => (b.n > a.n ? b : a)));
      width = span(xs); height = span(ys);
    } else {
      if (nums.length < 4) return;
      width = dim(nums[0], nums[2]); height = dim(nums[1], nums[3]);
    }
    checkDecl({ file, selector: null, body: '', prop: 'width', classified: width });
    checkDecl({ file, selector: null, body: '', prop: 'height', classified: height });
  };

  const scanJsText = (file, text, depth = 0) => {
    text = normalizeJsIdentifierEscapes(text);
    const delivery = deliveryTools(text);
    const consts = new Map();   /* name -> {vals:Set, sites:Set} */
    const objects = new Map();  /* name -> Map key -> Set of values */
    const styleAliases = new Set();
    const styleContainers = new Map(); /* name -> Set of dot paths holding a style object */
    const styleMapVars = new Set(); /* bound Map/WeakMap holding a style object */
    const styleSetVars = new Set(); /* bound Set holding a style object */
    const attrAliases = new Set();
    /* Names bound to null/undefined/void: assigning one to cssText
     * or a min-size clears the floor exactly like assigning ''. */
    const nullBound = new Set();
    /* Names bound to a non-string literal (false, {}, [], ...):
     * assigning one to cssText coerces to a declaration-free
     * string and clears the floors exactly like null does. */
    const nonStringBound = new Set();
    const boundSetProps = new Set();
    const boundRemoveProps = new Set();
    const boundRemoveAttrs = new Set();
    const boundSetAttrs = new Set();
    /* Unbound method aliases: const sp = el.style.setProperty;
     * sp.call(el.style, ...) / sp.bind(el.style)(...) land on
     * the same declaration as the direct call. */
    const methodAliases = new Map();
    const evalAliases = new Set();
    const functionAliases = new Set();
    const elementVars = new Map(); /* var -> tag name, when provable */
    const aliasSites = new Map();
    /* Scope-blind binding is only sound for a name bound a few
     * times to a few values; a minified bundle reuses one-letter
     * names in dozens of scopes, so a heavily rebound name is
     * poisoned (unknown) rather than a false literal. */
    /* Every assignment to a name counts toward poisoning, not
     * only literal bindings: source="__p+='" then source+=...
     * in a bundle is not a literal body. */
    const assignmentCounts = new Map();
    for (const m of text.matchAll(/(?<![\w$.])([A-Za-z_$][\w$]*)\s*(?:\+=|-=|\*=|\/=|=)(?![=>])/g)) {
      assignmentCounts.set(m[1], (assignmentCounts.get(m[1]) || 0) + 1);
    }
    const addBinding = (name, vals, site) => {
      if (!consts.has(name)) consts.set(name, { vals: new Set(), sites: new Set() });
      const entry = consts.get(name);
      entry.sites.add(site);
      if ((assignmentCounts.get(name) || 0) > 3) {
        ['poison1', 'poison2', 'poison3', 'poison4'].forEach((x) => entry.sites.add(x));
      }
      vals.forEach((v) => entry.vals.add(v));
    };
    /* A clearing value in any spelling: null, undefined, void
     * applied to anything (void(0), void 1, void 'x'), each
     * optionally parenthesised ((null), ((void 0))). */
    const unwrapParens = (expr) => {
      let e = String(expr).trim();
      while (/^\([\s\S]*\)$/.test(e)) {
        let depth = 0; let wraps = true;
        for (let i = 0; i < e.length; i++) {
          if (e[i] === '(') depth++;
          if (e[i] === ')') depth--;
          if (depth === 0 && i < e.length - 1) { wraps = false; break; }
        }
        if (!wraps) break;
        e = e.slice(1, -1).trim();
      }
      return e;
    };
    const isClearingValue = (expr) =>
      /^(?:null|undefined|void(?:\s|\()[\s\S]*)$/.test(unwrapParens(expr));
    /* A provably non-string value: cssText=false/true/0/{}/[]/
     * NaN/Symbol()/a regex/an arrow/new Map() coerces to a
     * declaration-free string ('false', '[object Object]', '')
     * and wipes every inline floor exactly like cssText=''.
     * Any non-string literal counts, in any spelling, bound to a
     * name or behind a ternary/logical branch that can select
     * it. An array literal coerces by joining its items and an
     * object with a literal toString/valueOf coerces to that
     * string, so those two are read as the string they become
     * in declListFromValue instead of counting here. A runtime
     * computed value stays the static gate's named limit. */
    const isNonStringValue = (expr) => {
      const e = unwrapParens(expr);
      /* A literal-provable DataView/Segmenter/typed-array read
       * is the number/string it evaluates to, not a clearing
       * non-string: the 48px spelling must pass. */
      if (/^new\s+(?:(?:window|globalThis|self)\s*\.\s*)?(?:DataView|Intl|Uint8Array|Int8Array|Uint8ClampedArray|Uint16Array|Int16Array|Uint32Array|Int32Array|Float32Array|Float64Array)\b/.test(e) &&
          literalValues(e, consts, objects) !== null) return false;
      if (/^(?:false|true|NaN|Infinity|\+Infinity|-Infinity|(?:0[xX][0-9a-fA-F_]+|0[bB][01_]+|0[oO][0-7_]+|[0-9][0-9_]*)n)$/.test(e)) return true;
      if (e.startsWith('{') && e.endsWith('}')) {
        return !/\b(?:toString|valueOf)\s*(?::|\()/.test(e);
      }
      if (/^\[\s*\]$/.test(e)) return true;
      if (/^Symbol\s*(?:\?\.)?\s*\(/.test(e)) return true;
      /* BigInt(20) alone is non-string; BigInt(20)+'px' is the
       * string '20px' and is read as a literal value instead. */
      if (/^BigInt\s*(?:\?\.)?\s*\([\s\S]*\)$/.test(e) &&
          !/[+\-*/%]/.test(e.slice(e.indexOf('(')))) return true;
      if (/^new\s+(?!String\b)[A-Za-z_$]/.test(e)) return true;
      if (/^(?:async\s*)?(?:function\b|class\b)/.test(e)) return true;
      if (/^(?:\([^()]*\)|[A-Za-z_$][\w$]*)\s*=>/.test(e)) return true;
      if (/^\/(?:[^\/\\\n]|\\.)+\/[a-z]*$/.test(e)) return true;
      /* Ternary/logical: a branch that can be selected and is
       * non-string (or clearing) can clear the floors. */
      let depth = 0; let quote = null;
      for (let i = 0; i < e.length; i++) {
        const ch = e[i];
        if (quote) { if (ch === '\\') i++; else if (ch === quote) quote = null; continue; }
        if (ch === '"' || ch === "'" || ch === '`') { quote = ch; continue; }
        if (ch === '(' || ch === '[' || ch === '{') depth++;
        if (ch === ')' || ch === ']' || ch === '}') depth--;
        if (depth !== 0) continue;
        if (ch === '?' && e[i + 1] !== '.' && e[i + 1] !== '?') {
          const rest = e.slice(i + 1);
          const colon = splitTopLevel(rest, ':');
          const branches = colon.length > 1 ? [colon[0], colon.slice(1).join(':')] : [rest];
          return branches.some((b) => isNonStringValue(b) || isClearingValue(b) ||
            nonStringBound.has(b.trim()) || nullBound.has(b.trim()));
        }
        if (e.startsWith('&&', i)) {
          return isNonStringValue(e.slice(i + 2)) || isClearingValue(e.slice(i + 2)) ||
            nonStringBound.has(e.slice(i + 2).trim());
        }
        if (e.startsWith('||', i) || e.startsWith('??', i)) {
          const left = e.slice(0, i); const right = e.slice(i + 2);
          return (isNonStringValue(left) || isClearingValue(left)) &&
            (isNonStringValue(right) || isClearingValue(right) ||
             nonStringBound.has(right.trim()) || nullBound.has(right.trim()));
        }
      }
      return false;
    };
    /* The trailing member access of an expression, decoded:
     * el.style.setProperty, el['sty'+'le'][`setProperty`],
     * el.style?.removeProperty all end in the same method name
     * however the access is spelled (dot, optional, bracket
     * literal/concat/backtick). */
    const trailingAccess = (expr) => {
      const e = String(expr).trim();
      let m = e.match(/(?:\?\.|\.)\s*([A-Za-z_$][\w$]*)$/);
      if (m) return { name: decodeIdent(m[1]), head: e.slice(0, m.index) };
      m = e.match(/(?:\?\.)?\s*\[\s*([^\[\]]+?)\s*\]$/);
      if (m) {
        const names = literalValues(m[1].trim(), consts, objects);
        if (names && names.length === 1) return { name: names[0], head: e.slice(0, m.index) };
      }
      return null;
    };
    const styleMethodKind = (head, name) => {
      if (!['setProperty', 'removeProperty', 'removeAttribute', 'removeAttributeNS',
        'setAttribute', 'setAttributeNS'].includes(name)) return null;
      if (name.startsWith('removeAttribute')) return 'removeAttribute';
      if (name.startsWith('setAttribute')) return name;
      const owner = trailingAccess(head);
      if ((owner && (owner.name === 'style' || owner.name === 'prototype')) ||
          styleAliases.has(head.trim()) ||
          /(?:\?\.|\.)\s*style\s*$/.test(head) ||
          /\[\s*['"`]style['"`]\s*\]\s*$/.test(head) ||
          /Reflect\s*(?:(?:\?\.|\.)\s*get|(?:\?\.)?\s*\[\s*['"`]get['"`]\s*\])/.test(head)) {
        return name;
      }
      return null;
    };
    /* A style object can arrive through a container or a call:
     * [el.style][0], ({s: el.style}).s, nested containers
     * [[el.style]][0][0] / ({a:{s:el.style}}).a.s, a Map
     * (new Map([['s',el.style]]).get('s'), a bound map, m.set),
     * a Set ([...new Set([el.style])][0], values().next().value),
     * Array.from([el.style])[0], [el.style].at(0)/.pop()/.shift(),
     * a bound array/object holding it, destructuring out of one,
     * an IIFE returning it or receiving it as a parameter, and a
     * ternary/logical/comma branch that can select it. Every
     * source spelling is the same CSSStyleDeclaration. */
    const topLevelBranches = (e) => {
      let depth = 0; let quote = null;
      for (let i = 0; i < e.length; i++) {
        const ch = e[i];
        if (quote) { if (ch === '\\') i++; else if (ch === quote) quote = null; continue; }
        if (ch === '"' || ch === "'" || ch === '`') { quote = ch; continue; }
        if (ch === '(' || ch === '[' || ch === '{') depth++;
        else if (ch === ')' || ch === ']' || ch === '}') depth--;
        else if (depth === 0) {
          if (ch === '?' && e[i + 1] !== '.' && e[i + 1] !== '?') {
            const rest = e.slice(i + 1);
            const colon = splitTopLevel(rest, ':');
            return colon.length > 1 ? [colon[0], colon.slice(1).join(':')] : [rest];
          }
          if (e.startsWith('||', i) || e.startsWith('??', i) || e.startsWith('&&', i)) {
            return [e.slice(0, i), e.slice(i + 2)];
          }
          if (ch === ',') return [e.slice(i + 1)];
        }
      }
      return null;
    };
    const boundPathKeys = (expr) => {
      const m = String(expr).trim().match(/^([A-Za-z_$][\w$]*)((?:\s*(?:\.\s*[A-Za-z_$][\w$]*|\[\s*(?:[0-9]+|['"`][^'"`]+['"`])\s*\]))*)$/);
      if (!m) return null;
      const keys = [...m[2].matchAll(/\.\s*([A-Za-z_$][\w$]*)|\[\s*(?:([0-9]+)|['"`]([^'"`]+)['"`])\s*\]/g)]
        .map((x) => x[1] || x[2] || x[3]);
      return { name: m[1], keys };
    };
    /* Entries of a container expression as Map key -> expr text,
     * or null: array/object literals (spread merged), Map/Set/
     * Array.from constructors, a bound container (synthetic
     * member exprs), a ternary/logical union, an IIFE return. */
    const containerEntries = (expr, depth = 0) => {
      if (depth > 4) return null;
      const e = unwrapParens(String(expr).trim());
      const branches = topLevelBranches(e);
      if (branches) {
        const out = new Map();
        for (const b of branches) {
          const sub = containerEntries(b, depth + 1);
          if (sub) for (const [k, v] of sub) if (!out.has(k)) out.set(k, v);
        }
        return out.size ? out : null;
      }
      const bound = boundPathKeys(e);
      if (bound && styleContainers.has(bound.name)) {
        const prefix = bound.keys.join('.');
        const out = new Map();
        for (const path of styleContainers.get(bound.name)) {
          if (prefix && !path.startsWith(`${prefix}.`)) continue;
          const rest = prefix ? path.slice(prefix.length + 1) : path;
          const seg = rest.split('.')[0];
          if (seg && seg !== '*') out.set(seg, `${e}[${JSON.stringify(seg)}]`);
          else if (seg === '*') out.set('*', `${e}[0]`);
        }
        return out.size ? out : null;
      }
      let m = e.match(/^new\s+(?:(?:window|globalThis|self)\s*\.\s*)?(Map|WeakMap|Set)\s*\(\s*([\s\S]*)\)$/);
      if (m) {
        const inner = unwrapParens(m[2].trim());
        if (!inner) return new Map();
        if (m[1] === 'Set') return containerEntries(inner, depth + 1);
        if (!inner.startsWith('[') || !inner.endsWith(']')) return null;
        const out = new Map();
        for (const raw of splitTopLevel(inner.slice(1, -1), ',')) {
          const pair = unwrapParens(raw.trim());
          if (!pair.startsWith('[') || !pair.endsWith(']')) continue;
          const parts = splitTopLevel(pair.slice(1, -1), ',').map((x) => x.trim());
          if (parts.length < 2) continue;
          const ks = literalValues(parts[0], consts, objects);
          out.set(ks && ks.length === 1 ? ks[0] : parts[0], parts[1]);
        }
        return out;
      }
      m = e.match(/^(?:(?:window|globalThis|self)\s*\.\s*)?Array\s*(?:(?:\?\.)?\.\s*from|(?:\?\.)?\s*\[\s*['"`]from['"`]\s*\])\s*(?:\?\.)?\s*\(\s*([\s\S]*)\)$/);
      if (m) {
        const arg = splitTopLevel(m[1], ',')[0].trim();
        const valuesCall = arg.match(/^([\s\S]*)\s*(?:\?\.)?\.\s*(?:values|keys)\s*\(\s*\)$/);
        if (valuesCall) return containerEntries(valuesCall[1], depth + 1);
        const entriesCall = arg.match(/^([\s\S]*)\s*(?:\?\.)?\.\s*entries\s*\(\s*\)$/);
        if (entriesCall) {
          const sub = containerEntries(entriesCall[1], depth + 1);
          if (!sub) return null;
          const out = new Map();
          [...sub.entries()].forEach(([k, v], i) => out.set(String(i), `[${JSON.stringify(k)},${v}]`));
          return out;
        }
        return containerEntries(arg, depth + 1);
      }
      /* Member of a container: [[el.style]][0] and
       * ({a:{s:el.style}}).a are containers themselves. */
      {
        let d = 0; let quote = null; let accessAt = -1; let accessKey = null;
        for (let i = 0; i < e.length; i++) {
          const ch = e[i];
          if (quote) { if (ch === '\\') i++; else if (ch === quote) quote = null; continue; }
          if (ch === '"' || ch === "'" || ch === '`') { quote = ch; continue; }
          if (ch === '(' || ch === '[' || ch === '{') {
            if (d === 0 && ch === '[' && i > 0) {
              const inner = e.slice(i + 1, -1).trim();
              if (e.endsWith(']') && /^(?:[0-9]+|['"`][^'"`]+['"`])$/.test(inner)) {
                accessAt = i;
                accessKey = inner.replace(/^['"`]|['"`]$/g, '');
              }
            }
            d++;
          } else if (ch === ')' || ch === ']' || ch === '}') d--;
          else if (d === 0 && ch === '.' && e[i + 1] !== '.') {
            const km = e.slice(i + 1).match(/^\s*([A-Za-z_$][\w$]*)\s*$/);
            if (km) { accessAt = i; accessKey = km[1]; }
          }
        }
        if (accessAt > 0 && accessKey !== null) {
          const sub = containerEntries(e.slice(0, accessAt), depth + 1);
          const hit = sub && sub.get(accessKey);
          if (hit) return containerEntries(hit, depth + 1);
          return null;
        }
      }
      if (e.startsWith('[') && e.endsWith(']')) {
        const out = new Map(); let index = 0;
        for (const raw of splitTopLevel(e.slice(1, -1), ',')) {
          const item = raw.trim();
          if (!item) continue;
          if (item.startsWith('...')) {
            const sub = containerEntries(item.slice(3), depth + 1);
            if (!sub) return null;
            for (const [, v] of [...sub.entries()].sort((a, b) =>
              (Number(a[0]) || 0) - (Number(b[0]) || 0))) out.set(String(index++), v);
            continue;
          }
          out.set(String(index++), item);
        }
        return out;
      }
      if (e.startsWith('{') && e.endsWith('}')) {
        const out = new Map();
        for (const raw of splitTopLevel(e.slice(1, -1), ',')) {
          const entry = raw.trim();
          if (!entry) continue;
          if (entry.startsWith('...')) {
            const sub = containerEntries(entry.slice(3), depth + 1);
            if (sub) for (const [k, v] of sub) out.set(k, v);
            continue;
          }
          const getter = entry.match(/^get\s+['"`]?([A-Za-z_$][\w$-]*)['"`]?\s*\(\s*\)\s*\{\s*return\s+([\s\S]*?);?\s*\}$/);
          if (getter) { out.set(getter[1], getter[2].trim()); continue; }
          const kv = entry.match(/^['"`]?([A-Za-z_$][\w$-]*)['"`]?\s*:\s*([\s\S]*)$/);
          if (kv) { out.set(kv[1], kv[2].trim()); continue; }
          if (/^[A-Za-z_$][\w$]*$/.test(entry)) out.set(entry, entry);
        }
        return out;
      }
      return null;
    };
    const argumentStyleReceivers = new Set();
    const isStyleSourceExpr = (expr, depth = 0) => {
      if (depth > 5) return false;
      const e = unwrapParens(String(expr).trim());
      if (!e) return false;
      if (styleAliases.has(e) || argumentStyleReceivers.has(e)) return true;
      const access = trailingAccess(e);
      if (access && access.name === 'style') return true;
      /* A style object delivered by Promise resolution, a
       * generator yield, a function return or an IIFE is the
       * same CSSStyleDeclaration as the direct spelling. */
      if (delivery.deliveredSignal(e) && delivery.deliveredExprs(e)
          .some((d) => isStyleSourceExpr(d, depth + 1))) return true;
      const reflectGet = e.match(/^Reflect\s*(?:(?:\?\.)?\.\s*get|(?:\?\.)?\s*\[\s*['"`]get['"`]\s*\])\s*(?:\?\.)?\s*\(\s*([\s\S]*)\)$/);
      if (reflectGet) {
        const args = splitTopLevel(reflectGet[1], ',');
        const names = args.length >= 2 ? literalValues(args[1].trim(), consts, objects) : null;
        if (names && names.includes('style')) return true;
        if (args.length >= 2 && names && names.length === 1) {
          const entries = containerEntries(args[0], depth + 1);
          const hit = entries && entries.get(names[0]);
          if (hit && isStyleSourceExpr(hit, depth + 1)) return true;
        }
      }
      const branches = topLevelBranches(e);
      if (branches) return branches.some((b) => isStyleSourceExpr(b, depth + 1));
      /* IIFE returning the style, or receiving it as a parameter
       * and returning that parameter. */
      let m = e.match(/^\(\s*(?:\(\s*([^)]*)\)|([A-Za-z_$][\w$]*))\s*=>\s*(?:\{\s*return\s+)?([\s\S]+?)(?:;?\s*\})?\s*\)\s*\(([\s\S]*)\)$/) ||
        e.match(/^\(\s*function\s*(?:[A-Za-z_$][\w$]*)?\s*\(\s*([^)]*)\)\s*\{\s*return\s+([\s\S]+?);?\s*\}\s*\)\s*\(([\s\S]*)\)$/);
      if (m) {
        const params = (m[1] || m[2] || '').split(',').map((x) => x.trim()).filter(Boolean);
        const body = (m[3] !== undefined && m[2] !== undefined || m[1] !== undefined && m[3] !== undefined)
          ? (e.includes('function') ? m[2] : m[3]) : m[2];
        const argsText = e.includes('function') ? m[3] : m[4];
        const args = argsText !== undefined && argsText.trim()
          ? splitTopLevel(argsText, ',').map((x) => x.trim()) : [];
        const bodyTrim = String(body || '').trim().replace(/;$/, '');
        const paramAt = params.indexOf(bodyTrim);
        if (paramAt !== -1 && args[paramAt]) return isStyleSourceExpr(args[paramAt], depth + 1);
        if (isStyleSourceExpr(bodyTrim, depth + 1)) return true;
      }
      /* Trailing call: container.at(i)/.pop()/.shift(), map.get(k),
       * set.values().next() handled by the member route below. */
      if (e.endsWith(')')) {
        let d = 0; let quote = null; let openAt = -1;
        for (let i = 0; i < e.length; i++) {
          const ch = e[i];
          if (quote) { if (ch === '\\') i++; else if (ch === quote) quote = null; continue; }
          if (ch === '"' || ch === "'" || ch === '`') { quote = ch; continue; }
          if (ch === '(') d++;
          if (ch === ')') { d--; if (i === e.length - 1) openAt = e.lastIndexOf('(', i); }
        }
        /* Matching open paren for the final close. */
        const stack = []; quote = null; openAt = -1;
        for (let i = 0; i < e.length; i++) {
          const ch = e[i];
          if (quote) { if (ch === '\\') i++; else if (ch === quote) quote = null; continue; }
          if (ch === '"' || ch === "'" || ch === '`') { quote = ch; continue; }
          if (ch === '(') stack.push(i);
          else if (ch === ')') { const at = stack.pop(); if (i === e.length - 1) openAt = at; }
        }
        if (openAt > 0) {
          const head = e.slice(0, openAt).replace(/\?\.\s*$/, '').trimEnd();
          const argsText = e.slice(openAt + 1, -1);
          const callAccess = trailingAccess(head);
          if (callAccess && ['at', 'pop', 'shift', 'get'].includes(callAccess.name)) {
            const entries = containerEntries(callAccess.head, depth + 1);
            if (entries) {
              if (callAccess.name === 'get') {
                const ks = literalValues(argsText.trim(), consts, objects);
                const key = ks && ks.length === 1 ? ks[0] : argsText.trim();
                const hit = entries.get(key);
                return Boolean(hit && isStyleSourceExpr(hit, depth + 1));
              }
              if (callAccess.name === 'at') {
                const idx = Number(argsText.trim());
                const keys = [...entries.keys()].filter((k) => /^[0-9]+$/.test(k))
                  .sort((a, b) => Number(a) - Number(b));
                const key = idx < 0 ? keys[keys.length + idx] : String(idx);
                const hit = key !== undefined ? entries.get(key) : null;
                return Boolean(hit && isStyleSourceExpr(hit, depth + 1));
              }
              return [...entries.values()].some((v) => isStyleSourceExpr(v, depth + 1));
            }
            /* Bound map/set/array whose entries are paths only. */
            const boundHead = boundPathKeys(callAccess.head);
            if (boundHead && styleContainers.has(boundHead.name)) {
              if (callAccess.name === 'get') {
                const ks = literalValues(argsText.trim(), consts, objects);
                const key = ks && ks.length === 1 ? ks[0] : argsText.trim();
                return styleContainers.get(boundHead.name).has(key);
              }
              return [...styleContainers.get(boundHead.name)]
                .some((path) => !path.includes('.'));
            }
          }
        }
      }
      /* Trailing member: container.key / container[idx], nested
       * containers, and iterator .value (set.values().next().value). */
      if (access) {
        const iter = access.head.match(/^([\s\S]*)\s*(?:\?\.)?\.\s*(?:values|keys|entries)\s*\(\s*\)\s*(?:\?\.)?\.\s*next\s*\(\s*\)$/);
        if (iter && access.name === 'value') {
          const entries = containerEntries(iter[1], depth + 1);
          return Boolean(entries && [...entries.values()]
            .some((v) => isStyleSourceExpr(v, depth + 1)));
        }
        const bound = boundPathKeys(e);
        if (bound && styleContainers.has(bound.name) && bound.keys.length) {
          if (styleContainers.get(bound.name).has(bound.keys.join('.'))) return true;
        }
        const entries = containerEntries(access.head, depth + 1);
        if (entries) {
          const hit = entries.get(access.name);
          if (hit && isStyleSourceExpr(hit, depth + 1)) return true;
        }
      }
      const bracket = e.match(/^([\s\S]*)\s*\[\s*(?:([0-9]+)|['"`]([^'"`]+)['"`])\s*\]$/);
      if (bracket) {
        const bound = boundPathKeys(e);
        if (bound && styleContainers.has(bound.name) && bound.keys.length &&
            styleContainers.get(bound.name).has(bound.keys.join('.'))) return true;
        const entries = containerEntries(bracket[1], depth + 1);
        if (entries) {
          const hit = entries.get(bracket[2] || bracket[3]);
          if (hit && isStyleSourceExpr(hit, depth + 1)) return true;
        }
      }
      return false;
    };
    const noteStyleContainer = (name, rhs) => {
      const add = (path) => {
        if (!styleContainers.has(name)) styleContainers.set(name, new Set());
        styleContainers.get(name).add(String(path));
      };
      const walk = (expr, prefix, depth) => {
        if (depth > 4) return;
        const e = unwrapParens(String(expr).trim());
        if (prefix && isStyleSourceExpr(e)) { add(prefix); return; }
        const ctor = e.match(/^new\s+(?:(?:window|globalThis|self)\s*\.\s*)?(Map|WeakMap|Set)\b/);
        if (ctor && !prefix) {
          if (ctor[1] === 'Set') styleSetVars.add(name); else styleMapVars.add(name);
        }
        const branches = topLevelBranches(e);
        if (branches) { branches.forEach((b) => walk(b, prefix, depth + 1)); return; }
        const entries = containerEntries(e, depth);
        if (!entries) return;
        for (const [key, value] of entries) {
          walk(value, prefix ? `${prefix}.${key}` : key, depth + 1);
        }
      };
      walk(rhs, '', 0);
    };
    const balancedTextAt = (start) => {
      let depth = 0; let quote = null;
      for (let i = start; i < text.length; i++) {
        const ch = text[i];
        if (quote) {
          if (ch === '\\') i++;
          else if (ch === quote) quote = null;
          continue;
        }
        if (ch === '"' || ch === "'" || ch === '`') { quote = ch; continue; }
        if (ch === '{' || ch === '[' || ch === '(') depth++;
        if (ch === '}' || ch === ']' || ch === ')') {
          depth--;
          if (depth === 0) return text.slice(start, i + 1);
        }
      }
      return null;
    };
    const noteStyleAlias = (name, site) => {
      styleAliases.add(name);
      if (!aliasSites.has(name)) aliasSites.set(name, new Set());
      aliasSites.get(name).add(site);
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
          if ((mm = d.match(cachedRegExp(`^\\{([^{}]*)\\}\\s*=\\s*([\\s\\S]*)$`)))) {
            for (const entry of splitTopLevel(mm[1], ',')) {
              const kv = entry.trim().match(cachedRegExp(`^(${IDENT})\\s*(?::\\s*(${IDENT}))?`));
              if (kv && decodeIdent(kv[1]) === 'style') {
                const alias = decodeIdent(kv[2] || kv[1]);
                styleAliases.add(alias);
                if (!aliasSites.has(alias)) aliasSites.set(alias, new Set());
                aliasSites.get(alias).add(m.index);
              }
              if (kv) {
                const alias = decodeIdent(kv[2] || kv[1]);
                const source = unwrapParens((mm[2] || '').trim());
                const fromLiteral = isStyleSourceExpr(`${source}.${decodeIdent(kv[1])}`);
                const fromContainer = /^[A-Za-z_$][\w$]*$/.test(source) &&
                  styleContainers.has(source) &&
                  styleContainers.get(source).has(decodeIdent(kv[1]));
                if (fromLiteral || fromContainer) noteStyleAlias(alias, m.index);
              }
              if (kv && decodeIdent(kv[1]) === 'setProperty' && /\.style\b|\[\s*['"`]style['"`]\s*\]/.test(d)) {
                boundSetProps.add(decodeIdent(kv[2] || kv[1]));
              }
              if (kv && decodeIdent(kv[1]) === 'removeProperty' && /\.style\b|\[\s*['"`]style['"`]\s*\]/.test(d)) {
                boundRemoveProps.add(decodeIdent(kv[2] || kv[1]));
              }
              if (kv && /^removeAttribute(?:NS)?$/.test(decodeIdent(kv[1]))) {
                boundRemoveAttrs.add(decodeIdent(kv[2] || kv[1]));
              }
              if (kv && /^setAttribute(?:NS)?$/.test(decodeIdent(kv[1]))) {
                boundSetAttrs.add(decodeIdent(kv[2] || kv[1]));
              }
              if (kv && decodeIdent(kv[1]) === 'eval') {
                evalAliases.add(decodeIdent(kv[2] || kv[1]));
              }
              if (kv && ['String', 'Number', 'parseInt', 'parseFloat', 'BigInt'].includes(decodeIdent(kv[1])) &&
                  /\b(?:window|globalThis|self)\b/.test(d)) {
                addBinding(decodeIdent(kv[2] || kv[1]),
                  [`\u0001${decodeIdent(kv[1])}`], `decl@${m.index}:${kv[2] || kv[1]}`);
              }
              if (kv && /\bMath\b/.test(d) &&
                  ['floor', 'ceil', 'round', 'trunc', 'min', 'max', 'abs', 'pow', 'sqrt'].includes(decodeIdent(kv[1]))) {
                addBinding(decodeIdent(kv[2] || kv[1]),
                  [`\u0001Math.${decodeIdent(kv[1])}`], `decl@${m.index}:${kv[2] || kv[1]}`);
              }
            }
            continue;
          }
          if ((mm = d.match(/^\[([^\]]*)\]\s*=\s*([\s\S]*)$/))) {
            const source = mm[2].trim();
            splitTopLevel(mm[1], ',').forEach((entry, index) => {
              const aliasMatch = entry.trim().match(/^([A-Za-z_$][\w$]*)/);
              if (!aliasMatch) return;
              const fromLiteral = isStyleSourceExpr(`${source}[${index}]`);
              const fromContainer = /^[A-Za-z_$][\w$]*$/.test(source) &&
                styleContainers.has(source) &&
                styleContainers.get(source).has(String(index));
              if (fromLiteral || fromContainer) noteStyleAlias(aliasMatch[1], m.index);
            });
            continue;
          }
          if (!(mm = d.match(cachedRegExp(`^(${IDENT})\\s*=\\s*([\\s\\S]*)$`)))) continue;
          const name = decodeIdent(mm[1]); const rhs = mm[2].trim();
          if (isClearingValue(rhs) &&
              (assignmentCounts.get(name) || 0) <= 3) {
            nullBound.add(name);
            continue;
          }
          if ((isNonStringValue(rhs) || nonStringBound.has(rhs)) &&
              (assignmentCounts.get(name) || 0) <= 3) {
            nonStringBound.add(name);
            /* An object/array literal still feeds the object map
             * below (its entries/joined string are read there);
             * every other non-string has no literal value. */
            if (!/^[\[{]/.test(unwrapParens(rhs))) continue;
          }
          noteStyleContainer(name, rhs);
          if (isStyleSourceExpr(rhs) && (assignmentCounts.get(name) || 0) <= 3) {
            noteStyleAlias(name, m.index);
            continue;
          }
          const bracketStyle = rhs.match(/\[\s*([\s\S]*)\]\s*$/);
          const bracketNames = bracketStyle ? literalValues(bracketStyle[1], consts, objects) : null;
          /* Reflect.get(el, 'style') / Reflect['get'](el, `sty`+'le')
           * is el.style under another spelling; the property-name
           * argument is a literal expression like any other. */
          const reflectGet = rhs.match(/^Reflect\s*(?:(?:\?\.|\.)\s*get|(?:\?\.)?\s*\[\s*['"`]get['"`]\s*\])\s*(?:\?\.)?\s*\(([\s\S]*)\)$/);
          const reflectArgs = reflectGet ? splitTopLevel(reflectGet[1], ',') : null;
          const reflectNames = reflectArgs && reflectArgs.length >= 2
            ? literalValues(reflectArgs[1].trim(), consts, objects) : null;
          if (/\.style\s*$/.test(rhs) || styleAliases.has(rhs) ||
              (bracketNames && bracketNames.includes('style')) ||
              (reflectNames && reflectNames.includes('style'))) {
            styleAliases.add(name);
            if (!aliasSites.has(name)) aliasSites.set(name, new Set());
            aliasSites.get(name).add(m.index);
            continue;
          }
          if (/\.attributes\s*(?:\.\s*style|\[\s*['"]style['"]\s*\])\s*$/.test(rhs) ||
              /\.getAttributeNode(?:NS)?\s*\([^)]*['"]style['"]\s*\)\s*$/.test(rhs) ||
              /\.attributes\s*\.\s*getNamedItem\s*\(\s*['"]style['"]\s*\)\s*$/.test(rhs) ||
              attrAliases.has(rhs)) {
            attrAliases.add(name);
            continue;
          }
          /* Bound method aliases in every spelling:
           * el.style.setProperty.bind(el.style),
           * el.style['set'+'Property']['bi'+'nd'](el.style),
           * el.style?.removeProperty?.bind(el.style),
           * el[`removeAttribute`].bind(el), and re-binding an
           * alias that is already bound. */
          const bindMatch = rhs.match(/^([\s\S]*?)(?:(?:\?\.|\.)\s*bind|(?:\?\.)?\s*\[\s*([^\[\]]+?)\s*\])\s*(?:\?\.)?\s*\((?:[^()]|\([^()]*\))*\)\s*$/);
          const bindBracketNames = bindMatch && bindMatch[2] !== undefined
            ? literalValues(bindMatch[2].trim(), consts, objects) : null;
          if (bindMatch && (bindMatch[2] === undefined ||
              (bindBracketNames && bindBracketNames.includes('bind')))) {
            const head = bindMatch[1].trim();
            const access = trailingAccess(head);
            const kind = access ? styleMethodKind(access.head, access.name)
              : boundSetProps.has(head) ? 'setProperty'
              : boundRemoveProps.has(head) ? 'removeProperty'
              : boundRemoveAttrs.has(head) ? 'removeAttribute'
              : boundSetAttrs.has(head) ? 'setAttribute'
              : methodAliases.get(head) || null;
            if (kind && (assignmentCounts.get(name) || 0) <= 3) {
              if (kind === 'setProperty') boundSetProps.add(name);
              else if (kind === 'removeProperty') boundRemoveProps.add(name);
              else if (kind.startsWith('setAttribute')) boundSetAttrs.add(name);
              else boundRemoveAttrs.add(name);
              continue;
            }
          }
          /* Unbound method alias: const sp = el.style.setProperty
           * (any access spelling); its call/apply/bind forms are
           * dispatched where bound aliases are. */
          const rhsAccess = trailingAccess(rhs);
          const rhsKind = rhsAccess && styleMethodKind(rhsAccess.head, rhsAccess.name);
          if (rhsKind && (assignmentCounts.get(name) || 0) <= 3) {
            methodAliases.set(name, rhsKind);
            continue;
          }
          if (methodAliases.has(rhs) && (assignmentCounts.get(name) || 0) <= 3) {
            methodAliases.set(name, methodAliases.get(rhs));
            continue;
          }
          if (/^(?:window|globalThis|self)\s*(?:\.\s*eval|\[\s*['"]eval['"]\s*\])$/.test(rhs) ||
              rhs === 'eval' || /^eval\s*\.\s*bind\s*\(/.test(rhs) || evalAliases.has(rhs)) {
            evalAliases.add(name);
            continue;
          }
          if (/^(?:window|globalThis|self)\s*(?:\.\s*Function|\[\s*['"]Function['"]\s*\])$/.test(rhs) ||
              rhs === 'Function' || functionAliases.has(rhs)) {
            functionAliases.add(name);
            continue;
          }
          const mathAlias = rhs.match(/^(?:(?:window|globalThis|self)\s*\.\s*)?Math\s*(?:\.\s*(floor|ceil|round|trunc|min|max|abs|pow|sqrt)|\[\s*['"`](floor|ceil|round|trunc|min|max|abs|pow|sqrt)['"`]\s*\])$/) ||
            (() => {
              const entry = consts.get(rhs.replace(/\s*\.\s*(floor|ceil|round|trunc|min|max|abs|pow|sqrt)$/, ''));
              const marker = entry && [...entry.vals].find((v) => v === '\u0001Math');
              const mm2 = rhs.match(/\.\s*(floor|ceil|round|trunc|min|max|abs|pow|sqrt)$/);
              return marker && mm2 ? [rhs, mm2[1]] : null;
            })();
          if (mathAlias) {
            addBinding(name, [`\u0001Math.${mathAlias[1] || mathAlias[2]}`],
              `decl@${m.index}:${name}`);
            continue;
          }
          if (/^(?:(?:window|globalThis|self)\s*\.\s*)?Math$/.test(rhs) ||
              (() => {
                const entry = consts.get(rhs);
                return entry && [...entry.vals].includes('\u0001Math');
              })()) {
            addBinding(name, ['\u0001Math'], `decl@${m.index}:${name}`);
            continue;
          }
          const stringAlias = rhs.match(/^(?:(?:window|globalThis|self)\s*(?:(?:\?\.|\.)\s*|(?:\?\.)?\s*\[\s*['"`]))?(String|Number|parseInt|parseFloat|BigInt)(?:['"`]\s*\])?$/) ||
            (() => {
              const entry = consts.get(rhs);
              const marker = entry && [...entry.vals].find((v) => v.startsWith('\u0001'));
              return marker ? [rhs, marker.slice(1)] : null;
            })();
          if (stringAlias) {
            addBinding(name, [`\u0001${stringAlias[1]}`], `decl@${m.index}:${name}`);
            continue;
          }
          const created = rhs.match(/(?:createElement(?:NS)?|\[\s*['"`]createElement(?:NS)?['"`]\s*\])\s*(?:\?\.)?\s*\(\s*(?:[^,()]+,\s*)?['"`]([a-z][\w-]*)['"`]/i) ||
            rhs.match(/^make\s*\(\s*['"`]([a-z][\w-]*)['"`]/i) ||
            rhs.match(/querySelector\s*\(\s*['"`]([a-z][\w-]*)/i);
          if (created) {
            const tag = created[1].toLowerCase();
            if (elementVars.has(name) && elementVars.get(name) !== tag) elementVars.set(name, '');
            else elementVars.set(name, tag);
          }
          const cloneRhs = rhs.match(/^(?:(?:window|globalThis|self)\s*\.\s*)?structuredClone\s*(?:\?\.)?\s*\(\s*([\s\S]*)\s*\)$/);
          const containerRhs = cloneRhs ? cloneRhs[1].trim() : rhs;
          if (containerRhs.startsWith('{') && containerRhs.endsWith('}') && (assignmentCounts.get(name) || 0) <= 3) {
            if (!objects.has(name)) objects.set(name, new Map());
            for (const entry of parseObjectEntries(containerRhs.slice(1, -1))) {
              if (entry.spread) {
                const sub = objectLiteralEntries(entry.spread, consts, objects);
                if (sub) for (const [k, vals] of sub) {
                  if (!vals) continue;
                  if (!objects.get(name).has(k)) objects.get(name).set(k, new Set());
                  vals.forEach((v) => objects.get(name).get(k).add(v));
                }
                continue;
              }
              if (!entry.valueExpr) continue;
              const keys = entry.key ? [decodeIdent(entry.key)]
                : literalValues(entry.keyExpr, consts, objects);
              if (!keys) continue;
              const vals = literalValues(entry.valueExpr, consts, objects);
              if (vals === null) continue;
              for (const key of keys) {
                if (!objects.get(name).has(key)) objects.get(name).set(key, new Set());
                vals.forEach((v) => objects.get(name).get(key).add(v));
              }
            }
            continue;
          }
          if (containerRhs.startsWith('[') && containerRhs.endsWith(']') && (assignmentCounts.get(name) || 0) <= 3) {
            if (!objects.has(name)) objects.set(name, new Map());
            splitTopLevel(containerRhs.slice(1, -1), ',').forEach((item, index) => {
              const vals = literalValues(item.trim(), consts, objects);
              if (vals === null) return;
              if (!objects.get(name).has(String(index))) objects.get(name).set(String(index), new Set());
              vals.forEach((v) => objects.get(name).get(String(index)).add(v));
            });
            /* Keep the nested item structure so a bound
             * a.flat().join('') reads like the literal form. */
            const structure = evalArrayExpr(containerRhs, consts, objects);
            if (structure && structure.length === 1) {
              if (!objects.get(name).has('\u0002items')) {
                objects.get(name).set('\u0002items', new Set());
              }
              objects.get(name).get('\u0002items').add(JSON.stringify(structure[0]));
            }
            continue;
          }
          const vals = literalValues(rhs, consts, objects);
          if (vals !== null) addBinding(name, vals, `decl@${m.index}:${name}`);
        }
      }
      /* Plain reassignment to a literal also binds (all values kept). */
      const assignRe = cachedRegExp(String.raw`(?<![\w$.])(${IDENT})\s*=(?![=>])\s*(${VALUE_EXPR})(?=\s*(?:;|,|\)|\n|$))`, 'g');
      for (const m of text.matchAll(assignRe)) {
        const vals = literalValues(m[2], consts, objects);
        if (vals !== null) addBinding(decodeIdent(m[1]), vals, `assign@${m.index}`);
      }
      for (const m of text.matchAll(/(?<![\w$.])([A-Za-z_$][\w$]*)\s*=(?![=>])\s*(?:\(\s*(?:null|undefined)\s*\)|null|undefined|void(?:\s*\(\s*[^()]*\s*\)|\s+[0-9]+))(?=\s*(?:;|,|\)|\n|$))/g)) {
        if ((assignmentCounts.get(m[1]) || 0) <= 3) nullBound.add(m[1]);
      }
      for (const m of text.matchAll(/(?<![\w$.])([A-Za-z_$][\w$]*)\s*=(?![=>])\s*(?:\(\s*(?:false|true|NaN|Infinity)\s*\)|false|true|NaN|Infinity)(?=\s*(?:;|,|\)|\n|$))/g)) {
        if ((assignmentCounts.get(m[1]) || 0) <= 3) nonStringBound.add(m[1]);
      }
      /* Plain (non-declaration) container/alias assignments. */
      for (const m of text.matchAll(/(?<![\w$.])([A-Za-z_$][\w$]*)\s*=(?![=>])\s*([^\n;]{1,200}?)(?=\s*(?:;|\n|$))/g)) {
        if ((assignmentCounts.get(m[1]) || 0) > 3) continue;
        const rhs = splitTopLevel(m[2], ',')[0].trim();
        const head = rhs.match(/^([A-Za-z_$][\w$]*)\s*[.\[]/);
        if (!rhs.includes('style') &&
            !(head && styleContainers.has(head[1]))) continue;
        noteStyleContainer(m[1], rhs);
        if (isStyleSourceExpr(rhs)) noteStyleAlias(m[1], m.index);
      }
      /* Container mutations: m.set('s', el.style), a.push(el.style),
       * o.s = el.style, a[0] = el.style put the style in the same
       * container a literal would have. */
      for (const m of text.matchAll(/(?<![\w$.])([A-Za-z_$][\w$]*)\s*(?:(?:\?\.)?\.\s*(set|push|unshift)|(?:\?\.)?\s*\[\s*(['\"`][^'\"`]*['\"`](?:\s*\+\s*['\"`][^'\"`]*['\"`])*)\s*\])\s*(?:\?\.)?\s*\(/g)) {
        if ((assignmentCounts.get(m[1]) || 0) > 3 && !styleContainers.has(m[1])) continue;
        const openAt = m.index + m[0].length - 1;
        const args = balancedTextAt(openAt);
        if (!args || args.length > 300) continue;
        const parts = splitTopLevel(args.slice(1, -1), ',').map((x) => x.trim());
        const method = m[2] || (literalValues(m[3], consts, objects) || [])
          .find((n) => ['set', 'push', 'unshift', 'add'].includes(n));
        if (!method) continue;
        if (method === 'set' && parts.length >= 2 && isStyleSourceExpr(parts[1])) {
          const ks = literalValues(parts[0], consts, objects);
          styleMapVars.add(m[1]);
          if (!styleContainers.has(m[1])) styleContainers.set(m[1], new Set());
          styleContainers.get(m[1]).add(ks && ks.length === 1 ? ks[0] : parts[0]);
        } else if (method !== 'set' && parts.some((x) => isStyleSourceExpr(x))) {
          if (!styleContainers.has(m[1])) styleContainers.set(m[1], new Set());
          styleContainers.get(m[1]).add('0');
          styleContainers.get(m[1]).add('*');
        }
      }
      for (const m of text.matchAll(/(?<![\w$.])([A-Za-z_$][\w$]*)\s*(?:\.\s*([A-Za-z_$][\w$]*)|\[\s*(?:([0-9]+)|['"`]([^'"`]+)['"`])\s*\])\s*=(?![=>])\s*([^;\n]{1,120})/g)) {
        if (!/style/.test(m[5]) && !styleAliases.has(m[5].trim())) continue;
        if (!isStyleSourceExpr(splitTopLevel(m[5], ',')[0])) continue;
        if (!styleContainers.has(m[1])) styleContainers.set(m[1], new Set());
        styleContainers.get(m[1]).add(m[2] || m[3] || m[4]);
      }
      /* An IIFE receiving the style object as a parameter:
       * ((s) => { s.minHeight = '20px' })(el.style), the
       * expression-body and function forms included. */
      const noteIifeParams = (paramsText, argsText, site) => {
        const params = paramsText.split(',').map((x) => x.trim())
          .filter((x) => /^[A-Za-z_$][\w$]*$/.test(x));
        const args = splitTopLevel(argsText, ',').map((x) => x.trim());
        params.forEach((param, index) => {
          if (args[index] && isStyleSourceExpr(args[index])) {
            noteStyleAlias(param, site);
          }
        });
      };
      const iifeBlock = (paramsText, bodyStart, site, needsCloseParen) => {
        const body = balancedTextAt(bodyStart);
        if (!body || body.length > 4000) return;
        const tail = text.slice(bodyStart + body.length);
        const call = tail.match(needsCloseParen
          ? /^\s*\)\s*\(\s*/ : /^\s*\(\s*/);
        if (!call) return;
        const argsAt = bodyStart + body.length + call[0].length - 1;
        const args = balancedTextAt(argsAt);
        if (args) noteIifeParams(paramsText, args.slice(1, -1), site);
      };
      for (const m of text.matchAll(/\(\s*function\s*(?:[A-Za-z_$][\w$]*)?\s*\(\s*([^)]*)\)\s*\{/g)) {
        iifeBlock(m[1], m.index + m[0].length - 1, m.index, true);
      }
      for (const m of text.matchAll(/(?:!|void\s+)function\s*(?:[A-Za-z_$][\w$]*)?\s*\(\s*([^)]*)\)\s*\{/g)) {
        iifeBlock(m[1], m.index + m[0].length - 1, m.index, false);
      }
      for (const m of text.matchAll(/\(\s*\(\s*([^)]*)\)\s*=>\s*\{/g)) {
        iifeBlock(m[1], m.index + m[0].length - 1, m.index, true);
      }
      for (const m of text.matchAll(/\(\s*([A-Za-z_$][\w$]*)\s*=>\s*\{/g)) {
        iifeBlock(m[1], m.index + m[0].length - 1, m.index, true);
      }
      for (const m of text.matchAll(/\(\s*\(\s*([^)]*)\)\s*=>\s*(?!\{)/g)) {
        /* Expression body: scan to the outer close paren at
         * depth 1, then the invocation argument list. */
        let depth = 1; let quote = null; let closeAt = -1;
        for (let i = m.index + m[0].length; i < text.length && i < m.index + 800; i++) {
          const ch = text[i];
          if (quote) {
            if (ch === '\\') i++;
            else if (ch === quote) quote = null;
            continue;
          }
          if (ch === '"' || ch === "'" || ch === '`') { quote = ch; continue; }
          if (ch === '(' || ch === '[' || ch === '{') depth++;
          if (ch === ')' || ch === ']' || ch === '}') {
            depth--;
            if (depth === 0) { closeAt = i; break; }
          }
        }
        if (closeAt === -1) continue;
        const tail = text.slice(closeAt + 1);
        const call = tail.match(/^\s*\(\s*/);
        if (!call) continue;
        const argsAt = closeAt + 1 + call[0].length - 1;
        const args = balancedTextAt(argsAt);
        if (args) noteIifeParams(m[1], args.slice(1, -1), m.index);
      }
      /* A .then callback parameter, a named handler parameter
       * and a named function parameter receiving the style
       * object bind exactly like an IIFE parameter:
       * Promise.resolve(el.style).then(s => { s.minHeight =
       * '20px' }), Promise.all([el.style]).then(([s]) => ...),
       * function h(s) { s.minHeight = '20px' } h(el.style).
       * Destructured parameters bind through their slots. */
      const bindStyleParam = (param, arg, site) => {
        const isRestParam = String(param).trim().startsWith('...');
        let rawParam = String(param).trim().replace(/^\.\.\./, '');
        let depth = 0; let quote = null; let dflt = null;
        for (let i = 0; i < rawParam.length; i++) {
          const ch = rawParam[i];
          if (quote) { if (ch === quote && rawParam[i - 1] !== '\\') quote = null; continue; }
          if (ch === '"' || ch === "'" || ch === '`') { quote = ch; continue; }
          if (ch === '(' || ch === '[' || ch === '{') depth++;
          else if (ch === ')' || ch === ']' || ch === '}') depth--;
          else if (depth === 0 && ch === '=' && rawParam[i + 1] !== '=' &&
              rawParam[i + 1] !== '>') {
            dflt = rawParam.slice(i + 1).trim();
            rawParam = rawParam.slice(0, i).trim();
            break;
          }
        }
        const p = rawParam;
        const a = (!arg || String(arg).trim() === 'undefined') && dflt
          ? dflt : String(arg || '').trim();
        if (!p || !a) return;
        if (/^[A-Za-z_$][\w$]*$/.test(p)) {
          if (isStyleSourceExpr(a)) noteStyleAlias(p, site);
          else if (isRestParam) noteStyleContainer(p, a);
          return;
        }
        if (p.startsWith('[') && p.endsWith(']')) {
          const items = a.startsWith('[') && a.endsWith(']')
            ? splitTopLevel(a.slice(1, -1), ',').map((x) => x.trim()) : null;
          splitTopLevel(p.slice(1, -1), ',').forEach((rawName, index) => {
            const name = rawName.trim().replace(/^\.\.\./, '');
            bindStyleParam(name,
              items && items[index] !== undefined ? items[index] : `${a}[${index}]`,
              site);
          });
          return;
        }
        if (p.startsWith('{') && p.endsWith('}')) {
          for (const raw of splitTopLevel(p.slice(1, -1), ',')) {
            const kv = raw.trim().match(
              /^(?:([A-Za-z_$][\w$]*)|['"`]([^'"`]+)['"`])\s*(?::\s*([\s\S]*))?$/);
            if (!kv) continue;
            const key = kv[1] || kv[2];
            const target = (kv[3] || key).trim();
            if (key === 'style' && /^[A-Za-z_$][\w$]*$/.test(target)) {
              noteStyleAlias(target, site);
            } else {
              bindStyleParam(target, `${a}.${key}`, site);
            }
          }
        }
      };
      const bindStyleParams = (paramsText, argsText, site, bodyText = '') => {
        const params = splitTopLevel(paramsText, ',')
          .map((x) => x.trim()).filter(Boolean);
        const args = argsText.trim()
          ? splitTopLevel(argsText, ',').map((x) => x.trim()) : [];
        if (bodyText && /arguments\s*\[/.test(bodyText)) {
          for (const am of bodyText.matchAll(
              /arguments\s*\[\s*([0-9]+)\s*\]/g)) {
            const arg = args[Number(am[1])];
            if (arg && isStyleSourceExpr(arg)) {
              argumentStyleReceivers.add(`arguments[${am[1]}]`);
            }
          }
        }
        params.forEach((param, index) => {
          if (param.startsWith('...')) {
            bindStyleParam(param, `[${args.slice(index).join(',')}]`, site);
          } else if (args[index] !== undefined || param.includes('=')) {
            bindStyleParam(param, args[index], site);
          }
        });
      };
      for (const binding of delivery.thenBindings()) {
        for (const argExpr of binding.argExprs) {
          /* One site per delivery kind, not per parameter
           * list: a bundle reuses one-letter parameter names
           * in hundreds of functions, and counting each
           * parameter list as a rebinding would poison a
           * genuine style alias bound in the same file. */
          bindStyleParams(binding.paramsText, argExpr, 'then');
        }
      }
      for (const binding of delivery.iterationBindings()) {
        for (const argExpr of binding.argExprs) {
          if (/style|Proxy|Object\s*\.\s*create/.test(argExpr) ||
              styleAliases.has(argExpr.trim())) {
            bindStyleParams(binding.paramsText, argExpr, 'then');
          }
        }
      }
      for (const binding of delivery.eventBindings()) {
        for (const argExpr of binding.argExprs) {
          /* e.detail/e.data is the style object; the direct
           * receiver scan below resolves e.detail/e.data, and a
           * destructured {detail: s} parameter binds here. */
          bindStyleParams(binding.paramsText, argExpr, 'then');
        }
      }
      for (const binding of delivery.callBindings()) {
        if (!/style|Promise|\byield\b|\.next\s*\(/.test(binding.argsText) &&
            !/style/.test(binding.paramsText) &&
            !/arguments\s*\[/.test(binding.body || '') &&
            !splitTopLevel(binding.argsText, ',')
              .some((a) => styleAliases.has(a.trim()))) continue;
        bindStyleParams(binding.paramsText, binding.argsText, 'call',
          binding.body);
      }
    };
    collectBindings(); collectBindings();
    /* A JS-created or JS-found viewport meta with initial-scale
     * below 1 shrinks every hit area exactly like the markup
     * form: const m = document.createElement('meta');
     * m.name = 'viewport'; m.content = 'initial-scale=0.4'
     * (property, bracket, setAttribute/setAttributeNS and
     * Object.assign spellings, in any order), and a content
     * write on a meta found by a viewport selector. A scale of
     * 1 or above, and a non-viewport meta, still pass. */
    {
      const metaVars = new Map(); /* name -> {names:Set, contents:Set, viewport:bool} */
      const metaEntry = (name) => {
        if (!metaVars.has(name)) {
          metaVars.set(name, { names: new Set(), contents: new Set(), viewport: false });
        }
        return metaVars.get(name);
      };
      for (const m of text.matchAll(
          /(?<![\w$.])([A-Za-z_$][\w$]*)\s*=(?![=>])\s*[^;\n]{0,160}?createElement(?:NS)?\s*(?:\?\.)?\s*\(\s*(?:[^,()]+,\s*)?['"`]meta['"`]/gi)) {
        metaEntry(m[1]);
      }
      for (const m of text.matchAll(
          /(?<![\w$.])([A-Za-z_$][\w$]*)\s*=(?![=>])\s*[^;\n]{0,160}?(?:querySelector|getElementsByTagName)\s*(?:\?\.)?\s*\(\s*['"`]([^'"`]*meta[^'"`]*)['"`]/gi)) {
        const entry = metaEntry(m[1]);
        if (/viewport/i.test(m[2])) entry.viewport = true;
      }
      const noteMetaValue = (name, prop, valueExpr) => {
        if (!metaVars.has(name)) return;
        const vals = literalValues(String(valueExpr).trim(), consts, objects);
        if (!vals) return;
        const entry = metaVars.get(name);
        vals.forEach((v) => entry[prop === 'name' ? 'names' : 'contents'].add(String(v)));
      };
      for (const m of text.matchAll(
          /(?<![\w$.])([A-Za-z_$][\w$]*)\s*(?:(?:\?\.)?\.\s*(name|content)|(?:\?\.)?\s*\[\s*['"`](name|content)['"`]\s*\])\s*=(?!=)\s*([^\n;{}]{1,200})/g)) {
        noteMetaValue(m[1], m[2] || m[3], splitTopLevel(m[4], ',')[0]);
      }
      for (const m of text.matchAll(
          /(?<![\w$.])([A-Za-z_$][\w$]*)\s*(?:(?:\?\.)?\.\s*(setAttributeNS|setAttribute)|(?:\?\.)?\s*\[\s*['"`](setAttributeNS|setAttribute)['"`]\s*\])\s*(?:\?\.)?\s*\(/g)) {
        if (!metaVars.has(m[1])) continue;
        const method = m[2] || m[3];
        let d = 0; let quote = null; let argsText = null;
        const openAt = m.index + m[0].length - 1;
        for (let i = openAt; i < text.length && i < openAt + 500; i++) {
          const ch = text[i];
          if (quote) { if (ch === '\\') i++; else if (ch === quote) quote = null; continue; }
          if (ch === '"' || ch === "'" || ch === '`') quote = ch;
          else if (ch === '(' || ch === '[' || ch === '{') d++;
          else if (ch === ')' || ch === ']' || ch === '}') {
            d--; if (d === 0) { argsText = text.slice(openAt + 1, i); break; }
          }
        }
        if (argsText === null) continue;
        const args = splitTopLevel(argsText, ',').map((a) => a.trim());
        const nameIdx = method === 'setAttributeNS' && args.length > 2 ? 1 : 0;
        const attrVals = args[nameIdx] !== undefined
          ? literalValues(args[nameIdx], consts, objects) : null;
        if (!attrVals || args[nameIdx + 1] === undefined) continue;
        for (const attr of attrVals) {
          const prop = String(attr).trim().toLowerCase();
          if (prop === 'name' || prop === 'content') {
            noteMetaValue(m[1], prop, args[nameIdx + 1]);
          }
        }
      }
      for (const m of text.matchAll(/Object\s*\.\s*assign\s*\(\s*([A-Za-z_$][\w$]*)\s*,\s*\{([^{}]{0,300})\}/g)) {
        if (!metaVars.has(m[1])) continue;
        for (const raw of splitTopLevel(m[2], ',')) {
          const kv = raw.trim().match(/^(?:(name|content)|['"`](name|content)['"`])\s*:\s*([\s\S]*)$/);
          if (kv) noteMetaValue(m[1], kv[1] || kv[2], kv[3]);
        }
      }
      const checkViewportContent = (content) => {
        const scale = String(content).match(/initial-scale\s*=\s*([0-9]*\.?[0-9]+)/i);
        if (scale && Number(scale[1]) < 1) {
          failures.push(`${file}: viewport initial-scale=${scale[1]} shrinks every hit area below its declared size; keep initial-scale at 1 or above`);
        }
      };
      for (const entry of metaVars.values()) {
        const isViewport = entry.viewport ||
          [...entry.names].some((n) => n.trim().toLowerCase() === 'viewport');
        if (!isViewport) continue;
        entry.contents.forEach(checkViewportContent);
      }
      /* Direct chain / viewport-selector content write. */
      for (const m of text.matchAll(
          /(?:createElement(?:NS)?\s*(?:\?\.)?\s*\(\s*(?:[^,()]+,\s*)?['"`]meta['"`]\s*\)|querySelector\s*(?:\?\.)?\s*\(\s*['"`][^'"`]*meta[^'"`]*viewport[^'"`]*['"`]\s*\))\s*(?:\?\.)?\.\s*content\s*=(?!=)\s*([^\n;{}]{1,200})/gi)) {
        const vals = literalValues(splitTopLevel(m[1], ',')[0].trim(), consts, objects);
        if (vals) vals.forEach(checkViewportContent);
      }
    }
    /* Balanced call-argument text from the opening paren. */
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
    for (const alias of [...styleAliases]) {
      /* Poison on many direct rebinding sites. Delivered-parameter
       * buckets (then/call/iteration/event) are scope-blind
       * parameter names, not rebindings of the direct alias, so
       * they do not push a genuine direct alias over the edge;
       * a name bound only through delivered parameters still
       * poisons when every delivery kind reuses it. */
      const sites = aliasSites.get(alias) || new Set();
      const direct = [...sites].filter((x) => typeof x === 'number').length;
      if (direct > 3 || (direct === 0 && sites.size > 3)) {
        styleAliases.delete(alias);
      }
    }
    /* Raw right-hand side from a position, up to the top-level
     * statement/argument end: the value-expression capture above
     * cannot spell cssText={} / =[] / =Symbol() / =(()=>{}), so
     * those assignments are read raw and judged by the same
     * non-string rule. */
    const rawRhsAt = (start) => {
      let depth = 0; let quote = null;
      for (let i = start; i < text.length; i++) {
        const ch = text[i];
        if (quote) { if (ch === '\\') i++; else if (ch === quote) quote = null; continue; }
        if (ch === '"' || ch === "'" || ch === '`') { quote = ch; continue; }
        if (ch === '(' || ch === '[' || ch === '{') depth++;
        else if (ch === ')' || ch === ']' || ch === '}') {
          if (depth === 0) return text.slice(start, i);
          depth--;
        } else if (depth === 0 && (ch === ';' || ch === ',' || ch === '\n')) {
          return text.slice(start, i);
        }
      }
      return text.slice(start);
    };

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
      /* cssText=null / =undefined / =void 0 / =void(0) / =void 1 /
       * =(null) (or a name bound to one) coerces to an invalid
       * declaration list and wipes every inline floor exactly
       * like cssText=''. So does any non-string value:
       * cssText=false/true/{}/NaN/Symbol() (or a name bound to
       * one) coerces to a declaration-free string. */
      const bare = String(expr).trim();
      if (isClearingValue(bare) || nullBound.has(bare) ||
          isNonStringValue(bare) || nonStringBound.has(bare)) {
        failures.push(`${file}: inline/injected style = ${bare.slice(0, 40)} -- clearing the inline style removes the ${TARGET_PX}px floors it carried; set the proven floors instead of wiping them`);
        return;
      }
      /* Coercions that do carry a string: an array literal joins
       * its items with commas, a bound array likewise, an object
       * with a literal toString/valueOf becomes that string, and
       * new String('...') is the string it wraps. Read each as
       * the declaration list it becomes. */
      const unwrapped = unwrapParens(bare);
      let coerced = null;
      if (unwrapped.startsWith('[') && unwrapped.endsWith(']')) {
        const items = splitTopLevel(unwrapped.slice(1, -1), ',')
          .map((x) => x.trim()).filter(Boolean);
        const itemVals = items.map((item) => literalValues(item, consts, objects) ||
          (isNonStringValue(item) || isClearingValue(item) ? ['x'] : null));
        if (itemVals.every((v) => v !== null)) {
          coerced = itemVals.reduce((acc, vals) =>
            acc.flatMap((c) => vals.map((v) => (c ? `${c},${v}` : v))), ['']);
        }
      } else if (/^[A-Za-z_$][\w$]*$/.test(unwrapped) && objects.has(unwrapped) &&
          objects.get(unwrapped).has('0')) {
        const bound = objects.get(unwrapped);
        coerced = [''];
        for (let i = 0; bound.has(String(i)); i++) {
          coerced = coerced.flatMap((c) => [...bound.get(String(i))]
            .map((v) => (c ? `${c},${v}` : v)));
        }
      } else if (unwrapped.startsWith('{') && unwrapped.endsWith('}')) {
        const ret = unwrapped.match(/\b(?:toString|valueOf)\s*(?::\s*(?:\(\s*\)\s*=>|function\s*\(\s*\)\s*\{\s*return)|\(\s*\)\s*\{\s*return)\s*([\s\S]*?)(?:;|\})?\s*\}?\s*$/);
        if (ret) { declListFromValue(ret[1].trim()); return; }
        failures.push(`${file}: inline/injected style = ${bare.slice(0, 40)} -- clearing the inline style removes the ${TARGET_PX}px floors it carried; set the proven floors instead of wiping them`);
        return;
      } else {
        const wrapped = unwrapped.match(/^new\s+String\s*\(\s*([\s\S]*)\s*\)$/);
        if (wrapped) { declListFromValue(wrapped[1]); return; }
      }
      const vals = coerced || literalValues(expr, consts, objects);
      if (vals === null) return;
      for (const v of vals) {
        /* cssText='' / setAttribute('style','') / attr.value=''
         * wipes every inline floor at once. */
        if (!String(v).trim()) {
          failures.push(`${file}: inline/injected style = '' -- clearing the inline style removes the ${TARGET_PX}px floors it carried; set the proven floors instead of wiping them`);
          continue;
        }
        /* cssText='null' / any string with no declaration in it
         * parses to an empty list and wipes the floors the same
         * way; a real declaration list always carries a colon. */
        if (parseDecls(String(v)).length === 0) {
          failures.push(`${file}: inline/injected style = '${String(v).trim().slice(0, 40)}' -- a declaration list with no declarations clears the inline style and removes the ${TARGET_PX}px floors it carried; set the proven floors instead of wiping them`);
          continue;
        }
        /* min-* in a string that appears verbatim in the source is
         * caught by the bare-declaration scan below; skip it here
         * so one declaration counts once. A concat/template/bound
         * string the bare scan cannot see is emitted in full. */
        scanDeclList(file, null, v, {
          skipMin: text.includes(v), emit: (p, c) => checkJsDecl(file, p, c),
        });
      }
    };
    const stylePropAssign = (name, expr, { numericPx = false } = {}) => {
      const n = decodeIdent(String(name)).trim();
      if (n === 'cssText') { declListFromValue(expr); return; }
      const prop = propFromName(n);
      if (prop && (prop === 'min-height' || prop === 'min-width')) {
        const vals = literalValues(expr, consts, objects);
        if ((vals && vals.some((v) => !String(v).trim())) ||
            isClearingValue(String(expr).trim()) ||
            nullBound.has(String(expr).trim()) ||
            (isNonStringValue(String(expr).trim()) && !vals) ||
            nonStringBound.has(String(expr).trim())) {
          failures.push(`${file}: inline/injected ${prop} = '' -- clearing the min-size removes the ${TARGET_PX}px floor; declare a proven min-size instead`);
          return;
        }
      }
      if (prop) declFromValue(prop, expr, { numericPx });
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
      /* A bare numeric assignment (a[x][y] = 0 in a bundle) is
       * not a CSS length; browsers drop unitless size values. */
      if (!numericPx && /^[+-]?(?:0[xX][0-9a-fA-F_]+|0[bB][01_]+|0[oO][0-7_]+|[0-9][0-9_]*(?:\.[0-9_]*)?|\.[0-9]+)n?$/.test(String(expr).trim())) return;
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
    const styleRe = cachedRegExp(
      String.raw`\.${WS}style${WS}(?:\?\.|\.)${WS}(${IDENT})${WS}${ASSIGN}${WS}(${VALUE_OR_ARITH})` +
      String.raw`|\.${WS}style${WS}(?:\?\.|\.)?${WS}\[${WS}(${VALUE_EXPR})${WS}\]${WS}${ASSIGN}${WS}(${VALUE_OR_ARITH})` +
      /* el['style'].minHeight / el?.['sty'+'le']?.minHeight /
       * el[`style`]['minHeight']: bracket access to the style
       * object itself, name literal/concat/template/optional. */
      String.raw`|(?:\?\.|\.)?${WS}\[${WS}(${VALUE_EXPR})${WS}\]${WS}(?:\?\.|\.)${WS}(${IDENT})${WS}${ASSIGN}${WS}(${VALUE_OR_ARITH})` +
      String.raw`|(?:\?\.|\.)?${WS}\[${WS}(${VALUE_EXPR})${WS}\]${WS}(?:\?\.|\.)?${WS}\[${WS}(${VALUE_EXPR})${WS}\]${WS}${ASSIGN}${WS}(${VALUE_OR_ARITH})`, 'g');
    for (const m of text.matchAll(styleRe)) {
      if (m[1]) { stylePropAssign(m[1], m[2]); continue; }
      if (m[3] !== undefined) {
        const names = literalValues(m[3], consts, objects);
        if (names) names.forEach((n) => stylePropAssign(n, m[4]));
        else computedStyleValue(m[4]);
        continue;
      }
      if (m[5] !== undefined) {
        const owners = literalValues(m[5], consts, objects);
        if (owners && owners.includes('style')) stylePropAssign(m[6], m[7]);
        else if (!owners && (propFromName(m[6]) || SHRINK_PROPS.includes(decodeIdent(m[6]).toLowerCase()) ||
            decodeIdent(m[6]) === 'cssText')) {
          /* el[computed].minHeight = '20px' can land on el.style. */
          if (decodeIdent(m[6]) === 'cssText') declListFromValue(m[7]);
          else computedStyleValue(m[7]);
        }
        continue;
      }
      const owners = literalValues(m[8], consts, objects);
      if (owners && owners.includes('style')) {
        const names = literalValues(m[9], consts, objects);
        if (names) names.forEach((n) => stylePropAssign(n, m[10]));
        else computedStyleValue(m[10]);
      } else if (!owners) computedStyleValue(m[10]);
    }
    if (styleAliases.size) {
      /* One alternation scan for every alias: a bundle binds
       * dozens of one-letter style aliases, and a full-text
       * scan per alias is the census hot spot. */
      const aliasNames = [...styleAliases]
        .sort((a, b) => b.length - a.length)
        .map((n) => n.replace(/[$]/g, '\\$')).join('|');
      const aliasRe = cachedRegExp(
        String.raw`(?<![\w$.])(?:${aliasNames})${WS}(?:\?\.|\.)${WS}(${IDENT})${WS}${ASSIGN}${WS}(${VALUE_OR_ARITH})` +
        String.raw`|(?<![\w$.])(?:${aliasNames})${WS}(?:\?\.|\.)?${WS}\[${WS}(${VALUE_EXPR})${WS}\]${WS}${ASSIGN}${WS}(${VALUE_OR_ARITH})`, 'g');
      for (const m of text.matchAll(aliasRe)) {
        if (m[1]) { stylePropAssign(m[1], m[2]); continue; }
        const names = literalValues(m[3], consts, objects);
        if (names) names.forEach((n) => stylePropAssign(n, m[4]));
        else computedStyleValue(m[4]);
      }
    }
    /* A style object reached through a delivery with no alias
     * name to scan for: new Proxy(el.style, {}).minHeight,
     * Object.create(el.style).minHeight,
     * [el.style].find(() => true).minHeight,
     * [el.style][Symbol.iterator]().next().value.minHeight,
     * new Set([el.style]).values().next().value.minHeight, and
     * an event/message payload e.detail.minHeight / e.data
     * .minHeight where the dispatched/posted payload is the
     * style object. The receiver is resolved through the same
     * delivery machinery; plain el.style and bare aliases are
     * already counted above and skipped. */
    if (/Proxy|Object\s*\.\s*create|Symbol\s*\.\s*(?:async)?[Ii]terator|\.\s*(?:find|findLast|values|entries)\s*\(|\.\s*(?:detail|data)\s*(?:\?\.)?\./.test(text)) {
      const eventStyleReceivers = new Set();
      for (const binding of delivery.eventBindings()) {
        const params = splitTopLevel(binding.paramsText, ',')
          .map((x) => x.trim()).filter(Boolean);
        const param = params[0];
        if (!param || !/^[A-Za-z_$][\w$]*$/.test(param)) continue;
        for (const argExpr of binding.argExprs) {
          const kv = argExpr.match(/^\{\s*(detail|data)\s*:\s*([\s\S]*)\}$/);
          if (kv && isStyleSourceExpr(kv[2].trim())) {
            eventStyleReceivers.add(`${param}.${kv[1]}`);
          }
        }
      }
      const receiverBeforeStyle = (index) => {
        let pos = index;
        for (let guard = 0; guard < 14; guard++) {
          while (pos > 0 && /\s/.test(text[pos - 1])) pos--;
          if (pos > 0 && (text[pos - 1] === ')' || text[pos - 1] === ']')) {
            let depth = 0; let quote = null; let openAt = -1;
            for (let k = pos - 1; k >= 0 && k >= index - 900; k--) {
              const ch = text[k];
              if (quote) {
                if (ch === quote && text[k - 1] !== '\\') quote = null;
                continue;
              }
              if (ch === '"' || ch === "'" || ch === '`') { quote = ch; continue; }
              if (ch === ')' || ch === ']') depth++;
              else if (ch === '(' || ch === '[') {
                depth--;
                if (depth === 0) { openAt = k; break; }
              }
            }
            if (openAt === -1) break;
            pos = openAt;
          }
          let extended = false;
          while (pos > 0 && /[\w$.]/.test(text[pos - 1])) { pos--; extended = true; }
          if (pos >= 2 && text.slice(pos - 2, pos) === '?.') { pos -= 2; extended = true; }
          if (text.slice(Math.max(0, pos - 4), pos) === 'new ') pos -= 4;
          if (!extended) break;
          while (pos > 0 && /\s/.test(text[pos - 1])) pos--;
          if (!(pos > 0 && (text[pos - 1] === ')' || text[pos - 1] === ']'))) break;
        }
        return text.slice(pos, index).trim();
      };
      const deliveredStyleReceiver = (receiver) => {
        const r = String(receiver || '').trim();
        if (!r || r.length > 500) return false;
        if (eventStyleReceivers.has(r.replace(/\s+/g, ''))) return true;
        if (!/Proxy|Object\s*\.\s*(?:create|freeze|seal)|Symbol\s*\.\s*(?:async)?[Ii]terator|\.\s*(?:find|findLast)\s*\(|\.\s*(?:values|entries)\s*\(\s*\)\s*(?:\?\.)?\.\s*next\s*\(|WeakRef|\.\s*deref\s*\(|groupBy|toReversed|symmetricDifference|cloneNode|importNode|adoptNode|arguments\s*\[/.test(r) &&
            !delivery.deliveredSignal(r)) return false;
        return isStyleSourceExpr(r);
      };
      for (const m of text.matchAll(cachedRegExp(
          String.raw`\s*(?:\?\.)?\.\s*(${IDENT})\s*${ASSIGN}\s*(${VALUE_OR_ARITH})`, 'g'))) {
        const name = decodeIdent(m[1]);
        if (!propFromName(name) && name !== 'cssText' &&
            !SHRINK_PROPS.includes(name.toLowerCase())) continue;
        const receiver = receiverBeforeStyle(m.index);
        if (eventStyleReceivers.has(receiver.replace(/\s+/g, ''))) stylePropAssign(name, m[2]);
      }
      for (const m of text.matchAll(
          /\s*(?:\?\.)?\.\s*(setProperty|removeProperty)\s*(?:\?\.)?\s*\(/g)) {
        const receiver = receiverBeforeStyle(m.index);
        if (!deliveredStyleReceiver(receiver)) continue;
        const argsText = callArgs(m.index + m[0].length - 1);
        if (argsText === null) continue;
        const args = splitTopLevel(argsText, ',').map((a) => a.trim());
        const names = args.length ? literalValues(args[0], consts, objects) : null;
        if (!names) continue;
        for (const name of names) {
          if (m[1] === 'removeProperty') {
            const prop = propFromName(name);
            if (prop === 'min-height' || prop === 'min-width') {
              failures.push(`${file}: inline/injected ${prop} removed -- removing the min-size removes the ${TARGET_PX}px floor; declare a proven min-size instead`);
            }
          } else if (args[1] !== undefined) {
            stylePropAssign(name, args[1]);
          }
        }
      }
    }
    /* A style object reached through a container/wrapper:
     * [el.style][0].minHeight = ..., ({s: el.style}).s.cssText,
     * const a = [el.style]; a[0].minHeight = ...,
     * const o = {s: el.style}; o.s['minHeight'] = ... */
    if (styleContainers.size) {
      const containerNames = [...styleContainers.keys()]
        .map((n) => n.replace(/[$]/g, '\\$')).join('|');
      const containerRe = cachedRegExp(
        String.raw`(?<![\w$.])(${containerNames})${WS}(?:\?\.)?${WS}(?:\.\s*(${IDENT})|\[\s*([0-9]+)\s*\]|\[\s*['"\x60]([^'"\x60]+)['"\x60]\s*\])${WS}(?:\?\.|\.)${WS}(${IDENT})${WS}${ASSIGN}${WS}(${VALUE_OR_ARITH})` +
        String.raw`|(?<![\w$.])(${containerNames})${WS}(?:\?\.)?${WS}(?:\.\s*(${IDENT})|\[\s*([0-9]+)\s*\]|\[\s*['"\x60]([^'"\x60]+)['"\x60]\s*\])${WS}(?:\?\.)?${WS}\[${WS}(${VALUE_EXPR})${WS}\]${WS}${ASSIGN}${WS}(${VALUE_OR_ARITH})`, 'g');
      for (const m of text.matchAll(containerRe)) {
        if (m[1] !== undefined) {
          const key = m[2] ? decodeIdent(m[2]) : m[3] || m[4];
          if (styleContainers.get(m[1])?.has(key)) stylePropAssign(m[5], m[6]);
          continue;
        }
        const key = m[8] ? decodeIdent(m[8]) : m[9] || m[10];
        if (!styleContainers.get(m[7])?.has(key)) continue;
        const names = literalValues(m[11], consts, objects);
        if (names) names.forEach((n) => stylePropAssign(n, m[12]));
        else computedStyleValue(m[12]);
      }
    }
    for (const m of text.matchAll(cachedRegExp(
      String.raw`\[([^\[\]]{0,80}?\.style[^\[\]]{0,40})\]\s*\[\s*([0-9]+)\s*\]${WS}(?:\?\.|\.)${WS}(${IDENT})${WS}${ASSIGN}${WS}(${VALUE_OR_ARITH})`, 'g'))) {
      const items = splitTopLevel(m[1], ',').map((x) => x.trim());
      if (items[Number(m[2])] && isStyleSourceExpr(items[Number(m[2])])) {
        stylePropAssign(m[3], m[4]);
      }
    }
    for (const m of text.matchAll(cachedRegExp(
      String.raw`(?<![\w$.])\(\s*\{([^{}]{0,120}?\.style[^{}]{0,60})\}\s*\)\s*(?:\.\s*(${IDENT})|\[\s*(['"\x60][^'"\x60]*['"\x60])\s*\])${WS}(?:\?\.|\.)${WS}(${IDENT})${WS}${ASSIGN}${WS}(${VALUE_OR_ARITH})`, 'g'))) {
      const key = m[2] ? decodeIdent(m[2]) : m[3].slice(1, -1);
      if (isStyleSourceExpr(`{${m[1]}}.${key}`)) stylePropAssign(m[4], m[5]);
    }
    /* Direct assignment on a style object reached through a
     * container/call/branch receiver with no variable in between:
     * new Map([['s',el.style]]).get('s').minHeight = '20px',
     * [el.style].pop().cssText = ..., (() => el.style)().height,
     * (cond ? el.style : el.style).minHeight, [[el.style]][0][0].
     * The receiver expression is read backwards from the property
     * access; receivers the routes above already handle (plain
     * .style, a style alias, one container hop, Reflect.get) are
     * skipped so nothing counts twice. */
    const receiverBefore = (end) => {
      let depth = 0; let quote = null;
      for (let i = end - 1; i >= 0 && i >= end - 500; i--) {
        const ch = text[i];
        if (quote) {
          if (ch === quote && text[i - 1] !== '\\') quote = null;
          continue;
        }
        if (ch === '"' || ch === "'" || ch === '`') { quote = ch; continue; }
        if (ch === ')' || ch === ']' || ch === '}') depth++;
        else if (ch === '(' || ch === '[' || ch === '{') {
          if (depth === 0) return text.slice(i + 1, end);
          depth--;
        } else if (depth === 0 && (ch === ';' || ch === '\n' || ch === '=' ||
            ch === '?' || ch === ':' || ch === ',' || ch === '!' ||
            ch === '&' || ch === '|')) {
          return text.slice(i + 1, end);
        }
      }
      let candidate = text.slice(Math.max(0, end - 500), end);
      /* A preceding block/statement (class H { ... } new H().s)
       * is not part of the receiver. */
      if (candidate.includes(';')) {
        candidate = candidate.slice(candidate.lastIndexOf(';') + 1);
      }
      if (candidate.includes('}')) {
        const tail = candidate.slice(candidate.lastIndexOf('}') + 1);
        if (/^\s*(?:new\s+)?[A-Za-z_$([\[]/.test(tail)) candidate = tail;
      }
      return candidate;
    };
    const handledReceiver = (receiver) => {
      const r = receiver.trim();
      if (argumentStyleReceivers.has(r)) return false;
      const simpleMember = r.match(
        /^([A-Za-z_$][\w$]*)(?:\s*\.\s*([A-Za-z_$][\w$]*)|\s*\[\s*(?:([0-9]+)|['"`]([^'"`]+)['"`])\s*\])$/);
      if (simpleMember) {
        const key = simpleMember[2] || simpleMember[3] || simpleMember[4];
        if (key === 'style') return true;
        return Boolean(styleContainers.get(simpleMember[1])?.has(key));
      }
      return /(?:\.style|\[\s*['"`]style['"`]\s*\])$/.test(r) ||
        styleAliases.has(r) ||
        /^Reflect\s*(?:(?:\?\.)?\.\s*get|(?:\?\.)?\s*\[\s*['"`]get['"`]\s*\])/.test(r) ||
        /^\[(?!\.\.\.)[^\]]*\]\s*\[\s*[0-9]+\s*\]$/.test(r) ||
        /^\(\s*\{[^{}]*\}\s*\)\s*(?:\.\s*[A-Za-z_$][\w$]*|\[\s*['"`][^'"`]+['"`]\s*\])$/.test(r);
    };
    const genericStyleAssign = (receiver, propName, rhs) => {
      let r = receiver.trim()
        .replace(/^(?:return|await|yield|typeof|void)\s+/, '').trim();
      if (r.includes(';')) r = r.slice(r.lastIndexOf(';') + 1).trim();
      if (r.includes('}')) {
        const tail = r.slice(r.lastIndexOf('}') + 1).trim();
        if (/^(?:new\s+)?[A-Za-z_$([\[]/.test(tail)) r = tail;
      }
      if (!r || handledReceiver(r)) return;
      if (!isStyleSourceExpr(r)) return;
      stylePropAssign(propName, rhs);
    };
    for (const m of text.matchAll(/\.(minHeight|minWidth|maxHeight|maxWidth|height|width|cssText|zoom|scale|transform|clipPath|flexBasis)\s*(?:\+=|\|\|=|&&=|\?\?=|=)(?![=>])\s*/g)) {
      genericStyleAssign(receiverBefore(m.index), m[1],
        rawRhsAt(m.index + m[0].length).trim());
    }
    for (const m of text.matchAll(/\[\s*(['"`])(minHeight|minWidth|maxHeight|maxWidth|height|width|cssText|min-height|min-width)\1\s*\]\s*(?:\+=|\|\|=|&&=|\?\?=|=)(?![=>])\s*/g)) {
      genericStyleAssign(receiverBefore(m.index), m[2],
        rawRhsAt(m.index + m[0].length).trim());
    }
    /* Literal-provable size spellings the value capture cannot
     * spell without backtracking over bundles (JSON.stringify,
     * Object.fromEntries, reduce, string replace, DataView,
     * regex source/groups, Intl.Segmenter): read the raw
     * right-hand side on a handled style receiver and evaluate
     * it exactly; a value the capture already spells counts
     * through that route only. */
    for (const m of text.matchAll(/\.(minHeight|minWidth|maxHeight|maxWidth|height|width|cssText|zoom|scale|transform|clipPath|flexBasis)\s*=(?![=>])\s*/g)) {
      const receiver = receiverBefore(m.index).trim()
        .replace(/^(?:return|await|yield|typeof|void)\s+/, '').trim();
      if (!receiver || !handledReceiver(receiver)) continue;
      const rhs = rawRhsAt(m.index + m[0].length).trim();
      if (!/JSON\s*(?:\.|\[\s*['"`])\s*stringify|fromEntries|\.\s*(?:reduce|reduceRight|replace|replaceAll)\s*\(|DataView|Segmenter|\.\s*(?:source|flags|groups)\b|Uint8Array|Int8Array|Uint16Array|Int16Array|Uint32Array|Int32Array/.test(rhs)) continue;
      if (cachedRegExp(`^(?:${VALUE_OR_ARITH})$`).test(rhs)) continue;
      if (literalValues(rhs, consts, objects) === null) continue;
      if (/(?:\.style|\[\s*['"`]style['"`]\s*\])$/.test(receiver) ||
          styleAliases.has(receiver) ||
          argumentStyleReceivers.has(receiver) ||
          isStyleSourceExpr(receiver)) {
        stylePropAssign(m[1], rhs);
      }
    }
    /* cssText assigned a non-string the value capture cannot
     * spell (cssText={}, =[], =Symbol(), =(()=>{}), =/x/, a
     * bracket/concat cssText name, a style alias): read the raw
     * right-hand side and apply the same clearing rule. String
     * values are left to the routes above, so nothing counts
     * twice; += appends and does not clear, so only plain =
     * counts here. */
    for (const m of text.matchAll(/(?:\.\s*(cssText|minHeight|minWidth)|(?:\?\.)?\s*\[\s*(['"`][^\[\]]*?|[A-Za-z_$][\w$]*)\s*\])\s*=(?![=>])\s*/g)) {
      let propNames = m[1] ? [m[1]] : null;
      if (m[2] !== undefined) {
        propNames = literalValues(m[2].trim(), consts, objects);
        if (!propNames) continue;
        propNames = propNames.filter((n) =>
          ['cssText', 'minHeight', 'minWidth', 'min-height', 'min-width'].includes(n));
        if (!propNames.length) continue;
      }
      const rhs = rawRhsAt(m.index + m[0].length).trim();
      if (isNonStringValue(rhs) || nonStringBound.has(rhs) ||
          (rhs.startsWith('[') && rhs.endsWith(']'))) {
        for (const n of propNames) stylePropAssign(n, rhs);
      }
    }
    if (styleAliases.size) {
      const aliasNames = [...styleAliases]
        .sort((a, b) => b.length - a.length)
        .map((n) => n.replace(/[$]/g, '\\$')).join('|');
      const aliasRawRe = cachedRegExp(
        String.raw`(?<![\w$.])(?:${aliasNames})${WS}(?:(?:\?\.|\.)${WS}cssText|(?:\?\.)?${WS}\[(?:[^\[\]]*?)\])\s*=(?![=>])\s*`, 'g');
      for (const m of text.matchAll(aliasRawRe)) {
        if (m[0].includes('[')) {
          const bracket = m[0].match(/\[\s*([\s\S]*?)\s*\]\s*=/);
          const names = bracket && literalValues(bracket[1].trim(), consts, objects);
          if (!names || !names.includes('cssText')) continue;
        }
        const rhs = rawRhsAt(m.index + m[0].length).trim();
        if (isNonStringValue(rhs) || nonStringBound.has(rhs) ||
            (rhs.startsWith('[') && rhs.endsWith(']'))) {
          declListFromValue(rhs);
        }
      }
    }
    /* attributes.style.value / attributes['style'].nodeValue /
     * attributes.getNamedItem('style').value / attr-alias.value:
     * the style attribute node carries the same declaration list. */
    const attrNodeAssignRe = cachedRegExp(
      String.raw`\.attributes${WS}(?:\?\.|\.)?${WS}(?:style|\[${WS}['"]style['"]${WS}\])${WS}(?:\?\.|\.)${WS}(?:value|nodeValue|textContent)${WS}=${WS}(${VALUE_EXPR})` +
      String.raw`|\.attributes${WS}\.${WS}getNamedItem${WS}\(${WS}['"]style['"]${WS}\)${WS}\.${WS}(?:value|nodeValue|textContent)${WS}=${WS}(${VALUE_EXPR})`, 'g');
    for (const m of text.matchAll(attrNodeAssignRe)) declListFromValue(m[1] || m[2]);
    for (const alias of attrAliases) {
      const aliasRe = cachedRegExp(
        String.raw`(?<![\w$.])${alias}${WS}\.${WS}(?:value|nodeValue|textContent)${WS}=${WS}(${VALUE_EXPR})`, 'g');
      for (const m of text.matchAll(aliasRe)) declListFromValue(m[1]);
    }
    /* style.setProperty('min-height', '20px') / .css('height','20px'):
     * property name is a literal expression too (case, surrounding
     * space, concat, template), value likewise. jQuery .css() adds
     * px to a numeric value; setProperty does not. */
    const setPropRe = cachedRegExp(
      String.raw`\.(setProperty|css)${WS}(?:\?\.)?${WS}\(${WS}(${VALUE_EXPR})${WS},${WS}(${VALUE_OR_ARITH})`, 'g');
    const applySetProperty = (nameExpr, valueExpr, numericPx) => {
      const names = literalValues(nameExpr, consts, objects);
      if (!names) { computedStyleValue(valueExpr, { numericPx }); return; }
      for (const n of names) stylePropAssign(n, valueExpr, { numericPx });
    };
    for (const m of text.matchAll(setPropRe)) {
      applySetProperty(m[2], m[3], m[1] === 'css');
    }
    const applySpreadArgs = (spreadExpr, numericPx) => {
      const expr = spreadExpr.trim();
      if (expr.startsWith('[') && expr.endsWith(']')) {
        const items = splitTopLevel(expr.slice(1, -1), ',').map((x) => x.trim());
        if (items.length >= 2) applySetProperty(items[0], items[1], numericPx);
        return;
      }
      const bound = objects.get(expr);
      if (bound && bound.has('0') && bound.has('1')) {
        for (const n of bound.get('0')) {
          for (const v of bound.get('1')) stylePropAssign(n, JSON.stringify(v), { numericPx });
        }
      }
    };
    /* Floor removal, shared by every spelling route below:
     * deleting the declaration that carries the floor is the
     * same shrink as declaring a small one. A computed
     * property/attribute name fails closed; custom properties
     * (--*) are not floors and pass. */
    const floorRemoval = (what) => {
      failures.push(`${file}: ${what} -- removes a ${TARGET_PX}px floor the gate verified; keep the floor or replace it with a proven min-size in the same change`);
    };
    const handleRemovePropertyArg = (arg) => {
      if (arg === undefined) return;
      const names = literalValues(String(arg).trim(), consts, objects);
      if (!names) {
        checkComputedSite(file, `removeProperty(${String(arg).trim()})`, computedRefAllow, 'removeProperty() floor removal');
        return;
      }
      for (const n of names) {
        const name = n.trim().toLowerCase();
        if (name.startsWith('--')) continue;
        if (propFromName(name) || SHRINK_PROPS.includes(name) || name === 'flex') {
          floorRemoval(`removeProperty('${n}')`);
        }
      }
    };
    const handleRemoveAttributeArgs = (args, isNS) => {
      const nameArg = isNS && args.length > 1 ? args[1] : args[0];
      if (nameArg === undefined) return;
      const names = literalValues(String(nameArg).trim(), consts, objects);
      if (!names) {
        checkComputedSite(file, `removeAttribute(${String(nameArg).trim()})`, computedRefAllow, 'removeAttribute() floor removal');
      } else if (names.some((n) => n.trim().toLowerCase() === 'style')) {
        floorRemoval("removeAttribute('style')");
      }
    };
    /* Rest arguments of a call/apply/bind chain:
     * fn.call(thisArg, ...rest), fn.apply(thisArg, [...rest]),
     * fn.bind(thisArg)(...rest) -- each access and the final
     * call in any dot/optional/bracket spelling. */
    const restArgsOf = (mode, argsText, openAt) => {
      const args = splitTopLevel(argsText, ',').map((a) => a.trim()).filter(Boolean);
      if (mode === 'call') return args.slice(1);
      if (mode === 'apply') {
        const arr = (args[1] || '').trim();
        return arr.startsWith('[') && arr.endsWith(']')
          ? splitTopLevel(arr.slice(1, -1), ',').map((a) => a.trim()).filter(Boolean)
          : [];
      }
      const tail = text.slice(openAt + 1 + argsText.length + 1);
      const call = tail.match(/^\s*(?:\?\.)?\s*\(/);
      if (!call) return null;
      const inner = callArgs(openAt + 1 + argsText.length + 1 + call[0].length - 1);
      return inner === null ? null
        : splitTopLevel(inner, ',').map((a) => a.trim()).filter(Boolean);
    };
    const dispatchMethod = (kind, rest) => {
      if (!rest || !rest.length) return;
      if (kind === 'setProperty') {
        if (rest[0].startsWith('...')) applySpreadArgs(rest[0].slice(3), false);
        else if (rest.length >= 2) applySetProperty(rest[0], rest[1], false);
      } else if (kind === 'removeProperty') {
        handleRemovePropertyArg(rest[0]);
      } else if (kind === 'removeAttribute') {
        handleRemoveAttributeArgs(rest, rest.length > 1);
      } else if (kind === 'removeAttributeNS') {
        handleRemoveAttributeArgs(rest, true);
      } else if (kind === 'setAttribute' || kind === 'setAttributeNS') {
        const nameIdx = kind === 'setAttributeNS' && rest.length > 2 ? 1 : 0;
        const names = rest[nameIdx] !== undefined
          ? literalValues(rest[nameIdx], consts, objects) : null;
        if (names && names.some((n) => n.trim().toLowerCase() === 'style') &&
            rest[nameIdx + 1] !== undefined) {
          declListFromValue(rest[nameIdx + 1]);
        }
      }
    };
    /* Bracket method access lands on the same declaration:
     * el['style']['setProperty'](...), el.style['set'+'Property']
     * (...), el.style[`css`](...), optional-chained forms. The
     * method name is a literal expression; a computed method name
     * on a style receiver (el.style[name](...)) can name
     * setProperty, so a small literal value fails closed there. */
    const setPropBracketRe = cachedRegExp(
      String.raw`\[${WS}(${VALUE_EXPR})${WS}\]${WS}(?:\?\.)?${WS}\(${WS}(${VALUE_EXPR})${WS},${WS}(${VALUE_OR_ARITH})`, 'g');
    for (const m of text.matchAll(setPropBracketRe)) {
      const methods = literalValues(m[1], consts, objects);
      if (!methods) continue;
      for (const method of methods) {
        if (method === 'setProperty' || method === 'css') {
          applySetProperty(m[2], m[3], method === 'css');
        }
      }
    }
    const setPropComputedRe = cachedRegExp(
      String.raw`(?:\.${WS}style|\[${WS}['"\`]style['"\`]${WS}\])${WS}(?:\?\.|\.)?${WS}\[${WS}(${VALUE_EXPR})${WS}\]${WS}(?:\?\.)?${WS}\(${WS}(${VALUE_EXPR})${WS},${WS}(${VALUE_OR_ARITH})`, 'g');
    for (const m of text.matchAll(setPropComputedRe)) {
      if (!literalValues(m[1], consts, objects)) computedStyleValue(m[3]);
    }
    /* Reflect.get(el, 'style') / Reflect?.get(el, 'style') used
     * directly, not only bound to
     * an alias: .minHeight=/['minHeight']=/ .cssText= on the
     * returned declaration. A computed property-name argument
     * that could be 'style' fails closed on a size assignment. */
    for (const m of text.matchAll(/Reflect\s*(?:(?:\?\.|\.)\s*get|(?:\?\.)?\s*\[\s*['"`]get['"`]\s*\])\s*(?:\?\.)?\s*\(/g)) {
      const openAt = m.index + m[0].length - 1;
      const argsText = callArgs(openAt);
      if (argsText === null) continue;
      const args = splitTopLevel(argsText, ',').map((a) => a.trim());
      if (args.length < 2) continue;
      const owners = literalValues(args[1], consts, objects);
      const tail = text.slice(openAt + 1 + argsText.length + 1);
      const dotAssign = tail.match(cachedRegExp(
        String.raw`^${WS}(?:\?\.|\.)${WS}(${IDENT})${WS}${ASSIGN}${WS}(${VALUE_OR_ARITH})`));
      const bracketAssign = dotAssign ? null : tail.match(cachedRegExp(
        String.raw`^${WS}(?:\?\.|\.)?${WS}\[${WS}(${VALUE_EXPR})${WS}\]${WS}${ASSIGN}${WS}(${VALUE_OR_ARITH})`));
      if (owners && owners.includes('style')) {
        if (dotAssign) stylePropAssign(dotAssign[1], dotAssign[2]);
        else if (bracketAssign) {
          const names = literalValues(bracketAssign[1], consts, objects);
          if (names) names.forEach((n) => stylePropAssign(n, bracketAssign[2]));
          else computedStyleValue(bracketAssign[2]);
        }
      } else if (!owners) {
        if (dotAssign && (propFromName(dotAssign[1]) ||
            SHRINK_PROPS.includes(decodeIdent(dotAssign[1]).toLowerCase()))) {
          computedStyleValue(dotAssign[2]);
        } else if (dotAssign && decodeIdent(dotAssign[1]) === 'cssText') {
          declListFromValue(dotAssign[2]);
        } else if (bracketAssign) computedStyleValue(bracketAssign[2]);
      }
    }
    /* Spread arguments: setProperty(...['min-height','20px']),
     * setProperty(...args) with a bound literal array, and a
     * bound alias const sp = el.style.setProperty.bind(el.style);
     * sp('min-height','20px') / sp(...[...]). */
    for (const m of text.matchAll(/(?:\.(setProperty|css)|(?:\?\.)?\s*\[\s*(['"`][^\[\]]*?|[A-Za-z_$][\w$]*)\s*\])\s*(?:\?\.)?\s*\(\s*\.\.\./g)) {
      let method = m[1];
      if (m[2] !== undefined) {
        const names = literalValues(m[2].trim(), consts, objects);
        method = names && names.find((n) => n === 'setProperty' || n === 'css');
        if (!method) continue;
      }
      const argsText = callArgs(m.index + m[0].indexOf('('));
      if (argsText === null) continue;
      const first = splitTopLevel(argsText, ',')[0].trim();
      if (first.startsWith('...')) applySpreadArgs(first.slice(3), method === 'css');
    }
    for (const alias of boundSetProps) {
      const aliasRe = cachedRegExp(
        String.raw`(?<![\w$.])${alias}${WS}(?:\?\.)?${WS}\(${WS}(${VALUE_EXPR})${WS},${WS}(${VALUE_OR_ARITH})`, 'g');
      for (const m of text.matchAll(aliasRe)) applySetProperty(m[1], m[2], false);
      for (const m of text.matchAll(cachedRegExp(String.raw`(?<![\w$.])${alias}\s*(?:\?\.)?\s*\(\s*\.\.\.`, 'g'))) {
        const argsText = callArgs(m.index + m[0].indexOf('('));
        if (argsText === null) continue;
        const first = splitTopLevel(argsText, ',')[0].trim();
        if (first.startsWith('...')) applySpreadArgs(first.slice(3), false);
      }
    }
    /* Bound removeProperty/removeAttribute aliases and unbound
     * method aliases, direct and through call/apply/bind in
     * every spelling: rp('min-height'), ra?.('style'),
     * sp.call(el.style, 'min-height', '20px'),
     * sp['apply'](el.style, ['min-height', '20px']),
     * sp.bind(el.style)('min-height', '20px'). */
    const aliasKinds = new Map();
    for (const a of boundRemoveProps) aliasKinds.set(a, 'removeProperty');
    for (const a of boundRemoveAttrs) aliasKinds.set(a, 'removeAttribute');
    for (const a of boundSetAttrs) aliasKinds.set(a, 'setAttribute');
    for (const [a, kind] of methodAliases) if (!aliasKinds.has(a)) aliasKinds.set(a, kind);
    for (const [alias, kind] of aliasKinds) {
      for (const m of text.matchAll(cachedRegExp(
        String.raw`(?<![\w$.])${alias}\s*(?:\?\.)?\s*\(`, 'g'))) {
        const openAt = m.index + m[0].length - 1;
        const argsText = callArgs(openAt);
        if (argsText === null) continue;
        dispatchMethod(kind,
          splitTopLevel(argsText, ',').map((a) => a.trim()).filter(Boolean));
      }
    }
    const modeAliasKinds = new Map(aliasKinds);
    for (const a of boundSetProps) modeAliasKinds.set(a, 'setProperty');
    for (const a of boundSetAttrs) modeAliasKinds.set(a, 'setAttribute');
    for (const [alias, kind] of modeAliasKinds) {
      for (const m of text.matchAll(cachedRegExp(
        String.raw`(?<![\w$.])${alias}\s*(?:(?:\?\.|\.)\s*(call|apply|bind)|(?:\?\.)?\s*\[\s*(['"\x60][^\[\]]*?|[A-Za-z_$][\w$]*)\s*\])\s*(?:\?\.)?\s*\(`, 'g'))) {
        let mode = m[1];
        if (m[2] !== undefined) {
          const names = literalValues(m[2].trim(), consts, objects);
          mode = names && names.find((n) => ['call', 'apply', 'bind'].includes(n));
          if (!mode) continue;
        }
        const openAt = m.index + m[0].length - 1;
        const argsText = callArgs(openAt);
        if (argsText === null) continue;
        dispatchMethod(kind, restArgsOf(mode, argsText, openAt));
      }
    }
    /* setAttribute('style', ...) / setAttributeNS(ns,'style',...),
     * any case/concat/template for the attribute name. */
    const setAttrRe = cachedRegExp(
      String.raw`\.setAttribute(?:NS)?${WS}\(${WS}(?:${VALUE_EXPR}${WS},${WS})?(${VALUE_EXPR})${WS},${WS}(${VALUE_EXPR})`, 'g');
    for (const m of text.matchAll(setAttrRe)) {
      const names = literalValues(m[1], consts, objects);
      if (names && names.some((n) => n.trim().toLowerCase() === 'style')) declListFromValue(m[2]);
    }
    /* Bracket setAttribute in every spelling
     * (el['set'+'Attribute']?.('style', ...)) and a non-string
     * style value the value capture cannot spell
     * (setAttribute('style', {})): read the raw arguments.
     * Dot-form string values stay with the route above. */
    for (const m of text.matchAll(/(?:\.\s*setAttribute(NS)?|(?:\?\.)?\s*\[\s*(['"`][^\[\]]*?|[A-Za-z_$][\w$]*)\s*\])\s*(?:\?\.)?\s*\(/g)) {
      let isNS = Boolean(m[1]);
      if (m[2] !== undefined) {
        const methods = literalValues(m[2].trim(), consts, objects);
        const method = methods && methods.find((n) => n === 'setAttribute' || n === 'setAttributeNS');
        if (!method) continue;
        isNS = method === 'setAttributeNS';
      }
      const openAt = m.index + m[0].length - 1;
      const argsText = callArgs(openAt);
      if (argsText === null) continue;
      const args = splitTopLevel(argsText, ',').map((a) => a.trim());
      const nameIdx = isNS && args.length > 2 ? 1 : 0;
      const names = args[nameIdx] !== undefined
        ? literalValues(args[nameIdx], consts, objects) : null;
      if (!names || !names.some((n) => n.trim().toLowerCase() === 'style')) continue;
      const value = args[nameIdx + 1];
      if (value === undefined) continue;
      if (m[2] !== undefined || /^[[{]/.test(value.trim()) ||
          isNonStringValue(value) || nonStringBound.has(value.trim())) {
        if (m[2] === undefined && /^(?:false|true|NaN|Infinity)$/.test(value.trim())) continue;
        declListFromValue(value);
      }
    }
    /* Object.assign(el.style, {...}) / .css({...}) / .animate([{...}]):
     * size keys in a style/keyframe object in every entry spelling
     * (computed key first or later, getter, shorthand, spread,
     * bound object), numeric px for .css(). */
    const processStyleObject = (expr, numericPx, seen = new Set()) => {
      let e = String(expr).trim();
      const cloneObj = e.match(/^(?:(?:window|globalThis|self)\s*\.\s*)?structuredClone\s*(?:\?\.)?\s*\(\s*([\s\S]*)\s*\)$/);
      if (cloneObj) e = cloneObj[1].trim();
      if (/^\(\s*\{[\s\S]*\}\s*\)$/.test(e)) e = e.slice(1, -1).trim();
      if (e.startsWith('{') && e.endsWith('}')) {
        for (const entry of parseObjectEntries(e.slice(1, -1))) {
          if (entry.spread) { processStyleObject(entry.spread, numericPx, seen); continue; }
          if (!entry.valueExpr) continue;
          const names = entry.key ? [entry.key]
            : literalValues(entry.keyExpr, consts, objects);
          if (!names) { computedStyleValue(entry.valueExpr, { numericPx }); continue; }
          for (const n of names) {
            const v = entry.valueExpr.trim();
            if (v.startsWith('[') && v.endsWith(']')) {
              /* Property-indexed keyframes: {transform:['scale(.4)']}
               * presents each listed value exactly like a keyframe
               * object carrying it. */
              splitTopLevel(v.slice(1, -1), ',').forEach((item) =>
                stylePropAssign(n, item.trim(), { numericPx }));
            } else stylePropAssign(n, entry.valueExpr, { numericPx });
          }
        }
        return;
      }
      if (/^[A-Za-z_$][\w$]*$/.test(e) && !seen.has(e)) {
        seen.add(e);
        const bound = objects.get(e);
        if (bound) {
          for (const [key, vals] of bound) {
            for (const v of vals) stylePropAssign(key, JSON.stringify(v), { numericPx });
          }
        }
      }
    };
    for (const m of text.matchAll(/Object\s*\.\s*assign\s*\(/g)) {
      const argsText = callArgs(m.index + m[0].length - 1);
      if (argsText === null) continue;
      const args = splitTopLevel(argsText, ',').map((a) => a.trim());
      if (!args.length) continue;
      const target = args[0];
      const isStyleTarget = /\.style\s*$/.test(target) ||
        /\[\s*['"]style['"]\s*\]\s*$/.test(target) || styleAliases.has(target) ||
        isStyleSourceExpr(target);
      if (!isStyleTarget) continue;
      args.slice(1).forEach((arg) => processStyleObject(arg, false));
    }
    for (const m of text.matchAll(/\.css\s*\(/g)) {
      const argsText = callArgs(m.index + m[0].length - 1);
      if (argsText === null) continue;
      const first = splitTopLevel(argsText, ',')[0].trim();
      if (first.startsWith('{') || /^[A-Za-z_$][\w$]*$/.test(first)) {
        processStyleObject(first, true);
      }
    }
    const processKeyframes = (expr) => {
      const e = String(expr || '').trim();
      if (!e) return;
      if (e.startsWith('[') && e.endsWith(']')) {
        splitTopLevel(e.slice(1, -1), ',').forEach((item) => processStyleObject(item, false));
      } else processStyleObject(e, false);
    };
    for (const m of text.matchAll(/\.animate\s*\(/g)) {
      const argsText = callArgs(m.index + m[0].length - 1);
      if (argsText === null) continue;
      processKeyframes(splitTopLevel(argsText, ',')[0]);
    }
    /* WAAPI without .animate(): new KeyframeEffect(target,
     * keyframes, options) played through new Animation(effect)
     * (or assigned as animation.effect, or retargeted with
     * setKeyframes) presents the same scale/size keyframes.
     * Construction alone is gated, like .animate(), because
     * the effect can be played from anywhere. Bound keyframe
     * arrays/objects read through processStyleObject. */
    for (const m of text.matchAll(/(?:new\s+)?(?:(?:window|globalThis|self)\s*(?:\.\s*|\[\s*['"`]))?KeyframeEffect(?:['"`]\s*\])?\s*(?:\?\.)?\s*\(/g)) {
      const argsText = callArgs(m.index + m[0].length - 1);
      if (argsText === null) continue;
      const args = splitTopLevel(argsText, ',').map((a) => a.trim());
      if (args.length >= 2) processKeyframes(args[1]);
    }
    for (const m of text.matchAll(/\.\s*setKeyframes\s*(?:\?\.)?\s*\(/g)) {
      const argsText = callArgs(m.index + m[0].length - 1);
      if (argsText === null) continue;
      processKeyframes(splitTopLevel(argsText, ',')[0]);
    }
    /* attributeStyleMap.set('height', CSS.px(20)) / Reflect.set(
     * el.style,'minHeight','20px') / Object.defineProperty(el.style,
     * 'minHeight',{value:'20px'}) */
    const typedRe = cachedRegExp(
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
    const reflectRe = cachedRegExp(
      String.raw`Reflect\.set\([^,]*(?:\.style|\[\s*['"]style['"]\s*\])\s*,\s*(${VALUE_EXPR})\s*,\s*(${VALUE_OR_ARITH})`, 'g');
    for (const m of text.matchAll(reflectRe)) {
      const names = literalValues(m[1], consts, objects);
      if (names) names.forEach((n) => stylePropAssign(n, m[2]));
    }
    for (const m of text.matchAll(/Reflect\s*(?:(?:\?\.|\.)\s*set|(?:\?\.)?\s*\[\s*['"`]set['"`]\s*\])\s*(?:\?\.)?\s*\(/g)) {
      const argsText = callArgs(m.index + m[0].length - 1);
      if (argsText === null) continue;
      const args = splitTopLevel(argsText, ',').map((a) => a.trim());
      if (args.length < 3 || /(?:\.style|\[\s*['"]style['"]\s*\])\s*$/.test(args[0])) continue;
      if (!isStyleSourceExpr(args[0])) continue;
      const names = literalValues(args[1], consts, objects);
      if (names) names.forEach((n) => stylePropAssign(n, args[2]));
    }
    const descriptorValueExpr = (descriptor) => {
      const e = String(descriptor).trim();
      if (!e.startsWith('{') || !e.endsWith('}')) return null;
      for (const raw of splitTopLevel(e.slice(1, -1), ',')) {
        const entry = raw.trim();
        let m = entry.match(/^value\s*:\s*([\s\S]*)$/);
        if (m) return m[1].trim();
        m = entry.match(/^get\s*\(\s*\)\s*\{\s*return\s+([\s\S]*?);?\s*\}$/);
        if (m) return m[1].trim();
        m = entry.match(/^get\s*:\s*(?:\(\s*\)\s*=>|function\s*\(\s*\)\s*\{\s*return)\s*([\s\S]*?);?\s*\}?$/);
        if (m) return m[1].trim();
      }
      return null;
    };
    for (const m of text.matchAll(/(?:Object|Reflect)\s*\.\s*defineProperty\s*\(/g)) {
      const argsText = callArgs(m.index + m[0].length - 1);
      if (argsText === null) continue;
      const args = splitTopLevel(argsText, ',').map((a) => a.trim());
      if (args.length < 3 || !isStyleSourceExpr(args[0])) continue;
      const names = literalValues(args[1], consts, objects);
      const valueExpr = descriptorValueExpr(args[2]);
      if (names && valueExpr) names.forEach((n) => stylePropAssign(n, valueExpr));
    }
    /* Camel-case min/max keys in any style object (React-style
     * numeric values are px). Bare height/width keys stay ungated:
     * in JS they are usually canvas/object geometry, and
     * style-context height/width is gated above. */
    const camelRe = cachedRegExp(
      String.raw`\b(minHeight|minWidth|maxHeight|maxWidth|minBlockSize|minInlineSize|maxBlockSize|maxInlineSize)\s*:\s*(${VALUE_OR_ARITH})(?=\s*(?:,|}|;|\n|$))`, 'g');
    for (const m of text.matchAll(camelRe)) {
      const prop = CAMEL_PROPS[m[1]];
      declFromValue(prop, m[2], { numericPx: true });
    }
    /* Bare kebab min-size declarations anywhere in JS strings
     * (cssText, injected <style> text, style objects): any case,
     * sign, exponent, absolute/relative unit, or function form. */
    const bareRe = /(?<![-\w])(min-height|min-width|min-block-size|min-inline-size)\s*:\s*([+-]?(?:[0-9]+\.?[0-9]*|\.[0-9]+)(?:e[+-]?[0-9]+)?[a-z%]+|(?:var|calc|clamp|min|max|round|mod|hypot|fit-content)\([^)]*\)|0(?![0-9a-z%])|(?:unset|initial|auto|none|normal|inherit|revert(?:-layer)?|min-content|max-content|fit-content|content)(?![-\w]))/gi;
    for (const m of text.matchAll(bareRe)) {
      const prop = LOGICAL_PROPS[m[1].toLowerCase()] || m[1].toLowerCase();
      checkJsDecl(file, prop, classifyValue(prop, m[2]));
    }
    /* A JS-built <area> presents its coords box: a.coords = ...,
     * setAttribute('coords', ...), Object.assign/Reflect.set/
     * defineProperty forms, and a direct createElement chain.
     * The shape assignment in the same file names the geometry;
     * without one the coords count does (3 circle, 4 rect). */
    {
      const areaShapes = new Map();
      for (const m of text.matchAll(/(?<![\w$.])([A-Za-z_$][\w$]*)\s*(?:\?\.)?\.\s*shape\s*=\s*['"`]([a-z]+)['"`]/gi)) {
        if (elementVars.get(m[1]) === 'area') areaShapes.set(m[1], m[2]);
      }
      const areaCoords = (name, expr) => {
        const vals = literalValues(expr, consts, objects);
        if (vals) vals.forEach((v) => checkAreaCoords(file, v, areaShapes.get(name)));
      };
      for (const m of text.matchAll(/(?<![\w$.])([A-Za-z_$][\w$]*)\s*(?:\?\.)?\.\s*coords\s*=\s*([^\n;]{1,160})/g)) {
        if (elementVars.get(m[1]) === 'area') {
          areaCoords(m[1], splitTopLevel(m[2], ',')[0].trim());
        }
      }
      for (const m of text.matchAll(/(?<![\w$.])([A-Za-z_$][\w$]*)\s*(?:\?\.)?\.\s*setAttribute(?:NS)?\s*\(/g)) {
        if (elementVars.get(m[1]) !== 'area') continue;
        const argsText = callArgs(m.index + m[0].length - 1);
        if (argsText === null) continue;
        const args = splitTopLevel(argsText, ',').map((a) => a.trim());
        const nameIdx = /setAttributeNS/.test(m[0]) && args.length > 2 ? 1 : 0;
        const names = args[nameIdx] !== undefined
          ? literalValues(args[nameIdx], consts, objects) : null;
        if (!names || args[nameIdx + 1] === undefined) continue;
        if (names.some((n) => n.trim().toLowerCase() === 'coords')) {
          areaCoords(m[1], args[nameIdx + 1]);
        } else if (names.some((n) => n.trim().toLowerCase() === 'shape')) {
          const vals = literalValues(args[nameIdx + 1], consts, objects);
          if (vals && vals.length) areaShapes.set(m[1], vals[0]);
        }
      }
      for (const m of text.matchAll(/createElement(?:NS)?\s*(?:\?\.)?\s*\(\s*(?:[^,()]+,\s*)?['"`]area['"`]\s*\)\s*(?:\?\.)?\.\s*coords\s*=\s*([^\n;]{1,160})/gi)) {
        const vals = literalValues(splitTopLevel(m[1], ',')[0].trim(), consts, objects);
        if (vals) vals.forEach((v) => checkAreaCoords(file, v, null));
      }
      for (const m of text.matchAll(/(?:Object\s*\.\s*assign|Reflect\s*\.\s*set|(?:Object|Reflect)\s*\.\s*defineProperty)\s*\(/g)) {
        const argsText = callArgs(m.index + m[0].length - 1);
        if (argsText === null || argsText.length > 600) continue;
        const args = splitTopLevel(argsText, ',').map((a) => a.trim());
        if (!args.length || elementVars.get(args[0]) !== 'area') continue;
        const shapeHit = argsText.match(/\bshape\s*:\s*['"`]([a-z]+)['"`]/i) ||
          argsText.match(/['"`]shape['"`]\s*,\s*['"`]([a-z]+)['"`]/i);
        if (shapeHit) areaShapes.set(args[0], shapeHit[1]);
        const coordsHit = argsText.match(/\bcoords\s*:\s*('(?:[^'\\]|\\.)*'|"(?:[^"\\]|\\.)*"|`(?:[^`\\]|\\.)*`)/) ||
          argsText.match(/['"`]coords['"`]\s*,\s*('(?:[^'\\]|\\.)*'|"(?:[^"\\]|\\.)*"|`(?:[^`\\]|\\.)*`)/) ||
          argsText.match(/\bvalue\s*:\s*('(?:[^'\\]|\\.)*'|"(?:[^"\\]|\\.)*"|`(?:[^`\\]|\\.)*`)/);
        if (coordsHit && /\bcoords\b/.test(argsText)) areaCoords(args[0], coordsHit[1]);
      }
    }
    /* Injected markup/stylesheet text: innerHTML/outerHTML/
     * insertAdjacentHTML/document.write carry inline styles and
     * <style> blocks; textContent/createTextNode/insertRule/
     * replace/replaceSync carry stylesheet text. */
    const injectHtmlRe = cachedRegExp(
      String.raw`\.(?:innerHTML|outerHTML)${WS}${ASSIGN}${WS}(${VALUE_EXPR})` +
      String.raw`|\.insertAdjacentHTML${WS}\(${WS}['"][^'"]*['"]${WS},${WS}(${VALUE_EXPR})` +
      String.raw`|document\.write(?:ln)?${WS}\(${WS}(${VALUE_EXPR})`, 'g');
    for (const m of text.matchAll(injectHtmlRe)) {
      const vals = literalValues(m[1] || m[2] || m[3], consts, objects);
      if (vals) vals.forEach((v) => {
        scanHtmlText(file, v);
        /* A <style> element's innerHTML is stylesheet text:
         * s.innerHTML = 'button{height:20px}' carries no markup
         * for the HTML scan to read, so read it as CSS too. */
        if (v.includes('{') && !v.includes('<')) scanCssText(file, v);
      });
    }
    const injectCssRe = cachedRegExp(
      String.raw`\.(?:textContent|innerText)${WS}${ASSIGN}${WS}(${VALUE_EXPR})` +
      String.raw`|\.(?:insertRule|replace|replaceSync)${WS}\(${WS}(${VALUE_EXPR})` +
      String.raw`|document\.createTextNode${WS}\(${WS}(${VALUE_EXPR})`, 'g');
    for (const m of text.matchAll(injectCssRe)) {
      const vals = literalValues(m[1] || m[2] || m[3], consts, objects);
      if (vals) vals.forEach((v) => { if (v.includes('{')) scanCssText(file, v); });
    }
    /* Stylesheet-rule injection through a method call:
     * sheet.insertRule('button{height:20px}'),
     * sheet.replace/replaceSync(cssText), and the legacy
     * sheet.addRule(selector, declarations) split across two
     * arguments all insert the same rule. Dot, optional,
     * bracket (concat included), call/apply/bind chains on the
     * member or on a bound/unbound/destructured/Reflect.get/
     * container alias, Reflect.apply, and Function.prototype
     * call/apply chains all land on the same stylesheet; the
     * payload is read from whichever argument slots that
     * spelling puts it in (call drops its thisArg, apply reads
     * its array, bind presets leading arguments). The plain
     * dot-direct insertRule/replace/replaceSync call is already
     * read by injectCssRe above and is not rescanned. */
    if (/addRule|insertRule|replaceSync|(?:add|insert|replace|rep|repl)['"`]\s*\+|\.\s*replace\s*(?:\?\.)?\s*(?:\.\s*(?:call|apply|bind)|\[\s*['"`](?:call|apply|bind)['"`]\s*\])|=\s*[^;\n]{0,120}?\.\s*replace(?![\w$])\s*(?:;|,|\)|\.\s*bind|\[\s*['"`]bind)|\{\s*[^{}]{0,160}?\breplace\b[^{}]{0,160}?\}\s*=|Reflect\s*(?:\.\s*(?:apply|get)|\[)[^;\n]{0,160}?\breplace\b/.test(text)) {
      const SHEET_METHODS = ['addRule', 'insertRule', 'replaceSync', 'replace'];
      const sheetAliases = new Map(); /* name -> {method, preset} */
      const noteSheetAlias = (name, method, preset = []) => {
        const prior = sheetAliases.get(name);
        if (!prior) sheetAliases.set(name, { method, preset });
        else if (preset.length && !prior.preset.length) {
          sheetAliases.set(name, { method, preset });
        }
      };
      const sheetMethodAccess = (expr) => {
        const e = String(expr).trim().replace(/^\(([\s\S]*)\)$/, '$1').trim();
        if (sheetAliases.has(e)) return sheetAliases.get(e).method;
        const dot = e.match(/(?:\?\.)?\.\s*(addRule|insertRule|replaceSync|replace)$/);
        if (dot) return dot[1];
        const bracket = e.match(/(?:\?\.)?\s*\[\s*([^\[\]]+?)\s*\]$/);
        if (bracket) {
          const names = literalValues(bracket[1].trim(), consts, objects);
          const hit = names && names.find((n) => SHEET_METHODS.includes(n));
          if (hit) return hit;
        }
        const reflectGet = e.match(
          /^Reflect\s*(?:(?:\?\.)?\.\s*get|(?:\?\.)?\s*\[\s*['"`]get['"`]\s*\])\s*(?:\?\.)?\s*\(([\s\S]*)\)$/);
        if (reflectGet) {
          const args = splitTopLevel(reflectGet[1], ',').map((a) => a.trim());
          const names = args[1] !== undefined
            ? literalValues(args[1], consts, objects) : null;
          const hit = names && names.find((n) => SHEET_METHODS.includes(n));
          if (hit) return hit;
        }
        return null;
      };
      const scanSheetArgs = (method, args) => {
        if (!args || !args.length) return;
        if (method === 'addRule') {
          if (args.length < 2) return;
          const selectors = literalValues(args[0], consts, objects);
          const decls = literalValues(args[1], consts, objects);
          if (!selectors || !decls) return;
          for (const selector of selectors) {
            for (const decl of decls) scanCssText(file, `${selector}{${decl}}`);
          }
          return;
        }
        const vals = literalValues(args[0], consts, objects);
        if (vals) {
          vals.forEach((v) => { if (v.includes('{')) scanCssText(file, v); });
        }
      };
      const arrayArgExprs = (expr) => {
        let e = String(expr).trim();
        if (/^[A-Za-z_$][\w$]*$/.test(e)) {
          const bound = text.match(cachedRegExp(
            String.raw`(?<![\w$.])${e}\s*=\s*\[([^\]]{0,400})\]`));
          if (!bound) return null;
          e = `[${bound[1]}]`;
        }
        const spread = e.match(/^\[\s*\.\.\.\s*([A-Za-z_$][\w$]*)\s*\]$/);
        if (spread) return arrayArgExprs(spread[1]);
        if (!e.startsWith('[') || !e.endsWith(']')) return null;
        return splitTopLevel(e.slice(1, -1), ',')
          .map((a) => a.trim()).filter(Boolean);
      };
      /* Dispatch one invocation spelling; returns the preset
       * arguments a bind produced (for an immediate call), else
       * null. */
      const dispatchSheet = (method, mode, argsText, preset = []) => {
        if (argsText === null) return null;
        const args = splitTopLevel(argsText, ',')
          .map((a) => a.trim()).filter(Boolean);
        if (mode === 'direct') { scanSheetArgs(method, [...preset, ...args]); return null; }
        if (mode === 'call') { scanSheetArgs(method, [...preset, ...args.slice(1)]); return null; }
        if (mode === 'apply') {
          const rest = args[1] !== undefined ? arrayArgExprs(args[1]) : null;
          if (rest) scanSheetArgs(method, [...preset, ...rest]);
          return null;
        }
        if (mode === 'bind') return [...preset, ...args.slice(1)];
        return null;
      };
      /* Parse a call/apply/bind chain starting at `at` in the
       * text: `.call(...)`, `['apply'](...)`, a bind followed by
       * an immediate `(...)`, or a plain `(...)`. A plain direct
       * call already read by injectCssRe is not rescanned
       * (directCovered), unless a closing paren intervenes:
       * (sheet.insertRule)('button{height:20px}'). */
      const parseSheetChain = (at, method, preset = [], directCovered = false) => {
        let rest = text.slice(at, at + 400);
        let current = preset;
        for (let hop = 0; hop < 4; hop++) {
          const chain = rest.match(
            /^\s*\)?\s*(?:(?:\?\.)?\.\s*(call|apply|bind)|(?:\?\.)?\s*\[\s*(['"`][^\[\]]*?['"`](?:\s*\+\s*['"`][^\[\]]*?['"`])*)\s*\])\s*(?:\?\.)?\s*\(/);
          if (chain) {
            let mode = chain[1];
            if (chain[2] !== undefined) {
              const names = literalValues(chain[2], consts, objects);
              mode = names && names.find((n) =>
                ['call', 'apply', 'bind'].includes(n));
              if (!mode) return;
            }
            const openAt = at + (text.slice(at, at + 400).length - rest.length) +
              chain[0].length - 1;
            const argsText = callArgs(openAt);
            if (argsText === null) return;
            const next = dispatchSheet(method, mode, argsText, current);
            if (next === null) return;
            current = next;
            const after = openAt + 1 + argsText.length + 1;
            rest = text.slice(after, after + 400);
            const immediate = rest.match(/^\s*(?:\?\.)?\s*\(/);
            if (immediate) {
              const open2 = after + immediate[0].length - 1;
              dispatchSheet(method, 'direct', callArgs(open2), current);
              return;
            }
            at = after;
            continue;
          }
          const direct = rest.match(/^\s*\)?\s*(?:\?\.)?\s*\(/);
          if (direct && !(directCovered && !direct[0].includes(')'))) {
            const openAt = at + direct[0].length - 1;
            dispatchSheet(method, 'direct', callArgs(openAt), current);
          }
          return;
        }
      };
      /* Alias sources: assignment of the member (bound or
       * unbound, bracket/concat, Reflect.get, a container slot,
       * another alias), and destructuring. The distinctive
       * method names scan every assignment; a replace-only file
       * (String.replace is everywhere) scans only assignments
       * whose right side ends in the member, so a vendored
       * bundle is not re-walked for a common name. */
      const distinctive = /addRule|insertRule|replaceSync|(?:add|insert)['"`]\s*\+/.test(text);
      const noteAliasRhs = (name, rhs) => {
        const bound = rhs.match(/^([\s\S]*?)\s*(?:(?:\?\.)?\.\s*bind|(?:\?\.)?\s*\[\s*['"`]bind['"`]\s*\])\s*(?:\?\.)?\s*\(([\s\S]*)\)$/);
        if (bound) {
          const method = sheetMethodAccess(bound[1]);
          if (method) {
            const bindArgs = splitTopLevel(bound[2], ',')
              .map((a) => a.trim()).filter(Boolean);
            noteSheetAlias(name, method, bindArgs.slice(1));
            return;
          }
        }
        const direct = sheetMethodAccess(rhs);
        if (direct) { noteSheetAlias(name, direct); return; }
        const slot = /^\(?\s*[[{]/.test(rhs) ? rhs.match(/^(?:\(\s*)?(?:\[([\s\S]*)\]\s*\[\s*([0-9]+)\s*\]|\{([\s\S]*)\}\s*(?:\.\s*([A-Za-z_$][\w$]*)|\[\s*['"`]([^'"`]+)['"`]\s*\]))\s*\)?$/) : null;
        if (slot) {
          let held = null;
          if (slot[1] !== undefined) {
            held = splitTopLevel(slot[1], ',')[Number(slot[2])];
          } else {
            const key = slot[4] || slot[5];
            for (const entry of splitTopLevel(slot[3], ',')) {
              const kv = entry.trim().match(
                /^(?:([A-Za-z_$][\w$]*)|['"`]([^'"`]+)['"`])\s*:\s*([\s\S]*)$/);
              if (kv && (kv[1] || kv[2]) === key) held = kv[3];
            }
          }
          const method = held && sheetMethodAccess(held.trim());
          if (method) noteSheetAlias(name, method);
        }
      };
      if (distinctive) {
        for (const m of text.matchAll(
          /(?<![\w$.])([A-Za-z_$][\w$]*)\s*=(?![=>])\s*([^\n;]{1,300})/g)) {
          noteAliasRhs(m[1], splitTopLevel(m[2], ',')[0].trim());
        }
        for (const m of text.matchAll(
          /\{\s*([^{}]{1,200})\}\s*=(?![=>])\s*([^\n;]{1,200})/g)) {
          for (const entry of splitTopLevel(m[1], ',')) {
            const kv = entry.trim().match(
              /^(?:(addRule|insertRule|replaceSync|replace)|['"`](addRule|insertRule|replaceSync|replace)['"`])\s*(?::\s*([A-Za-z_$][\w$]*))?(?:\s*=|$)/);
            if (kv) noteSheetAlias(kv[3] || kv[1] || kv[2], kv[1] || kv[2]);
          }
        }
      } else {
        for (const m of text.matchAll(
          /(?<![\w$.])([A-Za-z_$][\w$]*)\s*=(?![=>])\s*([A-Za-z_$][\w$]*(?:\s*(?:\?\.)?\s*(?:\.\s*[\w$]+|\[[^\]]{1,60}\])){0,4}\s*(?:\.\s*replace|\[\s*['"`](?:replace|rep[^'"`]*|repl[^'"`]*)['"`](?:\s*\+\s*['"`][^'"`]*['"`])*\s*\])(?:\s*(?:\.\s*bind|\[\s*['"`]bind['"`]\s*\])\s*\([^)]*\))?)\s*(?:;|,|\)|$)/g)) {
          noteAliasRhs(m[1], m[2].trim());
        }
        for (const m of text.matchAll(
          /\{\s*([^{}]{0,200}?\breplace\b[^{}]{0,200}?)\}\s*=/g)) {
          for (const entry of splitTopLevel(m[1], ',')) {
            const kv = entry.trim().match(
              /^(?:replace|['"`]replace['"`])\s*(?::\s*([A-Za-z_$][\w$]*))?(?:\s*=|$)/);
            if (kv) noteSheetAlias(kv[1] || 'replace', 'replace');
          }
        }
      }
      /* Member occurrences: addRule in every spelling (its
       * direct call is not read elsewhere), the other methods
       * where a call/apply/bind chain, a bracket member, or a
       * parenthesised direct call takes them past injectCssRe. */
      for (const m of text.matchAll(
        /(?:\?\.)?\.\s*addRule(?![\w$])/g)) {
        parseSheetChain(m.index + m[0].length, 'addRule');
      }
      for (const m of text.matchAll(
        /(?:\?\.)?\.\s*(insertRule|replaceSync|replace)(?![\w$])(?=\s*(?:\)\s*\(|(?:\?\.)?\s*(?:\.\s*(?:call|apply|bind)|\[)))/g)) {
        parseSheetChain(m.index + m[0].length, m[1], [], true);
      }
      for (const m of text.matchAll(
        /(?:\?\.)?\s*\[\s*(['"`][^'"`]{0,24}?(?:addRule|insertRule|replaceSync|replace|add|insert|rep|repl)[^'"`]{0,24}?['"`](?:\s*\+\s*['"`][^'"`]*['"`])*)\s*\](?=\s*(?:\)\s*\(|(?:\?\.)?\s*(?:\(|\.\s*(?:call|apply|bind)|\[)))/g)) {
        const names = literalValues(m[1], consts, objects);
        const method = names && names.find((n) => SHEET_METHODS.includes(n));
        if (!method) continue;
        parseSheetChain(m.index + m[0].length, method);
      }
      /* Reflect.get(sheet, 'insertRule') used directly. */
      for (const m of text.matchAll(
        /Reflect\s*(?:(?:\?\.)?\.\s*get|(?:\?\.)?\s*\[\s*['"`]get['"`]\s*\])\s*(?:\?\.)?\s*\(/g)) {
        const argsText = callArgs(m.index + m[0].length - 1);
        if (argsText === null) continue;
        const args = splitTopLevel(argsText, ',').map((a) => a.trim());
        const names = args[1] !== undefined
          ? literalValues(args[1], consts, objects) : null;
        const method = names && names.find((n) => SHEET_METHODS.includes(n));
        if (!method) continue;
        parseSheetChain(m.index + m[0].length + argsText.length + 1, method);
      }
      /* Alias occurrences: direct, call/apply/bind chains. */
      for (const [alias, { method, preset }] of sheetAliases) {
        for (const m of text.matchAll(cachedRegExp(
          String.raw`(?<![\w$.])${alias}(?![\w$])(?=\s*(?:\?\.)?\s*(?:\(|\.\s*(?:call|apply|bind)|\[))`, 'g'))) {
          parseSheetChain(m.index + alias.length, method, preset);
        }
      }
      /* Reflect.apply(sheetFn, sheet, [cssText]). */
      for (const m of text.matchAll(
        /Reflect\s*(?:(?:\?\.)?\.\s*apply|(?:\?\.)?\s*\[\s*(['"`][^'"`]*?['"`])\s*\])\s*(?:\?\.)?\s*\(/g)) {
        if (m[1] !== undefined) {
          const names = literalValues(m[1], consts, objects);
          if (!names || !names.includes('apply')) continue;
        }
        const argsText = callArgs(m.index + m[0].length - 1);
        if (argsText === null) continue;
        const args = splitTopLevel(argsText, ',').map((a) => a.trim());
        if (args.length < 3) continue;
        const method = sheetMethodAccess(args[0]);
        if (!method) continue;
        const preset = sheetAliases.has(args[0].trim())
          ? sheetAliases.get(args[0].trim()).preset : [];
        const rest = arrayArgExprs(args[2]);
        if (rest) scanSheetArgs(method, [...preset, ...rest]);
      }
      /* Function.prototype call/apply chains:
       * call.call(fn, this, ...), apply.call(fn, this, [...]),
       * call.apply(fn, [this, ...]), apply.apply(fn, [this, [...]]). */
      for (const m of text.matchAll(
        /(?:Function\s*\.\s*prototype\s*\.\s*)?(call|apply)\s*\.\s*(call|apply)\s*\(/g)) {
        const argsText = callArgs(m.index + m[0].length - 1);
        if (argsText === null) continue;
        const args = splitTopLevel(argsText, ',').map((a) => a.trim());
        if (!args.length) continue;
        const method = sheetMethodAccess(args[0]);
        if (!method) continue;
        const preset = sheetAliases.has(args[0].trim())
          ? sheetAliases.get(args[0].trim()).preset : [];
        if (m[2] === 'call') {
          if (m[1] === 'call') scanSheetArgs(method, [...preset, ...args.slice(2)]);
          else {
            const rest = args[2] !== undefined ? arrayArgExprs(args[2]) : null;
            if (rest) scanSheetArgs(method, [...preset, ...rest]);
          }
        } else {
          const inner = args[1] !== undefined ? arrayArgExprs(args[1]) : null;
          if (!inner) continue;
          if (m[1] === 'call') scanSheetArgs(method, [...preset, ...inner.slice(1)]);
          else {
            const rest = inner[1] !== undefined ? arrayArgExprs(inner[1]) : null;
            if (rest) scanSheetArgs(method, [...preset, ...rest]);
          }
        }
      }
    }
    /* A style element's children are its stylesheet text however
     * they arrive: s.append('button{height:20px}'),
     * s.prepend(...), s.replaceChildren(...), and
     * s.insertAdjacentText('beforeend', ...) insert the same
     * text innerHTML would. */
    for (const m of text.matchAll(/\.(append|prepend|replaceChildren|insertAdjacentText)\s*(?:\?\.)?\s*\(/g)) {
      const argsText = callArgs(m.index + m[0].length - 1);
      if (argsText === null || argsText.length > 2000) continue;
      let args = splitTopLevel(argsText, ',').map((a) => a.trim()).filter(Boolean);
      if (m[1] === 'insertAdjacentText') args = args.slice(1);
      for (const arg of args) {
        if (/createTextNode\s*\(/.test(arg)) continue; /* read by injectCssRe */
        const vals = literalValues(arg, consts, objects);
        if (vals) vals.forEach((v) => { if (v.includes('{')) scanCssText(file, v); });
      }
    }
    /* Indirect style writes: prototype call/apply, Reflect.apply,
     * descriptor objects, computed Object.assign keys, and style
     * attribute nodes all land on the same CSSStyleDeclaration. */
    /* Reflect.apply(fn, thisArg, [...]) in every spelling --
     * Reflect?.apply, Reflect['ap'+'ply']?. -- where fn is a
     * setProperty/removeProperty/removeAttribute access or a
     * bound/unbound alias of one. The prototype call/apply
     * forms are dispatched by the method-chain scan below. */
    for (const m of text.matchAll(/Reflect\s*(?:(?:\?\.|\.)\s*apply|(?:\?\.)?\s*\[\s*(['"`][^\[\]]*?)\s*\])\s*(?:\?\.)?\s*\(/g)) {
      if (m[1] !== undefined) {
        const names = literalValues(m[1].trim(), consts, objects);
        if (!names || !names.includes('apply')) continue;
      }
      const openAt = m.index + m[0].length - 1;
      const argsText = callArgs(openAt);
      if (argsText === null) continue;
      const args = splitTopLevel(argsText, ',').map((a) => a.trim()).filter(Boolean);
      if (args.length < 3) continue;
      const access = trailingAccess(args[0]);
      const kind = (access && styleMethodKind(access.head, access.name)) ||
        (boundSetProps.has(args[0]) ? 'setProperty'
          : boundRemoveProps.has(args[0]) ? 'removeProperty'
          : boundRemoveAttrs.has(args[0]) ? 'removeAttribute'
          : boundSetAttrs.has(args[0]) ? 'setAttribute'
          : methodAliases.get(args[0]) || null);
      if (!kind) continue;
      dispatchMethod(kind, restArgsOf('apply', args.slice(1).join(','), openAt));
    }
    for (const m of text.matchAll(/(?:Object|Reflect)\s*\.\s*defineProperties\s*\(/g)) {
      const argsText = callArgs(m.index + m[0].length - 1);
      if (argsText === null) continue;
      const args = splitTopLevel(argsText, ',').map((a) => a.trim());
      if (args.length < 2 || !isStyleSourceExpr(args[0])) continue;
      const descriptors = args[1].trim();
      if (!descriptors.startsWith('{') || !descriptors.endsWith('}')) continue;
      for (const entry of parseObjectEntries(descriptors.slice(1, -1))) {
        if (!entry.key || !entry.valueExpr) continue;
        const valueExpr = descriptorValueExpr(entry.valueExpr);
        if (valueExpr) {
          declFromValue(CAMEL_PROPS[entry.key] || entry.key, valueExpr);
        }
      }
    }
    /* Indirect method chains in every spelling land on the
     * same declaration/floor removal as the direct call:
     * el.style.setProperty.call(el.style, 'min-height', '20px'),
     * el.style?.['set'+'Property']?.[`call`]?.(el.style, ...),
     * el.style.removeProperty['apply'](el.style, ['min-height']),
     * el[`removeAttribute`].bind(el)('style'),
     * CSSStyleDeclaration.prototype.setProperty.call(...).
     * The method and mode names are decoded literal
     * expressions, so dot/optional/bracket/concat/backtick
     * spellings of setProperty/removeProperty/removeAttribute
     * and bind/call/apply all dispatch the same way. */
    for (const m of text.matchAll(/(?:(?:\?\.|\.)\s*(setProperty|removeProperty|removeAttributeNS|removeAttribute|setAttributeNS|setAttribute)|(?:\?\.)?\s*\[\s*(['"`][^\[\]]*?|[A-Za-z_$][\w$]*)\s*\])\s*(?:(?:\?\.|\.)\s*(call|apply|bind)|(?:\?\.)?\s*\[\s*(['"`][^\[\]]*?|[A-Za-z_$][\w$]*)\s*\])\s*(?:\?\.)?\s*\(/g)) {
      let kind = m[1];
      if (m[2] !== undefined) {
        const names = literalValues(m[2].trim(), consts, objects);
        kind = names && names.find((n) =>
          ['setProperty', 'removeProperty', 'removeAttribute', 'removeAttributeNS',
            'setAttribute', 'setAttributeNS'].includes(n));
        if (!kind) continue;
      }
      let mode = m[3];
      if (m[4] !== undefined) {
        const names = literalValues(m[4].trim(), consts, objects);
        mode = names && names.find((n) => ['call', 'apply', 'bind'].includes(n));
        if (!mode) continue;
      }
      const openAt = m.index + m[0].length - 1;
      const argsText = callArgs(openAt);
      if (argsText === null) continue;
      dispatchMethod(kind, restArgsOf(mode, argsText, openAt));
    }
    /* Function.prototype chains of any length/spelling and
     * parenthesised method calls land on the same declaration:
     * Function.prototype.apply.call(fn, el.style, ['min-height',
     * '20px']), Function.prototype.call.apply(fn, [el.style,
     * 'min-height', '20px']), apply.apply, call.call.call,
     * Function['prototype']['apply']['call'](...),
     * (el.style.setProperty).call(el.style, 'min-height',
     * '20px'), (el['removeAttribute']).apply(el, ['style']),
     * (sp).call(...) for a method alias, and a bind result
     * invoked immediately. Simulated with real call/apply/bind
     * semantics: invoking call with this=T runs T(thisArg, ...),
     * apply runs T(thisArg, ...array), bind returns the bound
     * function for the immediate call that follows. */
    const exprDescriptor = (expr) => {
      const e = unwrapParens(String(expr).trim());
      const proto = e.match(/^Function\s*((?:(?:\?\.|\.)\s*[A-Za-z_$][\w$]*|(?:\?\.)?\s*\[\s*[^\]]{1,48}\s*\])+)$/);
      if (proto) {
        const names = [];
        for (const a of proto[1].matchAll(/(?:\?\.|\.)\s*([A-Za-z_$][\w$]*)|(?:\?\.)?\s*\[\s*([^\]]{1,48})\s*\]/g)) {
          const name = a[1] ? decodeIdent(a[1])
            : (literalValues(a[2].trim(), consts, objects) || [])[0];
          if (!name) return null;
          names.push(name);
        }
        if (names[0] !== 'prototype' || names.length < 2 ||
            !names.slice(1).every((n) => ['call', 'apply', 'bind'].includes(n))) {
          return null;
        }
        return { fn: names[names.length - 1] };
      }
      const bindCall = parseTrailingMethod(e, consts, objects);
      if (bindCall && bindCall.method === 'bind') {
        const target = exprDescriptor(bindCall.inner);
        if (!target) return null;
        const bindArgs = splitTopLevel(bindCall.argsText, ',')
          .map((a) => a.trim()).filter(Boolean);
        return { fn: 'bound', target, thisArg: bindArgs[0],
          preset: bindArgs.slice(1) };
      }
      const reflectGet = e.match(/^Reflect\s*(?:(?:\?\.|\.)\s*get|(?:\?\.)?\s*\[\s*['"`]get['"`]\s*\])\s*(?:\?\.)?\s*\(([\s\S]*)\)$/);
      if (reflectGet) {
        const rArgs = splitTopLevel(reflectGet[1], ',').map((a) => a.trim());
        const names = rArgs.length >= 2
          ? literalValues(rArgs[1], consts, objects) : null;
        const kind = names && names.find((n) =>
          ['setProperty', 'removeProperty', 'removeAttribute',
            'setAttribute', 'setAttributeNS'].includes(n));
        return kind ? { fn: kind } : null;
      }
      const access = trailingAccess(e);
      if (access) {
        const kind = styleMethodKind(access.head, access.name);
        if (kind) return { fn: kind };
      }
      if (/^[A-Za-z_$][\w$]*$/.test(e)) {
        if (boundSetProps.has(e)) return { fn: 'setProperty' };
        if (boundRemoveProps.has(e)) return { fn: 'removeProperty' };
        if (boundRemoveAttrs.has(e)) return { fn: 'removeAttribute' };
        if (boundSetAttrs.has(e)) return { fn: 'setAttribute' };
        if (methodAliases.has(e)) return { fn: methodAliases.get(e) };
      }
      return null;
    };
    const invokeDescriptor = (desc, thisDesc, args, depth = 0) => {
      if (!desc || depth > 8) return null;
      if (desc.fn === 'call') {
        return invokeDescriptor(thisDesc, exprDescriptor(args[0] || ''),
          args.slice(1), depth + 1);
      }
      if (desc.fn === 'apply') {
        const arr = String(args[1] || '').trim();
        let elements = null;
        if (arr.startsWith('[') && arr.endsWith(']')) {
          elements = splitTopLevel(arr.slice(1, -1), ',')
            .map((a) => a.trim()).filter(Boolean);
        } else if (/^[A-Za-z_$][\w$]*$/.test(arr) && objects.has(arr) &&
            objects.get(arr).has('0')) {
          elements = [];
          const bound = objects.get(arr);
          for (let i = 0; bound.has(String(i)); i++) {
            elements.push(JSON.stringify([...bound.get(String(i))][0]));
          }
        }
        if (!elements) return null;
        return invokeDescriptor(thisDesc, exprDescriptor(args[0] || ''),
          elements, depth + 1);
      }
      if (desc.fn === 'bind') {
        return { fn: 'bound', target: thisDesc, thisArg: args[0],
          preset: args.slice(1) };
      }
      if (desc.fn === 'bound') {
        return invokeDescriptor(desc.target, exprDescriptor(desc.thisArg || ''),
          [...desc.preset, ...args], depth + 1);
      }
      dispatchMethod(desc.fn, args);
      return { fn: 'done' };
    };
    const invokeWithTail = (desc, thisDesc, args, tailAt) => {
      let result = invokeDescriptor(desc, thisDesc, args);
      let at = tailAt;
      for (let hop = 0; hop < 3 && result && result.fn === 'bound'; hop++) {
        const tail = text.slice(at).match(/^\s*(?:\?\.)?\s*\(/);
        if (!tail) break;
        const openAt = at + tail[0].length - 1;
        const inner = callArgs(openAt);
        if (inner === null) break;
        result = invokeDescriptor(result, null,
          splitTopLevel(inner, ',').map((a) => a.trim()).filter(Boolean));
        at = openAt + 1 + inner.length + 1;
      }
      return result;
    };
    for (const m of text.matchAll(/Function\s*(?:(?:\?\.|\.)\s*[A-Za-z_$][\w$]*|(?:\?\.)?\s*\[\s*[^\]]{1,48}\s*\])+\s*(?:\?\.)?\s*\(/g)) {
      const openAt = m.index + m[0].length - 1;
      const callee = text.slice(m.index, openAt).replace(/\?\.\s*$/, '');
      const names = [];
      let valid = true;
      for (const a of callee.matchAll(/(?:\?\.|\.)\s*([A-Za-z_$][\w$]*)|(?:\?\.)?\s*\[\s*([^\]]{1,48})\s*\]/g)) {
        const name = a[1] ? decodeIdent(a[1])
          : (literalValues(a[2].trim(), consts, objects) || [])[0];
        if (!name) { valid = false; break; }
        names.push(name);
      }
      if (!valid || names[0] !== 'prototype' || names.length < 3 ||
          !names.slice(1).every((n) => ['call', 'apply', 'bind'].includes(n))) {
        continue;
      }
      const argsText = callArgs(openAt);
      if (argsText === null) continue;
      const args = splitTopLevel(argsText, ',').map((a) => a.trim()).filter(Boolean);
      invokeWithTail({ fn: names[names.length - 1] },
        { fn: names[names.length - 2] }, args,
        openAt + 1 + argsText.length + 1);
    }
    /* Parenthesised method/alias: (el.style.setProperty).call
     * (...), ((el.removeAttribute)).apply(...), (sp).bind(...)
     * (...), and a parenthesised bound alias invoked directly. */
    for (const m of text.matchAll(/\(\s*\(?\s*([A-Za-z_$][\w$]*(?:\s*(?:\?\.)?\s*(?:\.\s*[A-Za-z_$][\w$]*|\[\s*[^\]]{1,48}\s*\])){0,5})\s*\)\s*\)?\s*(?:(?:\?\.)?\s*\.\s*(call|apply|bind)|(?:\?\.)?\s*\[\s*([^\]]{1,48})\s*\])\s*(?:\?\.)?\s*\(/g)) {
      let mode = m[2];
      if (m[3] !== undefined) {
        const names = literalValues(m[3].trim(), consts, objects);
        mode = names && names.find((n) => ['call', 'apply', 'bind'].includes(n));
        if (!mode) continue;
      }
      const desc = exprDescriptor(m[1]);
      if (!desc) continue;
      const openAt = m.index + m[0].length - 1;
      const argsText = callArgs(openAt);
      if (argsText === null) continue;
      invokeWithTail({ fn: mode }, desc,
        splitTopLevel(argsText, ',').map((a) => a.trim()).filter(Boolean),
        openAt + 1 + argsText.length + 1);
    }
    for (const m of text.matchAll(/\(\s*([A-Za-z_$][\w$]*(?:\s*(?:\?\.)?\s*(?:\.\s*[A-Za-z_$][\w$]*|\[\s*[^\]]{1,48}\s*\])){0,5}\s*(?:\?\.)?\s*\.\s*bind\s*\([^()]{0,80}\))\s*\)\s*(?:\?\.)?\s*\(/g)) {
      const desc = exprDescriptor(m[1]);
      if (!desc || desc.fn !== 'bound') continue;
      const openAt = m.index + m[0].length - 1;
      const argsText = callArgs(openAt);
      if (argsText === null) continue;
      invokeDescriptor(desc, null,
        splitTopLevel(argsText, ',').map((a) => a.trim()).filter(Boolean));
    }
    for (const m of text.matchAll(/\(\s*([A-Za-z_$][\w$]*)\s*\)\s*(?:\?\.)?\s*\(/g)) {
      const desc = exprDescriptor(m[1]);
      if (!desc || ['call', 'apply', 'bind'].includes(desc.fn)) continue;
      const openAt = m.index + m[0].length - 1;
      const argsText = callArgs(openAt);
      if (argsText === null) continue;
      invokeDescriptor(desc, null,
        splitTopLevel(argsText, ',').map((a) => a.trim()).filter(Boolean));
    }
    const attrNodeRe = cachedRegExp(
      String.raw`\.getAttributeNode(?:NS)?${WS}\(${WS}(?:${VALUE_EXPR}${WS},${WS})?['"]style['"]${WS}\)${WS}\.${WS}(?:value|nodeValue|textContent)${WS}=${WS}(${VALUE_EXPR})`, 'g');
    for (const m of text.matchAll(attrNodeRe)) declListFromValue(m[1]);
    for (const m of text.matchAll(cachedRegExp(
      String.raw`(?<![\w$.])(${IDENT})\s*=\s*document\.createAttribute\(\s*['"]style['"]\s*\)`, 'g'))) {
      const varRe = cachedRegExp(
        String.raw`(?<![\w$.])${decodeIdent(m[1])}${WS}\.${WS}(?:value|nodeValue|textContent)${WS}=${WS}(${VALUE_EXPR})`, 'g');
      for (const vm of text.matchAll(varRe)) declListFromValue(vm[1]);
    }
    /* Floor removal: deleting the declaration that carries the
     * floor is the same shrink as declaring a small one.
     * removeProperty('min-height'), attributeStyleMap.delete,
     * removeAttribute('style'), disabling the stylesheet, and
     * deleteRule all remove floors the gate already verified;
     * a computed property/attribute name fails closed. Custom
     * properties (--*) are not floors and pass. */
    /* Direct removeProperty/removeAttribute in every spelling:
     * el.style.removeProperty?.('min-height'),
     * el.style['remove'+'Property']('min-height'),
     * el[`removeAttribute`]?.('style'),
     * el?.removeAttributeNS?.(null, 'style'). */
    for (const m of text.matchAll(/(?:\.\s*removeProperty|(?:\?\.)?\s*\[\s*(['"`][^\[\]]*?|[A-Za-z_$][\w$]*)\s*\])\s*(?:\?\.)?\s*\(/g)) {
      if (m[1] !== undefined) {
        const methods = literalValues(m[1].trim(), consts, objects);
        if (!methods || !methods.includes('removeProperty')) continue;
      }
      const argsText = callArgs(m.index + m[0].length - 1);
      if (argsText === null) continue;
      handleRemovePropertyArg(splitTopLevel(argsText, ',')[0]);
    }
    for (const m of text.matchAll(/\.attributeStyleMap\s*(?:(?:\?\.|\.)\s*(delete|clear)|(?:\?\.)?\s*\[\s*(['"`][^\[\]]*?)\s*\])\s*(?:\?\.)?\s*\(/g)) {
      let method = m[1];
      if (m[2] !== undefined) {
        const names = literalValues(m[2].trim(), consts, objects);
        method = names && names.find((n) => n === 'delete' || n === 'clear');
        if (!method) continue;
      }
      if (method === 'clear') { floorRemoval('attributeStyleMap.clear()'); continue; }
      const argsText = callArgs(m.index + m[0].length - 1);
      if (argsText === null) continue;
      const arg = splitTopLevel(argsText, ',')[0].trim();
      const names = literalValues(arg, consts, objects);
      if (!names) {
        checkComputedSite(file, `attributeStyleMap.delete(${arg})`, computedRefAllow, 'attributeStyleMap.delete() floor removal');
      } else if (names.some((n) => propFromName(n.trim()))) {
        floorRemoval(`attributeStyleMap.delete('${names[0]}')`);
      }
    }
    for (const m of text.matchAll(/(?:\.\s*removeAttribute(NS)?|(?:\?\.)?\s*\[\s*(['"`][^\[\]]*?|[A-Za-z_$][\w$]*)\s*\])\s*(?:\?\.)?\s*\(/g)) {
      let isNS = Boolean(m[1]);
      if (m[2] !== undefined) {
        const methods = literalValues(m[2].trim(), consts, objects);
        const method = methods && methods.find((n) =>
          n === 'removeAttribute' || n === 'removeAttributeNS');
        if (!method) continue;
        isNS = method === 'removeAttributeNS';
      }
      const argsText = callArgs(m.index + m[0].length - 1);
      if (argsText === null) continue;
      const args = splitTopLevel(argsText, ',').map((a) => a.trim());
      /* The NS form carries the namespace first; a plain
       * two-argument call is not removeAttribute's shape, but
       * the second argument is where a namespace form puts the
       * name, so keep reading it there (fail closed). */
      handleRemoveAttributeArgs(args, isNS || args.length > 1);
    }
    for (const m of text.matchAll(/(?:\.\s*(deleteRule|removeRule)|(?:\?\.)?\s*\[\s*(['"`][^\[\]]*?)\s*\])\s*(?:\?\.)?\s*\(/g)) {
      let method = m[1];
      if (m[2] !== undefined) {
        const names = literalValues(m[2].trim(), consts, objects);
        method = names && names.find((n) => n === 'deleteRule' || n === 'removeRule');
        if (!method) continue;
      }
      floorRemoval(`${method}() stylesheet rule deletion`);
    }
    /* Stylesheet disabling: sheet.disabled = true, a link/style
     * element var, document.styleSheets[n].disabled, or a media
     * assignment that stops the sheet matching. A button's own
     * disabled state is not a stylesheet and passes. */
    const sheetReceiver = (receiver) => {
      const r = receiver.trim();
      if (/styleSheets\s*\[/.test(r)) return true;
      if (/querySelector(?:All)?\s*\(\s*['"`](?:link|style)\b/.test(r)) return true;
      if (/^(?:sheet|styleSheet|stylesheet|linkEl|styleEl)$/.test(r)) return true;
      const tag = elementVars.get(r);
      return tag === 'link' || tag === 'style';
    };
    for (const m of text.matchAll(/([A-Za-z_$][\w$]*(?:\s*\[[^\]]*\])?|document\s*\.\s*styleSheets\s*\[[^\]]*\]|document\s*\.\s*querySelector\s*\([^)]*\))\s*\.\s*disabled\s*=\s*([^;,)]+)/g)) {
      if (!sheetReceiver(m[1])) continue;
      const value = m[2].trim();
      if (/^(false|0|''|"")$/.test(value)) continue;
      floorRemoval(`${m[1].trim()}.disabled = ${value} (stylesheet disabled)`);
    }
    for (const m of text.matchAll(/([A-Za-z_$][\w$]*)\s*\.\s*media\s*=\s*([^;,)]+)/g)) {
      if (!sheetReceiver(m[1])) continue;
      const vals = literalValues(m[2].trim(), consts, objects);
      if (vals && vals.every((v) => /^(all|screen)?$/i.test(v.trim()))) continue;
      floorRemoval(`${m[1]}.media = ${m[2].trim()} (stylesheet stopped matching)`);
    }
    for (const m of text.matchAll(/([A-Za-z_$][\w$]*)\s*\.\s*setAttribute\s*\(\s*['"]disabled['"]/g)) {
      if (sheetReceiver(m[1])) floorRemoval(`${m[1]}.setAttribute('disabled', ...) (stylesheet disabled)`);
    }
    /* adoptedStyleSheets clearing removes every adopted sheet
     * (and its floors) at once, on the document or a shadow
     * root: = [], .length = 0, pop/shift/splice, delete [0],
     * in dot/bracket/concat spellings and through a bound
     * alias (const sheets = root.adoptedStyleSheets). Adding
     * sheets (push, = [sheet]) is not clearing; the sheet
     * text itself is scanned at replaceSync/insertRule. */
    {
      const adoptedAliases = new Set();
      for (const m of text.matchAll(/(?<![\w$.])([A-Za-z_$][\w$]*)\s*=(?![=>])\s*[^;\n]{0,160}?(?:\.\s*adoptedStyleSheets|\[\s*['"`]adoptedStyleSheets['"`]\s*\]|\[\s*['"`]adopted['"`]\s*\+\s*['"`]StyleSheets['"`]\s*\])(?=\s*(?:;|,|\)|\n|$))/g)) {
        adoptedAliases.add(m[1]);
      }
      const adoptedAccess = String.raw`(?:\.\s*adoptedStyleSheets|\[\s*['"\`]adoptedStyleSheets['"\`]\s*\]|\[\s*['"\`]adopted['"\`]\s*\+\s*['"\`]StyleSheets['"\`]\s*\])`;
      const clearingAssign = (rhs) => {
        const e = String(rhs || '').trim();
        if (/^\[\s*\]$/.test(e)) return true;
        if (/^(?:null|undefined)$/.test(e)) return true;
        const vals = literalValues(e, consts, objects);
        return Boolean(vals && vals.every((v) => !String(v).trim()));
      };
      for (const m of text.matchAll(cachedRegExp(
          String.raw`${adoptedAccess}\s*=(?![=>])\s*([^;\n]{1,200})`, 'g'))) {
        if (clearingAssign(splitTopLevel(m[1], ',')[0])) {
          floorRemoval('adoptedStyleSheets = [] (adopted sheets cleared)');
        }
      }
      for (const m of text.matchAll(cachedRegExp(
          String.raw`${adoptedAccess}\s*\.\s*length\s*(?:=(?![=>])\s*([0-9]+)|--|-=)`, 'g'))) {
        if (m[1] === undefined || Number(m[1]) === 0) {
          floorRemoval('adoptedStyleSheets.length cleared (adopted sheets removed)');
        }
      }
      for (const m of text.matchAll(cachedRegExp(
          String.raw`${adoptedAccess}\s*(?:(?:\?\.|\.)\s*(pop|shift|splice)|(?:\?\.)?\s*\[\s*(['"\`][^\[\]]*?['"\`])\s*\])\s*(?:\?\.)?\s*\(`, 'g'))) {
        let method = m[1];
        if (m[2] !== undefined) {
          const names = literalValues(m[2].trim(), consts, objects);
          method = names && names.find((n) => ['pop', 'shift', 'splice'].includes(n));
          if (!method) continue;
        }
        floorRemoval(`adoptedStyleSheets.${method}() (adopted sheet removed)`);
      }
      for (const m of text.matchAll(cachedRegExp(
          String.raw`\bdelete\s+[^;\n]{0,120}?${adoptedAccess}\s*\[`, 'g'))) {
        floorRemoval('delete adoptedStyleSheets[...] (adopted sheet removed)');
      }
      for (const alias of adoptedAliases) {
        const esc = alias.replace(/[$]/g, '\\$');
        if (cachedRegExp(String.raw`(?<![\w$.])${esc}\s*\.\s*length\s*(?:=(?![=>])\s*0\b|--|-=)`).test(text) ||
            cachedRegExp(String.raw`(?<![\w$.])${esc}\s*(?:(?:\?\.|\.)\s*(?:pop|shift|splice)|(?:\?\.)?\s*\[\s*['"\`](?:pop|shift|splice)['"\`]\s*\])\s*(?:\?\.)?\s*\(`).test(text)) {
          floorRemoval(`${alias}.pop/shift/splice/length (adopted sheet removed through alias)`);
        }
      }
      /* Object.assign(root, {adoptedStyleSheets: []}) /
       * Reflect.set(root, 'adoptedStyleSheets', []) clear the
       * same way. */
      for (const m of text.matchAll(/Object\s*\.\s*assign\s*\(/g)) {
        const argsText = callArgs(m.index + m[0].length - 1);
        if (argsText === null) continue;
        const args = splitTopLevel(argsText, ',').map((a) => a.trim());
        for (const arg of args.slice(1)) {
          if (!arg.startsWith('{')) continue;
          for (const raw of splitTopLevel(arg.slice(1, -1), ',')) {
            const kv = raw.trim().match(/^(?:adoptedStyleSheets|['"`]adoptedStyleSheets['"`])\s*:\s*([\s\S]*)$/);
            if (kv && clearingAssign(kv[1])) {
              floorRemoval('Object.assign adoptedStyleSheets: [] (adopted sheets cleared)');
            }
          }
        }
      }
      for (const m of text.matchAll(/Reflect\s*\.\s*set\s*\(/g)) {
        const argsText = callArgs(m.index + m[0].length - 1);
        if (argsText === null) continue;
        const args = splitTopLevel(argsText, ',').map((a) => a.trim());
        if (args.length >= 3) {
          const names = literalValues(args[1], consts, objects);
          if (names && names.includes('adoptedStyleSheets') && clearingAssign(args[2])) {
            floorRemoval('Reflect.set adoptedStyleSheets [] (adopted sheets cleared)');
          }
        }
      }
    }

    /* Markup/stylesheet injection through the other DOM doors:
     * DOMParser, contextual fragments, setHTML, Blob payloads and
     * css/html/styled tagged templates carry the same inline
     * styles and style blocks as innerHTML. Literal payloads are
     * scanned; a computed payload is runtime content (book text)
     * and stays the static gate's named limit. */
    const injectApiRe = cachedRegExp(
      String.raw`\.(?:parseFromString|createContextualFragment|setHTML|setHTMLUnsafe)${WS}\(${WS}(${VALUE_EXPR})`, 'g');
    for (const m of text.matchAll(injectApiRe)) {
      const vals = literalValues(m[1], consts, objects);
      if (vals) vals.forEach((v) => scanHtmlText(file, v));
    }
    /* Blob payloads in every literal spelling: single string,
     * concat/template items, several array items, a bound array.
     * The joined payload is scanned as the CSS/HTML/JS it is. */
    for (const m of text.matchAll(/new\s+Blob\s*\(/g)) {
      const argsText = callArgs(m.index + m[0].length - 1);
      if (argsText === null) continue;
      const first = splitTopLevel(argsText, ',')[0].trim();
      let payloads = null;
      if (first.startsWith('[') && first.endsWith(']')) {
        let combos = [''];
        for (const item of splitTopLevel(first.slice(1, -1), ',')) {
          const vals = literalValues(item.trim(), consts, objects);
          if (vals === null) { combos = null; break; }
          combos = combos.flatMap((c) => vals.map((v) => c + v));
          if (combos.length > 8) { combos = null; break; }
        }
        payloads = combos;
      } else if (/^[A-Za-z_$][\w$]*$/.test(first)) {
        const bound = objects.get(first);
        if (bound) {
          let combos = [''];
          for (let i = 0; bound.has(String(i)); i++) {
            combos = combos.flatMap((c) => [...bound.get(String(i))].map((v) => c + v));
          }
          payloads = combos;
        }
      }
      if (!payloads) continue;
      for (const payload of payloads) {
        if (payload.includes('{') && payload.includes(':')) scanCssText(file, payload);
        else if (/<[a-z]/i.test(payload)) scanHtmlText(file, payload);
        else if (payload.includes('.style')) scanJsText(file, payload, depth + 1);
        else if (/(?:min-height|min-width|height|width)\s*:/i.test(payload)) {
          scanDeclList(file, null, payload, { emit: (prop, c) => checkJsDecl(file, prop, c) });
        }
      }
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
      const handleCodeExec = (kind, argsText, callText) => {
        if (argsText === null) return;
        const args = splitTopLevel(argsText, ',').map((a) => a.trim()).filter(Boolean);
        if (!args.length) return;
        const body = kind === 'eval' ? args[0] : args[args.length - 1];
        /* An encoded body (atob/fromCharCode/join/decode) is
         * computed code even though the gate can decode a size
         * literal the same way: code must be written readable. */
        const vals = /\b(atob|decodeURIComponent|fromCharCode|fromCodePoint)\s*\(|\.join\s*\(/.test(body)
          ? null : literalValues(body, consts, objects);
        const paramsOk = kind === 'eval' ||
          args.slice(0, -1).every((a) => literalValues(a, consts, objects) !== null);
        if (vals !== null && paramsOk) vals.forEach((v) => scanJsText(file, v, depth + 1));
        else checkComputedSite(file, callText, codeExecAllow, `${kind}() code execution`);
      };
      for (const m of text.matchAll(/(?<![\w$])(?:new\s+)?(?:[\w$]+\s*\.\s*)?(eval|Function)\s*\(/g)) {
        const argsText = callArgs(m.index + m[0].length - 1);
        handleCodeExec(m[1], argsText, `${m[0]}${argsText})`);
      }
      /* Bracket access: window['eval'](code), globalThis['ev'+'al'],
       * self['Function'](...), and indirect (0,eval)(code). */
      const bracketCalls = [...text.matchAll(/(?:[\w$]+)\s*(?:\?\.)?\s*\[\s*([^[\]]+?)\s*\]\s*\(/g)];
      for (const m of bracketCalls) {
        const names = literalValues(m[1].trim(), consts, objects);
        if (!names) continue;
        const kind = names.find((n) => n === 'eval' || n === 'Function');
        if (!kind) continue;
        const argsText = callArgs(m.index + m[0].length - 1);
        handleCodeExec(kind, argsText, `${m[0]}${argsText})`);
      }
      for (const m of text.matchAll(/\(\s*0\s*,\s*(?:[\w$]+\s*\.\s*)?(eval|Function)\s*\)\s*\(/g)) {
        const argsText = callArgs(m.index + m[0].length - 1);
        handleCodeExec(m[1], argsText, `${m[0]}${argsText})`);
      }
      /* Aliases: const e = eval; e(code). const F = Function; */
      for (const [aliases, kind] of [[evalAliases, 'eval'], [functionAliases, 'Function']]) {
        for (const alias of aliases) {
          for (const m of text.matchAll(cachedRegExp(String.raw`(?<![\w$.])${alias}\s*\(`, 'g'))) {
            const argsText = callArgs(m.index + m[0].length - 1);
            handleCodeExec(kind, argsText, `${m[0]}${argsText})`);
          }
        }
      }
      /* setTimeout/setInterval: a string first argument is eval
       * by another name, and a computed first argument
       * (setTimeout(code, 0)) can be a code string the gate
       * cannot read -- fail closed unless the identifier is a
       * function defined in this file or an exact allowlisted
       * callback site. Arrow/function literals pass. */
      const functionNames = new Set();
      for (const m of text.matchAll(/\bfunction\s*\*?\s*([A-Za-z_$][\w$]*)\s*\(/g)) functionNames.add(m[1]);
      for (const m of text.matchAll(/(?<![\w$.])([A-Za-z_$][\w$]*)\s*=\s*(?:async\s*)?(?:function\b|\([^)]*\)\s*=>|[A-Za-z_$][\w$]*\s*=>)/g)) {
        functionNames.add(m[1]);
      }
      const handleTimer = (argsText, callText) => {
        if (argsText === null) return;
        const first = splitTopLevel(argsText, ',')[0].trim();
        if (!first) return;
        if (/^(?:async\s*)?(?:function\b|\([^)]*\)\s*=>|[A-Za-z_$][\w$]*\s*=>)/.test(first)) return;
        const vals = literalValues(first, consts, objects);
        if (vals !== null) {
          vals.forEach((v) => { if (/[.;=()]/.test(v)) scanJsText(file, v, depth + 1); });
          return;
        }
        if (/^[A-Za-z_$][\w$]*$/.test(first) && functionNames.has(first)) return;
        checkComputedSite(file, callText, computedRefAllow, 'setTimeout/setInterval code argument');
      };
      for (const m of text.matchAll(/(?<![\w$.])(?:(?:window|globalThis|self)\s*\.\s*)?set(?:Timeout|Interval)\s*\(/g)) {
        const argsText = callArgs(m.index + m[0].length - 1);
        handleTimer(argsText, `${m[0]}${splitTopLevel(argsText || '', ',')[0].trim()},`);
      }
      for (const m of bracketCalls) {
        const names = literalValues(m[1].trim(), consts, objects);
        if (!names || !names.some((n) => n === 'setTimeout' || n === 'setInterval')) continue;
        const argsText = callArgs(m.index + m[0].length - 1);
        handleTimer(argsText, `${m[0]}${splitTopLevel(argsText || '', ',')[0].trim()},`);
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
    const importRe = cachedRegExp(String.raw`\bimport${WS}\(${WS}(${VALUE_EXPR})${WS}\)`, 'g');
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
    const workerRe = cachedRegExp(
      String.raw`\bnew\s+(?:(?:window|globalThis|self)\s*(?:\.\s*|\[\s*['"])(?:Worker|SharedWorker)(?:['"]\s*\])?|Worker|SharedWorker)${WS}\(${WS}(?:new\s+URL${WS}\(${WS})?(${VALUE_EXPR})`, 'g');
    for (const m of text.matchAll(workerRe)) {
      const vals = literalValues(m[1], consts, objects);
      if (vals) vals.forEach((v) => checkReference(file, v, 'script', { documentBase: true }));
      else {
        const close = text.indexOf(')', m.index);
        checkComputedSite(file, text.slice(m.index, close === -1 ? m.index + 80 : close + 1),
          computedRefAllow, 'worker load');
      }
    }
    const swRe = cachedRegExp(
      String.raw`(?:serviceWorker|\[\s*['"]serviceWorker['"]\s*\])${WS}(?:\.${WS}register|\[\s*['"]register['"]\s*\])${WS}\(${WS}(${VALUE_EXPR})`, 'g');
    for (const m of text.matchAll(swRe)) {
      const vals = literalValues(m[1], consts, objects);
      if (vals) vals.forEach((v) => checkReference(file, v, 'script', { documentBase: true }));
      else checkComputedSite(file, m[0], computedRefAllow, 'service worker registration');
    }
    const importScriptsRe = cachedRegExp(
      String.raw`(?:\bimportScripts|\[\s*['"]importScripts['"]\s*\])${WS}\(${WS}(${VALUE_EXPR}(?:${WS},${WS}${VALUE_EXPR})*)${WS}\)`, 'g');
    for (const m of text.matchAll(importScriptsRe)) {
      for (const arg of splitTopLevel(m[1], ',')) {
        const vals = literalValues(arg.trim(), consts, objects);
        if (vals) vals.forEach((v) => checkReference(file, v, 'script', { documentBase: true }));
        else checkComputedSite(file, m[0], computedRefAllow, 'importScripts()');
      }
    }
    /* A JS-built speculationrules script prerenders/prefetches
     * the same unscanned pages as the markup form: the type
     * spelling anywhere in the file plus a literal JSON rules
     * payload (textContent/innerHTML assignment, JSON.stringify
     * of a literal rules object) names its URLs as references;
     * a document-source rule fails closed. */
    if (/speculationrules/.test(text)) {
      const checkSpeculationPayload = (payload) => {
        let rules;
        try { rules = JSON.parse(payload); } catch { return; }
        const walk = (node) => {
          if (Array.isArray(node)) { node.forEach(walk); return; }
          if (!node || typeof node !== 'object') return;
          for (const [key, value] of Object.entries(node)) {
            if (key === 'urls' && Array.isArray(value)) {
              for (const target of value) {
                if (typeof target === 'string') {
                  checkReference(file, target, 'any', { documentBase: true });
                }
              }
            } else if (key === 'href_matches' || key === 'selector_matches' ||
                (key === 'source' && value === 'document')) {
              failures.push(`${file}: speculationrules document-source rule (${key}) can prerender/prefetch unscanned pages; list literal scanned URLs instead`);
            } else walk(value);
          }
        };
        walk(rules);
      };
      for (const m of text.matchAll(/\.(?:textContent|innerText|innerHTML)\s*=(?!=)\s*([^;\n]{1,2000})/g)) {
        const vals = literalValues(splitTopLevel(m[1], ',')[0].trim(), consts, objects);
        if (vals) vals.forEach(checkSpeculationPayload);
      }
      for (const m of text.matchAll(/JSON\s*\.\s*stringify\s*\(\s*(\{[\s\S]{0,2000}?\})\s*\)/g)) {
        if (/prerender|prefetch/.test(m[1])) {
          const urls = [...m[1].matchAll(/urls\s*:\s*\[([^\]]*)\]/g)]
            .flatMap((u) => [...u[1].matchAll(/['"`]([^'"`]+)['"`]/g)].map((x) => x[1]));
          urls.forEach((target) => checkReference(file, target, 'any', { documentBase: true }));
          if (/href_matches|selector_matches|source\s*:\s*['"`]document['"`]/.test(m[1])) {
            failures.push(`${file}: speculationrules document-source rule can prerender/prefetch unscanned pages; list literal scanned URLs instead`);
          }
        }
      }
    }
    /* Static module references: import ... from 'spec',
     * import 'spec', export ... from 'spec', require('./spec')
     * must resolve to a scanned file exactly like a dynamic
     * import(); a computed require() fails closed. */
    const kindForSpec = (spec) => /\.css(?:[?#]|$)/i.test(spec) ? 'stylesheet'
      : /\.html?(?:[?#]|$)/i.test(spec) ? 'page' : 'script';
    for (const m of text.matchAll(/(?:^|[;{}\n])\s*import\s+(?:type\s+)?(?:[^'";]*?\sfrom\s*)?['"]([^'"]+)['"]/gm)) {
      checkReference(file, m[1], kindForSpec(m[1]));
    }
    for (const m of text.matchAll(/(?:^|[;{}\n])\s*export\s+(?:type\s+)?(?:\*(?:\s+as\s+[\w$]+)?|\{[^}]*\})\s+from\s*['"]([^'"]+)['"]/gm)) {
      checkReference(file, m[1], kindForSpec(m[1]));
    }
    /* A bundle that defines its own require shim (browserify
     * module map) resolves require('./x') inside the scanned
     * bundle file itself, not from the filesystem. */
    const definesRequire = /\bfunction\s+require\s*\(|(?:var|let|const)\s+require\s*=|function\s*\(\s*require\s*,\s*module\s*,\s*exports\s*\)/.test(text);
    for (const m of definesRequire ? [] : text.matchAll(/(?<![\w$.])require\s*\(/g)) {
      const argsText = callArgs(m.index + m[0].length - 1);
      if (argsText === null) continue;
      const arg = splitTopLevel(argsText, ',')[0].trim();
      const vals = literalValues(arg, consts, objects);
      if (vals) {
        for (const v of vals) {
          if (v.startsWith('.') || v.startsWith('/')) checkReference(file, v, kindForSpec(v));
        }
      } else if (/^[0-9]+$/.test(arg)) {
        /* Numeric module id inside a third-party bundle. */
      } else {
        checkComputedSite(file, `require(${arg})`, computedRefAllow, 'require() module load');
      }
    }
    /* Computed loaders: fetch(name) / xhr.open('GET', name) can
     * pull unscanned code/styles/pages exactly like a computed
     * import(). A literal code/style/page URL must resolve to a
     * scanned file; a computed argument fails closed unless it
     * carries literal proof it is a data endpoint/file (a
     * '/catalog?url=' proxy path, a '.json' dictionary file) or
     * is an exact allowlisted reviewed data site. */
    const checkLoaderArg = (arg, what) => {
      const expr = String(arg).trim();
      const vals = literalValues(expr, consts, objects);
      if (vals) {
        for (const v of vals) {
          const kind = /\.css(?:[?#]|$)/i.test(v) ? 'stylesheet'
            : /\.(?:js|mjs|cjs)(?:[?#]|$)/i.test(v) ? 'script'
            : /\.html?(?:[?#]|$)/i.test(v) ? 'page' : null;
          if (kind) checkReference(file, v, kind, { documentBase: true });
        }
        return;
      }
      const fragments = [...expr.matchAll(/'((?:[^'\\]|\\.)*)'|"((?:[^"\\]|\\.)*)"|`((?:[^`\\]|\\.)*)`/g)]
        .map((x) => x[1] ?? x[2] ?? x[3] ?? '');
      const codeFragment = fragments.some((f) => /\.(?:css|js|mjs|cjs|html?)(?:[?#]|$)/i.test(f));
      const dataProof = !codeFragment && fragments.some((f) =>
        f.startsWith('/') || /\.(?:json|txt|xml|csv|png|jpe?g|gif|svg|webp|woff2?|ttf|mp3|m4a|epub|pdf|zip|wasm)(?:[?#]|$)/i.test(f));
      if (dataProof) return;
      checkComputedSite(file, `${what}(${expr})`, computedRefAllow, `${what} computed load`);
    };
    for (const m of text.matchAll(/(?<![\w$.])fetch\s*\(|(?:window|globalThis|self)\s*(?:\.\s*fetch|\[\s*['"]fetch['"]\s*\])\s*\(/g)) {
      const openAt = m.index + m[0].length - 1;
      const argsText = callArgs(openAt);
      if (argsText === null) continue;
      /* A method definition fetch(params) { ... } is not a call. */
      const after = text.slice(openAt + argsText.length + 2).trimStart();
      if (after.startsWith('{') && !/['"`]/.test(argsText)) continue;
      const first = splitTopLevel(argsText, ',')[0].trim();
      checkLoaderArg(first, 'fetch');
    }
    const xhrVars = new Set();
    for (const m of text.matchAll(/(?<![\w$.])([A-Za-z_$][\w$]*)\s*=\s*new\s+(?:window\s*\.\s*)?XMLHttpRequest\b/g)) {
      xhrVars.add(m[1]);
    }
    for (const m of text.matchAll(/([A-Za-z_$][\w$]*)\s*(?:\.\s*open|\[\s*['"]open['"]\s*\])\s*\(/g)) {
      const argsText = callArgs(m.index + m[0].length - 1);
      if (argsText === null) continue;
      const args = splitTopLevel(argsText, ',').map((a) => a.trim());
      if (args.length < 2) continue;
      const method = literalValues(args[0], consts, objects);
      const isXhr = xhrVars.has(m[1]) ||
        (method && method.some((v) => /^(GET|POST|PUT|DELETE|HEAD|PATCH|OPTIONS)$/i.test(v.trim())));
      if (!isXhr) continue;
      checkLoaderArg(args[1], 'XMLHttpRequest.open');
    }
    for (const m of text.matchAll(/(?:\$|jQuery)\s*\.\s*getScript\s*\(/g)) {
      const argsText = callArgs(m.index + m[0].length - 1);
      if (argsText === null) continue;
      checkLoaderArg(splitTopLevel(argsText, ',')[0].trim(), 'getScript');
    }
    const srcRe = cachedRegExp(
      String.raw`\.(src|href|workerSrc)${WS}=${WS}(${VALUE_EXPR})(?=\s*(?:;|,|\)|\n|$))`, 'g');
    for (const m of text.matchAll(srcRe)) {
      const vals = literalValues(m[2], consts, objects);
      if (!vals) continue;
      for (const v of vals) {
        const mime = String(v).trim().match(/^data:([^;,]*)/i);
        if (mime) {
          const kind = /text\/html/i.test(mime[1]) ? 'page'
            : /text\/css/i.test(mime[1]) ? 'stylesheet'
            : /(?:java|ecma)script/i.test(mime[1]) ? 'script' : null;
          if (kind) checkReference(file, v, kind);
        }
        else if (/\.css(?:[?#]|$)/i.test(v)) checkReference(file, v, 'stylesheet', { documentBase: true });
        else if (/\.(?:js|mjs|cjs)(?:[?#]|$)/i.test(v)) checkReference(file, v, 'script', { documentBase: true });
        else if (/\.html?(?:[?#]|$)/i.test(v)) checkReference(file, v, 'page', { documentBase: true });
      }
    }
    /* Navigation to a data: payload: location = 'data:text/html,
     * ...', location.href, location.assign/replace, window.open
     * and the bracket spellings carry a whole page/style/script
     * the gate must decode and scan like any reference. A
     * computed navigation target stays the static limit. */
    const checkDataNavigation = (expr) => {
      const vals = literalValues(expr, consts, objects);
      if (!vals) return;
      for (const v of vals) {
        const mime = String(v).trim().match(/^data:([^;,]*)/i);
        if (!mime) continue;
        const kind = /text\/html/i.test(mime[1]) ? 'page'
          : /text\/css/i.test(mime[1]) ? 'stylesheet'
          : /(?:java|ecma)script/i.test(mime[1]) ? 'script' : null;
        if (kind) checkReference(file, v, kind);
      }
    };
    for (const m of text.matchAll(/(?<![\w$])(?:(?:window|globalThis|self|document|top|parent|frames)\s*(?:\?\.|\.)\s*)?location\s*(?:(?:\?\.|\.)\s*href|(?:\?\.)?\s*\[\s*['"`]href['"`]\s*\])?\s*=(?![=>])\s*([^\n]{1,4000})/g)) {
      checkDataNavigation(splitTopLevel(splitTopLevel(m[1], ';')[0], ',')[0].trim());
    }
    for (const m of text.matchAll(/(?<![\w$])(?:(?:window|globalThis|self|document|top|parent)\s*(?:\?\.|\.)\s*)?location\s*(?:(?:\?\.|\.)\s*(?:assign|replace)|(?:\?\.)?\s*\[\s*['"`](?:assign|replace)['"`]\s*\])\s*(?:\?\.)?\s*\(/g)) {
      const argsText = callArgs(m.index + m[0].length - 1);
      if (argsText !== null) checkDataNavigation(splitTopLevel(argsText, ',')[0].trim());
    }
    for (const m of text.matchAll(/(?<![\w$.])(?:(?:window|globalThis|self)\s*(?:\?\.|\.)\s*)?open\s*(?:\?\.)?\s*\(/g)) {
      const argsText = callArgs(m.index + m[0].length - 1);
      if (argsText !== null && argsText.length <= 2000) {
        checkDataNavigation(splitTopLevel(argsText, ',')[0].trim());
      }
    }
    /* setAttribute('src'/'href', ...) on a script/link/iframe (or
     * an element whose tag the gate cannot prove) loads unscanned
     * code/styles/page the same way as .src = ...; a computed
     * value fails closed. Known non-loader elements (img/a/...)
     * carry book-content/media URLs and pass. */
    for (const m of text.matchAll(/for\s*\(\s*(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s+of\s+[^)]*querySelectorAll\s*\(\s*['"`]([a-z][\w-]*)/g)) {
      elementVars.set(m[1], m[2].toLowerCase());
    }
    const NON_LOADER_TAGS = new Set(['img', 'a', 'source', 'video', 'audio', 'track', 'input', 'form']);
    const checkSetAttrLoad = (tag, nameExpr, valueExpr, callText) => {
      if (tag && NON_LOADER_TAGS.has(tag)) return;
      const names = literalValues(nameExpr, consts, objects);
      if (!names) {
        const vals = literalValues(valueExpr, consts, objects);
        if (!vals || vals.some((v) => /\.(?:css|js|mjs|cjs|html?)(?:[?#]|$)/i.test(v))) {
          checkComputedSite(file, callText, computedRefAllow, 'setAttribute() computed load');
        }
        return;
      }
      if (!names.some((n) => ['src', 'href'].includes(n.trim().toLowerCase()))) return;
      const vals = literalValues(valueExpr, consts, objects);
      if (!vals) {
        /* A fragment href (`#${id}`) is in-page navigation. */
        if (/^\s*`#/.test(valueExpr) || /^\s*['"]#/.test(valueExpr)) return;
        checkComputedSite(file, callText, computedRefAllow, 'setAttribute() computed load');
        return;
      }
      for (const v of vals) {
        const mime = String(v).trim().match(/^data:([^;,]*)/i);
        const kind = mime
          ? (/text\/html/i.test(mime[1]) ? 'page'
            : /text\/css/i.test(mime[1]) ? 'stylesheet'
            : /(?:java|ecma)script/i.test(mime[1]) ? 'script' : null)
          : /\.css(?:[?#]|$)/i.test(v) ? 'stylesheet'
          : /\.(?:js|mjs|cjs)(?:[?#]|$)/i.test(v) ? 'script'
          : /\.html?(?:[?#]|$)/i.test(v) ? 'page' : null;
        if (kind) checkReference(file, v, kind, { documentBase: true });
      }
    };
    for (const m of text.matchAll(/([A-Za-z_$][\w$]*)\s*\.\s*setAttribute(?:NS)?\s*\(/g)) {
      const argsText = callArgs(m.index + m[0].length - 1);
      if (argsText === null) continue;
      const args = splitTopLevel(argsText, ',').map((a) => a.trim());
      if (args.length < 2) continue;
      const isNs = /setAttributeNS/.test(m[0]);
      const nameExpr = isNs && args.length > 2 ? args[1] : args[0];
      const valueExpr = isNs && args.length > 2 ? args[2] : args[1];
      checkSetAttrLoad(elementVars.get(m[1]) || null, nameExpr, valueExpr,
        `${m[1]}.setAttribute(${nameExpr},${valueExpr})`);
    }
    for (const m of text.matchAll(/(?:createElement(?:NS)?|\[\s*['"`]createElement(?:NS)?['"`]\s*\])\s*(?:\?\.)?\s*\(\s*(?:[^,()]+,\s*)?['"`](script|link|iframe)['"`]\s*\)\s*(?:\?\.|\.)\s*setAttribute(?:NS)?\s*\(/g)) {
      const argsText = callArgs(m.index + m[0].length - 1);
      if (argsText === null) continue;
      const args = splitTopLevel(argsText, ',').map((a) => a.trim());
      if (args.length >= 2) {
        checkSetAttrLoad(m[1], args[0], args[1], `createElement('${m[1]}').setAttribute(${args[0]},${args[1]})`);
      }
    }

    /* A script/link/iframe element built in JS and pointed at a
     * computed URL loads unscanned code/styles/page the same
     * way, including through a document alias
     * (const d = document; const s = d.createElement('script'))
     * or a createElement function alias. */
    const { docReceiver: loaderDocReceiver,
      createReceiver: loaderCreateReceiver } = documentAliases(text);
    for (const m of text.matchAll(cachedRegExp(
      String.raw`(?<![\w$.])(${IDENT})\s*=\s*(?:${loaderDocReceiver}\s*(?:(?:\?\.|\.)\s*createElement(?:NS)?|(?:\?\.)?\s*\[\s*['"\x60]createElement(?:NS)?['"\x60]\s*\])|(?<![\w$.])(?:${loaderCreateReceiver})(?:\s*(?:(?:\?\.|\.)\s*(?:call|apply|bind)|(?:\?\.)?\s*\[\s*['"\x60](?:call|apply|bind)['"\x60]\s*\])\s*(?:\?\.)?\s*\(\s*(?:[^,()]+,\s*)?\[?\s*)?)\s*(?:\?\.)?\s*\(?\s*(?:[^,()]+,\s*)?['"\x60](script|link|iframe)['"\x60]\s*\]?\s*\)`, 'g'))) {
      const varRe = cachedRegExp(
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
      else if (kind === 'any') {
        const mime = clean.slice(5, comma).toLowerCase();
        if (/text\/css/.test(mime)) scanCssText(file, payload);
        else if (/text\/html/.test(mime)) scanHtmlText(file, payload);
        else scanJsText(file, payload);
      } else scanJsText(file, payload);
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
    const scanned = kind === 'stylesheet' ? scannedCss : kind === 'page' ? scannedHtml
      : kind === 'any' ? new Set([...scannedCss, ...scannedHtml, ...scannedJs]) : scannedJs;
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
    /* <base href> rebases every relative reference in the page
     * to a directory/origin the gate did not scan. */
    for (const m of text.matchAll(/<base\b[^>]*?\bhref\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/gi)) {
      const href = decodeEntities(m[1] || m[2] || m[3]).trim();
      if (href && href !== '.' && href !== './') {
        failures.push(`${file}: <base href="${href}"> rebases relative references to an unscanned base; keep references relative to the scanned page`);
      }
    }
    /* Viewport initial-scale below 1 shrinks every hit area on
     * the page before any declaration is read. */
    for (const m of text.matchAll(/<meta\b[^>]*\bname\s*=\s*["']?viewport["']?[^>]*>/gi)) {
      const content = m[0].match(/\bcontent\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i);
      if (!content) continue;
      const value = decodeEntities(content[1] || content[2] || content[3]);
      const scale = value.match(/initial-scale\s*=\s*([0-9]*\.?[0-9]+)/i);
      if (scale && Number(scale[1]) < 1) {
        failures.push(`${file}: viewport initial-scale=${scale[1]} shrinks every hit area below its declared size; keep initial-scale at 1 or above`);
      }
    }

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
      } else if (relTokens.includes('prerender') || relTokens.includes('prefetch')) {
        checkReference(file, target, 'any');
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
    /* Speculation rules prerender/prefetch whole pages the
     * gate has not scanned: every literal URL is a reference
     * like an iframe src, a document-source rule (where
     * href_matches / selector_matches) can match any link on
     * the page and fails closed, and unparseable rules fail
     * closed like an unparseable importmap. */
    for (const m of text.matchAll(/<script[^>]*\btype\s*=\s*(?:"speculationrules"|'speculationrules'|speculationrules(?=[\s>]))[^>]*>([\s\S]*?)<\/script>/gi)) {
      let rules;
      try { rules = JSON.parse(m[1]); } catch {
        failures.push(`${file}: speculationrules the gate cannot parse; prerender/prefetch targets must stay readable by the gate`);
        continue;
      }
      const walkRules = (node) => {
        if (Array.isArray(node)) { node.forEach(walkRules); return; }
        if (!node || typeof node !== 'object') return;
        for (const [key, value] of Object.entries(node)) {
          if (key === 'urls' && Array.isArray(value)) {
            for (const target of value) {
              if (typeof target === 'string') checkReference(file, target, 'any');
              else failures.push(`${file}: speculationrules URL the gate cannot read; prerender/prefetch targets must stay literal`);
            }
          } else if (key === 'href_matches' || key === 'selector_matches' ||
              (key === 'source' && value === 'document')) {
            failures.push(`${file}: speculationrules document-source rule (${key}) can prerender/prefetch unscanned pages; list literal scanned URLs instead`);
          } else walkRules(value);
        }
      };
      walkRules(rules);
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
    /* SVG shapes inside a tappable ancestor are the hit area of
     * that control: a link/button, or any element markup makes
     * tappable (a control role, an onclick/pointer/touch handler,
     * tabindex >= 0, contenteditable, draggable, or cursor:pointer
     * declared on the shape, its <svg>/<g>, or any ancestor --
     * stylesheet, inline style or JS assignment; the shape
     * itself included). rect/image/use/svg height+width, circle
     * diameter (2r), ellipse diameters (2rx, 2ry), and the
     * bounding box a path/polygon/polyline/line presents (its
     * points, curves and arcs sampled, plus an explicit
     * stroke-width) are read at their PRESENTED size: the
     * transform attribute (scale/matrix/rotate/skew/translate
     * lists on the shape, a <g>/<a> ancestor, or a style
     * transform), a stylesheet transform/scale/zoom/rotate rule
     * matching the shape, its <svg>/<g> or an ancestor
     * (.icon{transform:scale(.4)} presents the 48-unit rect at
     * ~19px exactly like transform="scale(.4)"), CSS geometry
     * properties beating the presentation attributes
     * (.evil{width:20px} on a width="48" rect, .evil{r:10px}
     * on an r="24" circle, max-width caps and min-width floors
     * included), and the viewBox-to-viewport scaling
     * (preserveAspectRatio meet/slice/none) multiply the user
     * units before they are compared with 48px, so a 48-unit
     * rect under scale(.4) or in a 120-unit viewBox shown at
     * 48px presents ~19px, and a 24-unit rect scaled x2 or in a
     * 24-unit viewBox shown at 48px presents 48px. Absolute
     * units in geometry attributes convert exactly (36pt and
     * 1.27cm present 48px; 15pt and 0.5cm present under it);
     * font-relative and other unprovable units (1em, 3rem, a
     * percentage, calc/var) fail closed, as do a viewBox with
     * no provable viewport size and an unparsable transform. */
    {
      const svgAttr = (attrs, name) => {
        const hit = String(attrs).match(new RegExp(
          `\\b${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, 'i'));
        return hit ? decodeEntities(hit[1] ?? hit[2] ?? hit[3] ?? '') : null;
      };
      /* A geometry length: unitless/px are user units, absolute
       * units convert to px exactly, % stays a percentage, and
       * anything else (em/rem/viewport units, calc/var, a
       * keyword) is unprovable -- pct:true is the fail-closed
       * marker every caller already treats as unresolved, never
       * a silent skip. */
      const svgNum = (raw) => {
        if (raw === null || raw === undefined) return null;
        const text = String(raw).trim().replace(/!\s*important\s*$/i, '').trim();
        if (!text) return null;
        const hit = text.match(/^([+-]?(?:[0-9]+\.?[0-9]*|\.[0-9]+)(?:e[+-]?[0-9]+)?)([a-z%]+)?$/i);
        if (!hit) return { n: 0, pct: true };
        const unit = (hit[2] || 'px').toLowerCase();
        if (unit === '%') return { n: Number(hit[1]), pct: true };
        if (unit in ABS_UNITS) {
          return { n: Number(hit[1]) * ABS_UNITS[unit], pct: false };
        }
        return { n: 0, pct: true };
      };
      /* Matrix [a,b,c,d,e,f]: x' = a*x + c*y + e,
       * y' = b*x + d*y + f (the SVG matrix() order). */
      const matMul = (m, n) => [
        m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1],
        m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3],
        m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5]];
      const angleRad = (token) => {
        const m = String(token).trim()
          .match(/^([+-]?(?:[0-9]+\.?[0-9]*|\.[0-9]+))(deg|rad|turn|grad)?$/i);
        if (!m) return null;
        const n = Number(m[1]);
        const unit = (m[2] || 'deg').toLowerCase();
        return unit === 'rad' ? n
          : unit === 'turn' ? n * 2 * Math.PI
          : unit === 'grad' ? n * Math.PI / 200
          : n * Math.PI / 180;
      };
      const parseTransform = (raw) => {
        if (raw === null || raw === undefined) return [1, 0, 0, 1, 0, 0];
        let rest = String(raw).trim().replace(/!\s*important\s*$/i, '').trim();
        if (!rest || /^(none|initial|inherit|unset)$/i.test(rest)) {
          return [1, 0, 0, 1, 0, 0];
        }
        let acc = [1, 0, 0, 1, 0, 0];
        while (rest) {
          const m = rest.match(/^(matrix3d|matrix|translate[xyz]?|scale[xyz3d]*|rotate[xyz]?|skew[xy]|perspective)\s*\(([^)]*)\)\s*,?\s*/i);
          if (!m) return null;
          const fn = m[1].toLowerCase();
          if (fn === 'perspective') return null;
          const rawArgs = m[2].trim().split(/[\s,]+/).filter(Boolean);
          if (!rawArgs.length) return null;
          /* A translate moves the box, never resizes it: a
           * percentage/unit translate cannot change the span. */
          const isTranslate = fn.startsWith('translate');
          const args = rawArgs.map((v) => {
            if (/%$/.test(v)) return Number(v.slice(0, -1)) / 100;
            const rad = angleRad(v);
            if (rad !== null && /(deg|rad|turn|grad)$/i.test(v)) {
              return rad * 180 / Math.PI;
            }
            const num = svgNum(v);
            return num && !num.pct ? num.n : NaN;
          });
          if (!isTranslate && args.some((v) => !Number.isFinite(v))) {
            return null;
          }
          let mat = null;
          if (fn === 'matrix' && args.length === 6) mat = args;
          else if (fn === 'matrix3d' && args.length === 16) {
            mat = [args[0], args[1], args[4], args[5], args[12], args[13]];
          } else if (isTranslate) {
            mat = [1, 0, 0, 1,
              fn === 'translatey' ? 0
                : Number.isFinite(args[0]) ? args[0] : 0,
              fn === 'translatex' || fn === 'translatez' ? 0
                : Number.isFinite(fn === 'translatey' ? args[0] : args[1])
                  ? (fn === 'translatey' ? args[0] : args[1]) : 0];
          } else if (fn === 'scalex') mat = [args[0], 0, 0, 1, 0, 0];
          else if (fn === 'scaley') mat = [1, 0, 0, args[0], 0, 0];
          else if (fn === 'scalez') mat = [1, 0, 0, 1, 0, 0];
          else if (fn === 'scale' || fn === 'scale3d') {
            mat = [args[0], 0, 0, args.length > 1 ? args[1] : args[0], 0, 0];
          } else if (fn === 'rotate' || fn === 'rotatez') {
            const rad = args[0] * Math.PI / 180;
            const cos = Math.cos(rad); const sin = Math.sin(rad);
            mat = [cos, sin, -sin, cos, 0, 0];
            if (args.length >= 3) {
              mat = matMul([1, 0, 0, 1, args[1], args[2]],
                matMul(mat, [1, 0, 0, 1, -args[1], -args[2]]));
            }
          } else if (fn === 'rotatex') {
            mat = [1, 0, 0, Math.cos(args[0] * Math.PI / 180), 0, 0];
          } else if (fn === 'rotatey') {
            mat = [Math.cos(args[0] * Math.PI / 180), 0, 0, 1, 0, 0];
          } else if (fn === 'skewx') {
            mat = [1, 0, Math.tan(args[0] * Math.PI / 180), 1, 0, 0];
          } else if (fn === 'skewy') {
            mat = [1, Math.tan(args[0] * Math.PI / 180), 0, 1, 0, 0];
          }
          if (!mat) return null;
          acc = matMul(acc, mat);
          rest = rest.slice(m[0].length);
        }
        return acc;
      };
      /* Stylesheet declarations matching this element in its
       * chain, cached on the stack entry; a later rule wins,
       * an !important rule beats a normal one. */
      const cssDeclsFor = (chain) => {
        const entry = chain[chain.length - 1];
        if (entry.cssDecls) return entry.cssDecls;
        const out = new Map();
        const elements = chain.map((e) => e.element);
        for (const rule of gateContext.svgCssRules) {
          if (!selectorMatchesChain(rule.selector, elements)) continue;
          for (const { prop, value } of rule.decls) {
            const important = /!\s*important\s*$/i.test(value);
            const prior = out.get(prop);
            if (!prior || important || !prior.important) {
              out.set(prop, { value, important });
            }
          }
        }
        entry.cssDecls = out;
        return out;
      };
      const inlineDeclsFor = (entry) => {
        if (entry.inlineDecls) return entry.inlineDecls;
        const out = new Map();
        for (const { prop, value } of parseDecls(
            svgAttr(entry.attrs, 'style') || '')) {
          out.set(prop, {
            value, important: /!\s*important\s*$/i.test(value) });
        }
        entry.inlineDecls = out;
        return out;
      };
      /* The winning declaration for a property: inline style
       * beats the stylesheet, a stylesheet !important beats a
       * normal inline style, an inline !important beats both.
       * Presentation attributes lose to every author rule. */
      const declFor = (chain, prop) => {
        const entry = chain[chain.length - 1];
        const inline = inlineDeclsFor(entry).get(prop);
        const css = cssDeclsFor(chain).get(prop);
        if (css && css.important && !(inline && inline.important)) {
          return css.value;
        }
        if (inline) return inline.value;
        return css ? css.value : undefined;
      };
      /* A geometry dimension from CSS/inline style, else the
       * presentation attribute, with max-* caps and min-*
       * floors applied the way the cascade presents them. */
      const svgDim = (chain, name) => {
        const entry = chain[chain.length - 1];
        const declared = declFor(chain, name);
        let dim = declared !== undefined
          ? svgNum(declared) : svgNum(svgAttr(entry.attrs, name));
        if (name === 'width' || name === 'height') {
          const maxDeclared = declFor(chain, `max-${name}`);
          if (maxDeclared !== undefined &&
              !/^(none|auto|initial|inherit|unset)$/i.test(maxDeclared.trim())) {
            const cap = svgNum(maxDeclared);
            if (cap && !cap.pct) {
              dim = dim && !dim.pct
                ? { n: Math.min(dim.n, cap.n), pct: false }
                : { n: cap.n, pct: false };
            } else if (dim && !dim.pct) {
              dim = { n: 0, pct: true };
            }
          }
          const minDeclared = declFor(chain, `min-${name}`);
          if (minDeclared !== undefined) {
            const floor = svgNum(minDeclared);
            if (floor && !floor.pct) {
              if (dim && !dim.pct) {
                dim = { n: Math.max(dim.n, floor.n), pct: false };
              } else if (floor.n >= TARGET_PX) {
                dim = { n: floor.n, pct: false };
              }
            }
          }
        }
        return dim;
      };
      const strokeDim = (chain) => {
        const entry = chain[chain.length - 1];
        const declared = declFor(chain, 'stroke-width');
        return declared !== undefined
          ? svgNum(declared) : svgNum(svgAttr(entry.attrs, 'stroke-width'));
      };
      /* One element's own transform: stylesheet/inline
       * transform, scale, zoom and rotate properties compose;
       * the transform attribute applies only inside an SVG
       * (graphics elements and nested <svg>), never to the
       * outermost <svg> or an HTML ancestor. */
      const elementMatrix = (chain, index) => {
        const entry = chain[index];
        const slice = chain.slice(0, index + 1);
        let mat = [1, 0, 0, 1, 0, 0];
        const zoom = declFor(slice, 'zoom');
        if (zoom !== undefined && !/^(normal|initial|inherit|unset)$/i.test(zoom.trim())) {
          const factor = /%$/.test(zoom.trim())
            ? Number(zoom.trim().slice(0, -1)) / 100 : Number(zoom.trim());
          if (!Number.isFinite(factor)) return null;
          mat = matMul(mat, [factor, 0, 0, factor, 0, 0]);
        }
        const scale = declFor(slice, 'scale');
        if (scale !== undefined && !/^(none|initial|inherit|unset)$/i.test(scale.trim())) {
          const factors = scale.trim().split(/\s+/).map((v) =>
            /%$/.test(v) ? Number(v.slice(0, -1)) / 100 : Number(v));
          if (!factors.length || factors.some((v) => !Number.isFinite(v))) {
            return null;
          }
          mat = matMul(mat, [factors[0], 0, 0,
            factors.length > 1 ? factors[1] : factors[0], 0, 0]);
        }
        const rotate = declFor(slice, 'rotate');
        if (rotate !== undefined && !/^(none|initial|inherit|unset)$/i.test(rotate.trim())) {
          const tokens = rotate.trim().split(/\s+/);
          let factorMat = null;
          if (/^(x|y|z)$/i.test(tokens[0])) {
            const rad = angleRad(tokens[1] || '');
            if (rad === null) return null;
            factorMat = tokens[0].toLowerCase() === 'x'
              ? [1, 0, 0, Math.cos(rad), 0, 0]
              : tokens[0].toLowerCase() === 'y'
                ? [Math.cos(rad), 0, 0, 1, 0, 0]
                : [Math.cos(rad), Math.sin(rad), -Math.sin(rad), Math.cos(rad), 0, 0];
          } else {
            const rad = angleRad(tokens[0]);
            if (rad === null) return null;
            factorMat = [Math.cos(rad), Math.sin(rad),
              -Math.sin(rad), Math.cos(rad), 0, 0];
          }
          mat = matMul(mat, factorMat);
        }
        const transform = declFor(slice, 'transform');
        if (transform !== undefined) {
          const own = parseTransform(transform);
          if (!own) return null;
          mat = matMul(mat, own);
        } else if (entry.insideSvg) {
          const own = parseTransform(svgAttr(entry.attrs, 'transform'));
          if (!own) return null;
          mat = matMul(mat, own);
        }
        return mat;
      };
      /* The viewBox mapping for an <svg>: viewport width/height
       * (CSS, inline style or attribute; one dimension plus the
       * viewBox aspect proves the other) over the viewBox size,
       * uniform under meet (default) / slice, per-axis under
       * preserveAspectRatio="none". No viewBox: user units are
       * px. A viewBox with no provable viewport: null. */
      const viewBoxMatrix = (chain) => {
        const entry = chain[chain.length - 1];
        const vb = svgAttr(entry.attrs, 'viewBox');
        if (vb === null) return [1, 0, 0, 1, 0, 0];
        const nums = vb.trim().split(/[\s,]+/).filter(Boolean).map(Number);
        if (nums.length !== 4 || nums.some((v) => !Number.isFinite(v)) ||
            nums[2] <= 0 || nums[3] <= 0) return null;
        const w = svgDim(chain, 'width');
        const h = svgDim(chain, 'height');
        if ((w && w.pct) || (h && h.pct)) return null;
        if (!w && !h) return null;
        const par = (svgAttr(entry.attrs, 'preserveAspectRatio') || '')
          .trim().toLowerCase();
        let sx; let sy;
        if (par.startsWith('none')) {
          sx = w ? w.n / nums[2] : h.n / nums[3];
          sy = h ? h.n / nums[3] : w.n / nums[2];
        } else if (w && h) {
          const s = par.includes('slice')
            ? Math.max(w.n / nums[2], h.n / nums[3])
            : Math.min(w.n / nums[2], h.n / nums[3]);
          sx = s; sy = s;
        } else {
          const s = w ? w.n / nums[2] : h.n / nums[3];
          sx = s; sy = s;
        }
        return [sx, 0, 0, sy, -nums[0] * sx, -nums[1] * sy];
      };
      /* Presented-space matrix for a whole chain, plus the
       * viewport matrix of the last <svg> (its own transform
       * and ancestors, before its viewBox mapping). */
      const chainMatrices = (chain) => {
        let mat = [1, 0, 0, 1, 0, 0];
        let viewport = null;
        for (let i = 0; i < chain.length; i++) {
          const entry = chain[i];
          if (!mat) break;
          if (entry.tag === 'svg' &&
              chain.slice(0, i).some((e) => e.tag === 'svg')) {
            const x = svgNum(svgAttr(entry.attrs, 'x'));
            const y = svgNum(svgAttr(entry.attrs, 'y'));
            mat = matMul(mat, [1, 0, 0, 1,
              x && !x.pct ? x.n : 0, y && !y.pct ? y.n : 0]);
          }
          const own = elementMatrix(chain, i);
          mat = own ? matMul(mat, own) : null;
          if (entry.tag === 'svg') {
            viewport = mat;
            const vb = viewBoxMatrix(chain.slice(0, i + 1));
            mat = mat && vb ? matMul(mat, vb) : null;
          }
        }
        return { full: mat, viewport };
      };
      const checkPresented = (prop, px) => {
        checkDecl({ file, selector: null, body: '', prop,
          classified: px === null
            ? { type: 'unresolved', raw: 'svg-transform', important: false }
            : { type: 'px', px, important: false } });
      };
      const checkSvgPoints = (chain, points, mat) => {
        if (!points.length) return;
        const stroke = strokeDim(chain);
        for (const [prop, idx] of [['width', 0], ['height', 1]]) {
          if (!mat || points.some((pt) => pt.pct) || (stroke && stroke.pct)) {
            checkPresented(prop, null);
            continue;
          }
          const vals = points.map((pt) => idx === 0
            ? mat[0] * pt[0] + mat[2] * pt[1]
            : mat[1] * pt[0] + mat[3] * pt[1]);
          const extra = stroke
            ? stroke.n * (idx === 0
              ? Math.hypot(mat[0], mat[2]) : Math.hypot(mat[1], mat[3]))
            : 0;
          checkPresented(prop, Math.max(...vals) - Math.min(...vals) + extra);
        }
      };
      const CONTROL_ROLES_SVG = new Set(['button', 'tab', 'switch', 'link',
        'checkbox', 'radio', 'menuitem', 'option', 'slider', 'spinbutton',
        'searchbox', 'textbox', 'combobox', 'listbox', 'treeitem']);
      const svgTappable = (tag, attrs) => {
        if (['button', 'input', 'select', 'textarea', 'summary', 'details',
          'label', 'legend', 'a'].includes(tag)) return true;
        if (tag === 'area' && svgAttr(attrs, 'href') !== null) return true;
        if ((tag === 'audio' || tag === 'video') &&
            /\bcontrols\b/i.test(attrs)) return true;
        const role = svgAttr(attrs, 'role');
        if (role !== null && role.trim().toLowerCase().split(/\s+/)
          .some((r) => CONTROL_ROLES_SVG.has(r))) return true;
        if (/\bon(?:click|dblclick|pointerdown|pointerup|mousedown|mouseup|touchstart|touchend|contextmenu)\s*=/i
          .test(attrs)) return true;
        const tabindex = svgAttr(attrs, 'tabindex');
        if (tabindex !== null) {
          const n = Number(tabindex.trim());
          if (!Number.isFinite(n) || n >= 0) return true;
        }
        const editable = svgAttr(attrs, 'contenteditable');
        if (editable !== null
          ? editable.trim().toLowerCase() !== 'false'
          : /\bcontenteditable\b/i.test(attrs)) return true;
        const draggable = svgAttr(attrs, 'draggable');
        if (draggable !== null && draggable.trim().toLowerCase() === 'true') return true;
        return false;
      };
      /* Tappable anywhere in the chain: a control/role/handler
       * ancestor or the shape itself, an inline cursor:pointer,
       * or a cursor:pointer stylesheet/JS selector matching the
       * shape, its <svg>/<g>, or an ancestor (.wrap, svg.icon,
       * .graph-canvas g). cursor is inherited, so a clickable
       * ancestor makes the shape inside it the hit area. */
      const chainTappable = (chain) => {
        for (let i = 0; i < chain.length; i++) {
          const entry = chain[i];
          if (entry.baseTappable || entry.element.inlineCursor) return true;
          const elements = chain.slice(0, i + 1).map((e) => e.element);
          for (const cursorSel of gateContext.cursorSelectors) {
            if (selectorMatchesChain(cursorSel, elements)) return true;
          }
        }
        return false;
      };
      const VOID_SVG = new Set(['area', 'base', 'br', 'col', 'embed', 'hr',
        'img', 'input', 'link', 'meta', 'param', 'source', 'track', 'wbr']);
      const stack = [];
      for (const m of text.matchAll(/<(\/?)([a-z][\w:-]*)\b([^>]*)>/gi)) {
        const tag = m[2].toLowerCase();
        const attrs = m[3];
        if (m[1] === '/') {
          const at = stack.map((e) => e.tag).lastIndexOf(tag);
          if (at !== -1) stack.length = at;
          continue;
        }
        const parent = stack.length ? stack[stack.length - 1] : null;
        const inSvg = parent ? parent.inSvg : false;
        const entry = { tag, attrs, element: markupElement(tag, attrs),
          inSvg, insideSvg: inSvg, baseTappable: svgTappable(tag, attrs) };
        const chain = [...stack, entry];
        if (tag === 'svg' && chainTappable(chain)) {
          const { viewport } = chainMatrices(chain);
          for (const prop of ['width', 'height']) {
            const dim = svgDim(chain, prop);
            if (!dim) continue;
            if (dim.pct) {
              checkPresented(prop,
                dim.n >= 100 && viewport &&
                  Math.hypot(viewport[0], viewport[2]) >= 1 &&
                  Math.hypot(viewport[1], viewport[3]) >= 1
                  ? TARGET_PX : null);
            } else if (!viewport) {
              checkPresented(prop, null);
            } else {
              const span = prop === 'width'
                ? Math.hypot(viewport[0], viewport[1]) * dim.n
                : Math.hypot(viewport[2], viewport[3]) * dim.n;
              checkPresented(prop, span);
            }
          }
        }
        if (inSvg && ['rect', 'image', 'use', 'foreignobject', 'circle',
            'ellipse', 'polygon', 'polyline', 'line', 'path'].includes(tag) &&
            chainTappable(chain)) {
          const mat = chainMatrices(chain).full;
          if (['rect', 'image', 'use', 'foreignobject'].includes(tag)) {
            const x = svgDim(chain, 'x');
            const y = svgDim(chain, 'y');
            const w = svgDim(chain, 'width');
            const h = svgDim(chain, 'height');
            const x0 = x && !x.pct ? x.n : 0;
            const y0 = y && !y.pct ? y.n : 0;
            if (w && h && !w.pct && !h.pct) {
              checkSvgPoints(chain, [
                Object.assign([x0, y0], { pct: false }),
                Object.assign([x0 + w.n, y0], { pct: false }),
                Object.assign([x0, y0 + h.n], { pct: false }),
                Object.assign([x0 + w.n, y0 + h.n], { pct: false })], mat);
            } else {
              if (w) checkPresented('width', w.pct ? null : (mat
                ? Math.hypot(mat[0], mat[1]) * w.n : null));
              if (h) checkPresented('height', h.pct ? null : (mat
                ? Math.hypot(mat[2], mat[3]) * h.n : null));
            }
          } else if (tag === 'circle' || tag === 'ellipse') {
            const rx = tag === 'circle'
              ? svgDim(chain, 'r') : svgDim(chain, 'rx');
            const ry = tag === 'circle'
              ? svgDim(chain, 'r') : svgDim(chain, 'ry');
            const stroke = strokeDim(chain);
            if (rx) {
              checkPresented('width', rx.pct || !mat || (stroke && stroke.pct)
                ? null
                : 2 * Math.hypot(mat[0] * rx.n, mat[2] * (ry && !ry.pct ? ry.n : rx.n)) +
                  (stroke ? stroke.n * Math.hypot(mat[0], mat[2]) : 0));
            }
            if (ry) {
              checkPresented('height', ry.pct || !mat || (stroke && stroke.pct)
                ? null
                : 2 * Math.hypot(mat[1] * (rx && !rx.pct ? rx.n : ry.n), mat[3] * ry.n) +
                  (stroke ? stroke.n * Math.hypot(mat[1], mat[3]) : 0));
            }
          } else if (tag === 'polygon' || tag === 'polyline') {
            const nums = (svgAttr(attrs, 'points') || '')
              .match(/[+-]?(?:[0-9]+\.?[0-9]*|\.[0-9]+)(?:e[+-]?[0-9]+)?%?/gi) || [];
            const points = [];
            for (let k = 0; k + 1 < nums.length; k += 2) {
              const px = svgNum(nums[k]); const py = svgNum(nums[k + 1]);
              if (px && py) {
                points.push(Object.assign([px.n, py.n], { pct: px.pct || py.pct }));
              }
            }
            checkSvgPoints(chain, points, mat);
          } else if (tag === 'line') {
            const coords = ['x1', 'y1', 'x2', 'y2']
              .map((n) => svgDim(chain, n) || { n: 0, pct: false });
            checkSvgPoints(chain, [
              Object.assign([coords[0].n, coords[1].n],
                { pct: coords[0].pct || coords[1].pct }),
              Object.assign([coords[2].n, coords[3].n],
                { pct: coords[2].pct || coords[3].pct })], mat);
          } else if (tag === 'path') {
            const declared = declFor(chain, 'd');
            let d = svgAttr(attrs, 'd') || '';
            if (declared !== undefined) {
              const pathFn = declared.match(/path\(\s*(?:"([^"]*)"|'([^']*)')\s*\)/i);
              d = pathFn ? (pathFn[1] ?? pathFn[2] ?? '')
                : /^(none|initial|inherit|unset)$/i.test(declared.trim())
                  ? '' : d;
            }
            checkSvgPoints(chain, svgPathPoints(d), mat);
          }
        }
        /* A foreignObject viewport clips its contents: a 48px
         * button inside a 20x20 foreignObject presents (and
         * taps) at 20px, exactly like an overflow:hidden cap.
         * The presented foreignObject box (CSS/inline geometry
         * and the chain matrix included) must itself clear
         * 48px when it wraps a tappable descendant, unless it
         * declares overflow:visible. A plain box inside a
         * small foreignObject still passes. */
        if (entry.baseTappable || chainTappable(chain)) {
          for (let i = 0; i < stack.length; i++) {
            if (stack[i].tag !== 'foreignobject') continue;
            const foChain = [...stack.slice(0, i), stack[i]];
            const overflow = declFor(foChain, 'overflow') ||
              declFor(foChain, 'overflow-x') || declFor(foChain, 'overflow-y') ||
              svgAttr(stack[i].attrs, 'overflow');
            if (overflow && /\bvisible\b/i.test(overflow)) continue;
            const mat = chainMatrices(foChain).full;
            for (const prop of ['width', 'height']) {
              const dim = svgDim(foChain, prop);
              if (!dim) { checkPresented(prop, null); continue; }
              if (dim.pct || !mat) { checkPresented(prop, null); continue; }
              const span = prop === 'width'
                ? Math.hypot(mat[0], mat[1]) * dim.n
                : Math.hypot(mat[2], mat[3]) * dim.n;
              checkPresented(prop, span);
            }
          }
        }
        if (!VOID_SVG.has(tag) && !/\/\s*$/.test(attrs)) {
          stack.push({ ...entry, inSvg: inSvg || tag === 'svg' });
        }
      }
    }
    /* Inline styles in every attribute form: double, single,
     * unquoted, spaced, entity-encoded. */
    for (const m of text.matchAll(/\bstyle\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/gi)) {
      scanDeclList(file, null, decodeEntities(m[1] || m[2] || m[3]));
    }
    /* height/width attributes on media controls: native
     * audio/video controls are tappable exactly like a button. */
    for (const m of text.matchAll(/<(audio|video)\b([^>]*)>/gi)) {
      if (!/\bcontrols\b/i.test(m[2])) continue;
      for (const a of m[2].matchAll(/\b(height|width)\s*=\s*["']?\s*([0-9]+(?:\.[0-9]+)?)(%|px)?/gi)) {
        const classified = a[3] === '%'
          ? (Number(a[2]) >= 100 ? { type: 'pass', important: false }
            : { type: 'unresolved', raw: `${a[2]}%`, important: false })
          : { type: 'px', px: Number(a[2]), important: false };
        checkDecl({ file, selector: null, body: '', prop: a[1].toLowerCase(), classified });
      }
    }
    /* An <area href> hit area is its coords box (rect/circle/
     * poly); a small box is a small target. An area with no href
     * is not a link and presents no target. */
    for (const m of text.matchAll(/<area\b([^>]*)>/gi)) {
      if (!/\bhref\s*=/i.test(m[1])) continue;
      const coords = m[1].match(/\bcoords\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i);
      if (!coords) continue;
      const shape = m[1].match(/\bshape\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i);
      checkAreaCoords(file, decodeEntities(coords[1] || coords[2] || coords[3]),
        shape ? decodeEntities(shape[1] || shape[2] || shape[3]) : null);
    }
    /* Navigation to a data: page/style/script payload is a
     * reference like any other: <a href="data:text/html,...">,
     * <form action="data:..."> and a meta refresh to one are
     * decoded and scanned. */
    for (const m of text.matchAll(/<(?:a|area|form)\b[^>]*?\b(?:href|action)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/gi)) {
      const target = decodeEntities(m[1] || m[2] || m[3]).trim();
      const mime = target.match(/^data:([^;,]*)/i);
      if (!mime) continue;
      const kind = /text\/html/i.test(mime[1]) ? 'page'
        : /text\/css/i.test(mime[1]) ? 'stylesheet'
        : /(?:java|ecma)script/i.test(mime[1]) ? 'script' : null;
      if (kind) checkReference(file, target, kind);
    }
    for (const m of text.matchAll(/<meta\b[^>]*\bhttp-equiv\s*=\s*["']?refresh["']?[^>]*>/gi)) {
      const content = m[0].match(/\bcontent\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i);
      if (!content) continue;
      const url = decodeEntities(content[1] || content[2] || content[3])
        .match(/url\s*=\s*([\s\S]+)$/i);
      if (url && /^data:text\/html/i.test(url[1].trim())) {
        checkReference(file, url[1].trim(), 'page');
      }
    }
    /* height/width attributes on control elements. */
    for (const m of text.matchAll(/<(button|input|select|textarea|summary|legend|a|iframe|frame|embed|object)\b[^>]*?\b(height|width)\s*=\s*["']?\s*([0-9]+(?:\.[0-9]+)?)(%|px)?/gi)) {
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
    for (const m of text.matchAll(/<script(?![^>]*\bsrc\s*=)(?![^>]*\btype\s*=\s*["']?(?:speculationrules|importmap)["']?)[^>]*>([\s\S]*?)<\/script>/gi)) {
      scanJsText(file, m[1]);
    }
    for (const m of text.matchAll(/\bon[a-z]+\s*=\s*(?:"([^"]*)"|'([^']*)')/gi)) {
      scanJsText(file, decodeEntities(m[1] || m[2]));
    }
  };

  /* Populate the cross-rule/cross-file context before scanning:
   * cursor:pointer selectors from every stylesheet, <style> block
   * and JS cursor assignment, classes/ids markup (shipped or
   * JS-built) puts on control elements, ancestor compounds that
   * wrap a control, overflow-hidden selectors, and keyframe names
   * an animation keeps applied. Animation persistence is global:
   * name, fill-mode and iteration-count split across rules (or
   * behind var()) still keep the keyframe applied, so any
   * persistent signal anywhere makes every named animation
   * persistent, and a var() animation makes every defined
   * keyframe persistent -- fail closed, never split-laundered. */
  const ANIMATION_KEYWORDS = new Set(['none', 'forwards', 'backwards', 'both', 'infinite',
    'normal', 'reverse', 'alternate', 'alternate-reverse', 'running', 'paused',
    'ease', 'linear', 'ease-in', 'ease-out', 'ease-in-out', 'step-start', 'step-end',
    'initial', 'inherit', 'unset', 'revert', 'auto']);
  const collectAnimationDecl = (prop, value) => {
    const v = decodeCssEscapes(String(value));
    if (/\b(var|env)\(/i.test(v)) gateContext.varAnimation = true;
    if ((prop === 'animation-fill-mode' && /\b(forwards|both)\b/i.test(v)) ||
        (prop === 'animation-iteration-count' && /\binfinite\b/i.test(v)) ||
        (prop === 'animation' && /\b(forwards|both|infinite)\b/i.test(v))) {
      gateContext.persistentSignal = true;
    }
    if (prop !== 'animation' && prop !== 'animation-name') return;
    for (const token of v.split(/[\s,]+/)) {
      const name = token.trim().replace(/^["']|["']$/g, '');
      if (name && !ANIMATION_KEYWORDS.has(name.toLowerCase()) &&
          !/^[0-9.]+m?s$/i.test(name) && !/^[0-9.]+$/.test(name) &&
          !/^(cubic-bezier|steps|var|env|linear)\(/i.test(name)) {
        gateContext.animationNames.add(name);
      }
    }
  };
  const allSelectorParts = new Set();
  const collectContext = (cssText) => {
    for (const rule of cssRules(cssText)) {
      if (!rule.selector) continue;
      if (rule.selector.startsWith('@keyframes')) {
        gateContext.keyframeNames.add(rule.selector.slice('@keyframes '.length));
        continue;
      }
      const decls = parseDecls(rule.body);
      const parts = splitTopLevel(rule.selector, ',').map(normSelector).filter(Boolean);
      parts.forEach((part) => allSelectorParts.add(part));
      const cursorPointer = decls.some(({ prop, value }) => prop === 'cursor' &&
        (/(^|[\s,])pointer\b/.test(decodeCssEscapes(value).toLowerCase()) ||
         /\b(var|env)\(/.test(value.toLowerCase())));
      if (cursorPointer) parts.forEach((part) => gateContext.cursorSelectors.add(part));
      if (decls.some(({ prop, value }) => /^overflow(-[xy])?$/.test(prop) &&
          /\b(hidden|clip)\b/i.test(decodeCssEscapes(value)))) {
        parts.forEach((part) => {
          gateContext.overflowHiddenSelectors.add(selectorPairKey(part));
          gateContext.overflowHiddenList.push(part);
        });
      }
      for (const { prop, value } of decls) collectAnimationDecl(prop, value);
      if (decls.some(({ prop, value }) =>
        (prop === 'perspective' && !/^(none|initial|inherit|unset)$/i.test(decodeCssEscapes(value).trim())) ||
        (prop === 'transform' && /\bperspective\s*\(/i.test(decodeCssEscapes(value))))) {
        parts.forEach((part) => gateContext.perspectiveSelectors.add(part));
      }
      const svgDecls = decls.filter(({ prop }) =>
        ['transform', 'scale', 'zoom', 'rotate', 'translate',
          'width', 'height', 'min-width', 'min-height', 'perspective', 'overflow', 'overflow-x', 'overflow-y',
          'max-width', 'max-height', 'r', 'rx', 'ry',
          'x', 'y', 'cx', 'cy', 'x1', 'y1', 'x2', 'y2', 'd', 'stroke-width'].includes(prop));
      if (svgDecls.length) {
        for (const part of parts) {
          gateContext.svgCssRules.push({ selector: part, decls: svgDecls });
        }
      }
    }
  };
  const markupTokens = (attrs) => {
    const tokens = [];
    const cls = attrs.match(/\bclass\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i);
    if (cls) {
      for (const name of decodeEntities(cls[1] || cls[2] || cls[3]).split(/\s+/).filter(Boolean)) {
        if (/^[\w-]+$/.test(name)) tokens.push(`.${name}`);
      }
    }
    const id = attrs.match(/\bid\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i);
    if (id && /^[\w-]+$/.test(decodeEntities(id[1] || id[2] || id[3]))) {
      tokens.push(`#${decodeEntities(id[1] || id[2] || id[3])}`);
    }
    return tokens;
  };
  const VOID_TAGS = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input',
    'link', 'meta', 'param', 'source', 'track', 'wbr']);
  const markupElement = (tag, attrs) => {
    const map = new Map();
    for (const a of String(attrs).matchAll(
        /([a-zA-Z][\w:-]*)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g)) {
      map.set(a[1].toLowerCase(),
        decodeEntities(a[2] ?? a[3] ?? a[4] ?? ''));
    }
    const classes = new Set((map.get('class') || '')
      .split(/\s+/).filter(Boolean));
    return { tag, classes, id: map.get('id') || null, attrs: map,
      inlineCursor: /cursor\s*:\s*pointer/i.test(map.get('style') || '') };
  };
  const collectMarkup = (text) => {
    const stack = [];
    for (const m of text.matchAll(/<(\/?)([a-z][\w:-]*)\b([^>]*)>/gi)) {
      const tag = m[2].toLowerCase(); const attrs = m[3];
      if (m[1] === '/') {
        const at = stack.map((e) => e.tag).lastIndexOf(tag);
        if (at !== -1) stack.length = at;
        continue;
      }
      const control = ['button', 'input', 'select', 'textarea', 'summary', 'a', 'label', 'legend'].includes(tag) ||
        (tag === 'area' && /\bhref\s*=/i.test(attrs)) ||
        ((tag === 'audio' || tag === 'video') && /\bcontrols\b/i.test(attrs)) ||
        /\b(role\s*=\s*["']?(?:button|tab|switch|link|checkbox|radio|menuitem|option|slider)|onclick\s*=|tabindex\s*=|contenteditable)/i.test(attrs);
      const tokens = markupTokens(attrs);
      const element = markupElement(tag, attrs);
      if (/\bperspective\s*:\s*(?!none\b)[^;]+/i.test(element.attrs.get('style') || '') ||
          /\btransform\s*:[^;]*\bperspective\s*\(/i.test(element.attrs.get('style') || '')) {
        gateContext.perspectiveGlobal = true;
      }
      if (element.attrs.has('class')) {
        gateContext.classFullValues.add(element.attrs.get('class'));
      }
      /* Every descendant remembers its ancestor chain, so a
       * cursor:pointer ancestor (stylesheet or inline) gates
       * the cap on the box inside it. */
      if (stack.length) {
        const chain = stack.map((e) => e.element);
        for (const key of [...tokens, tag]) {
          if (!gateContext.markupAncestors.has(key)) {
            gateContext.markupAncestors.set(key, []);
          }
          const chains = gateContext.markupAncestors.get(key);
          if (chains.length < 50) chains.push(chain);
        }
      }
      if (control) {
        tokens.forEach((t) => gateContext.htmlControlSelectors.add(t));
        for (const a of attrs.matchAll(/\b(data-[\w-]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/gi)) {
          gateContext.controlAttributes.add(
            `${a[1].toLowerCase()}=${decodeEntities(a[2] ?? a[3] ?? a[4] ?? '')}`);
        }
        if (element.attrs.has('class')) {
          gateContext.controlAttributes.add(
            `class=${element.attrs.get('class')}`);
        }
        if (element.id) {
          gateContext.controlAttributes.add(`id=${element.id}`);
        }
        for (const ancestor of stack) {
          gateContext.ancestorSelectors.add(ancestor.compound);
          ancestor.tokens.forEach((t) => gateContext.ancestorTokens.add(t));
        }
      }
      if (!VOID_TAGS.has(tag) && !/\/\s*$/.test(attrs)) {
        stack.push({ tag, tokens, element,
          compound: tag + tokens.join('') });
      }
    }
  };
  const decodeJsLiteral = (inner) => inner
    .replace(/\\x([0-9a-fA-F]{2})/g, (_, h) => String.fromCharCode(parseInt(h, 16)))
    .replace(/\\u\{([0-9a-fA-F]+)\}/g, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/\\u([0-9a-fA-F]{4})/g, (_, h) => String.fromCharCode(parseInt(h, 16)))
    .replace(/\\n/g, '\n').replace(/\\t/g, '\t').replace(/\\r/g, '\r')
    .replace(/\\(.)/g, '$1');
  const addSelectorTokens = (selectorText) => {
    const sel = normSelector(selectorText);
    if (sel) gateContext.cursorSelectors.add(sel);
    for (const m of selectorText.matchAll(/([.#])([\w-]+)/g)) {
      gateContext.cursorSelectors.add(`${m[1]}${m[2]}`);
    }
  };
  /* JS-built controls and JS cursor: a class JS puts on a created
   * button (innerHTML markup, className, classList, setAttribute)
   * is a control class exactly like shipped markup, and a
   * cursor:pointer JS assigns to an element/selector marks that
   * box tappable exactly like a stylesheet rule. */
  const collectJsContext = (text) => {
    text = normalizeJsIdentifierEscapes(text);
    for (const m of text.matchAll(/'((?:[^'\\]|\\.)*)'|"((?:[^"\\]|\\.)*)"|`((?:[^`\\]|\\.)*)`/g)) {
      const literal = decodeJsLiteral(m[1] ?? m[2] ?? m[3] ?? '');
      if (literal.includes('<') && (/<(button|input|select|textarea|summary|a|label|legend)\b/i.test(literal) || /<(?:audio|video)\b[^>]*\bcontrols\b/i.test(literal) || /\b(role\s*=|tabindex\s*=|onclick\s*=|contenteditable)/i.test(literal))) {
        collectMarkup(literal);
      }
      if (literal.includes('{') &&
          /(cursor|animation|overflow|transform|scale|zoom)/i.test(literal)) {
        collectContext(literal);
      }
      const anim = literal.match(/(?:^|;)\s*(animation(?:-name|-fill-mode|-iteration-count)?)\s*:\s*([^;]+)/i);
      if (anim) collectAnimationDecl(anim[1].toLowerCase(), anim[2]);
    }
    /* createElement('BUTTON') / createElement(`button`) /
     * createElement('but'+'ton') create the same control as
     * createElement('button'): HTML tag names are case-insensitive
     * and the quote spelling does not change the element. The
     * receiver spelling does not either: window.document,
     * document?.createElement and document['createElement'] all
     * build the same control. */
    const CONTROL_TAGS = new Set(['button', 'input', 'select', 'textarea', 'summary', 'a', 'label', 'legend']);
    const STR_PART = String.raw`(?:'(?:[^'\\]|\\.)*'|"(?:[^"\\]|\\.)*"|\x60(?:[^\x60\\]|\\.|\$\{[^}]*\})*\x60)`;
    const STR_EXPR = String.raw`${STR_PART}(?:\s*\+\s*${STR_PART})*(?:\s*\.\s*(?:toLowerCase|toUpperCase)\s*\(\s*\))?`;
    const TAG_EXPR = STR_EXPR;
    const evalStrExpr = (expr) => {
      let e = String(expr).trim();
      const cased = e.match(/^([\s\S]*)\.\s*(toLowerCase|toUpperCase)\s*\(\s*\)$/);
      if (cased) {
        const base = evalStrExpr(cased[1]);
        return base === null ? null
          : cased[2] === 'toLowerCase' ? base.toLowerCase() : base.toUpperCase();
      }
      let out = '';
      for (const rawPart of splitTopLevel(e, '+')) {
        const part = rawPart.trim();
        if (/^[0-9]+$/.test(part)) { out += part; continue; }
        const q = part.match(/^(['"`])([\s\S]*)\1$/);
        if (!q) return null;
        if (q[1] !== '`') { out += decodeJsLiteral(q[2]); continue; }
        let bad = false;
        out += q[2].replace(/\$\{([^}]*)\}/g, (_, inner) => {
          const v = evalStrExpr(inner.trim());
          if (v === null) { bad = true; return ''; }
          return v;
        });
        if (bad) return null;
      }
      return decodeJsLiteral(out);
    };
    const createdTag = (expr) => {
      const v = evalStrExpr(expr);
      return v === null ? '' : v.toLowerCase();
    };
    const classNamesOf = (expr) => {
      const v = evalStrExpr(expr);
      return v === null ? [] : v.split(/\s+/).filter((n) => /^[\w-]+$/.test(n));
    };
    /* A document alias receiver (const d = document;
     * d.createElement('button')), a window alias
     * (const w = window; w.document.createElement(...)) and a
     * createElement function alias (const ce =
     * document.createElement.bind(document); ce('button'))
     * build the same control as the direct spelling. */
    const { docReceiver: DOC_RECEIVER,
      createReceiver: CREATE_RECEIVER } = documentAliases(text);
    const CREATE_ACCESS = String.raw`(?:(?:\?\.|\.)\s*createElement(?:NS)?|(?:\?\.)?\s*\[\s*['"\x60]createElement(?:NS)?['"\x60]\s*\])`;
    const controlVars = new Set();
    const mediaVars = new Set();
    for (const m of text.matchAll(cachedRegExp(
      String.raw`(?<![\w$.])([A-Za-z_$][\w$]*)\s*=\s*(?:${DOC_RECEIVER}\s*${CREATE_ACCESS}|(?<![\w$.])(?:${CREATE_RECEIVER}))\s*(?:\?\.)?\s*\(\s*(?:[^,()]+,\s*)?(${TAG_EXPR})`, 'g'))) {
      if (CONTROL_TAGS.has(createdTag(m[2]))) controlVars.add(m[1]);
      if (['audio', 'video'].includes(createdTag(m[2]))) mediaVars.add(m[1]);
    }
    for (const m of text.matchAll(cachedRegExp(
      String.raw`(?<![\w$.])([A-Za-z_$][\w$]*)\s*=\s*(?<![\w$.])(?:${CREATE_RECEIVER})\s*(?:(?:\?\.|\.)\s*(?:call|apply|bind)|(?:\?\.)?\s*\[\s*['"\x60](?:call|apply|bind)['"\x60]\s*\])\s*(?:\?\.)?\s*\(\s*(?:[^,()]+,\s*)?\[?\s*(${TAG_EXPR})`, 'g'))) {
      if (CONTROL_TAGS.has(createdTag(m[2]))) controlVars.add(m[1]);
      if (['audio', 'video'].includes(createdTag(m[2]))) mediaVars.add(m[1]);
    }
    /* Any receiver's createElement('button') builds a control:
     * el.ownerDocument.createElement, o.d.createElement and
     * Reflect.get(window,'document').createElement included. */
    for (const m of text.matchAll(cachedRegExp(
      String.raw`(?<![\w$.])([A-Za-z_$][\w$]*)\s*=\s*[A-Za-z_$][\w$]*(?:\s*(?:\?\.)?\s*(?:\.\s*[A-Za-z_$][\w$]*|\[\s*[^\]]{1,48}\s*\])){0,5}\s*(?:\?\.)?\s*\(\s*(?:[^,()]+,\s*)?(${TAG_EXPR})`, 'g'))) {
      if (!/createElement(?:NS)?\s*(?:\?\.)?\s*\($/.test(
        m[0].slice(0, m[0].length - m[2].length).trimEnd() + '(') &&
          !/\[\s*['"`]createElement(?:NS)?['"`]\s*\]\s*(?:\?\.)?\s*\($/.test(
            m[0].slice(0, m[0].length - m[2].length).trimEnd() + '(')) continue;
      if (CONTROL_TAGS.has(createdTag(m[2]))) controlVars.add(m[1]);
      if (['audio', 'video'].includes(createdTag(m[2]))) mediaVars.add(m[1]);
    }
    /* A control found in the page is a control whatever door
     * found it: querySelector/querySelectorAll/
     * getElementsByTagName/closest with a selector/tag that can
     * match a control, bound to a variable, indexed, iterated
     * or chained straight into a class assignment. A div/span
     * selector still passes. */
    const selectorCanControl = (selectorText) =>
      splitTopLevel(selectorText, ',').some((part) =>
        controlAttributeMatches(subjectOf(normSelector(part)), gateContext.controlAttributes) ||
        canMatchControlSubject(subjectOf(normSelector(part))) ||
        TAPPABLE_RE.test(stripRelationalPseudos(normSelector(part))) ||
        [...gateContext.htmlControlSelectors]
          .some((t) => compoundContains(subjectOf(normSelector(part)), t)));
    const foundControl = (method, argExpr) => {
      const arg = createdTag(argExpr);
      return method === 'getElementsByTagName'
        ? CONTROL_TAGS.has(arg) || arg === '*'
        : selectorCanControl(arg);
    };
    const FIND_ACCESS = String.raw`(?:(?:\?\.|\.)\s*(querySelectorAll|querySelector|getElementsByTagName|closest)|(?:\?\.)?\s*\[\s*['"\x60](querySelectorAll|querySelector|getElementsByTagName|closest)['"\x60]\s*\])`;
    const RECEIVER_CHAIN = String.raw`(?:[A-Za-z_$][\w$]*(?:\s*(?:\?\.)?\s*(?:\.\s*[A-Za-z_$][\w$]*|\[\s*[^\]]{1,48}\s*\])){0,4}\s*)?`;
    for (const m of text.matchAll(cachedRegExp(
      String.raw`(?<![\w$.])([A-Za-z_$][\w$]*)\s*=\s*(?:\[\s*\.\.\.\s*)?${RECEIVER_CHAIN}${FIND_ACCESS}\s*(?:\?\.)?\s*\(\s*(${TAG_EXPR})\s*\)`, 'g'))) {
      if (foundControl(m[2] || m[3], m[4])) controlVars.add(m[1]);
    }
    for (const m of text.matchAll(cachedRegExp(
      String.raw`for\s*\(\s*(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s+of\s+[^)]*?${FIND_ACCESS}\s*(?:\?\.)?\s*\(\s*(${TAG_EXPR})\s*\)`, 'g'))) {
      if (foundControl(m[2] || m[3], m[4])) controlVars.add(m[1]);
    }
    for (const m of text.matchAll(cachedRegExp(
      String.raw`${FIND_ACCESS}\s*(?:\?\.)?\s*\(\s*(${TAG_EXPR})\s*\)\s*(?:\[\s*[0-9]+\s*\]\s*)?(?:\?\.|\.)\s*forEach\s*\(\s*(?:function\s*)?\(?\s*([A-Za-z_$][\w$]*)`, 'g'))) {
      if (foundControl(m[1] || m[2], m[3])) controlVars.add(m[4]);
    }
    /* An element found by the id/class shipped markup puts on a
     * control is that control: getElementById('go') where markup
     * has <button id="go">, getElementsByClassName('go')[0]
     * where markup has <button class="go">. */
    const markupFoundControl = (method, argExpr) => {
      const arg = evalStrExpr(argExpr);
      if (arg === null) return false;
      return method === 'getElementById'
        ? gateContext.htmlControlSelectors.has(`#${arg}`)
        : arg.split(/\s+/).some((n) =>
            gateContext.htmlControlSelectors.has(`.${n}`));
    };
    const ID_FIND_ACCESS = String.raw`(?:(?:\?\.|\.)\s*(getElementById|getElementsByClassName)|(?:\?\.)?\s*\[\s*['"\x60](getElementById|getElementsByClassName)['"\x60]\s*\])`;
    for (const m of text.matchAll(cachedRegExp(
      String.raw`(?<![\w$.])([A-Za-z_$][\w$]*)\s*=\s*${RECEIVER_CHAIN}${ID_FIND_ACCESS}\s*(?:\?\.)?\s*\(\s*(${TAG_EXPR})\s*\)`, 'g'))) {
      if (markupFoundControl(m[2] || m[3], m[4])) controlVars.add(m[1]);
    }
    for (const m of text.matchAll(cachedRegExp(
      String.raw`${ID_FIND_ACCESS}\s*(?:\?\.)?\s*\(\s*(${TAG_EXPR})\s*\)\s*(?:\[\s*[0-9]+\s*\]|\.\s*item\s*\(\s*[0-9]+\s*\))?\s*(?:\?\.|\.)\s*(?:className\s*\+?=\s*(${STR_EXPR})|classList\s*\.\s*(?:add|toggle|replace)\s*\(([^)]*)\)|setAttribute(?:NS)?\s*\(\s*(?:(?:null|undefined|${STR_EXPR})\s*,\s*)?(${STR_EXPR})\s*,\s*(${STR_EXPR})\))`, 'g'))) {
      if (!markupFoundControl(m[1] || m[2], m[3])) continue;
      let names = [];
      if (m[4] !== undefined) names = classNamesOf(m[4]).map((n) => `.${n}`);
      else if (m[5] !== undefined) {
        names = splitTopLevel(m[5], ',')
          .flatMap((a) => classNamesOf(a.trim())).map((n) => `.${n}`);
      } else if (m[6] !== undefined) {
        const attr = evalStrExpr(m[6]);
        if (attr === 'class') names = classNamesOf(m[7]).map((n) => `.${n}`);
        else if (attr === 'id') {
          const v = evalStrExpr(m[7]);
          if (v && /^[\w-]+$/.test(v)) names = [`#${v}`];
        }
      }
      names.forEach((n) => gateContext.htmlControlSelectors.add(n));
    }
    /* Direct chain: createElement('BUTTON').className='evil'
     * puts the class on a control with no variable in between. */
    for (const m of text.matchAll(cachedRegExp(
      String.raw`(?:${DOC_RECEIVER}\s*${CREATE_ACCESS}|(?<![\w$.])(?:${CREATE_RECEIVER})(?:\s*(?:(?:\?\.|\.)\s*(?:call|apply|bind)|(?:\?\.)?\s*\[\s*['"\x60](?:call|apply|bind)['"\x60]\s*\])\s*(?:\?\.)?\s*\(\s*(?:[^,()]+,\s*)?\[?\s*)?)\s*(?:\?\.)?\s*\(?\s*(?:[^,()]+,\s*)?(${TAG_EXPR})\s*\]?\s*\)\s*(?:\?\.|\.)\s*(?:className\s*\+?=\s*(${STR_EXPR})|classList\s*\.\s*(?:add|toggle|replace)\s*\(([^)]*)\)|setAttribute(?:NS)?\s*\(\s*(?:(?:null|undefined|${STR_EXPR})\s*,\s*)?(${STR_EXPR})\s*,\s*(${STR_EXPR})\))`, 'g'))) {
      if (!CONTROL_TAGS.has(createdTag(m[1]))) continue;
      let names = [];
      if (m[2] !== undefined) names = classNamesOf(m[2]);
      else if (m[3] !== undefined) {
        names = splitTopLevel(m[3], ',').flatMap((a) => classNamesOf(a.trim()));
      } else if (m[4] !== undefined && evalStrExpr(m[4]) === 'class') {
        names = classNamesOf(m[5]);
      }
      names.forEach((n) => gateContext.htmlControlSelectors.add(`.${n}`));
    }
    for (const m of text.matchAll(cachedRegExp(
      String.raw`${FIND_ACCESS}\s*(?:\?\.)?\s*\(\s*(${TAG_EXPR})\s*\)\s*(?:\[\s*[0-9]+\s*\]|\.\s*item\s*\(\s*[0-9]+\s*\))?\s*(?:\?\.|\.)\s*(?:className\s*\+?=\s*(${STR_EXPR})|classList\s*\.\s*(?:add|toggle|replace)\s*\(([^)]*)\)|id\s*=\s*(${STR_EXPR})|setAttribute(?:NS)?\s*\(\s*(?:(?:null|undefined|${STR_EXPR})\s*,\s*)?(${STR_EXPR})\s*,\s*(${STR_EXPR})\))`, 'g'))) {
      if (!foundControl(m[1] || m[2], m[3])) continue;
      let names = [];
      if (m[4] !== undefined) names = classNamesOf(m[4]).map((n) => `.${n}`);
      else if (m[5] !== undefined) {
        names = splitTopLevel(m[5], ',')
          .flatMap((a) => classNamesOf(a.trim())).map((n) => `.${n}`);
      } else if (m[6] !== undefined) {
        const v = evalStrExpr(m[6]);
        if (v && /^[\w-]+$/.test(v)) names = [`#${v}`];
      } else if (m[7] !== undefined) {
        const attr = evalStrExpr(m[7]);
        if (attr === 'class') names = classNamesOf(m[8]).map((n) => `.${n}`);
        else if (attr === 'id') {
          const v = evalStrExpr(m[8]);
          if (v && /^[\w-]+$/.test(v)) names = [`#${v}`];
        }
      }
      names.forEach((n) => gateContext.htmlControlSelectors.add(n));
    }
    /* A created <area> becomes a link when href is set; until
     * then it presents no target. document.links are the page's
     * <a href> elements however they are reached: indexed,
     * item(), iterated, forEach, or chained straight into a
     * class assignment. */
    const areaVars = new Set();
    for (const m of text.matchAll(/(?<![\w$.])([A-Za-z_$][\w$]*)\s*=\s*[^;\n]{0,100}?createElement(?:NS)?\s*(?:\?\.)?\s*\(\s*(?:[^,()]+,\s*)?['"`]area['"`]/gi)) {
      areaVars.add(m[1]);
    }
    const LINKS_RECEIVER = String.raw`(?:${DOC_RECEIVER}|document|window\s*\.\s*document)\s*(?:\?\.)?\.\s*links`;
    for (const m of text.matchAll(cachedRegExp(
      String.raw`(?<![\w$.])([A-Za-z_$][\w$]*)\s*=\s*(?:${LINKS_RECEIVER})\s*(?:\[\s*[0-9]+\s*\]|\.\s*item\s*\(\s*[0-9]+\s*\))`, 'g'))) {
      controlVars.add(m[1]);
    }
    for (const m of text.matchAll(cachedRegExp(
      String.raw`for\s*\(\s*(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s+of\s+(?:\[\s*\.\.\.\s*)?(?:${LINKS_RECEIVER})`, 'g'))) {
      controlVars.add(m[1]);
    }
    for (const m of text.matchAll(cachedRegExp(
      String.raw`(?:${LINKS_RECEIVER}|\[\s*\.\.\.\s*(?:${LINKS_RECEIVER})\s*\])\s*(?:\?\.)?\.\s*forEach\s*\(\s*(?:function\s*)?\(?\s*([A-Za-z_$][\w$]*)`, 'g'))) {
      controlVars.add(m[1]);
    }
    /* A created audio/video becomes tappable when controls are
     * switched on: const a = createElement('audio');
     * a.controls = true / a.setAttribute('controls','') then a
     * class on it is a control class. */
    /* Controls switched on in any spelling: a.controls = true,
     * setAttribute('CONTROLS','') in any case, setAttributeNS
     * with a namespace argument, toggleAttribute('controls'),
     * bracket method access, and Object.assign/Reflect.set/
     * defineProperty carrying controls. An area's href likewise. */
    const switchOn = (name, prop) => {
      const esc = name.replace(/[$]/g, '\\$');
      if (cachedRegExp(
        String.raw`(?<![\w$.])${esc}\s*(?:\?\.)?\.\s*${prop}\s*=(?!=)\s*(?:true|1|['"\x60])`).test(text)) return true;
      for (const m of text.matchAll(cachedRegExp(
        String.raw`(?<![\w$.])${esc}\s*(?:(?:\?\.)?\.\s*(setAttributeNS|setAttribute|toggleAttribute)|(?:\?\.)?\s*\[\s*['"\x60](setAttributeNS|setAttribute|toggleAttribute)['"\x60]\s*\])\s*(?:\?\.)?\s*\(`, 'g'))) {
        const method = m[1] || m[2];
        let d = 0; let quote = null; let argsText = null;
        const openAt = m.index + m[0].length - 1;
        for (let i = openAt; i < text.length; i++) {
          const ch = text[i];
          if (quote) { if (ch === '\\') i++; else if (ch === quote) quote = null; continue; }
          if (ch === '"' || ch === "'" || ch === '`') quote = ch;
          else if (ch === '(' || ch === '[' || ch === '{') d++;
          else if (ch === ')' || ch === ']' || ch === '}') {
            d--; if (d === 0) { argsText = text.slice(openAt + 1, i); break; }
          }
        }
        if (argsText === null) continue;
        const args = splitTopLevel(argsText, ',').map((a) => a.trim());
        const attrExpr = method === 'setAttributeNS' && args.length > 2 ? args[1] : args[0];
        const attr = attrExpr !== undefined ? evalStrExpr(attrExpr) : null;
        if (attr !== null && attr.trim().toLowerCase() === prop) return true;
      }
      if (cachedRegExp(
        String.raw`Object\s*\.\s*assign\s*\(\s*${esc}\s*,\s*\{[^{}]*\b${prop}\s*:`).test(text)) return true;
      if (cachedRegExp(
        String.raw`Reflect\s*\.\s*set\s*\(\s*${esc}\s*,\s*['"\x60]${prop}['"\x60]`).test(text)) return true;
      if (cachedRegExp(
        String.raw`(?:Object|Reflect)\s*\.\s*defineProperty\s*\(\s*${esc}\s*,\s*['"\x60]${prop}['"\x60]`).test(text)) return true;
      return false;
    };
    for (const name of mediaVars) {
      if (switchOn(name, 'controls')) controlVars.add(name);
    }
    for (const name of areaVars) {
      if (switchOn(name, 'href')) controlVars.add(name);
    }
    const varTokens = new Map();
    const noteTokens = (name, tokens) => {
      if (!varTokens.has(name)) varTokens.set(name, new Set());
      tokens.forEach((t) => varTokens.get(name).add(t));
      if (controlVars.has(name)) tokens.forEach((t) => gateContext.htmlControlSelectors.add(t));
    };
    for (const m of text.matchAll(cachedRegExp(
      String.raw`(?<![\w$.])([A-Za-z_$][\w$]*)\s*(?:\?\.|\.)\s*className\s*\+?=\s*(${STR_EXPR})`, 'g'))) {
      noteTokens(m[1], classNamesOf(m[2]).map((n) => `.${n}`));
    }
    for (const m of text.matchAll(/(?<![\w$.])([A-Za-z_$][\w$]*)\s*\.\s*classList\s*\.\s*(?:add|toggle|replace)\s*\(([^)]*)\)/g)) {
      const names = splitTopLevel(m[2], ',')
        .flatMap((a) => classNamesOf(a.trim())).map((n) => `.${n}`);
      noteTokens(m[1], names);
    }
    for (const m of text.matchAll(cachedRegExp(
      String.raw`(?<![\w$.])([A-Za-z_$][\w$]*)\s*(?:\?\.|\.)\s*setAttribute(?:NS)?\s*\(\s*(?:(?:null|undefined|${STR_EXPR})\s*,\s*)?(${STR_EXPR})\s*,\s*(${STR_EXPR})`, 'g'))) {
      const attr = evalStrExpr(m[2]);
      if (attr === 'id') {
        const v = evalStrExpr(m[3]);
        if (v && /^[\w-]+$/.test(v)) noteTokens(m[1], [`#${v}`]);
      } else if (attr === 'class') {
        noteTokens(m[1], classNamesOf(m[3]).map((n) => `.${n}`));
      }
    }
    for (const m of text.matchAll(/(?<![\w$.])([A-Za-z_$][\w$]*)\s*\.\s*id\s*=\s*['"`]([\w-]+)['"`]/g)) {
      noteTokens(m[1], [`#${m[2]}`]);
    }
    /* Class/id put on a control through Object.assign,
     * Reflect.set, defineProperty/defineProperties, or straight
     * onto document.links[i]: the class is a control class
     * exactly like a className assignment. */
    const callArgsText = (openAt) => {
      let d = 0; let quote = null;
      for (let i = openAt; i < text.length; i++) {
        const ch = text[i];
        if (quote) { if (ch === '\\') i++; else if (ch === quote) quote = null; continue; }
        if (ch === '"' || ch === "'" || ch === '`') quote = ch;
        else if (ch === '(' || ch === '[' || ch === '{') d++;
        else if (ch === ')' || ch === ']' || ch === '}') {
          d--; if (d === 0) return text.slice(openAt + 1, i);
        }
      }
      return null;
    };
    const receiverIsControl = (receiver) => {
      const r = String(receiver).trim();
      if (/^[A-Za-z_$][\w$]*$/.test(r)) return controlVars.has(r);
      const clone = r.match(/^([\s\S]*?)\s*(?:\?\.)?\.\s*cloneNode\s*(?:\?\.)?\s*\([\s\S]*\)$/);
      if (clone) return receiverIsControl(clone[1].trim());
      const imported = r.match(/^(?:[\s\S]*?)\s*(?:\?\.)?\.\s*(?:importNode|adoptNode)\s*(?:\?\.)?\s*\(\s*([\s\S]*)\)$/);
      if (imported) {
        return receiverIsControl(splitTopLevel(imported[1], ',')[0].trim());
      }
      if (cachedRegExp(String.raw`^(?:${LINKS_RECEIVER})\s*(?:\[\s*[0-9]+\s*\]|\.\s*item\s*\(\s*[0-9]+\s*\))$`).test(r)) return true;
      const created = r.match(/createElement(?:NS)?\s*(?:\?\.)?\s*\(\s*(?:[^,()]+,\s*)?(['"`][^'"`]*['"`](?:\s*\+\s*['"`][^'"`]*['"`])*)\)\s*$/);
      if (created && CONTROL_TAGS.has(createdTag(created[1]))) return true;
      const found = r.match(cachedRegExp(
        String.raw`${FIND_ACCESS}\s*(?:\?\.)?\s*\(\s*(${TAG_EXPR})\s*\)\s*(?:\[\s*[0-9]+\s*\]|\.\s*item\s*\(\s*[0-9]+\s*\))?$`));
      if (found && foundControl(found[1] || found[2], found[3])) return true;
      const idFound = r.match(cachedRegExp(
        String.raw`${ID_FIND_ACCESS}\s*(?:\?\.)?\s*\(\s*(${TAG_EXPR})\s*\)\s*(?:\[\s*[0-9]+\s*\]|\.\s*item\s*\(\s*[0-9]+\s*\))?$`));
      if (idFound && markupFoundControl(idFound[1] || idFound[2], idFound[3])) return true;
      return false;
    };
    const noteReceiverTokens = (receiver, tokens) => {
      const r = String(receiver).trim();
      if (/^[A-Za-z_$][\w$]*$/.test(r)) { noteTokens(r, tokens); return; }
      if (receiverIsControl(r)) {
        tokens.forEach((t) => gateContext.htmlControlSelectors.add(t));
      }
    };
    const classIdTokensOfObject = (objectText) => {
      const tokens = [];
      for (const m of objectText.matchAll(cachedRegExp(
        String.raw`(?:\bclassName|['"\x60]className['"\x60])\s*:\s*(?:\{\s*value\s*:\s*)?(${STR_EXPR})`, 'g'))) {
        tokens.push(...classNamesOf(m[1]).map((n) => `.${n}`));
      }
      for (const m of objectText.matchAll(cachedRegExp(
        String.raw`(?:\bid|['"\x60]id['"\x60])\s*:\s*(?:\{\s*value\s*:\s*)?(${STR_EXPR})`, 'g'))) {
        const v = evalStrExpr(m[1]);
        if (v && /^[\w-]+$/.test(v)) tokens.push(`#${v}`);
      }
      return tokens;
    };
    for (const m of text.matchAll(/Object\s*\.\s*assign\s*\(/g)) {
      const argsText = callArgsText(m.index + m[0].length - 1);
      if (argsText === null || argsText.length > 800) continue;
      const args = splitTopLevel(argsText, ',').map((a) => a.trim());
      if (args.length < 2) continue;
      const tokens = args.slice(1).flatMap((a) => classIdTokensOfObject(a));
      if (tokens.length) noteReceiverTokens(args[0], tokens);
    }
    for (const m of text.matchAll(/Reflect\s*\.\s*set\s*\(/g)) {
      const argsText = callArgsText(m.index + m[0].length - 1);
      if (argsText === null || argsText.length > 800) continue;
      const args = splitTopLevel(argsText, ',').map((a) => a.trim());
      if (args.length < 3) continue;
      const prop = evalStrExpr(args[1]);
      if (prop === 'className') {
        noteReceiverTokens(args[0], classNamesOf(args[2]).map((n) => `.${n}`));
      } else if (prop === 'id') {
        const v = evalStrExpr(args[2]);
        if (v && /^[\w-]+$/.test(v)) noteReceiverTokens(args[0], [`#${v}`]);
      }
    }
    for (const m of text.matchAll(/(?:Object|Reflect)\s*\.\s*(defineProperty|defineProperties)\s*\(/g)) {
      const argsText = callArgsText(m.index + m[0].length - 1);
      if (argsText === null || argsText.length > 800) continue;
      const args = splitTopLevel(argsText, ',').map((a) => a.trim());
      if (args.length < 2) continue;
      if (m[1] === 'defineProperties') {
        const tokens = classIdTokensOfObject(args[1]);
        if (tokens.length) noteReceiverTokens(args[0], tokens);
        continue;
      }
      if (args.length < 3) continue;
      const prop = evalStrExpr(args[1]);
      const valueHit = args[2].match(cachedRegExp(
        String.raw`\bvalue\s*:\s*(${STR_EXPR})`));
      if (!valueHit) continue;
      if (prop === 'className') {
        noteReceiverTokens(args[0], classNamesOf(valueHit[1]).map((n) => `.${n}`));
      } else if (prop === 'id') {
        const v = evalStrExpr(valueHit[1]);
        if (v && /^[\w-]+$/.test(v)) noteReceiverTokens(args[0], [`#${v}`]);
      }
    }
    for (const m of text.matchAll(cachedRegExp(
      String.raw`(?:${LINKS_RECEIVER})\s*(?:\[\s*[0-9]+\s*\]|\.\s*item\s*\(\s*[0-9]+\s*\))\s*(?:\?\.)?\.\s*(?:className\s*\+?=\s*(${STR_EXPR})|classList\s*\.\s*(?:add|toggle|replace)\s*\(([^)]*)\)|id\s*=\s*(${STR_EXPR})|setAttribute(?:NS)?\s*\(\s*(?:(?:null|undefined|${STR_EXPR})\s*,\s*)?(${STR_EXPR})\s*,\s*(${STR_EXPR})\))`, 'g'))) {
      let tokens = [];
      if (m[1] !== undefined) tokens = classNamesOf(m[1]).map((n) => `.${n}`);
      else if (m[2] !== undefined) {
        tokens = splitTopLevel(m[2], ',')
          .flatMap((a) => classNamesOf(a.trim())).map((n) => `.${n}`);
      } else if (m[3] !== undefined) {
        const v = evalStrExpr(m[3]);
        if (v && /^[\w-]+$/.test(v)) tokens = [`#${v}`];
      } else if (m[4] !== undefined) {
        const attr = evalStrExpr(m[4]);
        if (attr === 'class') tokens = classNamesOf(m[5]).map((n) => `.${n}`);
        else if (attr === 'id') {
          const v = evalStrExpr(m[5]);
          if (v && /^[\w-]+$/.test(v)) tokens = [`#${v}`];
        }
      }
      tokens.forEach((t) => gateContext.htmlControlSelectors.add(t));
    }
    /* Full class strings JS assigns, so the derived
     * class=<token> attribute entry keeps [class="evil"]
     * exact against a box JS classes "evil other". */
    for (const m of text.matchAll(
        /\.\s*(?:className|classList\s*\.\s*value)\s*\+?=\s*(['"`])((?:(?!\1)[^\\]|\\.)*)\1/g)) {
      gateContext.classFullValues.add(decodeJsLiteral(m[2]));
    }
    for (const m of text.matchAll(
        /setAttribute(?:NS)?\s*\(\s*(?:(?:null|undefined|['"`][^'"`]*['"`])\s*,\s*)?['"`]class['"`]\s*,\s*(['"`])((?:(?!\1)[^\\]|\\.)*)\1/g)) {
      gateContext.classFullValues.add(decodeJsLiteral(m[2]));
    }
    const selectorVars = new Map();
    for (const m of text.matchAll(/(?<![\w$.])([A-Za-z_$][\w$]*)\s*=\s*(?:document\s*\.\s*)?(?:querySelector(?:All)?|closest|matches)\s*\(\s*['"`]([^'"`]+)['"`]/g)) {
      selectorVars.set(m[1], m[2]);
    }
    for (const m of text.matchAll(/(?<![\w$.])([A-Za-z_$][\w$]*)\s*=\s*(?:document\s*\.\s*)?getElementById\s*\(\s*['"`]([\w-]+)['"`]/g)) {
      selectorVars.set(m[1], `#${m[2]}`);
    }
    for (const m of text.matchAll(/(?<![\w$.])([A-Za-z_$][\w$]*)\s*=\s*(?:document\s*\.\s*)?getElementsByClassName\s*\(\s*['"`]([\w-]+)['"`]/g)) {
      selectorVars.set(m[1], `.${m[2]}`);
    }
    const cursorReceivers = new Set();
    for (const m of text.matchAll(/(?<![\w$.])([A-Za-z_$][\w$]*)\s*(?:\?\.|\.)\s*style\s*(?:\.\s*cursor|\[\s*['"]cursor['"]\s*\])\s*=\s*['"`]pointer['"`]/g)) {
      cursorReceivers.add(m[1]);
    }
    for (const m of text.matchAll(/(?<![\w$.])([A-Za-z_$][\w$]*)\s*\.\s*style\s*\.\s*setProperty\s*\(\s*['"]cursor['"]\s*,\s*['"`]pointer['"`]/g)) {
      cursorReceivers.add(m[1]);
    }
    for (const m of text.matchAll(/(?<![\w$.])([A-Za-z_$][\w$]*)\s*\.\s*(?:style\s*\.\s*cssText|setAttribute\s*\(\s*['"]style['"]\s*,)\s*=?\s*['"`]([^'"`]*cursor\s*:\s*pointer[^'"`]*)['"`]/g)) {
      cursorReceivers.add(m[1]);
    }
    for (const m of text.matchAll(/Object\s*\.\s*assign\s*\(\s*([A-Za-z_$][\w$]*)\s*\.\s*style\s*,\s*\{[^{}]*cursor\s*:\s*['"`]pointer['"`]/g)) {
      cursorReceivers.add(m[1]);
    }
    for (const name of cursorReceivers) {
      if (selectorVars.has(name)) addSelectorTokens(selectorVars.get(name));
      if (varTokens.has(name)) varTokens.get(name).forEach((t) => gateContext.cursorSelectors.add(t));
    }
    for (const m of text.matchAll(/querySelector(?:All)?\s*\(\s*['"`]([^'"`]+)['"`]\s*\)\s*(?:\?\.|\.)\s*style\s*(?:\.\s*cursor|\[\s*['"]cursor['"]\s*\])\s*=\s*['"`]pointer['"`]/g)) {
      addSelectorTokens(m[1]);
    }
    for (const m of text.matchAll(/\$\s*\(\s*['"`]([^'"`]+)['"`]\s*\)\s*\.\s*css\s*\(\s*(?:['"]cursor['"]\s*,\s*['"`]pointer['"`]|\{[^{}]*cursor\s*:\s*['"`]pointer['"`])/g)) {
      addSelectorTokens(m[1]);
    }
    /* JS tappability and data attributes. An element JS makes
     * tappable -- role="button", an onclick/pointer/touch
     * handler, addEventListener('click'), tabIndex >= 0,
     * contentEditable, draggable -- is a control whatever tag it
     * started as, so a class/id JS puts on it gates a CSS cap
     * exactly like a created button's class. A data-* attribute
     * JS puts on a control (dataset.evilMode, setAttribute
     * ('data-evil', ...), toggleAttribute, Object.assign on
     * dataset) gates an attribute selector naming it, and
     * classList.value = 'evil' puts the class on exactly like
     * className does. Signals and class/attribute assignments
     * are collected independently and promoted together at the
     * end, so their order in the file does not matter. */
    const CONTROL_ROLES = new Set(['button', 'tab', 'switch', 'link', 'checkbox',
      'radio', 'menuitem', 'option', 'slider', 'spinbutton', 'searchbox',
      'textbox', 'combobox', 'listbox', 'treeitem']);
    const TAP_EVENTS = new Set(['click', 'dblclick', 'pointerdown', 'pointerup',
      'mousedown', 'mouseup', 'touchstart', 'touchend', 'contextmenu']);
    const tappableVars = new Set();
    const varAttributes = new Map();
    const noteAttribute = (name, entry) => {
      if (!varAttributes.has(name)) varAttributes.set(name, new Set());
      varAttributes.get(name).add(entry);
      if (controlVars.has(name)) gateContext.controlAttributes.add(entry);
    };
    /* The receiver expression immediately before an occurrence:
     * a bare variable, or a call/index chain ending in ) or ]
     * (createElement('button'), querySelector('.evil'),
     * document.links[0]). */
    const receiverBefore = (index) => {
      const before = text.slice(Math.max(0, index - 400), index).trimEnd();
      const bare = before.match(/(?<![\w$.])([A-Za-z_$][\w$]*)$/);
      if (bare) return bare[1];
      if (!/[)\]]$/.test(before)) return null;
      let depth = 0; let quote = null;
      for (let k = before.length - 1; k >= 0; k--) {
        const ch = before[k];
        if (quote) {
          if (ch === quote && before[k - 1] !== '\\') quote = null;
          continue;
        }
        if (ch === '"' || ch === "'" || ch === '`') { quote = ch; continue; }
        if (ch === ')' || ch === ']') depth++;
        else if (ch === '(' || ch === '[') {
          depth--;
          if (depth === 0) {
            let start = k;
            while (start > 0 && /[\w$.]/.test(before[start - 1])) start--;
            if (before[start - 1] === '?' && before[start - 2] === '.') start -= 2;
            else if (before[start - 1] === '.') start--;
            while (start > 0 && /[\w$.]/.test(before[start - 1])) start--;
            return before.slice(start).trim();
          }
        }
      }
      return null;
    };
    const promoteSelectorReceiver = (receiver) => {
      const r = String(receiver || '');
      const query = r.match(/querySelector(?:All)?\s*(?:\?\.)?\s*\(\s*(['"`][^'"`]*['"`](?:\s*\+\s*['"`][^'"`]*['"`])*)\)\s*(?:\[\s*[0-9]+\s*\])?$/);
      if (query) {
        const selector = evalStrExpr(query[1]);
        if (selector === null) return;
        for (const t of selector.matchAll(/([.#])([\w-]+)/g)) {
          gateContext.htmlControlSelectors.add(`${t[1]}${t[2]}`);
        }
        for (const t of selector.matchAll(/\[\s*(?:\*\s*\|\s*|\|\s*)?(data-[\w-]+)/gi)) {
          gateContext.controlAttributes.add(t[1].toLowerCase());
        }
        return;
      }
      const byId = r.match(/getElementById\s*(?:\?\.)?\s*\(\s*(['"`][\w-]+['"`])\)$/);
      if (byId) {
        const id = evalStrExpr(byId[1]);
        if (id) gateContext.htmlControlSelectors.add(`#${id}`);
        return;
      }
      const byClass = r.match(/getElementsByClassName\s*(?:\?\.)?\s*\(\s*(['"`][^'"`]*['"`])\)\s*(?:\[\s*[0-9]+\s*\]|\.\s*item\s*\(\s*[0-9]+\s*\))?$/);
      if (byClass) {
        const names = evalStrExpr(byClass[1]);
        if (names) names.split(/\s+/).filter((n) => /^[\w-]+$/.test(n))
          .forEach((n) => gateContext.htmlControlSelectors.add(`.${n}`));
      }
    };
    const noteTappableReceiver = (receiver) => {
      if (!receiver) return;
      if (/^[A-Za-z_$][\w$]*$/.test(receiver)) { tappableVars.add(receiver); return; }
      if (!receiverIsControl(receiver)) promoteSelectorReceiver(receiver);
    };
    const noteAttributeReceiver = (receiver, entry) => {
      if (!receiver) return;
      if (/^[A-Za-z_$][\w$]*$/.test(receiver)) { noteAttribute(receiver, entry); return; }
      if (receiverIsControl(receiver)) gateContext.controlAttributes.add(entry);
    };
    const dataEntry = (attr, valueExpr) => {
      const name = String(attr).trim().toLowerCase();
      if (!/^data-[\w-]+$/.test(name)) return null;
      if (valueExpr === undefined) return name;
      const value = evalStrExpr(String(valueExpr).trim());
      if (value !== null) return `${name}=${value}`;
      const numeric = String(valueExpr).trim().match(/^[+-]?[0-9]+(?:\.[0-9]+)?$/);
      return numeric ? `${name}=${numeric[0]}` : name;
    };
    const datasetEntry = (prop, valueExpr, append) => {
      const kebab = String(prop).replace(/([A-Z])/g, '-$1').toLowerCase();
      return dataEntry(`data-${kebab}`, append ? undefined : valueExpr);
    };
    /* dataset/classList aliases: const d = b.dataset; d.evil='1',
     * const {dataset: d} = b, const c = b.classList; c.add('evil')
     * / c.value='evil', Object.assign(d, {evil:'1'}) and the
     * bracket/Reflect.get/container/alias-chain/ternary spellings
     * all write the same attribute/class on the same owner as the
     * direct b.dataset.evil / b.classList.add spelling, so the
     * owner is resolved through the alias and noted exactly like
     * the direct write. The alias can also sit in a container
     * (const o = {d: b.dataset}; o.d.evil = '1', an array slot,
     * a Map value, a mutated container), arrive as an IIFE
     * parameter (((d) => { d.evil = '1' })(b.dataset)), or be
     * spelled with a bracket-concat member (b['data'+'set'].evil,
     * b['class'+'List'].add('evil'), c['val'+'ue'] = 'evil'):
     * the container/parameter/bracket forms write the same
     * attribute/class on the same owner. A classList method
     * alias (const add =
     * b.classList.add.bind(b.classList), const {add} = c) is the
     * same add. The alias or the element itself can also be
     * held in a WeakMap (m.set(b, b.dataset); m.get(b).evil,
     * constructor pairs and Object.assign on the read included),
     * delivered by Promise resolution (then/await/all), yielded
     * by a generator, or returned/passed by a named function:
     * every delivery writes the same owner. Signals are
     * promoted with tappability below, so a plain div alias
     * still passes and a div JS makes tappable still gates. */
    const datasetAliases = new Map();
    const classListAliases = new Map();
    const classListMethodAliases = new Map();
    /* Resolvers exported for the Object.assign/Reflect.set
     * receiver check below, which sits outside this block. */
    let memberOwnersOf = null;
    if (/dataset|classList|WeakMap|Promise|\byield\b|className|Proxy|Object\s*\.\s*(?:create|freeze|seal|defineProperty)|CustomEvent|MessageChannel|postMessage|Symbol\s*\.\s*(?:async)?[Ii]terator|\.\s*(?:forEach|find|findLast)\s*\(|['"`](?:data|class|set|List)['"`]\s*\+|\+\s*['"`](?:set|List)['"`]|WeakRef|withResolvers|groupBy|toReversed|toSorted|toSpliced|symmetricDifference|cloneNode|importNode|adoptNode|\bclass\s+[A-Za-z_$]|arguments\s*\[/.test(text)) {
      const delivery = deliveryTools(text);
      const elementAliases = new Map();
      const boundContainers = new Map();
      const addTo = (map, name, value) => {
        if (!map.has(name)) map.set(name, new Set());
        const before = map.get(name).size;
        map.get(name).add(value);
        return map.get(name).size !== before;
      };
      const escName = (name) => name.replace(/\$/g, '\\$');
      const stripParens = (expr) => {
        let e = String(expr).trim();
        while (e.startsWith('(') && e.endsWith(')')) {
          let depth = 0; let wraps = true; let quote = null;
          for (let i = 0; i < e.length; i++) {
            const ch = e[i];
            if (quote) { if (ch === quote && e[i - 1] !== '\\') quote = null; continue; }
            if (ch === '"' || ch === "'" || ch === '`') { quote = ch; continue; }
            if (ch === '(' || ch === '[' || ch === '{') depth++;
            else if (ch === ')' || ch === ']' || ch === '}') depth--;
            if (depth === 0 && i < e.length - 1) { wraps = false; break; }
          }
          if (!wraps) break;
          e = e.slice(1, -1).trim();
        }
        return e;
      };
      const branchesOf = (expr) => {
        const parts = []; let depth = 0; let quote = null; let cur = '';
        const e = String(expr);
        for (let i = 0; i < e.length; i++) {
          const ch = e[i];
          if (quote) { cur += ch; if (ch === quote && e[i - 1] !== '\\') quote = null; continue; }
          if (ch === '"' || ch === "'" || ch === '`') { quote = ch; cur += ch; continue; }
          if (ch === '(' || ch === '[' || ch === '{') depth++;
          else if (ch === ')' || ch === ']' || ch === '}') depth--;
          if (depth === 0 && (e.startsWith('&&', i) || e.startsWith('||', i) ||
              e.startsWith('??', i))) {
            parts.push(cur); cur = ''; i++; continue;
          }
          if (depth === 0 && (ch === '?' && e[i + 1] !== '.' || ch === ':')) {
            parts.push(cur); cur = ''; continue;
          }
          cur += ch;
        }
        parts.push(cur);
        return parts.map((part) => part.trim()).filter(Boolean);
      };
      const containerEntries = (inner, isArray) => {
        const entries = new Map();
        splitTopLevel(inner, ',').forEach((raw, index) => {
          const entry = raw.trim();
          if (!entry) return;
          if (isArray) { entries.set(String(index), entry); return; }
          const getter = entry.match(
            /^get\s+(?:([A-Za-z_$][\w$]*)|['"`]([^'"`]+)['"`])\s*\(\s*\)\s*\{\s*return\s+([\s\S]*?);?\s*\}$/);
          if (getter) { entries.set(getter[1] || getter[2], getter[3].trim()); return; }
          const kv = entry.match(
            /^(?:([A-Za-z_$][\w$]*)|['"`]([^'"`]+)['"`]|\[\s*['"`]([^'"`]+)['"`]\s*\])\s*:\s*([\s\S]*)$/);
          if (kv) entries.set(kv[1] || kv[2] || kv[3], kv[4].trim());
          else if (/^[A-Za-z_$][\w$]*$/.test(entry)) entries.set(entry, entry);
        });
        return entries;
      };
      const balancedInner = (openAt, cap) => {
        let depth = 0; let quote = null;
        for (let i = openAt; i < Math.min(text.length, openAt + cap); i++) {
          const ch = text[i];
          if (quote) { if (ch === quote && text[i - 1] !== '\\') quote = null; continue; }
          if (ch === '"' || ch === "'" || ch === '`') { quote = ch; continue; }
          if (ch === '(' || ch === '[' || ch === '{') depth++;
          else if (ch === ')' || ch === ']' || ch === '}') {
            depth--;
            if (depth === 0) return { inner: text.slice(openAt + 1, i), end: i };
          }
        }
        return null;
      };
      for (const m of text.matchAll(
        /(?<![\w$.])([A-Za-z_$][\w$]*)\s*=(?![=>])\s*\(?\s*([{\[])/g)) {
        const near = text.slice(m.index, m.index + 900);
        if (!/dataset|classList|WeakMap|Promise|\byield\b|className|WeakRef|freeze|seal|groupBy|cloneNode|importNode|adoptNode|\bget\s/.test(near)) continue;
        const openAt = m.index + m[0].length - 1;
        const balanced = balancedInner(openAt, 1400);
        if (!balanced) continue;
        const entries = containerEntries(balanced.inner, m[2] === '[');
        if (!boundContainers.has(m[1])) boundContainers.set(m[1], new Map());
        for (const [key, value] of entries) boundContainers.get(m[1]).set(key, value);
      }
      /* A container filled after creation holds the same alias
       * or element: o.d = b.dataset, a[0] = b.classList,
       * a.push(b.dataset), m.set('d', b.dataset),
       * m.set(b, b.dataset) in a WeakMap keyed by the element
       * itself, new WeakMap([[b, b.classList]]), a Set holding
       * the element. A non-literal key reads back through the
       * '*' slot: m.get(b) is the value m.set(b, ...) stored. */
      const noteContainerSlot = (name, key, value) => {
        if (!boundContainers.has(name)) boundContainers.set(name, new Map());
        boundContainers.get(name).set(key, value.trim());
      };
      const slotValueRelevant = (value) => {
        const v = String(value).trim();
        return /dataset|classList|Promise|\byield\b|\.next\s*\(|\.get\s*\(|Proxy|Object\s*\.\s*(?:create|freeze|seal)|\.\s*(?:find|findLast)\s*\(|WeakRef|groupBy|toReversed|symmetricDifference|cloneNode|importNode|adoptNode/.test(v) ||
          (/^[A-Za-z_$][\w$]*$/.test(v) && controlVars.has(v));
      };
      for (const m of text.matchAll(
          /(?<![\w$.])([A-Za-z_$][\w$]*)\s*(?:\?\.)?\s*(?:\.\s*([A-Za-z_$][\w$]*)|\[\s*(?:([0-9]+)|['"`]([^'"`]+)['"`])\s*\])\s*=(?![=>])\s*([^\n;]{1,300})/g)) {
        const value = splitTopLevel(m[5], ',')[0].trim();
        if (slotValueRelevant(value)) {
          noteContainerSlot(m[1], m[2] || m[3] || m[4], value);
        }
      }
      for (const m of text.matchAll(
          /(?<![\w$.])([A-Za-z_$][\w$]*)\s*(?:(?:\?\.)?\.\s*(push|set|add)|(?:\?\.)?\s*\[\s*(['"`][^'"`]*['"`](?:\s*\+\s*['"`][^'"`]*['"`])*)\s*\])\s*(?:\?\.)?\s*\(/g)) {
        const method = m[2] || evalStrExpr(m[3]);
        if (!['push', 'set', 'add'].includes(method)) continue;
        const balanced = balancedInner(m.index + m[0].length - 1, 700);
        if (!balanced) continue;
        const args = splitTopLevel(balanced.inner, ',').map((a) => a.trim());
        if (method === 'set' && args.length >= 2) {
          if (!slotValueRelevant(args[1])) continue;
          const key = evalStrExpr(args[0]);
          noteContainerSlot(m[1], key !== null ? key : '*', args[1]);
        } else if (args.length && slotValueRelevant(args[0])) {
          noteContainerSlot(m[1], '*', args[0]);
        }
      }
      for (const m of text.matchAll(
          /(?<![\w$.])([A-Za-z_$][\w$]*)\s*=(?![=>])\s*new\s+(?:(?:window|globalThis|self)\s*\.\s*)?(Map|WeakMap|Set)\s*\(\s*\[([\s\S]{0,900}?)\]\s*\)/g)) {
        if (m[2] === 'Set') {
          for (const item of splitTopLevel(m[3], ',')) {
            if (slotValueRelevant(item)) noteContainerSlot(m[1], '*', item);
          }
          continue;
        }
        for (const pair of splitTopLevel(m[3], ',')) {
          const kv = pair.trim().match(/^\[\s*([\s\S]*?)\s*\]$/);
          if (!kv) continue;
          const parts = splitTopLevel(kv[1], ',').map((a) => a.trim());
          if (parts.length < 2 || !slotValueRelevant(parts[1])) continue;
          const key = evalStrExpr(parts[0]);
          noteContainerSlot(m[1], key !== null ? key : '*', parts[1]);
        }
      }
      /* Object.defineProperty(o, 'd', {value: b.dataset}) /
       * {get() { return b.classList; }} and defineProperties
       * fill the same container slot as o.d = ... . */
      for (const m of text.matchAll(
          /(?:Object|Reflect)\s*\.\s*(defineProperty|defineProperties)\s*\(/g)) {
        const balanced = balancedInner(m.index + m[0].length - 1, 1200);
        if (!balanced) continue;
        const args = splitTopLevel(balanced.inner, ',').map((a) => a.trim());
        if (args.length < 2 || !/^[A-Za-z_$][\w$]*$/.test(args[0])) continue;
        const descriptorValue = (descriptor) => {
          const d = stripParens(descriptor);
          if (!d.startsWith('{') || !d.endsWith('}')) return null;
          for (const raw of splitTopLevel(d.slice(1, -1), ',')) {
            const entry = raw.trim();
            const getter = entry.match(
              /^get\s*\(\s*\)\s*\{\s*return\s+([\s\S]*?);?\s*\}$/) ||
              entry.match(/^get\s*:\s*(?:function\s*)?\(\s*\)\s*(?:=>\s*)?\{?\s*(?:return\s+)?([\s\S]*?);?\s*\}?$/);
            if (getter) return getter[1].trim();
            const kv = entry.match(
              /^(?:value|['"`]value['"`])\s*:\s*([\s\S]*)$/);
            if (kv) return kv[1].trim();
          }
          return null;
        };
        if (m[1] === 'defineProperty' && args.length >= 3) {
          const key = evalStrExpr(args[1]);
          const value = descriptorValue(args[2]);
          if (key && value && slotValueRelevant(value)) {
            noteContainerSlot(args[0], key, value);
          }
        } else if (m[1] === 'defineProperties') {
          const map = stripParens(args[1]);
          if (!map.startsWith('{') || !map.endsWith('}')) continue;
          for (const raw of splitTopLevel(map.slice(1, -1), ',')) {
            const kv = raw.trim().match(
              /^(?:([A-Za-z_$][\w$]*)|['"`]([^'"`]+)['"`])\s*:\s*([\s\S]*)$/);
            if (!kv) continue;
            const value = descriptorValue(kv[3]);
            if (value && slotValueRelevant(value)) {
              noteContainerSlot(args[0], kv[1] || kv[2], value);
            }
          }
        }
      }
      const memberOwner = (expr, prop) => {
        const e = stripParens(expr);
        let m = e.match(/^([\s\S]*?)\s*(?:\?\.|\.)\s*(dataset|classList)$/);
        if (m) return m[2] === prop ? m[1].trim() : null;
        m = e.match(/^([\s\S]*?)\s*(?:\?\.)?\s*\[\s*(['"`][^'"`]*['"`](?:\s*\+\s*['"`][^'"`]*['"`])*)\s*\]$/);
        if (m) return evalStrExpr(m[2]) === prop ? m[1].trim() : null;
        m = e.match(/^Reflect\s*(?:(?:\?\.|\.)\s*get|(?:\?\.)?\s*\[\s*['"`]get['"`]\s*\])\s*(?:\?\.)?\s*\(([\s\S]*)\)$/);
        if (m) {
          const args = splitTopLevel(m[1], ',').map((a) => a.trim());
          if (args.length >= 2 && evalStrExpr(args[1]) === prop) return args[0];
        }
        return null;
      };
      /* The expression a container slot holds: a bound or
       * literal object/array slot (o.d, o['d'], a[0],
       * ({d: b.dataset}).d, [b.dataset][0]), a nested slot
       * (o.inner.d), an at()/Map get() read (a.at(0),
       * m.get('d')), a spread slot ({...o}.d), or a slot filled
       * by mutation/push/set (the '*' entry). */
      const lookupContainer = (containerExpr, key, depth = 0) => {
        if (depth > 4) return null;
        const c = stripParens(containerExpr);
        if (/^[A-Za-z_$][\w$]*$/.test(c) && boundContainers.has(c)) {
          const map = boundContainers.get(c);
          if (map.has(key)) return map.get(key);
          if (key === '-1' && map.size) return [...map.values()].pop();
          return map.get('*') || null;
        }
        if (c.startsWith('{') && c.endsWith('}')) {
          const entries = containerEntries(c.slice(1, -1), false);
          if (entries.has(key)) return entries.get(key);
          for (const raw of splitTopLevel(c.slice(1, -1), ',')) {
            const spread = raw.trim().match(/^\.\.\.([\s\S]*)$/);
            if (spread) {
              const held = lookupContainer(spread[1].trim(), key, depth + 1);
              if (held) return held;
            }
          }
          return null;
        }
        if (c.startsWith('[') && c.endsWith(']')) {
          const entries = containerEntries(c.slice(1, -1), true);
          const wanted = key === '-1' ? String(entries.size - 1) : key;
          if (entries.has(wanted)) {
            const hit = entries.get(wanted);
            if (hit.startsWith('...')) {
              return lookupContainer(hit.slice(3).trim(), key, depth + 1);
            }
            return hit;
          }
          for (const raw of splitTopLevel(c.slice(1, -1), ',')) {
            const spread = raw.trim().match(/^\.\.\.([\s\S]*)$/);
            if (spread) {
              const held = lookupContainer(spread[1].trim(), key, depth + 1);
              if (held) return held;
            }
          }
          return null;
        }
        const setLiteral = c.match(
          /^new\s+(?:(?:window|globalThis|self)\s*\.\s*)?Set\s*\(\s*\[([\s\S]*)\]\s*\)$/);
        if (setLiteral) {
          const items = splitTopLevel(setLiteral[1], ',')
            .map((a) => a.trim()).filter(Boolean);
          if (key === '*' || key === '-1') return items[0] || null;
          return items[Number(key)] || null;
        }
        const mapLiteral = c.match(
          /^new\s+(?:(?:window|globalThis|self)\s*\.\s*)?(?:Map|WeakMap)\s*\(\s*\[([\s\S]*)\]\s*\)$/);
        if (mapLiteral) {
          let star = null; let first = null;
          for (const pair of splitTopLevel(mapLiteral[1], ',')) {
            const kv = pair.trim().match(/^\[\s*([\s\S]*?)\s*\]$/);
            if (!kv) continue;
            const parts = splitTopLevel(kv[1], ',').map((a) => a.trim());
            if (parts.length < 2) continue;
            if (first === null) first = parts[1];
            if (evalStrExpr(parts[0]) === key) return parts[1];
            if (evalStrExpr(parts[0]) === null) star = parts[1];
          }
          /* A values()/iterator read takes the first held value
           * whatever its literal key was. */
          return star || (key === '*' ? first : null);
        }
        const classHits = delivery.classMemberExprs(c, key);
        if (classHits.length) return classHits[0];
        if (/groupBy|Object\s*\.\s*create/.test(c)) {
          const delivered = delivery.deliveredExprs(`${c}.${key}`);
          if (delivered.length) return delivered[0];
        }
        if (delivery.deliveredSignal(c)) {
          for (const delivered of delivery.deliveredExprs(c)) {
            const hit = lookupContainer(delivered, key, depth + 1);
            if (hit) return hit;
          }
        }
        const held = containerHeld(c, depth + 1);
        return held ? lookupContainer(held, key, depth + 1) : null;
      };
      const containerHeld = (expr, depth = 0) => {
        if (depth > 4) return null;
        const e = stripParens(expr);
        /* m.values().next().value / [...m.values()][0] read the
         * same slot m.get(key) reads. */
        let m = e.match(
          /^([\s\S]*?)\s*(?:\?\.)?\s*\[\s*Symbol\s*\.\s*(?:async)?[Ii]terator\s*\]\s*(?:\?\.)?\s*\(\s*\)\s*(?:\?\.)?\.\s*next\s*(?:\?\.)?\s*\(\s*\)\s*(?:(?:\?\.)?\.\s*value|(?:\?\.)?\s*\[\s*['"`]value['"`]\s*\])$/);
        if (m) return lookupContainer(m[1], '*', depth + 1);
        m = e.match(
          /^([\s\S]*?)\s*(?:\?\.)?\.\s*(values|keys|entries)\s*(?:\?\.)?\s*\(\s*\)\s*(?:\?\.)?\.\s*next\s*(?:\?\.)?\s*\(\s*\)\s*(?:(?:\?\.)?\.\s*value|(?:\?\.)?\s*\[\s*['"`]value['"`]\s*\])$/);
        if (m) {
          const held = lookupContainer(m[1], '*', depth + 1);
          if (held && m[2] === 'entries') return `[null,${held}]`;
          return held;
        }
        /* [b].find(() => true) / a bound container's find reads
         * a held slot exactly like at(0) does. */
        m = e.match(/^([\s\S]*?)\s*(?:\?\.)?\.\s*(?:find|findLast)\s*(?:\?\.)?\s*\([\s\S]*\)$/);
        if (m) return lookupContainer(m[1], '*', depth + 1);
        m = e.match(/^([\s\S]*?)\s*(?:\?\.)?\.\s*(?:at|get)\s*(?:\?\.)?\s*\(\s*(?:(-?[0-9]+)|(['"`][^'"`]*['"`](?:\s*\+\s*['"`][^'"`]*['"`])*))\s*\)$/);
        if (m) {
          const key = m[2] !== undefined ? m[2] : evalStrExpr(m[3]);
          return key !== null && key !== undefined
            ? lookupContainer(m[1], key, depth + 1) : null;
        }
        /* A WeakMap/Map read with a non-literal key (m.get(b),
         * keyed by the element itself) reads the '*' slot the
         * matching set stored. Bracket spellings read the
         * same slot: m['get'](b), m['g'+'et']('d'). */
        m = e.match(/^([\s\S]*?)\s*(?:\?\.)?\.\s*(?:at|get)\s*(?:\?\.)?\s*\([\s\S]*\)$/);
        if (m) return lookupContainer(m[1], '*', depth + 1);
        m = e.match(/^([\s\S]*?)\s*(?:\?\.)?\s*\[\s*(['"`][^'"`]*['"`](?:\s*\+\s*['"`][^'"`]*['"`])*)\s*\]\s*(?:\?\.)?\s*\(\s*([\s\S]*)\)$/);
        if (m && ['at', 'get'].includes(evalStrExpr(m[2]))) {
          const arg = splitTopLevel(m[3], ',')[0].trim();
          const key = evalStrExpr(arg);
          return lookupContainer(m[1],
            key !== null ? key : /^[0-9]+$/.test(arg) ? arg : '*', depth + 1);
        }
        m = e.match(/^([\s\S]*?)\s*(?:\?\.)?\s*\[\s*(?:([0-9]+)|(['"`][^'"`]*['"`](?:\s*\+\s*['"`][^'"`]*['"`])*))\s*\]$/);
        if (m) {
          const key = m[2] !== undefined ? m[2] : evalStrExpr(m[3]);
          return key !== null && key !== undefined
            ? lookupContainer(m[1], key, depth + 1) : null;
        }
        m = e.match(/^([\s\S]*?)\s*(?:\?\.)?\.\s*([A-Za-z_$][\w$]*)$/);
        if (m) return lookupContainer(m[1], m[2], depth + 1);
        return null;
      };
      const resolveMemberOwners = (expr, prop, depth = 0) => {
        const owners = new Set();
        if (depth > 4) return owners;
        for (const branch of branchesOf(expr)) {
          const owner = memberOwner(branch, prop);
          if (owner) { owners.add(owner); continue; }
          const bare = stripParens(branch);
          if (/^[A-Za-z_$][\w$]*$/.test(bare)) {
            const map = prop === 'dataset' ? datasetAliases : classListAliases;
            if (map.has(bare)) map.get(bare).forEach((o) => owners.add(o));
            continue;
          }
          const held = containerHeld(branch);
          if (held) {
            resolveMemberOwners(held, prop, depth + 1)
              .forEach((o) => owners.add(o));
            continue;
          }
          /* Promise/generator/function delivery of the alias:
           * await Promise.resolve(b.dataset), g().next().value
           * yielding it, a named function returning it. */
          const delivered = delivery.deliveredSignal(branch)
            ? delivery.deliveredExprs(branch) : [];
          if (delivered.length) {
            for (const d of delivered) {
              resolveMemberOwners(d, prop, depth + 1)
                .forEach((o) => owners.add(o));
            }
            continue;
          }
          const iife = branch.match(
            /=>\s*\{?\s*(?:return\s+)?([\s\S]*?);?\s*\}?\s*\)\s*\([\s\S]*\)$/) ||
            branch.match(/function[^{]*\{\s*return\s+([\s\S]*?);?\s*\}\s*\)\s*\([\s\S]*\)$/);
          if (iife) {
            resolveMemberOwners(iife[1], prop, depth + 1)
              .forEach((o) => owners.add(o));
          }
        }
        return owners;
      };
      /* The element expressions an expression may be: a bare
       * variable and its element aliases, a container slot
       * holding it (WeakMap/Map/Set/object/array), or a
       * Promise/generator/function delivery of it. */
      const elementOwnersOf = (expr, depth = 0) => {
        const owners = new Set();
        if (depth > 4) return owners;
        for (const branch of branchesOf(expr)) {
          const bare = stripParens(branch);
          if (/^[A-Za-z_$][\w$]*$/.test(bare)) {
            owners.add(bare);
            if (elementAliases.has(bare)) {
              elementAliases.get(bare).forEach((o) => owners.add(o));
            }
            continue;
          }
          if (memberOwner(branch, 'dataset') ||
              memberOwner(branch, 'classList')) continue;
          const held = containerHeld(branch);
          if (held) {
            elementOwnersOf(held, depth + 1).forEach((o) => owners.add(o));
            continue;
          }
          if (delivery.deliveredSignal(branch)) {
            for (const d of delivery.deliveredExprs(branch)) {
              elementOwnersOf(d, depth + 1).forEach((o) => owners.add(o));
            }
          }
        }
        return owners;
      };
      const isControlElementExpr = (expr) =>
        [...elementOwnersOf(expr)].some((owner) =>
          controlVars.has(owner) || receiverIsControl(owner)) ||
        receiverIsControl(stripParens(expr));
      const resolveMethodOwners = (expr, depth = 0) => {
        const owners = new Set();
        if (depth > 4) return owners;
        for (const branch of branchesOf(expr)) {
          const e = stripParens(branch);
          if (/^[A-Za-z_$][\w$]*$/.test(e)) {
            if (classListMethodAliases.has(e)) {
              classListMethodAliases.get(e).forEach((o) => owners.add(o));
            }
            continue;
          }
          const bound = e.match(
            /^([\s\S]*?)\s*(?:(?:\?\.|\.)\s*bind|(?:\?\.)?\s*\[\s*['"`]bind['"`]\s*\])\s*(?:\?\.)?\s*\([\s\S]*\)$/);
          if (bound) {
            resolveMethodOwners(bound[1], depth + 1).forEach((o) => owners.add(o));
            continue;
          }
          let m = e.match(/^([\s\S]*?)\s*(?:\?\.|\.)\s*(?:add|toggle|replace)$/);
          if (!m) {
            m = e.match(/^([\s\S]*?)\s*(?:\?\.)?\s*\[\s*(['"`][^'"`]*['"`](?:\s*\+\s*['"`][^'"`]*['"`])*)\s*\]$/);
            if (m && !['add', 'toggle', 'replace'].includes(evalStrExpr(m[2]))) m = null;
          }
          if (m) {
            resolveMemberOwners(m[1], 'classList', depth + 1)
              .forEach((o) => owners.add(o));
            continue;
          }
          const reflectGet = e.match(
            /^Reflect\s*(?:(?:\?\.|\.)\s*get|(?:\?\.)?\s*\[\s*['"`]get['"`]\s*\])\s*(?:\?\.)?\s*\(([\s\S]*)\)$/);
          if (reflectGet) {
            const args = splitTopLevel(reflectGet[1], ',').map((a) => a.trim());
            if (args.length >= 2 &&
                ['add', 'toggle', 'replace'].includes(evalStrExpr(args[1]))) {
              resolveMemberOwners(args[0], 'classList', depth + 1)
                .forEach((o) => owners.add(o));
            }
            continue;
          }
          const held = containerHeld(branch);
          if (held) {
            resolveMethodOwners(held, depth + 1).forEach((o) => owners.add(o));
            continue;
          }
          if (delivery.deliveredSignal(branch)) {
            for (const d of delivery.deliveredExprs(branch)) {
              resolveMethodOwners(d, depth + 1).forEach((o) => owners.add(o));
            }
          }
        }
        return owners;
      };
      const noteAliasOwners = (map, name, owners) => {
        let changed = false;
        owners.forEach((owner) => { if (addTo(map, name, owner)) changed = true; });
        return changed;
      };
      const handlePattern = (inner, source) => {
        let changed = false;
        for (const raw of splitTopLevel(inner, ',')) {
          const entry = raw.trim();
          if (!entry || entry.startsWith('...')) continue;
          const kv = entry.match(
            /^(?:([A-Za-z_$][\w$]*)|['"`]([^'"`]+)['"`]|\[\s*['"`]([^'"`]+)['"`]\s*\])\s*(?::\s*([\s\S]*?))?(?:\s*=[^=][\s\S]*)?$/);
          if (!kv) continue;
          const key = kv[1] || kv[2] || kv[3];
          const target = (kv[4] || key).trim();
          if (target.startsWith('{') && target.endsWith('}')) {
            if (handlePattern(target.slice(1, -1), `${stripParens(source)}.${key}`)) {
              changed = true;
            }
            continue;
          }
          if (target.startsWith('[') && target.endsWith(']')) {
            const heldSource = `${stripParens(source)}.${key}`;
            const delivered = delivery.deliveredSignal(heldSource)
              ? delivery.deliveredExprs(heldSource) : [];
            const lists = delivered.length ? delivered : [heldSource];
            for (const list of lists) {
              const listBare = stripParens(list);
              const items = listBare.startsWith('[') && listBare.endsWith(']')
                ? splitTopLevel(listBare.slice(1, -1), ',').map((n) => n.trim())
                : null;
              splitTopLevel(target.slice(1, -1), ',').forEach((name, i) => {
                const held = items && items[i] !== undefined
                  ? items[i] : `${listBare}[${i}]`;
                const bareName = name.trim()
                  .replace(/\s*=[^=][\s\S]*$/, '').trim();
                if (bareName.startsWith('{') && bareName.endsWith('}')) {
                  if (handlePattern(bareName.slice(1, -1), held)) changed = true;
                  return;
                }
                if (!/^[A-Za-z_$][\w$]*$/.test(bareName)) return;
                if (noteAliasOwners(datasetAliases, bareName,
                  resolveMemberOwners(held, 'dataset'))) changed = true;
                if (noteAliasOwners(classListAliases, bareName,
                  resolveMemberOwners(held, 'classList'))) changed = true;
                if (isControlElementExpr(held) && !controlVars.has(bareName)) {
                  controlVars.add(bareName); changed = true;
                }
              });
            }
            continue;
          }
          if (!/^[A-Za-z_$][\w$]*$/.test(target)) continue;
          if (key === 'dataset' || key === 'classList') {
            const map = key === 'dataset' ? datasetAliases : classListAliases;
            for (const branch of branchesOf(source)) {
              if (addTo(map, target, stripParens(branch))) changed = true;
            }
            continue;
          }
          if (['add', 'toggle', 'replace'].includes(key)) {
            if (noteAliasOwners(classListMethodAliases, target,
              resolveMemberOwners(source, 'classList'))) changed = true;
            continue;
          }
          /* const {d} = o where o = {d: b.dataset} (bound or
           * literal container), const {value: d} = g().next()
           * yielding it, const {d} = await Promise.resolve(o):
           * the held expression decides. */
          const heldList = [];
          const sourceBare = stripParens(source);
          if (/^[A-Za-z_$][\w$]*$/.test(sourceBare) &&
              boundContainers.has(sourceBare)) {
            const held = boundContainers.get(sourceBare).get(key);
            if (held) heldList.push(held);
          } else if (sourceBare.startsWith('{') && sourceBare.endsWith('}')) {
            const held = containerEntries(sourceBare.slice(1, -1), false).get(key);
            if (held) heldList.push(held);
          }
          for (const delivered of delivery.deliveredSignal(source)
              ? delivery.deliveredExprs(source) : []) {
            const dBare = stripParens(delivered);
            if (dBare.startsWith('{') && dBare.endsWith('}')) {
              const held = containerEntries(dBare.slice(1, -1), false).get(key);
              if (held) heldList.push(held);
            } else if (/^[A-Za-z_$][\w$]*$/.test(dBare) &&
                boundContainers.has(dBare)) {
              const held = boundContainers.get(dBare).get(key);
              if (held) heldList.push(held);
            }
          }
          if (key === 'value') {
            heldList.push(...delivery.deliveredExprs(`${sourceBare}.value`));
          }
          const containerHeldValue = containerHeld(`${sourceBare}.${key}`);
          if (containerHeldValue) heldList.push(containerHeldValue);
          for (const held of heldList) {
            if (noteAliasOwners(datasetAliases, target,
              resolveMemberOwners(held, 'dataset'))) changed = true;
            if (noteAliasOwners(classListAliases, target,
              resolveMemberOwners(held, 'classList'))) changed = true;
            if (noteAliasOwners(classListMethodAliases, target,
              resolveMethodOwners(held))) changed = true;
            if (isControlElementExpr(held) && !controlVars.has(target)) {
              controlVars.add(target); changed = true;
            }
          }
        }
        return changed;
      };
      /* An IIFE parameter is an alias bound at the call site:
       * ((d) => { d.evil = '1' })(b.dataset),
       * (function (c) { c.add('evil') })(b.classList),
       * (({dataset: d}) => { d.evil = '1' })(b), and an element
       * parameter ((el) => { el.dataset.evil = '1' })(b) is the
       * element itself. Bind each parameter exactly like the
       * assignment spelling, so the writes in the body note the
       * same owner. */
      const splitParamDefault = (rawParam) => {
        const p = String(rawParam).trim();
        let depth = 0; let quote = null;
        for (let i = 0; i < p.length; i++) {
          const ch = p[i];
          if (quote) { if (ch === quote && p[i - 1] !== '\\') quote = null; continue; }
          if (ch === '"' || ch === "'" || ch === '`') { quote = ch; continue; }
          if (ch === '(' || ch === '[' || ch === '{') depth++;
          else if (ch === ')' || ch === ']' || ch === '}') depth--;
          else if (depth === 0 && ch === '=' && p[i + 1] !== '=' &&
              p[i + 1] !== '>' && !/[<>=!+\-*/%&|^]/.test(p[i - 1] || '')) {
            return [p.slice(0, i).trim(), p.slice(i + 1).trim()];
          }
        }
        return [p, null];
      };
      const bindIifeParams = (paramsText, argsText, bodyText = '') => {
        const params = splitTopLevel(paramsText, ',')
          .map((param) => param.trim()).filter(Boolean);
        const args = argsText.trim()
          ? splitTopLevel(argsText, ',').map((arg) => arg.trim()) : [];
        /* arguments[i] in a function body is the i-th call
         * argument: writes through it note on that argument's
         * owner exactly like a parameter write. */
        if (bodyText && /arguments\s*\[/.test(bodyText)) {
          for (const am of bodyText.matchAll(
              /(?<![\w$.])arguments\s*\[\s*([0-9]+)\s*\]\s*(?:\?\.)?\s*(?:\.\s*([A-Za-z_$][\w$]*)|\[\s*['"`]([^'"`]+)['"`]\s*\])\s*(\+?=)(?!=)\s*([^\n;{}]{1,160})/g)) {
            const arg = args[Number(am[1])];
            if (!arg) continue;
            const prop = am[2] || am[3];
            const value = splitTopLevel(am[5], ',')[0].trim();
            const datasetOwners = resolveMemberOwners(arg, 'dataset');
            if (datasetOwners.size) {
              const entry = datasetEntry(prop, value, am[4] === '+=');
              if (entry) datasetOwners
                .forEach((owner) => noteAttributeReceiver(owner, entry));
              continue;
            }
            if (prop === 'className') {
              const tokens = classNamesOf(value).map((n) => `.${n}`);
              if (isControlElementExpr(arg)) {
                tokens.forEach((t) => gateContext.htmlControlSelectors.add(t));
              }
            }
          }
          for (const am of bodyText.matchAll(
              /(?<![\w$.])arguments\s*\[\s*([0-9]+)\s*\]\s*(?:\?\.)?\s*(?:\.\s*(add|toggle|replace)|\.\s*classList\s*(?:\?\.)?\.\s*(add|toggle|replace))\s*(?:\?\.)?\s*\(/g)) {
            const arg = args[Number(am[1])];
            if (!arg) continue;
            const argsAt = am.index + am[0].length - 1;
            let depth = 0; let quote = null; let closeAt = -1;
            for (let k = argsAt; k < bodyText.length; k++) {
              const ch = bodyText[k];
              if (quote) { if (ch === quote && bodyText[k - 1] !== '\\') quote = null; continue; }
              if (ch === '"' || ch === "'" || ch === '`') { quote = ch; continue; }
              if (ch === '(' || ch === '[' || ch === '{') depth++;
              else if (ch === ')' || ch === ']' || ch === '}') {
                depth--; if (depth === 0) { closeAt = k; break; }
              }
            }
            if (closeAt === -1) continue;
            const tokens = splitTopLevel(bodyText.slice(argsAt + 1, closeAt), ',')
              .flatMap((a) => classNamesOf(a.trim())).map((n) => `.${n}`);
            if (!tokens.length) continue;
            if (am[3]) {
              if (isControlElementExpr(arg)) {
                tokens.forEach((t) => gateContext.htmlControlSelectors.add(t));
              }
            } else {
              const owners = resolveMemberOwners(arg, 'classList');
              owners.forEach((owner) => noteReceiverTokens(owner, tokens));
            }
          }
          for (const am of bodyText.matchAll(
              /(?<![\w$.])arguments\s*\[\s*([0-9]+)\s*\]\s*(?:\?\.)?\.\s*dataset\s*(?:\?\.)?\s*(?:\.\s*([A-Za-z_$][\w$]*)|\[\s*['"`]([^'"`]+)['"`]\s*\])\s*(\+?=)(?!=)\s*([^\n;{}]{1,160})/g)) {
            const arg = args[Number(am[1])];
            if (!arg || !isControlElementExpr(arg)) continue;
            const entry = datasetEntry(am[2] || am[3],
              splitTopLevel(am[5], ',')[0], am[4] === '+=');
            if (entry) gateContext.controlAttributes.add(entry);
          }
        }
        params.forEach((rawParam, index) => {
          const isRest = rawParam.trim().startsWith('...');
          const [pattern, dflt] = splitParamDefault(
            rawParam.trim().replace(/^\.\.\./, ''));
          let arg = isRest ? `[${args.slice(index).join(',')}]` : args[index];
          if ((arg === undefined || arg === 'undefined') && dflt) arg = dflt;
          if (arg === undefined) return;
          const param = pattern;
          if (param.startsWith('{') && param.endsWith('}')) {
            handlePattern(param.slice(1, -1), arg);
            return;
          }
          if (param.startsWith('[') && param.endsWith(']')) {
            const names = splitTopLevel(param.slice(1, -1), ',')
              .map((n) => n.trim().replace(/\s*=[^=][\s\S]*$/, ''));
            const argBare = stripParens(arg);
            let heldList = null;
            const deliveredArgs = delivery.deliveredSignal(arg)
              ? delivery.deliveredExprs(arg) : [];
            const argForms = deliveredArgs.length ? deliveredArgs : [argBare];
            for (const form of argForms) {
              const formBare = stripParens(form);
              if (formBare.startsWith('[') && formBare.endsWith(']')) {
                heldList = splitTopLevel(formBare.slice(1, -1), ',')
                  .map((n) => n.trim());
                break;
              }
              if (/^[A-Za-z_$][\w$]*$/.test(formBare) &&
                  boundContainers.has(formBare)) {
                heldList = names.map((_, i) =>
                  boundContainers.get(formBare).get(String(i)) || null);
                break;
              }
            }
            if (!heldList) {
              heldList = names.map((_, i) => `${argBare}[${i}]`);
            }
            names.forEach((name, i) => {
              const held = heldList[i];
              if (!held) return;
              if (name.startsWith('{') && name.endsWith('}')) {
                handlePattern(name.slice(1, -1), held);
                return;
              }
              if (name.startsWith('[') && name.endsWith(']')) {
                bindIifeParams(name, held);
                return;
              }
              if (!/^[A-Za-z_$][\w$]*$/.test(name)) return;
              const heldBare = stripParens(held);
              if ((heldBare.startsWith('{') && heldBare.endsWith('}')) ||
                  (heldBare.startsWith('[') && heldBare.endsWith(']'))) {
                if (!boundContainers.has(name)) {
                  boundContainers.set(name, new Map());
                }
                for (const [key, value] of containerEntries(
                    heldBare.slice(1, -1), heldBare.startsWith('['))) {
                  boundContainers.get(name).set(key, value);
                }
              }
              noteAliasOwners(datasetAliases, name,
                resolveMemberOwners(held, 'dataset'));
              noteAliasOwners(classListAliases, name,
                resolveMemberOwners(held, 'classList'));
              noteAliasOwners(classListMethodAliases, name,
                resolveMethodOwners(held));
              if (isControlElementExpr(held)) controlVars.add(name);
            });
            return;
          }
          if (!/^[A-Za-z_$][\w$]*$/.test(param)) return;
          noteAliasOwners(datasetAliases, param,
            resolveMemberOwners(arg, 'dataset'));
          noteAliasOwners(classListAliases, param,
            resolveMemberOwners(arg, 'classList'));
          noteAliasOwners(classListMethodAliases, param,
            resolveMethodOwners(arg));
          const argBare = stripParens(arg);
          if (/^[A-Za-z_$][\w$]*$/.test(argBare)) {
            addTo(elementAliases, param, argBare);
            if (controlVars.has(argBare)) controlVars.add(param);
            if (tappableVars.has(argBare)) tappableVars.add(param);
            if (boundContainers.has(argBare)) {
              if (!boundContainers.has(param)) {
                boundContainers.set(param, new Map());
              }
              for (const [key, value] of boundContainers.get(argBare)) {
                boundContainers.get(param).set(key, value);
              }
            }
          } else if (receiverIsControl(arg) || isControlElementExpr(arg)) {
            controlVars.add(param);
            elementOwnersOf(arg).forEach((owner) => {
              if (/^[A-Za-z_$][\w$]*$/.test(owner)) {
                addTo(elementAliases, param, owner);
              }
            });
          } else if ((argBare.startsWith('{') && argBare.endsWith('}')) ||
              (argBare.startsWith('[') && argBare.endsWith(']'))) {
            const entries = containerEntries(argBare.slice(1, -1),
              argBare.startsWith('['));
            if (!boundContainers.has(param)) {
              boundContainers.set(param, new Map());
            }
            for (const [key, value] of entries) {
              boundContainers.get(param).set(key, value);
            }
          }
        });
      };
      const iifeInvocation = (bodyEnd) => {
        const after = text.slice(bodyEnd + 1, bodyEnd + 90);
        const call = after.match(/^\s*\)?\s*(?:\?\.)?\s*\(/);
        if (!call) return null;
        const openAt = bodyEnd + 1 + call[0].length - 1;
        const balanced = balancedInner(openAt, 1200);
        return balanced ? balanced.inner : null;
      };
      for (const m of text.matchAll(
          /\(\s*(?:async\s*)?\(\s*([^()]{0,240}?)\)\s*=>\s*\{|\(\s*(?:async\s*)?([A-Za-z_$][\w$]*)\s*=>\s*\{|\(\s*(?:async\s*)?function\s*(?:[A-Za-z_$][\w$]*)?\s*\(([^()]*)\)\s*\{|(?:^|[!~+\-=(,;])\s*(?:async\s*)?function\s*(?:[A-Za-z_$][\w$]*)?\s*\(([^()]*)\)\s*\{/g)) {
        const params = m[1] ?? m[2] ?? m[3] ?? m[4];
        if (params === undefined) continue;
        const body = balancedInner(m.index + m[0].length - 1, 4000);
        if (!body) continue;
        const argsText = iifeInvocation(body.end);
        if (argsText === null) continue;
        if (!/dataset|classList|WeakMap|Promise|\byield\b|className/.test(body.inner) &&
            !/dataset|classList|WeakMap|Promise|\byield\b|className/.test(argsText) &&
            !/dataset|classList/.test(params)) continue;
        bindIifeParams(params, argsText, body.inner);
      }
      for (const m of text.matchAll(
          /\(\s*\(\s*([^()]{0,200}?)\)\s*=>\s*([^\n;{}]{1,280}?(?:dataset|classList)[^\n;{}]{0,160}?)\)\s*\(\s*([^()]{0,300}?)\)|\(\s*\(\s*([^()]{0,200}?)\)\s*=>\s*([^\n;{}]{1,280}?)\)\s*\(\s*([^()]{0,300}?(?:dataset|classList)[^()]{0,160}?)\)/g)) {
        bindIifeParams(m[1] ?? m[4], m[3] ?? m[6]);
      }
      /* A .then callback parameter and a named function
       * parameter bind exactly like an IIFE parameter:
       * Promise.resolve(b.dataset).then(d => { d.evil = '1' }),
       * Promise.all([b.classList]).then(([c]) => c.add('evil')),
       * function h(el) { el.className = 'evil' } h(b). */
      const bindDeliveredParams = () => {
        for (const binding of [...delivery.iterationBindings(),
            ...delivery.eventBindings()]) {
          for (const argExpr of binding.argExprs) {
            bindIifeParams(binding.paramsText, argExpr);
          }
        }
        for (const binding of delivery.thenBindings()) {
          for (const argExpr of binding.argExprs) {
            bindIifeParams(binding.paramsText, argExpr);
          }
        }
        for (const binding of delivery.callBindings()) {
          const args = binding.argsText.trim()
            ? splitTopLevel(binding.argsText, ',').map((a) => a.trim()) : [];
          if (!/dataset|classList|Promise|\byield\b|\.next\s*\(|\.get\s*\(/
              .test(binding.argsText) &&
              !/dataset|classList/.test(binding.paramsText) &&
              !/arguments\s*\[/.test(binding.body || '') &&
              !args.some((a) => isControlElementExpr(a))) continue;
          bindIifeParams(binding.paramsText, binding.argsText, binding.body);
        }
      };
      bindDeliveredParams();
      for (let pass = 0; pass < 4; pass++) {
        let changed = false;
        for (const m of text.matchAll(
          /(?<![\w$.])([A-Za-z_$][\w$]*)\s*=(?![=>])\s*([^\n;]{1,300})/g)) {
          const segments = splitTopLevel(m[2], ',');
          const declarators = [[m[1], segments[0].trim()]];
          for (const segment of segments.slice(1)) {
            const kv = segment.trim().match(
              /^([A-Za-z_$][\w$]*)\s*=(?![=>])\s*([\s\S]*)$/);
            if (kv) declarators.push([kv[1], kv[2].trim()]);
          }
          for (const [name, rhs] of declarators) {
            if (/^[A-Za-z_$][\w$]*$/.test(rhs)) {
              if (addTo(elementAliases, name, rhs)) changed = true;
              /* const p = o where o holds the alias in a slot:
               * p.d.evil writes through the same container. */
              if (boundContainers.has(rhs)) {
                if (!boundContainers.has(name)) {
                  boundContainers.set(name, new Map());
                }
                for (const [key, value] of boundContainers.get(rhs)) {
                  if (boundContainers.get(name).get(key) !== value) {
                    boundContainers.get(name).set(key, value);
                    changed = true;
                  }
                }
              }
            }
            if (noteAliasOwners(datasetAliases, name,
              resolveMemberOwners(rhs, 'dataset'))) changed = true;
            if (noteAliasOwners(classListAliases, name,
              resolveMemberOwners(rhs, 'classList'))) changed = true;
            if (noteAliasOwners(classListMethodAliases, name,
              resolveMethodOwners(rhs))) changed = true;
            /* const r = g().next() / const arr = await
             * Promise.all([b.dataset]): the delivered container
             * slots read like a literal container's. */
            for (const form of [rhs, ...(delivery.deliveredSignal(rhs)
                ? delivery.deliveredExprs(rhs) : [])]) {
              const formBare = stripParens(form);
              if ((formBare.startsWith('{') && formBare.endsWith('}')) ||
                  (formBare.startsWith('[') && formBare.endsWith(']'))) {
                if (!boundContainers.has(name)) {
                  boundContainers.set(name, new Map());
                }
                for (const [key, value] of containerEntries(
                    formBare.slice(1, -1), formBare.startsWith('['))) {
                  boundContainers.get(name).set(key, value);
                }
              }
              /* const o = Object.create(null, {d:{value:...}}) /
               * const g = Object.groupBy([x], ...) / const h =
               * new H(): the slots read through the bound name
               * exactly like a literal container's. */
              if (/groupBy/.test(formBare)) {
                const grouped = delivery.deliveredExprs(`${formBare}.k`);
                if (grouped.length) noteContainerSlot(name, '*', grouped[0]);
              }
              const createDesc = formBare.match(
                /Object\s*\.\s*create\s*\(([\s\S]*)\)$/);
              if (createDesc) {
                const cargs = splitTopLevel(createDesc[1], ',')
                  .map((a) => a.trim());
                if (cargs.length >= 2) {
                  const descriptors = stripParens(cargs[1]);
                  if (descriptors.startsWith('{') && descriptors.endsWith('}')) {
                    for (const raw of splitTopLevel(descriptors.slice(1, -1), ',')) {
                      const kv = raw.trim().match(
                        /^(?:([A-Za-z_$][\w$]*)|['"`]([^'"`]+)['"`])\s*:\s*([\s\S]*)$/);
                      if (!kv) continue;
                      const held = delivery.deliveredExprs(
                        `${formBare}.${kv[1] || kv[2]}`);
                      if (held.length) {
                        noteContainerSlot(name, kv[1] || kv[2], held[0]);
                      }
                    }
                  }
                }
              }
            }
            /* const el = b / m.get(b) / await Promise.resolve(b)
             * / g().next().value yielding b: el is the control. */
            if (((/^[A-Za-z_$][\w$]*$/.test(rhs) && controlVars.has(rhs)) ||
                (/\(|\[/.test(rhs) &&
                  (delivery.deliveredSignal(rhs) ||
                    /\.get\s*\(|querySelector|createElement|getElementById/.test(rhs) ||
                    (() => { const b = rhs.match(/^\(?\s*([A-Za-z_$][\w$]*)/);
                      return b && boundContainers.has(b[1]); })()))) &&
                isControlElementExpr(rhs)) {
              if (!controlVars.has(name)) {
                controlVars.add(name); changed = true;
              }
              elementOwnersOf(rhs).forEach((owner) => {
                if (/^[A-Za-z_$][\w$]*$/.test(owner) &&
                    addTo(elementAliases, name, owner)) changed = true;
              });
            }
          }
        }
        for (const m of text.matchAll(/\{/g)) {
          const balanced = balancedInner(m.index, 460);
          if (!balanced) continue;
          const after = text.slice(balanced.end + 1, balanced.end + 340);
          const assign = after.match(/^\s*=(?![=>])\s*([^\n;]{1,300})/);
          if (!assign) continue;
          const source = splitTopLevel(assign[1], ',')[0].trim();
          if (handlePattern(balanced.inner, source)) changed = true;
        }
        for (const m of text.matchAll(
          /\[([^\[\]]{1,200})\]\s*=(?![=>])\s*([^\n;]{1,300})/g)) {
          const names = splitTopLevel(m[1], ',').map((n) => n.trim());
          const source = splitTopLevel(m[2], ',')[0].trim();
          let heldList = null;
          const sourceForms = delivery.deliveredSignal(source)
            ? delivery.deliveredExprs(source) : [];
          const forms = sourceForms.length ? sourceForms : [source];
          for (const form of forms) {
            const formBare = stripParens(form);
            if (formBare.startsWith('[') && formBare.endsWith(']')) {
              heldList = splitTopLevel(formBare.slice(1, -1), ',')
                .map((n) => n.trim());
              break;
            }
            if (/^[A-Za-z_$][\w$]*$/.test(formBare) &&
                boundContainers.has(formBare)) {
              heldList = names.map((_, index) =>
                boundContainers.get(formBare).get(String(index)) || null);
              break;
            }
          }
          if (!heldList) continue;
          names.forEach((rawName, index) => {
            const held = heldList[index];
            const name = rawName.replace(/\s*=[^=][\s\S]*$/, '').trim();
            if (!name || !held) return;
            if (name.startsWith('{') && name.endsWith('}')) {
              if (handlePattern(name.slice(1, -1), held)) changed = true;
              return;
            }
            if (!/^[A-Za-z_$][\w$]*$/.test(name)) return;
            if (noteAliasOwners(datasetAliases, name,
              resolveMemberOwners(held, 'dataset'))) changed = true;
            if (noteAliasOwners(classListAliases, name,
              resolveMemberOwners(held, 'classList'))) changed = true;
            if (noteAliasOwners(classListMethodAliases, name,
              resolveMethodOwners(held))) changed = true;
            if (isControlElementExpr(held) && !controlVars.has(name)) {
              controlVars.add(name); changed = true;
            }
          });
        }
        if (!changed) break;
      }
      bindDeliveredParams();
      /* Flatten owners through element aliases and containers
       * so Object.assign/Reflect writes on the alias (which read
       * the map directly) note the real owner too. */
      for (const map of [datasetAliases, classListAliases,
        classListMethodAliases]) {
        for (const owners of map.values()) {
          const queue = [...owners];
          for (let i = 0; i < queue.length && i < 12; i++) {
            const owner = queue[i];
            if (/^[A-Za-z_$][\w$]*$/.test(owner) && elementAliases.has(owner)) {
              elementAliases.get(owner).forEach((source) => {
                if (!owners.has(source)) { owners.add(source); queue.push(source); }
              });
            }
            const held = containerHeld(owner);
            if (held && !owners.has(held.trim())) {
              owners.add(held.trim()); queue.push(held.trim());
            }
            if (delivery.deliveredSignal(owner)) {
              for (const delivered of delivery.deliveredExprs(owner)) {
                const d = delivered.trim();
                if (!owners.has(d)) { owners.add(d); queue.push(d); }
              }
            }
          }
        }
      }
      /* Scope-blind alias binding is only sound for a name
       * bound to a few owners; a minified bundle reuses one
       * letter for dozens of unrelated dataset/classList
       * objects, so a heavily rebound alias is poisoned
       * (unknown) rather than a false control attribute. */
      for (const map of [datasetAliases, classListAliases,
        classListMethodAliases]) {
        for (const [name, owners] of map) {
          if (owners.size > 3) map.delete(name);
        }
      }
      const expandOwners = (owners) => {
        const out = new Set();
        const visit = (rawOwner, depth) => {
          const owner = stripParens(rawOwner);
          if (out.has(owner) || out.size >= 200) return;
          out.add(owner);
          if (depth > 4) return;
          if (/^[A-Za-z_$][\w$]*$/.test(owner) && elementAliases.has(owner)) {
            elementAliases.get(owner).forEach((source) => visit(source, depth + 1));
          }
          /* An owner held in a container (const {x:{dataset:d}}
           * = o where o = {x: createElement('button')}): the
           * held expression is the owner too. */
          const held = containerHeld(owner);
          if (held && held !== owner) visit(held.trim(), depth + 1);
          if (delivery.deliveredSignal(owner)) {
            for (const delivered of delivery.deliveredExprs(owner).slice(0, 32)) {
              if (delivered.trim() !== owner) visit(delivered.trim(), depth + 1);
            }
          }
        };
        owners.forEach((owner) => visit(owner, 0));
        return out;
      };
      memberOwnersOf = (expr, prop) =>
        expandOwners(resolveMemberOwners(expr, prop));
      for (const [alias, owners] of datasetAliases) {
        const expanded = expandOwners(owners);
        for (const m of text.matchAll(cachedRegExp(
          String.raw`(?<![\w$.])${escName(alias)}\s*(?:\?\.)?\s*(?:\.\s*([A-Za-z_$][\w$]*)|\[\s*(${STR_EXPR})\s*\])\s*(\+?=)(?!=)\s*([^\n;{}]{1,160})`, 'g'))) {
          const prop = m[1] !== undefined ? m[1] : evalStrExpr(m[2]);
          if (!prop) continue;
          const entry = datasetEntry(prop,
            splitTopLevel(m[4], ',')[0], m[3] === '+=');
          if (entry) {
            expanded.forEach((owner) => noteAttributeReceiver(owner, entry));
          }
        }
      }
      const noteClassArgs = (owners, argsText) => {
        if (argsText === null) return;
        const tokens = splitTopLevel(argsText, ',')
          .flatMap((a) => classNamesOf(a.trim())).map((n) => `.${n}`);
        if (!tokens.length) return;
        expandOwners(owners).forEach((owner) => noteReceiverTokens(owner, tokens));
      };
      const noteClassDispatch = (owners, mode, argsText, preset = []) => {
        if (argsText === null) return null;
        const args = splitTopLevel(argsText, ',')
          .map((a) => a.trim()).filter(Boolean);
        if (mode === 'direct') {
          noteClassArgs(owners, [...preset, ...args].join(','));
          return null;
        }
        if (mode === 'call') {
          noteClassArgs(owners, [...preset, ...args.slice(1)].join(','));
          return null;
        }
        if (mode === 'apply') {
          let rest = args[1] || '';
          const spread = rest.match(/^\[\s*([\s\S]*)\]$/);
          if (spread) rest = spread[1];
          noteClassArgs(owners, [...preset, rest].filter(Boolean).join(','));
          return null;
        }
        if (mode === 'bind') return [...preset, ...args.slice(1)];
        return null;
      };
      for (const [alias, owners] of classListAliases) {
        for (const m of text.matchAll(cachedRegExp(
          String.raw`(?<![\w$.])${escName(alias)}\s*(?:\?\.)?\s*(?:\.\s*value|\[\s*(${STR_EXPR})\s*\])\s*\+?=(?!=)\s*(${STR_EXPR})`, 'g'))) {
          if (m[1] !== undefined && evalStrExpr(m[1]) !== 'value') continue;
          const tokens = classNamesOf(m[2]).map((n) => `.${n}`);
          expandOwners(owners)
            .forEach((owner) => noteReceiverTokens(owner, tokens));
        }
        for (const m of text.matchAll(cachedRegExp(
          String.raw`(?<![\w$.])${escName(alias)}\s*(?:(?:\?\.|\.)\s*(?:add|toggle|replace)|(?:\?\.)?\s*\[\s*(${STR_EXPR})\s*\])\s*(?:(?:\?\.|\.)\s*(call|apply|bind)|(?:\?\.)?\s*\[\s*(${STR_EXPR})\s*\])?\s*(?:\?\.)?\s*\(`, 'g'))) {
          if (m[1] !== undefined &&
              !['add', 'toggle', 'replace'].includes(evalStrExpr(m[1]))) continue;
          let mode = m[2] || 'direct';
          if (m[3] !== undefined) {
            const named = evalStrExpr(m[3]);
            if (!['call', 'apply', 'bind'].includes(named)) continue;
            mode = named;
          }
          const argsText = callArgsText(m.index + m[0].length - 1);
          const preset = noteClassDispatch(owners, mode, argsText);
          if (preset !== null && argsText !== null) {
            const after = m.index + m[0].length + argsText.length + 1;
            const immediate = text.slice(after, after + 40)
              .match(/^\s*(?:\?\.)?\s*\(/);
            if (immediate) {
              noteClassDispatch(owners, 'direct',
                callArgsText(after + immediate[0].length - 1), preset);
            }
          }
        }
      }
      for (const [alias, owners] of classListMethodAliases) {
        for (const m of text.matchAll(cachedRegExp(
          String.raw`(?<![\w$.])${escName(alias)}\s*(?:(?:\?\.|\.)\s*(call|apply|bind)|(?:\?\.)?\s*\[\s*(${STR_EXPR})\s*\])?\s*(?:\?\.)?\s*\(`, 'g'))) {
          let mode = m[1] || 'direct';
          if (m[2] !== undefined) {
            const named = evalStrExpr(m[2]);
            if (!['call', 'apply', 'bind'].includes(named)) continue;
            mode = named;
          }
          const argsText = callArgsText(m.index + m[0].length - 1);
          const preset = noteClassDispatch(owners, mode, argsText);
          if (preset !== null && argsText !== null) {
            const after = m.index + m[0].length + argsText.length + 1;
            const immediate = text.slice(after, after + 40)
              .match(/^\s*(?:\?\.)?\s*\(/);
            if (immediate) {
              noteClassDispatch(owners, 'direct',
                callArgsText(after + immediate[0].length - 1), preset);
            }
          }
        }
        for (const m of text.matchAll(/Reflect\s*\.\s*apply\s*\(/g)) {
          const argsText = callArgsText(m.index + m[0].length - 1);
          if (argsText === null) continue;
          const args = splitTopLevel(argsText, ',').map((a) => a.trim());
          if (args.length < 3 || args[0] !== alias) continue;
          noteClassDispatch(owners, 'apply', args.slice(1).join(','));
        }
      }
      /* Writes through a container slot or a bracket-concat
       * member carry no alias name to scan for: o.d.evil = '1',
       * a[0].evil = '1', [b.dataset][0].evil = '1',
       * m.get('d').evil = '1', o.c.add('evil'),
       * b['data'+'set'].evil = '1', b['class'+'List'].add('evil').
       * The receiver expression before the written member is
       * resolved through the same container/member machinery
       * and noted on its owner exactly like the direct write.
       * The plain var.dataset / var.classList and bare-alias
       * spellings are already noted above and skipped here. */
      const statementCandidate = (index) => {
        const before = text.slice(Math.max(0, index - 600), index);
        let depth = 0; let quote = null; let start = 0;
        for (let k = before.length - 1; k >= 0; k--) {
          const ch = before[k];
          if (quote) {
            if (ch === quote && before[k - 1] !== '\\') quote = null;
            continue;
          }
          if (ch === '"' || ch === "'" || ch === '`') { quote = ch; continue; }
          if (ch === ')' || ch === ']' || ch === '}') depth++;
          else if (ch === '(' || ch === '[' || ch === '{') {
            if (depth === 0) { start = k + 1; break; }
            depth--;
          } else if (depth === 0 && (ch === ';' || ch === '\n')) {
            start = k + 1; break;
          }
        }
        let candidate = before.slice(start).trim()
          .replace(/^(?:return|await|void|else|do)\s+/, '');
        /* for (const d of [b.dataset]) d / if (x) d: the receiver
         * follows the parenthesised head. */
        const headMatch = candidate.match(/^(?:for|while|if)\s*(?:await\s*)?\(/);
        if (headMatch) {
          let d = 0; let q = null; let closeAt = -1;
          for (let i = headMatch[0].length - 1; i < candidate.length; i++) {
            const ch = candidate[i];
            if (q) { if (ch === q && candidate[i - 1] !== '\\') q = null; continue; }
            if (ch === '"' || ch === "'" || ch === '`') { q = ch; continue; }
            if (ch === '(' || ch === '[' || ch === '{') d++;
            else if (ch === ')' || ch === ']' || ch === '}') {
              d--; if (d === 0) { closeAt = i; break; }
            }
          }
          if (closeAt !== -1 && candidate.slice(closeAt + 1).trim()) {
            candidate = candidate.slice(closeAt + 1).trim()
              .replace(/^\{\s*/, '');
          }
        }
        /* x = o.d.evil: the receiver is after the assignment. */
        let eqDepth = 0; let eqQuote = null; let eqAt = -1;
        for (let i = 0; i < candidate.length; i++) {
          const ch = candidate[i];
          if (eqQuote) {
            if (ch === eqQuote && candidate[i - 1] !== '\\') eqQuote = null;
            continue;
          }
          if (ch === '"' || ch === "'" || ch === '`') { eqQuote = ch; continue; }
          if (ch === '(' || ch === '[' || ch === '{') eqDepth++;
          else if (ch === ')' || ch === ']' || ch === '}') eqDepth--;
          else if (eqDepth === 0 && ch === '=' &&
              candidate[i + 1] !== '=' && candidate[i + 1] !== '>' &&
              !/[<>=!+\-*/%&|^]/.test(candidate[i - 1] || '')) eqAt = i;
        }
        if (eqAt !== -1) candidate = candidate.slice(eqAt + 1).trim();
        /* A preceding block/statement in the same capture
         * (function* g() { yield b.dataset; } g().next()...)
         * is not part of the receiver: keep the segment after
         * the last top-level semicolon. */
        if (candidate.includes(';')) {
          let d = 0; let q = null; let semiAt = -1;
          for (let i = 0; i < candidate.length; i++) {
            const ch = candidate[i];
            if (q) { if (ch === q && candidate[i - 1] !== '\\') q = null; continue; }
            if (ch === '"' || ch === "'" || ch === '`') { q = ch; continue; }
            if (ch === '(' || ch === '[' || ch === '{') d++;
            else if (ch === ')' || ch === ']' || ch === '}') d--;
            else if (d === 0 && ch === ';') semiAt = i;
          }
          if (semiAt !== -1) candidate = candidate.slice(semiAt + 1).trim();
          /* function* g() { yield b.dataset; }g().next()...:
           * the receiver follows the block close. */
          let d2 = 0; let q2 = null; let blockAt = -1;
          if (!candidate.includes('}')) blockAt = -2;
          for (let i = 0; blockAt !== -2 && i < candidate.length; i++) {
            const ch = candidate[i];
            if (q2) { if (ch === q2 && candidate[i - 1] !== '\\') q2 = null; continue; }
            if (ch === '"' || ch === "'" || ch === '`') { q2 = ch; continue; }
            if (ch === '(' || ch === '[' || ch === '{') d2++;
            else if (ch === ')' || ch === ']' || ch === '}') {
              d2--;
              if (ch === '}' && d2 === 0 &&
                  /^\s*[A-Za-z_$([\[]/.test(candidate.slice(i + 1)) &&
                  /function|=>|;/.test(candidate.slice(0, i))) blockAt = i;
            }
          }
          if (blockAt !== -1) candidate = candidate.slice(blockAt + 1).trim();
        }
        return candidate;
      };
      /* The held value a container-slot candidate names, when
       * it is a bound container slot or a bound map read:
       * o.el -> held, a[0] -> held, m.get(b) -> held '*'. */
      const heldSlotValue = (candidate) => {
        const c = stripParens(candidate);
        const get = c.match(
          /^([A-Za-z_$][\w$]*)\s*(?:(?:\?\.)?\.\s*get|(?:\?\.)?\s*\[\s*['"`]get['"`]\s*\])\s*(?:\?\.)?\s*\(/);
        if (get && boundContainers.has(get[1])) {
          const slots = boundContainers.get(get[1]);
          return slots.get('*') || [...slots.values()][0] || null;
        }
        const base = c.match(/^([A-Za-z_$][\w$]*)\s*(?:\?\.)?\s*(?:\.\s*([A-Za-z_$][\w$]*)|\[\s*(?:['"`]([^'"`]+)['"`]|(\d+))\s*\])$/);
        if (base && boundContainers.has(base[1])) {
          const slots = boundContainers.get(base[1]);
          const key = base[2] || base[3] || base[4] || '*';
          return slots.get(key) || slots.get('*') || null;
        }
        return null;
      };
      const deliveredFormSignal = (candidate) =>
        /\.next\s*\(\s*\)\s*(?:(?:\?\.)?\.\s*value|(?:\?\.)?\s*\[\s*['"`]value['"`]\s*\])/.test(candidate) ||
        /Promise\s*(?:(?:\?\.)?\.\s*(?:resolve|all|race|any|allSettled|withResolvers)|(?:\?\.)?\s*\[\s*['"`](?:resolve|all|race|any|allSettled|withResolvers)['"`]\s*\])/.test(candidate) ||
        /WeakRef|\.\s*deref\s*\(|freeze|seal|groupBy|toReversed|toSorted|toSpliced|symmetricDifference|cloneNode|importNode|adoptNode|arguments\s*\[/.test(candidate);
      /* A classList write receiver worth resolving: it spells
       * classList, is a delivered form, is a named function
       * call, or is a container slot actually holding a
       * classList (or a classList alias). Ordinary Set/Map
       * .add() receivers in a bundle skip resolution. */
      const classListCandidate = (candidate) => {
        if (!candidate || candidate.length > 400) return false;
        if (/^[A-Za-z_$][\w$]*$/.test(candidate)) return false;
        /* Receiver tail only: a classList mention earlier in
         * the statement window is not this receiver. */
        if (/(?:\.|\[\s*['"`])classList(?:['"`]\s*\])?\s*$/.test(candidate) ||
            /['"`](?:class|List)['"`]\s*\]\s*$/.test(candidate)) return true;
        if (/\.next\s*\(\s*\)\s*(?:(?:\?\.)?\.\s*value|(?:\?\.)?\s*\[\s*['"`]value['"`]\s*\])\s*$/.test(candidate)) return true;
        if (/Proxy|Object\s*\.\s*(?:create|freeze|seal)|\.\s*(?:find|findLast)\s*\(|\.\s*(?:detail|data)\s*$|WeakRef|\.\s*deref\s*\(|groupBy|toReversed|toSorted|toSpliced|symmetricDifference|cloneNode|importNode|adoptNode|arguments\s*\[/.test(candidate)) return true;
        const classBase = candidate.match(/^\(?\s*(?:new\s+)?([A-Za-z_$][\w$]*)/);
        if (classBase && (delivery.hasInstance(classBase[1]) ||
            delivery.hasClass(classBase[1]))) return true;
        if (/^\(?\s*(?:await\s+)?Promise\s*(?:(?:\?\.)?\.\s*(?:resolve|all|race|any|allSettled)|(?:\?\.)?\s*\[\s*['"`](?:resolve|all|race|any|allSettled)['"`]\s*\])/.test(candidate)) return true;
        const base = candidate.match(/^\(?\s*(?:await\s+)?([A-Za-z_$][\w$]*)/);
        if (base && delivery.hasFunction(base[1]) &&
            /^\(?\s*(?:await\s+)?[A-Za-z_$][\w$]*\s*\([^()]*\)\s*\)?$/.test(candidate)) return true;
        const held = heldSlotValue(candidate);
        return Boolean(held && (/classList/.test(held) ||
          classListAliases.has(held.trim()) || deliveredFormSignal(held)));
      };
      const containerCandidate = (candidate) => {
        if (!candidate || candidate.length > 400) return false;
        if (/^[A-Za-z_$][\w$]*$/.test(candidate)) return false;
        if (/^[A-Za-z_$][\w$]*\s*(?:\?\.)?\.\s*(?:dataset|classList)$/
            .test(candidate)) return false;
        if (/dataset|classList|Proxy|Object\s*\.\s*(?:create|freeze|seal)|Symbol\s*\.\s*(?:async)?[Ii]terator|\.\s*(?:find|findLast|values|entries)\s*\(|\.\s*(?:detail|data)\s*$|['"`]+(?:data|class|set|List)['"`]+|WeakRef|\.\s*deref\s*\(|groupBy|toReversed|toSorted|toSpliced|symmetricDifference|cloneNode|importNode|adoptNode|arguments\s*\[/.test(candidate)) return true;
        const classBase = candidate.match(/^\(?\s*(?:new\s+)?([A-Za-z_$][\w$]*)/);
        if (classBase && (delivery.hasInstance(classBase[1]) ||
            delivery.hasClass(classBase[1]))) return true;
        const base = candidate.match(/^\(?\s*([A-Za-z_$][\w$]*)/);
        if (base && boundContainers.has(base[1])) return true;
        /* Delivered alias receivers only in their delivered
         * spellings, so a bundle's ordinary .get()/Promise
         * calls do not each pay a full resolution:
         * g().next().value, (await Promise.resolve(...)),
         * a bound WeakMap/Map read m.get(b), a named function
         * returning the alias f(). */
        if (/\.next\s*\(\s*\)\s*(?:(?:\?\.)?\.\s*value|(?:\?\.)?\s*\[\s*['"`]value['"`]\s*\])/.test(candidate)) return true;
        if (/Promise\s*(?:(?:\?\.)?\.\s*(?:resolve|all|race|any|allSettled)|(?:\?\.)?\s*\[\s*['"`](?:resolve|all|race|any|allSettled)['"`]\s*\])/.test(candidate)) return true;
        const getBase = candidate.match(
          /([A-Za-z_$][\w$]*)\s*(?:(?:\?\.)?\.\s*get|(?:\?\.)?\s*\[\s*['"`]get['"`]\s*\])\s*(?:\?\.)?\s*\(/);
        if (getBase && boundContainers.has(getBase[1])) return true;
        if (/^new\s+(?:(?:window|globalThis|self)\s*\.\s*)?(?:Map|WeakMap)\s*\(/.test(candidate)) return true;
        if (base && delivery.hasFunction(base[1]) &&
            /^\(?\s*[A-Za-z_$][\w$]*\s*\([^()]*\)$/.test(candidate)) return true;
        return /^[([{]/.test(candidate);
      };
      for (const m of text.matchAll(cachedRegExp(
          String.raw`\s*(?:\?\.)?\s*(?:\.\s*([A-Za-z_$][\w$]*)|\[\s*(${STR_EXPR})\s*\])\s*(\+?=)(?!=)\s*([^\n;{}]{1,160})`, 'g'))) {
        const prop = m[1] !== undefined ? m[1] : evalStrExpr(m[2]);
        if (!prop) continue;
        const candidate = statementCandidate(m.index);
        if (!containerCandidate(candidate)) continue;
        if (prop === 'value') {
          const owners = resolveMemberOwners(candidate, 'classList');
          if (owners.size) {
            const tokens = classNamesOf(splitTopLevel(m[4], ',')[0].trim())
              .map((n) => `.${n}`);
            if (tokens.length) {
              expandOwners(owners)
                .forEach((owner) => noteReceiverTokens(owner, tokens));
            }
            continue;
          }
        }
        const owners = resolveMemberOwners(candidate, 'dataset');
        if (!owners.size) continue;
        const entry = datasetEntry(prop,
          splitTopLevel(m[4], ',')[0], m[3] === '+=');
        if (entry) {
          expandOwners(owners)
            .forEach((owner) => noteAttributeReceiver(owner, entry));
        }
      }
      for (const m of text.matchAll(cachedRegExp(
          String.raw`\s*(?:\?\.)?\s*(?:\.\s*(add|toggle|replace)|\[\s*(${STR_EXPR})\s*\])\s*(?:\?\.)?\s*\(`, 'g'))) {
        if (m[2] !== undefined &&
            !['add', 'toggle', 'replace'].includes(evalStrExpr(m[2]))) continue;
        const candidate = statementCandidate(m.index);
        if (!classListCandidate(candidate)) continue;
        const owners = resolveMemberOwners(candidate, 'classList');
        if (!owners.size) continue;
        noteClassArgs(owners, callArgsText(m.index + m[0].length - 1));
      }
      /* Writes on an element reached through a container or a
       * delivery, with no variable in between:
       * m.get(b).className = 'evil' (WeakMap-held element),
       * g().next().value.dataset.evil = '1',
       * (await Promise.resolve(b)).classList.add('evil'),
       * o.el.setAttribute('data-evil', '1'). The receiver is
       * resolved to its element owners and noted exactly like
       * the bare-variable write; a plain div still passes. */
      const directElementCandidate = (index) => {
        const candidate = statementCandidate(index);
        if (!candidate || candidate.length > 400) return null;
        if (/^[A-Za-z_$][\w$]*$/.test(candidate)) return null;
        const base = candidate.match(/^\(?\s*([A-Za-z_$][\w$]*)/);
        const held = heldSlotValue(candidate);
        const signal = (held && (controlVars.has(held.trim()) ||
            /createElement|querySelector|getElementById|Promise|\.next\s*\(|\.get\s*\(|Proxy|Object\s*\.\s*create/.test(held))) ||
          /Promise|await|\.next\s*\(|querySelector|createElement|getElementById|getElementsBy|\.links\b|Proxy|Object\s*\.\s*(?:create|freeze|seal)|Symbol\s*\.\s*(?:async)?[Ii]terator|\.\s*(?:find|findLast|values|entries)\s*\(|\.\s*(?:detail|data)\s*$|^\[|^\(\s*\[|WeakRef|\.\s*deref\s*\(|groupBy|toReversed|symmetricDifference|cloneNode|importNode|adoptNode|arguments\s*\[/.test(candidate) ||
          (base && delivery.hasFunction(base[1]) &&
            /^\(?\s*[A-Za-z_$][\w$]*\s*\(/.test(candidate));
        if (!signal) return null;
        return isControlElementExpr(candidate) ? candidate : null;
      };
      for (const m of text.matchAll(cachedRegExp(
          String.raw`\s*(?:\?\.)?\.\s*(className|id)\s*\+?=\s*(${STR_EXPR})`, 'g'))) {
        if (!directElementCandidate(m.index)) continue;
        const tokens = m[1] === 'className'
          ? classNamesOf(m[2]).map((n) => `.${n}`)
          : (() => { const v = evalStrExpr(m[2]);
              return v && /^[\w-]+$/.test(v) ? [`#${v}`] : []; })();
        tokens.forEach((t) => gateContext.htmlControlSelectors.add(t));
      }
      for (const m of text.matchAll(
          /\s*(?:\?\.)?\.\s*classList\s*(?:\?\.)?\.\s*(add|toggle|replace)\s*(?:\?\.)?\s*\(/g)) {
        if (!directElementCandidate(m.index)) continue;
        const argsText = callArgsText(m.index + m[0].length - 1);
        if (argsText === null) continue;
        splitTopLevel(argsText, ',')
          .flatMap((a) => classNamesOf(a.trim()))
          .forEach((n) => gateContext.htmlControlSelectors.add(`.${n}`));
      }
      for (const m of text.matchAll(cachedRegExp(
          String.raw`\s*(?:\?\.)?\.\s*classList\s*(?:\?\.)?\.\s*value\s*\+?=\s*(${STR_EXPR})`, 'g'))) {
        if (!directElementCandidate(m.index)) continue;
        classNamesOf(m[1])
          .forEach((n) => gateContext.htmlControlSelectors.add(`.${n}`));
      }
      for (const m of text.matchAll(
          /\s*(?:\?\.)?\.\s*dataset\s*(?:\?\.)?\s*(?:\.\s*([A-Za-z_$][\w$]*)|\[\s*([^\]]{1,80})\s*\])\s*(\+?=)(?!=)\s*([^\n;]{1,160})/g)) {
        const prop = m[1] !== undefined ? m[1] : evalStrExpr(m[2].trim());
        if (!prop || !directElementCandidate(m.index)) continue;
        const entry = datasetEntry(prop, splitTopLevel(m[4], ',')[0], m[3] === '+=');
        if (entry) gateContext.controlAttributes.add(entry);
      }
      for (const m of text.matchAll(
          /\s*(?:\?\.)?\.\s*(setAttributeNS|setAttribute|toggleAttribute)\s*(?:\?\.)?\s*\(/g)) {
        if (!directElementCandidate(m.index)) continue;
        const argsText = callArgsText(m.index + m[0].length - 1);
        if (argsText === null || argsText.length > 800) continue;
        const args = splitTopLevel(argsText, ',').map((a) => a.trim());
        const nameIdx = m[1] === 'setAttributeNS' && args.length > 2 ? 1 : 0;
        const attr = args[nameIdx] !== undefined
          ? evalStrExpr(args[nameIdx]) : null;
        if (attr === null) continue;
        const name = attr.trim().toLowerCase();
        const valueExpr = args[nameIdx + 1];
        if (name === 'class' && valueExpr !== undefined) {
          classNamesOf(valueExpr)
            .forEach((n) => gateContext.htmlControlSelectors.add(`.${n}`));
        } else if (name === 'id' && valueExpr !== undefined) {
          const v = evalStrExpr(valueExpr);
          if (v && /^[\w-]+$/.test(v)) {
            gateContext.htmlControlSelectors.add(`#${v}`);
          }
        } else if (name.startsWith('data-')) {
          const entry = dataEntry(name,
            m[1] === 'toggleAttribute' && valueExpr === undefined
              ? "''" : valueExpr);
          if (entry) gateContext.controlAttributes.add(entry);
        }
      }
    }
    /* dataset.prop = value / dataset['prop'] = value. */
    for (const m of text.matchAll(/\s*(?:\?\.)?\.\s*dataset\s*(?:\?\.)?\s*(?:\.\s*([A-Za-z_$][\w$]*)|\[\s*([^\]]{1,80})\s*\])\s*(\+?=)(?!=)\s*([^\n;]{1,160})/g)) {
      const prop = m[1] !== undefined ? m[1] : evalStrExpr(m[2].trim());
      if (!prop) continue;
      const entry = datasetEntry(prop, splitTopLevel(m[4], ',')[0], m[3] === '+=');
      if (entry) noteAttributeReceiver(receiverBefore(m.index), entry);
    }
    /* classList.value = 'evil' (dot and bracket spellings). */
    for (const m of text.matchAll(cachedRegExp(
      String.raw`\s*(?:\?\.)?\.\s*classList\s*(?:\?\.)?\s*(?:\.\s*value|\[\s*(${STR_EXPR})\s*\])\s*\+?=(?!=)\s*(${STR_EXPR})`, 'g'))) {
      if (m[1] !== undefined && evalStrExpr(m[1]) !== 'value') continue;
      const receiver = receiverBefore(m.index);
      if (receiver) {
        noteReceiverTokens(receiver, classNamesOf(m[2]).map((n) => `.${n}`));
      }
    }
    /* setAttribute/toggleAttribute: data-* gates an attribute
     * selector; role/tabindex/onclick/contenteditable/draggable
     * make the receiver tappable. */
    const handleAttributeCall = (receiver, method, argsText) => {
      if (argsText === null || argsText.length > 800) return;
      const args = splitTopLevel(argsText, ',').map((a) => a.trim()).filter(Boolean);
      if (!args.length) return;
      const nameIdx = method === 'setAttributeNS' && args.length > 2 ? 1 : 0;
      const attr = args[nameIdx] !== undefined ? evalStrExpr(args[nameIdx]) : null;
      if (attr === null) return;
      const name = attr.trim().toLowerCase();
      const valueExpr = args[nameIdx + 1];
      if (name.startsWith('data-')) {
        if (method === 'toggleAttribute' && valueExpr !== undefined &&
            /^(false|0)$/.test(valueExpr)) return;
        const entry = dataEntry(name,
          method === 'toggleAttribute' && valueExpr === undefined ? "''" : valueExpr);
        if (entry) noteAttributeReceiver(receiver, entry);
      } else if (name === 'role') {
        const role = valueExpr !== undefined ? evalStrExpr(valueExpr) : null;
        if (role !== null && CONTROL_ROLES.has(role.trim().toLowerCase())) {
          noteTappableReceiver(receiver);
        }
      } else if (name === 'tabindex') {
        const value = valueExpr !== undefined ? evalStrExpr(valueExpr) : null;
        const numeric = value !== null ? Number(value)
          : valueExpr !== undefined && /^[+-]?[0-9]+$/.test(valueExpr)
            ? Number(valueExpr) : null;
        if (numeric !== null && numeric >= 0) noteTappableReceiver(receiver);
      } else if (['onclick', 'contenteditable', 'draggable'].includes(name)) {
        noteTappableReceiver(receiver);
      }
    };
    for (const m of text.matchAll(/\s*(?:\?\.)?\.\s*(setAttributeNS|setAttribute|toggleAttribute)\s*(?:\?\.)?\s*\(/g)) {
      handleAttributeCall(receiverBefore(m.index), m[1],
        callArgsText(m.index + m[0].length - 1));
    }
    for (const m of text.matchAll(/\s*(?:\?\.)?\s*\[\s*(['"`][^[\]]*?['"`](?:\s*\+\s*['"`][^[\]]*?['"`])*)\s*\]\s*(?:\?\.)?\s*\(/g)) {
      const names = evalStrExpr(m[1]);
      if (names === null) continue;
      if (['setAttribute', 'setAttributeNS', 'toggleAttribute'].includes(names)) {
        handleAttributeCall(receiverBefore(m.index), names,
          callArgsText(m.index + m[0].length - 1));
      } else if (names === 'addEventListener') {
        const argsText = callArgsText(m.index + m[0].length - 1);
        if (argsText === null) continue;
        const event = evalStrExpr(splitTopLevel(argsText, ',')[0].trim());
        if (event !== null && TAP_EVENTS.has(event.trim().toLowerCase())) {
          noteTappableReceiver(receiverBefore(m.index));
        }
      }
    }
    /* Direct tappability assignments: role, handler properties,
     * tabIndex, contentEditable, draggable (dot and bracket). */
    const handleTappableAssign = (receiver, prop, rhs) => {
      const value = String(rhs).trim();
      if (prop === 'role') {
        const role = evalStrExpr(splitTopLevel(value, ',')[0]);
        if (role !== null && CONTROL_ROLES.has(role.trim().toLowerCase())) {
          noteTappableReceiver(receiver);
        }
      } else if (prop === 'tabIndex') {
        const first = splitTopLevel(value, ',')[0].trim();
        const str = evalStrExpr(first);
        const numeric = str !== null ? Number(str)
          : /^[+-]?[0-9]+(?:\.[0-9]+)?$/.test(first) ? Number(first) : null;
        if (numeric !== null && numeric >= 0) noteTappableReceiver(receiver);
      } else if (prop === 'contentEditable') {
        if (/^(true|['"`](?:true|plaintext-only)?['"`])/.test(value)) {
          noteTappableReceiver(receiver);
        }
      } else if (prop === 'draggable') {
        if (/^true\b/.test(value)) noteTappableReceiver(receiver);
      } else if (!/^(null|undefined|false|0)\b/.test(value)) {
        noteTappableReceiver(receiver);
      }
    };
    for (const m of text.matchAll(/\s*(?:\?\.)?\.\s*(role|onclick|ondblclick|onpointerdown|onpointerup|onmousedown|onmouseup|ontouchstart|ontouchend|oncontextmenu|tabIndex|contentEditable|draggable)\s*=(?!=)\s*([^\n;]{1,160})/g)) {
      handleTappableAssign(receiverBefore(m.index), m[1], m[2]);
    }
    for (const m of text.matchAll(cachedRegExp(
      String.raw`\s*(?:\?\.)?\s*\[\s*(${STR_EXPR})\s*\]\s*=(?!=)\s*([^\n;]{1,160})`, 'g'))) {
      const prop = evalStrExpr(m[1]);
      if (prop !== null && ['role', 'onclick', 'ondblclick', 'onpointerdown',
        'onpointerup', 'onmousedown', 'onmouseup', 'ontouchstart', 'ontouchend',
        'oncontextmenu', 'tabIndex', 'contentEditable', 'draggable'].includes(prop)) {
        handleTappableAssign(receiverBefore(m.index), prop, m[2]);
      }
    }
    for (const m of text.matchAll(/\s*(?:\?\.)?\.\s*addEventListener\s*(?:\?\.)?\s*\(/g)) {
      const argsText = callArgsText(m.index + m[0].length - 1);
      if (argsText === null) continue;
      const event = evalStrExpr(splitTopLevel(argsText, ',')[0].trim());
      if (event !== null && TAP_EVENTS.has(event.trim().toLowerCase())) {
        noteTappableReceiver(receiverBefore(m.index));
      }
    }
    /* Object.assign/Reflect.set/defineProperty carrying the
     * same signals, a dataset entry, or classList.value. */
    const objectEntries = (objectText) => {
      const entries = [];
      let inner = String(objectText).trim();
      if (inner.startsWith('{') && inner.endsWith('}')) inner = inner.slice(1, -1);
      for (const raw of splitTopLevel(inner, ',')) {
        const entry = raw.trim();
        if (!entry) continue;
        if (entry.startsWith('...')) {
          const spread = entry.slice(3).trim();
          if (spread.startsWith('{') && spread.endsWith('}')) {
            entries.push(...objectEntries(spread));
          }
          continue;
        }
        const kv = entry.match(
          /^(?:([A-Za-z_$][\w$]*)|['"`]([^'"`]+)['"`]|\[\s*(['"`][^'"`]*['"`](?:\s*\+\s*['"`][^'"`]*['"`])*)\s*\])\s*:\s*([\s\S]*)$/);
        if (kv) {
          const key = kv[1] || kv[2] || evalStrExpr(kv[3]);
          if (key) entries.push([key, kv[4].trim()]);
          continue;
        }
        const getter = entry.match(
          /^get\s+(?:([A-Za-z_$][\w$]*)|['"`]([^'"`]+)['"`])\s*\(\s*\)\s*\{\s*return\s+([\s\S]*?);?\s*\}$/);
        if (getter) {
          entries.push([getter[1] || getter[2], getter[3].trim()]);
          continue;
        }
        if (/^[A-Za-z_$][\w$]*$/.test(entry)) entries.push([entry, entry]);
      }
      return entries;
    };
    const handleObjectWrite = (receiver, entries) => {
      const r = String(receiver || '').trim();
      /* An alias, container-slot or bracket-concat receiver
       * (const d = b.dataset; Object.assign(d, {evil:'1'}),
       * Object.assign(o.d, {evil:'1'}),
       * Object.assign(b['data'+'set'], {evil:'1'})) writes the
       * owner's attribute/class exactly like the direct
       * receiver. */
      const resolvedDataset = memberOwnersOf
        ? [...memberOwnersOf(r, 'dataset')] : [];
      const resolvedClassList = memberOwnersOf
        ? [...memberOwnersOf(r, 'classList')] : [];
      const datasetOwners = resolvedDataset.length ? resolvedDataset : null;
      const classListOwners = resolvedClassList.length
        ? resolvedClassList : null;
      for (let [prop, valueExpr] of entries) {
        /* A descriptor object {value: ..., writable: ...}
         * (defineProperties) carries its value one level in. */
        if (/^\{[\s\S]*\b(?:writable|enumerable|configurable)\s*:/.test(valueExpr)) {
          const descriptor = objectEntries(valueExpr)
            .find(([key]) => key === 'value');
          if (descriptor) valueExpr = descriptor[1];
        }
        if (datasetOwners) {
          const entry = datasetEntry(prop, valueExpr, false);
          if (entry) {
            datasetOwners.forEach((owner) => noteAttributeReceiver(owner, entry));
          }
        } else if (classListOwners) {
          if (prop === 'value') {
            classListOwners.forEach((owner) => noteReceiverTokens(owner,
              classNamesOf(valueExpr).map((n) => `.${n}`)));
          }
        } else if (['role', 'onclick', 'ondblclick', 'onpointerdown',
          'onpointerup', 'onmousedown', 'onmouseup', 'ontouchstart',
          'ontouchend', 'oncontextmenu', 'tabIndex', 'contentEditable',
          'draggable'].includes(prop)) {
          handleTappableAssign(r, prop, valueExpr);
        }
      }
    };
    for (const m of text.matchAll(/Object\s*\.\s*assign\s*\(/g)) {
      const argsText = callArgsText(m.index + m[0].length - 1);
      if (argsText === null || argsText.length > 800) continue;
      const args = splitTopLevel(argsText, ',').map((a) => a.trim());
      if (args.length < 2) continue;
      handleObjectWrite(args[0], args.slice(1).flatMap((a) => objectEntries(a)));
    }
    for (const m of text.matchAll(/Reflect\s*\.\s*set\s*\(/g)) {
      const argsText = callArgsText(m.index + m[0].length - 1);
      if (argsText === null || argsText.length > 800) continue;
      const args = splitTopLevel(argsText, ',').map((a) => a.trim());
      if (args.length < 3) continue;
      const prop = evalStrExpr(args[1]);
      if (prop !== null) handleObjectWrite(args[0], [[prop, args[2]]]);
    }
    for (const m of text.matchAll(/(?:Object|Reflect)\s*\.\s*(defineProperty|defineProperties)\s*\(/g)) {
      const argsText = callArgsText(m.index + m[0].length - 1);
      if (argsText === null || argsText.length > 800) continue;
      const args = splitTopLevel(argsText, ',').map((a) => a.trim());
      if (args.length < 2) continue;
      if (m[1] === 'defineProperties') {
        handleObjectWrite(args[0], objectEntries(args[1]));
        continue;
      }
      if (args.length < 3) continue;
      const prop = evalStrExpr(args[1]);
      const valueHit = args[2].match(/\bvalue\s*:\s*([^\n,}]{1,120})/);
      if (prop !== null && valueHit) handleObjectWrite(args[0], [[prop, valueHit[1].trim()]]);
    }
    /* Promote: a tappable variable's classes/ids/data attributes
     * are control selectors, and so are the tokens of a selector
     * it was found by. */
    for (const name of tappableVars) {
      if (varTokens.has(name)) {
        varTokens.get(name).forEach((t) => gateContext.htmlControlSelectors.add(t));
      }
      if (varAttributes.has(name)) {
        varAttributes.get(name).forEach((t) => gateContext.controlAttributes.add(t));
      }
      if (selectorVars.has(name)) promoteSelectorReceiver(
        `querySelector(${JSON.stringify(selectorVars.get(name))})`);
    }
    /* An element alias bound after the token scans (WeakMap/
     * Promise/generator/function delivery, a plain alias or a
     * container slot) is a control, so the class/id/data
     * tokens noted on it gate exactly like a created button's. */
    for (const name of controlVars) {
      if (varTokens.has(name)) {
        varTokens.get(name).forEach((t) => gateContext.htmlControlSelectors.add(t));
      }
      if (varAttributes.has(name)) {
        varAttributes.get(name).forEach((t) => gateContext.controlAttributes.add(t));
      }
    }
    for (const m of text.matchAll(/\b(animation|animationName|animationFillMode|animationIterationCount)\s*[:=]\s*['"`]([^'"`]+)['"`]/g)) {
      const prop = { animation: 'animation', animationName: 'animation-name',
        animationFillMode: 'animation-fill-mode',
        animationIterationCount: 'animation-iteration-count' }[m[1]];
      collectAnimationDecl(prop, m[2]);
    }
    for (const m of text.matchAll(/setProperty\s*\(\s*['"](animation(?:-name|-fill-mode|-iteration-count)?)['"]\s*,\s*['"`]([^'"`]+)['"`]/g)) {
      collectAnimationDecl(m[1], m[2]);
    }
    if (/\.\s*perspective\s*=(?!=)\s*(?!['"`]none['"`])/.test(text) ||
        /setProperty\s*\(\s*['"]perspective['"]\s*,\s*(?!['"`]none['"`])/.test(text) ||
        /['"`]perspective\s*:\s*(?!none\b)/.test(text)) {
      gateContext.perspectiveGlobal = true;
    }
  };
  for (const { text } of css) collectContext(text);
  for (const { text } of html) {
    for (const m of text.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/gi)) collectContext(m[1]);
    collectMarkup(text);
  }
  for (const { text } of js) collectJsContext(text);
  /* A class/id token markup or JS puts on a control is also a
   * class/id ATTRIBUTE value on that control, so an attribute
   * selector naming it ([class~="evil"], [*|id="evil"],
   * [class^="ev"]) gates a cap exactly like .evil / #evil.
   * Where a full class string carrying the token is known,
   * that full value is the entry, so [class="evil"] does not
   * claim a box classed "evil other"; a token with no known
   * full string (classList.add) is its own entry, fail-closed
   * on the exact-match operator. A plain div's class/id never
   * enters htmlControlSelectors, so it still passes, and a
   * value mismatch still passes by the operator semantics. */
  for (const token of gateContext.htmlControlSelectors) {
    if (token[0] === '.') {
      const name = token.slice(1);
      const fulls = [...gateContext.classFullValues]
        .filter((v) => v.split(/\s+/).includes(name));
      if (fulls.length) {
        fulls.forEach((v) => gateContext.controlAttributes.add(`class=${v}`));
      } else {
        gateContext.controlAttributes.add(`class=${name}`);
      }
    } else if (token[0] === '#') {
      gateContext.controlAttributes.add(`id=${token.slice(1)}`);
    }
  }
  /* Ancestor compounds: every compound before the subject in a
   * selector whose subject is a control (element/role, markup or
   * JS-built control class/id, cursor:pointer box) wraps that
   * control. */
  const splitCompounds = (selector) => {
    const parts = []; let depth = 0; let quote = null; let cur = '';
    for (const ch of selector) {
      if (quote) { cur += ch; if (ch === quote) quote = null; continue; }
      if (ch === '"' || ch === "'") { quote = ch; cur += ch; continue; }
      if (ch === '(' || ch === '[') depth++;
      if (ch === ')' || ch === ']') depth--;
      if (depth === 0 && (ch === ' ' || ch === '>' || ch === '+' || ch === '~')) {
        if (cur) parts.push(cur);
        cur = ''; continue;
      }
      cur += ch;
    }
    if (cur) parts.push(cur);
    return parts;
  };
  for (const part of allSelectorParts) {
    const compounds = splitCompounds(part);
    if (compounds.length < 2) continue;
    const subject = compounds[compounds.length - 1];
    const subjectControl = TAPPABLE_RE.test(stripRelationalPseudos(subject)) ||
      controlAttributeMatches(subject, gateContext.controlAttributes) ||
      [...gateContext.htmlControlSelectors].some((t) => compoundContains(subject, t)) ||
      [...gateContext.cursorSelectors].some((t) => compoundContains(subject, t) || part === t);
    if (!subjectControl) continue;
    for (const ancestor of compounds.slice(0, -1)) {
      gateContext.ancestorSelectors.add(ancestor);
      for (const m of ancestor.matchAll(/([.#])([\w-]+)/g)) {
        gateContext.ancestorTokens.add(`${m[1]}${m[2]}`);
      }
    }
  }
  if (gateContext.persistentSignal) {
    gateContext.animationNames.forEach((n) => gateContext.persistentKeyframes.add(n));
  }
  if (gateContext.varAnimation) {
    gateContext.keyframeNames.forEach((n) => gateContext.persistentKeyframes.add(n));
    gateContext.animationNames.forEach((n) => gateContext.persistentKeyframes.add(n));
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
  const passesJs = (text) => scanSources({ js: js(text), ...noAllow }).failures.length === 0;
  const passesHtml = (text) => scanSources({ html: html(text), ...noAllow }).failures.length === 0;
  const failsMixed = (cssText, jsText, htmlText) => scanSources({
    css: cssText ? css(cssText) : [], js: jsText ? js(jsText) : [],
    html: htmlText ? html(htmlText) : [], ...noAllow }).failures.length >= 1;
  const passesMixed = (cssText, jsText, htmlText) => scanSources({
    css: cssText ? css(cssText) : [], js: jsText ? js(jsText) : [],
    html: htmlText ? html(htmlText) : [], ...noAllow }).failures.length === 0;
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
    /* Fourth hostile round (review BLOCK on 67a3e3f): ancestor/
     * universal shrink, bracket style access, static imports,
     * JS-created control classes/cursor, split/var animation,
     * literal-provable JS values, floor removal, computed
     * loaders, and embedded-page/viewport shrink. */
    ['ancestor zoom/scale/transform/clip fails',
      failsCss('.wrap{zoom:.4}.wrap button{min-height:48px}') &&
      failsCss('.wrap{scale:.4}.wrap button{min-height:48px}') &&
      failsCss('.wrap{transform:scale(.4)}.wrap button{min-height:48px}') &&
      failsCss('.wrap{clip-path:inset(40%)}.wrap button{min-height:48px}')],
    ['universal/body/root shrink fails',
      failsCss('*{zoom:.4}') && failsCss('body{transform:scale(.4)}') &&
      failsCss(':root{scale:.4}') && failsCss('html{clip-path:inset(40%)}')],
    ['ancestor overflow-hidden cap fails, overflow alone passes',
      failsCss('.wrap{height:20px;overflow:hidden}.wrap button{min-height:48px}') &&
      failsCss('.wrap{overflow:hidden}.wrap{height:20px}.wrap button{min-height:48px}') &&
      passesCss('.wrap{overflow:hidden}.wrap button{min-height:48px}')],
    ['markup ancestor shrink fails',
      failsMixed('.wrap{transform:scale(.4)}', null, '<div class="wrap"><button>x</button></div>')],
    ['rotateX/rotateY foreshorten fails',
      failsCss('button{transform:rotateX(60deg);min-height:48px}') &&
      failsCss('.wrap{transform:rotateY(60deg)}.wrap button{min-height:48px}') &&
      failsCss('button{rotate:x 60deg}')],
    ['JS bracket style access fails',
      failsJs("el['style'].minHeight='20px'") &&
      failsJs("el['sty'+'le'].minHeight='20px'") &&
      failsJs("el?.['style']?.minHeight='20px'") &&
      failsJs("el['style']['minHeight']='20px'") &&
      failsJs("el[name].minHeight='20px'")],
    ['JS attributes.style.value fails',
      failsJs("el.attributes.style.value='height:20px'") &&
      failsJs("el.attributes['style'].value='height:20px'") &&
      failsJs("el.attributes.getNamedItem('style').value='height:20px'")],
    ['static import/export-from unscanned fails',
      failsJs("import x from './evil.js';") &&
      failsJs("import './evil.css';") &&
      failsJs("export {x} from './evil.js';") &&
      failsJs("export * from './evil.js';") &&
      passesJs("import x from './app.js';")],
    ['JS-created control class gates CSS cap',
      failsMixed('.evil{height:20px}', `b.innerHTML='<button class="evil">x</button>'`) &&
      failsMixed('.evil{height:20px}', "const b=document.createElement('button');b.classList.add('evil');") &&
      failsMixed('.evil{height:20px}', "const b=document.createElement('button');b.className='evil';")],
    ['JS cursor:pointer gates CSS cap',
      failsMixed('.evil{height:20px}', "const e=document.querySelector('.evil');e.style.cursor='pointer';") &&
      failsMixed('.evil{height:20px}', "const e=document.createElement('div');e.className='evil';e.style.cursor='pointer';")],
    ['split/var animation persistence fails',
      failsCss('button{animation:k 1s}button{animation-fill-mode:forwards}@keyframes k{to{transform:scale(.4)}}') &&
      failsCss('button{animation-name:k}button{animation-iteration-count:infinite}@keyframes k{to{zoom:.4}}') &&
      failsCss('button{animation:var(--a)}@keyframes k{to{transform:scale(.4)}}')],
    ['JS arithmetic literal values fail',
      failsJs("b.style.minHeight=(10+10)+'px'") &&
      failsJs("b.style.minHeight=10+10+'px'") &&
      failsJs("b.style.minHeight=20*1+'px'") &&
      failsJs("b.style.minHeight=30-10+'px'")],
    ['JS at/String.raw/Number literal values fail',
      failsJs("b.style.minHeight=['20px'].at(0)") &&
      failsJs("const a=['48px','20px'];b.style.minHeight=a.at(-1)") &&
      failsJs('b.style.minHeight=String.raw`20px`') &&
      failsJs("b.style.minHeight=Number(20)+'px'") &&
      failsJs("b.style.minHeight=parseInt('20',10)+'px'")],
    ['JS spread/bound setProperty fails',
      failsJs("b.style.setProperty(...['min-height','20px'])") &&
      failsJs("const args=['min-height','20px'];b.style.setProperty(...args)") &&
      failsJs("const sp=b.style.setProperty.bind(b.style);sp('min-height','20px')")],
    ['JS Object.assign computed-non-first/getter fails',
      failsJs("Object.assign(b.style,{color:'red',['minHeight']:'20px'})") &&
      failsJs("Object.assign(b.style,{get minHeight(){return '20px'}})") &&
      failsJs("const o={minHeight:'20px'};Object.assign(b.style,o)")],
    ['floor removal fails',
      failsJs("b.style.removeProperty('min-height')") &&
      failsJs("b.style.removeProperty(name)") &&
      failsJs("b.style.cssText=''") &&
      failsJs("b.style.minHeight=''") &&
      failsJs("sheet.disabled=true") &&
      failsJs("document.styleSheets[0].disabled=true") &&
      failsJs('sheet.deleteRule(0)') &&
      failsJs("b.removeAttribute('style')") &&
      passesJs("b.style.removeProperty('--x')") &&
      passesJs("const b=document.createElement('button');b.disabled=true")],
    ['computed fetch/XHR loaders fail, data endpoints pass',
      failsJs('fetch(name);') &&
      failsJs("fetch(name+'.css');") &&
      failsJs("const x=new XMLHttpRequest();x.open('GET',name);") &&
      passesJs("fetch('/catalog?url='+encodeURIComponent(u));") &&
      passesJs("fetch('vendor/dictionary/'+letter+'.json');")],
    ['setAttribute src computed fails, img passes',
      failsJs("const s=document.createElement('script');s.setAttribute('src',name);") &&
      failsJs("el.setAttribute('src',name);") &&
      failsJs("el.setAttribute('href','small.css');") &&
      passesJs("const i=document.createElement('img');i.setAttribute('src',name);")],
    ['bracket serviceWorker/eval and eval alias fail',
      failsJs("navigator['serviceWorker'].register('sw.js');") &&
      failsJs("navigator.serviceWorker['register'](name);") &&
      failsJs("window['eval'](code);") &&
      failsJs("globalThis['ev'+'al'](code);") &&
      failsJs('const e=eval;e(code);') &&
      failsJs('(0,eval)(code);')],
    ['setTimeout computed code fails, function passes',
      failsJs('setTimeout(code,0);') &&
      passesJs('function tick(){}setTimeout(tick,0);') &&
      passesJs('setTimeout(()=>tick(),0);')],
    ['base href fails', failsHtml('<base href="sub/">') &&
      failsHtml('<base href="https://example.com/">')],
    ['SVG circle/ellipse in a link fail',
      failsHtml('<a href="#"><svg><circle r="10"/></svg></a>') &&
      failsHtml('<a href="#"><svg><ellipse rx="10" ry="30"/></svg></a>') &&
      passesHtml('<a href="#"><svg><circle r="24"/></svg></a>')],
    ['iframe height attribute fails',
      failsHtml('<iframe height="20" src="about:blank"></iframe>')],
    ['Blob concat/items/bound payload fails',
      failsJs("new Blob(['button{height:'+'20px}'],{type:'text/css'});") &&
      failsJs("new Blob(['button{height:','20px}']);") &&
      failsJs("const parts=['button{height:20px}'];new Blob(parts);")],
    ['viewport initial-scale shrink fails',
      failsHtml('<meta name="viewport" content="width=device-width, initial-scale=0.5">') &&
      passesHtml('<meta name="viewport" content="width=device-width, initial-scale=1">') &&
      failsCss('@viewport{zoom:.5}')],
    /* Fifth hostile round (review BLOCK on 09f2f03, groups
     * 1/2/4/6/7): :has() ancestor shrink/clip/overflow, bracket
     * setProperty and Reflect.get style access, uppercase/
     * backtick createElement control classes, numeric toString
     * literal values, and cssText null/undefined clearing. */
    [':has() ancestor shrink/clip fails, non-control/sibling passes',
      failsCss('div:has(>button){zoom:.4}') &&
      failsCss('div:has(button){scale:.4}') &&
      failsCss('.w:has(>a){transform:scale(.4)}') &&
      failsCss('div:has(>button){clip-path:inset(40%)}') &&
      failsCss('div:has(>[role=button]){zoom:.4}') &&
      failsCss('div:has(>.btn){zoom:.4}') &&
      failsCss('div:has(>span,>button){zoom:.4}') &&
      passesCss('div:has(>span){zoom:.4}') &&
      passesCss('div:has(+button){zoom:.4}') &&
      passesCss('div:has(>:not(button)){zoom:.4}') &&
      passesCss('div:has(>button){zoom:1}')],
    [':has() ancestor overflow-hidden cap fails, overflow alone passes',
      failsCss('div:has(>button){height:20px;overflow:hidden}') &&
      failsCss('div:has(>button){overflow:hidden}div:has(>button){height:20px}') &&
      failsCss('div:has(>button){max-height:20px;overflow:clip}') &&
      passesCss('div:has(>button){overflow:hidden}')],
    ['JS bracket setProperty fails',
      failsJs("el['style']['setProperty']('min-height','20px')") &&
      failsJs("el.style['setProperty']('min-height','20px')") &&
      failsJs("el.style['set'+'Property']('min-height','20px')") &&
      failsJs('el.style[`setProperty`](\'min-height\',\'20px\')') &&
      failsJs("el?.['style']?.['setProperty']?.('min-height','20px')") &&
      failsJs("el.style['setProperty'](...['min-height','20px'])") &&
      failsJs("el['style']['removeProperty']('min-height')")],
    ['JS Reflect.get style access fails',
      failsJs("Reflect.get(el,'style').minHeight='20px'") &&
      failsJs("Reflect.get(el,'style')['minHeight']='20px'") &&
      failsJs("Reflect.get(el,'style').cssText='height:20px'") &&
      failsJs("const s=Reflect.get(el,'sty'+'le');s.minHeight='20px'") &&
      failsJs("const s=Reflect['get'](el,`style`);s.minHeight='20px'")],
    ['JS uppercase/backtick createElement control class gates CSS cap',
      failsMixed('.evil{height:20px}', "const b=document.createElement('BUTTON');b.className='evil';") &&
      failsMixed('.evil{height:20px}', 'const b=document.createElement(`button`);b.className=\'evil\';') &&
      failsMixed('.evil{height:20px}', "const b=document.createElement('Button');b.classList.add('evil');") &&
      failsMixed('#evil{height:20px}', 'const b=document.createElement(`BUTTON`);b.id=\'evil\';') &&
      failsMixed('.evil{height:20px}', "document.createElement('BUTTON').className='evil';") &&
      passesMixed('.evil{height:20px}', "const b=document.createElement('DIV');b.className='evil';")],
    ['JS numeric toString literal values fail, 48 passes',
      failsJs("b.style.minHeight=(20).toString()+'px'") &&
      failsJs("b.style.minHeight=20..toString()+'px'") &&
      failsJs("b.style.minHeight=20 .toString()+'px'") &&
      failsJs("b.style.setProperty('min-height',(20).toString()+'px')") &&
      failsJs("b.style.minHeight=(71).toString(16)+'px'") &&
      passesJs("b.style.minHeight=(48).toString()+'px'")],
    ['cssText null/undefined clearing fails',
      failsJs('b.style.cssText=null') &&
      failsJs('b.style.cssText=undefined') &&
      failsJs("b.style['cssText']=null") &&
      failsJs('const s=b.style;s.cssText=undefined') &&
      failsJs("b.setAttribute('style',null)") &&
      failsJs('Object.assign(b.style,{cssText:null})') &&
      failsJs('const x=null;b.style.cssText=x') &&
      failsJs('b.style.cssText=void 0') &&
      failsJs("b.style.cssText='null'")],
    /* Sixth hostile round (review BLOCK on fb574bf, groups
     * 1/2/4/6/7 spelling variants): :has() overflow pairing
     * across overlapping selector spellings, Reflect?.get and
     * backtick/optional bind setProperty aliases, receiver
     * spellings of createElement control vars, optional/bracket
     * numeric toString values, and void(0)/void 1/(null) cssText
     * clearing. */
    [':has() overflow split across selector spellings fails, sibling/non-control passes',
      failsCss('div:has(>button){overflow:hidden}div:has(button){height:20px}') &&
      failsCss('div:has(button){overflow:hidden}div:has(>button){height:20px}') &&
      failsCss('div:has( > button ){overflow:hidden}div:has(>button){height:20px}') &&
      failsCss('div:has(>button){overflow:hidden}DIV:has(>BUTTON){height:20px}') &&
      failsCss('.w:has(>button){overflow:hidden}.w:has(button){max-height:20px}') &&
      passesCss('div:has(+button){overflow:hidden}div:has(>button){height:20px}') &&
      passesCss('div:has(>span){overflow:hidden}div:has(span){height:20px}') &&
      passesCss('div:has(>button){overflow:hidden}div:has(button){min-height:48px}')],
    ['JS Reflect?.get and backtick bind setProperty alias fail',
      failsJs("Reflect?.get(el,'style').minHeight='20px'") &&
      failsJs("const s=Reflect?.get(el,'style');s.minHeight='20px'") &&
      failsJs("Reflect?.['get'](el,'style').minHeight='20px'") &&
      failsJs("Reflect.get?.(el,'style').cssText='height:20px'") &&
      failsJs("const sp=b.style[`setProperty`].bind(b.style);sp('min-height','20px')") &&
      failsJs("const sp=b.style.setProperty[`bind`](b.style);sp('min-height','20px')") &&
      failsJs("const sp=b.style[`setProperty`][`bind`](b.style);sp?.('min-height','20px')") &&
      failsJs("const sp=b.style.setProperty?.bind(b.style);sp('min-height','20px')")],
    ['JS createElement receiver spellings gate CSS cap, div passes',
      failsMixed('.evil{height:20px}', "const b=window.document.createElement('button');b.className='evil';") &&
      failsMixed('.evil{height:20px}', "const b=document?.createElement('button');b.className='evil';") &&
      failsMixed('.evil{height:20px}', "const b=document['createElement']('button');b.className='evil';") &&
      failsMixed('.evil{height:20px}', "const b=window.document?.['createElement']('button');b.classList.add('evil');") &&
      failsMixed('.evil{height:20px}', "const b=globalThis.document.createElement('button');b.className='evil';") &&
      failsMixed('.evil{height:20px}', "document['createElement']('button').className='evil';") &&
      passesMixed('.evil{height:20px}', "const b=window.document.createElement('div');b.className='evil';")],
    ['JS optional/bracket numeric toString values fail, 48 passes',
      failsJs("b.style.minHeight=(20).toString?.()+'px'") &&
      failsJs("b.style.minHeight=(20)['toString']()+'px'") &&
      failsJs('b.style.minHeight=(20)[`toString`]()+"px"') &&
      failsJs("b.style.minHeight=20..toString?.()+'px'") &&
      failsJs("b.style.setProperty('min-height',(20).toString?.()+'px')") &&
      passesJs("b.style.minHeight=(48).toString?.()+'px'") &&
      passesJs("b.style.minHeight=(48)['toString']()+'px'")],
    ['cssText void(0)/void 1/(null) clearing fails',
      failsJs('b.style.cssText=void(0)') &&
      failsJs('b.style.cssText=void 1') &&
      failsJs('b.style.cssText=(null)') &&
      failsJs('b.style.cssText=((null))') &&
      failsJs('b.style.cssText=(undefined)') &&
      failsJs('const x=void 1;b.style.cssText=x') &&
      failsJs("b.setAttribute('style',void(0))") &&
      failsJs('Object.assign(b.style,{cssText:void 1})') &&
      failsJs("b.style['cssText']=(null)") &&
      failsJs('b.style.minHeight=void(0)')],
    /* Seventh hostile round (review BLOCK on c62dd28, four
     * generalized groups): optional/bracket/concat/backtick
     * spellings of every style/DOM method including
     * bind/call/apply, document-alias createElement, numeric
     * toLocaleString/join/String/Number/toFixed literal values,
     * and cssText=false / any non-string clearing. Eight seeded
     * cases, two per group. */
    ['JS optional/bracket/concat/backtick setProperty fails',
      failsJs("b.style.setProperty?.('min-height','20px')") &&
      failsJs("b?.style?.setProperty?.('min-height','20px')") &&
      failsJs("b.style['set'+'Property']?.('min-height','20px')") &&
      failsJs('b.style[`set`+`Property`]?.(\'min-height\',\'20px\')') &&
      failsJs("b.style?.['setProperty']?.(...['min-height','20px'])") &&
      failsJs("b.style['set'+'Property'](...['min-height','20px'])") &&
      passesJs("b.style.setProperty?.('min-height','48px')")],
    ['JS optional/bracket/concat/backtick removeProperty/removeAttribute fails',
      failsJs("b.style.removeProperty?.('min-height')") &&
      failsJs("b.style['remove'+'Property']('min-height')") &&
      failsJs('b.style[`removeProperty`]?.(\'min-height\')') &&
      failsJs("b.removeAttribute?.('style')") &&
      failsJs("b['remove'+'Attribute']('style')") &&
      failsJs('b[`removeAttribute`]?.(\'style\')') &&
      failsJs("b.removeAttributeNS?.(null,'style')") &&
      failsJs("b['removeAttributeNS'](null,'style')") &&
      passesJs("b.style.removeProperty?.('--x')") &&
      passesJs("b.removeAttribute?.('title')")],
    ['JS bind/call/apply method chains fail',
      failsJs("b.style.setProperty.call?.(b.style,'min-height','20px')") &&
      failsJs("b.style.setProperty?.call(b.style,'min-height','20px')") &&
      failsJs("b.style.setProperty['ca'+'ll'](b.style,'min-height','20px')") &&
      failsJs('b.style.setProperty[`apply`]?.(b.style,[\'min-height\',\'20px\'])') &&
      failsJs("b.style.setProperty.bind(b.style)('min-height','20px')") &&
      failsJs("b.style.removeProperty.call(b.style,'min-height')") &&
      failsJs("b.removeAttribute?.call(b,'style')") &&
      failsJs("const rp=b.style.removeProperty.bind(b.style);rp('min-height')") &&
      failsJs("const ra=b['removeAttribute'].bind(b);ra('style')") &&
      failsJs("const sp=b.style.setProperty;sp.call(b.style,'min-height','20px')") &&
      failsJs("Reflect?.apply(b.style.setProperty,b.style,['min-height','20px'])") &&
      failsJs("Reflect['ap'+'ply'](b.style.removeProperty,b.style,['min-height'])") &&
      failsJs("Function.prototype.call.call(b.style.setProperty,b.style,'min-height','20px')")],
    ['JS document alias createElement control class gates CSS cap, div passes',
      failsMixed('.evil{height:20px}', "const d=document;const b=d.createElement('button');b.className='evil';") &&
      failsMixed('.evil{height:20px}', "const d=window.document;const b=d.createElement('button');b.classList.add('evil');") &&
      failsMixed('.evil{height:20px}', "let d;d=document;const b=d?.createElement('button');b.className='evil';") &&
      failsMixed('.evil{height:20px}', "const d=document,e=d;const b=e['createElement']('button');b.className='evil';") &&
      failsMixed('#evil{height:20px}', "const d=globalThis.document;const b=d.createElementNS(null,'button');b.id='evil';") &&
      failsMixed('.evil{height:20px}', "const w=window;const b=w.document.createElement('button');b.className='evil';") &&
      failsMixed('.evil{height:20px}', "const {document:d}=window;const b=d.createElement('button');b.className='evil';") &&
      passesMixed('.evil{height:20px}', "const d=document;const b=d.createElement('div');b.className='evil';")],
    ['JS createElement function alias gates CSS cap and loader, div passes',
      failsMixed('.evil{height:20px}', "const ce=document.createElement.bind(document);const b=ce('button');b.className='evil';") &&
      failsMixed('.evil{height:20px}', "const d=document;const ce=d.createElement.bind(d);const b=ce('button');b.className='evil';") &&
      failsMixed('.evil{height:20px}', "const {createElement:ce}=document;const b=ce('button');b.className='evil';") &&
      failsMixed('.evil{height:20px}', "const ce=document.createElement;ce('button').className='evil';") &&
      failsJs("const d=document;const s=d.createElement('script');s.src=name;") &&
      failsJs("const ce=document.createElement.bind(document);const s=ce('script');s.src=name;") &&
      passesMixed('.evil{height:20px}', "const ce=document.createElement.bind(document);const b=ce('div');b.className='evil';")],
    ['JS numeric toLocaleString/toFixed literal values fail, 48 passes',
      failsJs("b.style.minHeight=(20).toLocaleString()+'px'") &&
      failsJs("b.style.minHeight=(20)['toLocaleString']?.()+'px'") &&
      failsJs("b.style.minHeight=(20).toFixed()+'px'") &&
      failsJs("b.style.minHeight=(20).toFixed(0)+'px'") &&
      failsJs("b.style.minHeight=(20)['to'+'Fixed']?.()+'px'") &&
      failsJs("b.style.setProperty('min-height',(20).toFixed()+'px')") &&
      failsJs("b.style.minHeight=(20).toPrecision(2)+'px'") &&
      passesJs("b.style.minHeight=(48).toLocaleString()+'px'") &&
      passesJs("b.style.minHeight=(48).toFixed(0)+'px'")],
    ['JS numeric join/String/Number literal values fail, 48 passes',
      failsJs("b.style.minHeight=[2,0].join('')+'px'") &&
      failsJs("b.style.minHeight=['2',0]?.join('')+'px'") &&
      failsJs("b.style.minHeight=[20]['join']?.('')+'px'") &&
      failsJs("const a=[2,0];b.style.minHeight=a.join('')+'px'") &&
      failsJs("b.style.minHeight=String?.(20)+'px'") &&
      failsJs("b.style.minHeight=Number?.('20')+'px'") &&
      failsJs("b.style.minHeight=window.String(20)+'px'") &&
      failsJs("b.style.minHeight=globalThis['Number'](20)+'px'") &&
      failsJs("const s=String;b.style.minHeight=s(20)+'px'") &&
      passesJs("b.style.minHeight=[4,8].join('')+'px'") &&
      passesJs("b.style.minHeight=String?.(48)+'px'")],
    ['cssText false/any non-string clearing fails, string/computed passes',
      failsJs('b.style.cssText=false') &&
      failsJs('b.style.cssText=true') &&
      failsJs('b.style.cssText={}') &&
      failsJs('b.style.cssText=[]') &&
      failsJs('b.style.cssText=NaN') &&
      failsJs('b.style.cssText=Symbol()') &&
      failsJs('const x=false;b.style.cssText=x') &&
      failsJs('const x={};b.style.cssText=x') &&
      failsJs("b.setAttribute('style',false)") &&
      failsJs("b.setAttribute('style',{})") &&
      failsJs('Object.assign(b.style,{cssText:false})') &&
      failsJs("b.style['css'+'Text']={}") &&
      failsJs('b.style.minHeight=false') &&
      failsJs('b.style.minHeight={}') &&
      passesJs("b.style.cssText='min-height:48px'") &&
      passesJs('b.style.cssText=someVar')],
    /* Eighth hostile round (review BLOCK on 1833f9e, four
     * generalized groups): Function.prototype apply/call chains
     * and parenthesised method .call, document sources
     * (ownerDocument/nested destructure/object-prop/array/
     * IIFE/Reflect.get) and querySelector-family control
     * classes, numeric literal forms (BigInt/valueOf/radix/
     * separator/Math/slice/unary+/new String/flat join), and
     * :not/:is(:not) caps with :has() overflow subset pairing.
     * Eight seeded cases, two per group. */
    ['JS Function.prototype apply/call chains fail, 48 passes',
      failsJs("Function.prototype.apply.call(b.style.setProperty,b.style,['min-height','20px'])") &&
      failsJs("Function.prototype.call.apply(b.style.setProperty,[b.style,'min-height','20px'])") &&
      failsJs("Function.prototype.apply.apply(b.style.setProperty,[b.style,['min-height','20px']])") &&
      failsJs("Function.prototype.call.call.call(b.style.setProperty,b.style,'min-height','20px')") &&
      failsJs("Function['prototype']['apply']['call'](b.style.setProperty,b.style,['min-height','20px'])") &&
      failsJs("Function.prototype.apply.call(b.style.removeProperty,b.style,['min-height'])") &&
      failsJs("Function.prototype.call.apply(b.removeAttribute,[b,'style'])") &&
      failsJs("Function.prototype.call.bind(b.style.setProperty)(b.style,'min-height','20px')") &&
      passesJs("Function.prototype.apply.call(b.style.setProperty,b.style,['min-height','48px'])")],
    ['JS parenthesised method .call/.apply fails, 48 passes',
      failsJs("(b.style.setProperty).call(b.style,'min-height','20px')") &&
      failsJs("(b.style['setProperty']).call(b.style,'min-height','20px')") &&
      failsJs("((b.removeAttribute)).apply(b,['style'])") &&
      failsJs("const sp=b.style.setProperty;(sp).call(b.style,'min-height','20px')") &&
      failsJs("(b.setAttribute).call(b,'style','min-height:20px')") &&
      failsJs("const sp=b.style.setProperty.bind(b.style);(sp)('min-height','20px')") &&
      passesJs("(b.style.setProperty).call(b.style,'min-height','48px')") &&
      passesJs("(b.removeAttribute).apply(b,['title'])")],
    ['JS document-source createElement control class gates CSS cap, div passes',
      failsMixed('.evil{height:20px}', "const b=el.ownerDocument.createElement('button');b.className='evil';") &&
      failsMixed('.evil{height:20px}', "const d=el.ownerDocument;const b=d.createElement('button');b.className='evil';") &&
      failsMixed('.evil{height:20px}', "const {x:{document:d}}={x:window};const b=d.createElement('button');b.className='evil';") &&
      failsMixed('.evil{height:20px}', "const {document:{createElement:ce}}=window;const b=ce('button');b.className='evil';") &&
      failsMixed('.evil{height:20px}', "const o={d:document};const b=o.d.createElement('button');b.className='evil';") &&
      failsMixed('.evil{height:20px}', "const b={d:document}.d.createElement('button');b.className='evil';") &&
      failsMixed('.evil{height:20px}', "const [d]=[document];const b=d.createElement('button');b.className='evil';") &&
      failsMixed('.evil{height:20px}', "const a=[document];const b=a[0].createElement('button');b.className='evil';") &&
      failsMixed('.evil{height:20px}', "const b=(()=>document)().createElement('button');b.className='evil';") &&
      failsMixed('.evil{height:20px}', "((d)=>{const b=d.createElement('button');b.className='evil';})(document);") &&
      failsMixed('.evil{height:20px}', "((ce)=>{ce('button').className='evil';})(document.createElement.bind(document));") &&
      failsMixed('.evil{height:20px}', "const d=Reflect.get(window,'document');const b=d.createElement('button');b.className='evil';") &&
      failsMixed('.evil{height:20px}', "const ce=Reflect.get(document,'createElement');const b=ce.call(document,'button');b.className='evil';") &&
      failsJs("const s=el.ownerDocument.createElement('script');s.src=name;") &&
      passesMixed('.evil{height:20px}', "const b=el.ownerDocument.createElement('div');b.className='evil';")],
    ['JS querySelector-family control class gates CSS cap, div/span passes',
      failsMixed('.evil{height:20px}', "const b=document.querySelector('button');b.className='evil';") &&
      failsMixed('.evil{height:20px}', "document.querySelector('button').className='evil';") &&
      failsMixed('.evil{height:20px}', "const b=document.querySelectorAll('button')[0];b.className='evil';") &&
      failsMixed('.evil{height:20px}', "document.querySelectorAll('button')[0].classList.add('evil');") &&
      failsMixed('.evil{height:20px}', "for(const b of document.querySelectorAll('button'))b.className='evil';") &&
      failsMixed('.evil{height:20px}', "document.querySelectorAll('button').forEach(b=>b.className='evil');") &&
      failsMixed('.evil{height:20px}', "const b=document.getElementsByTagName('button')[0];b.className='evil';") &&
      failsMixed('.evil{height:20px}', "document.getElementsByTagName('BUTTON')[0].className='evil';") &&
      failsMixed('.evil{height:20px}', "const b=el.closest('button');b.className='evil';") &&
      failsMixed('.evil{height:20px}', "el.closest('button').className='evil';") &&
      failsMixed('.evil{height:20px}', "const b=document.querySelector('[role=button]');b.className='evil';") &&
      passesMixed('.evil{height:20px}', "const b=document.querySelector('div');b.className='evil';") &&
      passesMixed('.evil{height:20px}', "const b=document.getElementsByTagName('span')[0];b.className='evil';") &&
      passesMixed('.evil{height:20px}', "el.closest('div').className='evil';")],
    ['JS numeric BigInt/valueOf/radix/separator literal values fail, 48 passes',
      failsJs("b.style.minHeight=20n+'px'") &&
      failsJs("b.style.minHeight=BigInt(20)+'px'") &&
      failsJs("b.style.minHeight=(20).valueOf()+'px'") &&
      failsJs("b.style.minHeight=[20].toString()+'px'") &&
      failsJs("b.style.minHeight=0x14+'px'") &&
      failsJs("b.style.minHeight=0b10100+'px'") &&
      failsJs("b.style.minHeight=0o24+'px'") &&
      failsJs("b.style.minHeight=2_0+'px'") &&
      failsJs("const v=0x14;b.style.minHeight=v+'px'") &&
      passesJs("b.style.minHeight=48n+'px'") &&
      passesJs("b.style.minHeight=0x30+'px'")],
    ['JS Math/slice/unary/new String/flat-join literal values fail, 48 passes',
      failsJs("b.style.minHeight=Math.floor(20.9)+'px'") &&
      failsJs("b.style.minHeight=Math.min(48,20)+'px'") &&
      failsJs("b.style.minHeight=Math.round(20.4)+'px'") &&
      failsJs("const M=Math;b.style.minHeight=M.floor(20.9)+'px'") &&
      failsJs("const {floor}=Math;b.style.minHeight=floor(20.9)+'px'") &&
      failsJs("b.style.minHeight='x20y'.slice(1,3)+'px'") &&
      failsJs("b.style.minHeight='x20'.substring(1)+'px'") &&
      failsJs("const t='x20y';b.style.minHeight=t.slice(1,3)+'px'") &&
      failsJs("b.style.minHeight=+'20'+'px'") &&
      failsJs("b.style.minHeight=new String(20)+'px'") &&
      failsJs("b.style.minHeight=new String('20px')") &&
      failsJs("b.style.minHeight=[[2,0]].flat().join('')+'px'") &&
      failsJs("const a=[[2,0]];b.style.minHeight=a.flat().join('')+'px'") &&
      failsJs("b.style.minHeight='2,0'.split(',').join('')+'px'") &&
      passesJs("b.style.minHeight=Math.floor(48.9)+'px'") &&
      passesJs("b.style.minHeight='x48y'.slice(1,3)+'px'")],
    [':not/:is(:not) caps fail, non-control subjects pass',
      failsCss(':not(span){height:20px}') &&
      failsCss('*:not(span){height:20px}') &&
      failsCss(':is(:not(span)){height:20px}') &&
      failsCss(':where(:not(span)){height:20px}') &&
      failsCss(':not(button){height:20px}') &&
      failsCss(':is(div,:not(span)){height:20px}') &&
      failsCss(':not(span){zoom:.4}') &&
      passesCss('div:not(span){height:20px}') &&
      passesCss('span:not(.x){height:20px}') &&
      passesCss(':is(span,div){height:20px}') &&
      passesCss(':not(button,input,select,textarea,summary,details,label,legend,option,area,a,iframe,object,embed,frame){height:20px}') &&
      passesCss(':not(span){height:48px}')],
    [':has() overflow subset pairing fails, non-control/sibling passes',
      failsCss('div:has(>button,>span){overflow:hidden}div:has(>button){height:20px}') &&
      failsCss('div:has(>button){overflow:hidden}div:has(>button,>span){height:20px}') &&
      failsCss('.w:has(button,a){overflow:hidden}.w:has(>button){height:20px}') &&
      failsCss('div:has(>button){overflow:hidden}div:has(>button.primary){height:20px}') &&
      passesCss('div:has(>span,>p){overflow:hidden}div:has(>span){height:20px}') &&
      passesCss('div:has(+button){overflow:hidden}div:has(>button){height:20px}') &&
      passesCss('div:has(>button,>span){overflow:hidden}div:has(>button){min-height:48px}')],
    /* Ninth hostile round (review BLOCK on be49ab6, five
     * generalized groups): audio/video[controls] tappable,
     * setProperty/minHeight keyword floor removal, style-object
     * sources (array/object/IIFE/bound alias) and style-element
     * innerHTML, literal values (Number.parseInt/parseFloat,
     * concat, object member, bitwise, Array.of join, unescape,
     * JSON.parse, Object.values/entries), and template-interp
     * createElement/classList, className concat, setAttributeNS
     * class, getElementById/ClassName markup-button classes.
     * Ten seeded cases, two per group. */
    ['audio/video[controls] caps fail, bare media passes',
      failsCss('audio[controls]{height:20px}') &&
      failsCss('video[controls]{max-height:20px}') &&
      failsCss('[controls]{height:20px}') &&
      failsCss('audio[controls]{zoom:.4}') &&
      failsCss(':is(video[controls]){height:20px}') &&
      passesCss('audio{height:20px}') &&
      passesCss('video{height:20px}') &&
      passesCss('audio[controls]{min-height:48px}')],
    ['media controls markup/inline/created classes fail',
      failsHtml('<audio controls style="height:20px"></audio>') &&
      failsHtml('<video controls height="20"></video>') &&
      failsMixed('.evil{height:20px}', null, '<audio controls class="evil"></audio>') &&
      failsMixed('.evil{height:20px}', "const a=document.createElement('audio');a.controls=true;a.className='evil';") &&
      failsMixed('.evil{height:20px}', "const a=document.createElement('video');a.setAttribute('controls','');a.className='evil';") &&
      passesMixed('.evil{height:20px}', null, '<audio class="evil"></audio>')],
    ['JS setProperty min-size keyword removal fails, cap keyword passes',
      failsJs("b.style.setProperty('min-height','unset')") &&
      failsJs("b.style.setProperty('min-height','initial')") &&
      failsJs("b.style.setProperty('min-width','auto')") &&
      failsJs("b.style.setProperty('min-height','revert')") &&
      failsJs("b.style.setProperty('min-height','')") &&
      passesJs("b.style.setProperty('height','unset')") &&
      passesJs("b.style.setProperty('max-height','none')") &&
      passesJs("b.style.setProperty('min-height','48px')")],
    ['JS minHeight keyword removal direct/object/cssText fails',
      failsJs("b.style.minHeight='unset'") &&
      failsJs("b.style.minWidth='initial'") &&
      failsJs("Object.assign(b.style,{minHeight:'unset'})") &&
      failsJs("const s={minHeight:'unset'};") &&
      failsJs("b.style.cssText='min-height:unset'") &&
      failsJs("const s=b.style;s.minHeight='auto'") &&
      passesJs("b.style.height='unset'") &&
      passesJs("b.style.minHeight='48px'")],
    ['JS style-object array/object/bound sources fail, non-style passes',
      failsJs("[b.style][0].minHeight='20px'") &&
      failsJs("({s:b.style}).s.minHeight='20px'") &&
      failsJs("({s:b.style})['s'].minHeight='20px'") &&
      failsJs("const a=[b.style];a[0].minHeight='20px'") &&
      failsJs("const o={s:b.style};o.s.minHeight='20px'") &&
      failsJs("const [s]=[b.style];s.minHeight='20px'") &&
      failsJs("const {s}=({s:b.style});s.minHeight='20px'") &&
      failsJs("const a=[b.style];const [s]=a;s.minHeight='20px'") &&
      passesJs("const a=[x];a[0].minHeight='20px'") &&
      passesJs("[b.style][0].minHeight='48px'")],
    ['JS style-object IIFE param and style-element innerHTML fail',
      failsJs("((s)=>{s.minHeight='20px'})(b.style)") &&
      failsJs("((s)=>s.minHeight='20px')(b.style)") &&
      failsJs("(function(s){s.minHeight='20px'})(b.style)") &&
      failsJs("const s=document.createElement('style');s.innerHTML='button{height:20px}';document.head.append(s)") &&
      failsJs("const s=document.createElement('style');s.innerText='button{height:20px}'") &&
      passesJs("((s)=>{s.minHeight='48px'})(b.style)") &&
      passesJs("const s=document.createElement('style');s.innerHTML='button{min-height:48px}'")],
    ['JS Number.parse/concat/object-member literal values fail, 48 passes',
      failsJs("b.style.minHeight=Number.parseInt('20')+'px'") &&
      failsJs("b.style.minHeight=Number.parseFloat('20')+'px'") &&
      failsJs("b.style.minHeight=Number['parseInt']('20')+'px'") &&
      failsJs("b.style.minHeight='20'.concat('px')") &&
      failsJs("b.style.minHeight='2'.concat('0','px')") &&
      failsJs("b.style.minHeight=({v:'20px'}).v") &&
      failsJs("b.style.minHeight=({v:'20px'})['v']") &&
      failsJs("b.style.minHeight=({a:{v:'20px'}}).a.v") &&
      passesJs("b.style.minHeight=Number.parseInt('48')+'px'") &&
      passesJs("b.style.minHeight='48'.concat('px')")],
    ['JS bitwise/Array.of/unescape/JSON/Object literal values fail, 48 passes',
      failsJs("b.style.minHeight=(20|0)+'px'") &&
      failsJs("b.style.minHeight=(20&31)+'px'") &&
      failsJs("b.style.minHeight=(5<<2)+'px'") &&
      failsJs("b.style.minHeight=~-21+'px'") &&
      failsJs("b.style.minHeight=Array.of(2,0).join('')+'px'") &&
      failsJs("b.style.minHeight=Array.from('20').join('')+'px'") &&
      failsJs("b.style.minHeight=unescape('%32%30px')") &&
      failsJs('b.style.minHeight=JSON.parse(\'"20px"\')') &&
      failsJs("b.style.minHeight=JSON.parse('20')+'px'") &&
      failsJs("b.style.minHeight=Object.values({v:'20px'})[0]") &&
      failsJs("b.style.minHeight=Object.entries({v:'20px'})[0][1]") &&
      passesJs("b.style.minHeight=(48|0)+'px'") &&
      passesJs("b.style.minHeight=Array.of(4,8).join('')+'px'")],
    ['JS template-interp createElement/classList and className concat gate CSS cap',
      failsMixed('.evil{height:20px}', "const b=document.createElement(`but${'ton'}`);b.className='evil';") &&
      failsMixed('.evil{height:20px}', "const b=document.createElement('button');b.classList.add(`ev${'il'}`);") &&
      failsMixed('.evil{height:20px}', "const b=document.createElement('button');b.className='ev'+'il';") &&
      failsMixed('.evil{height:20px}', "document.createElement(`but${'ton'}`).className='ev'+'il';") &&
      passesMixed('.evil{height:20px}', "const b=document.createElement(`di${'v'}`);b.className='evil';")],
    ['JS setAttributeNS class and markup id/class lookup gate CSS cap',
      failsMixed('.evil{height:20px}', "const b=document.createElement('button');b.setAttributeNS(null,'class','evil');") &&
      failsMixed('.evil{height:20px}', "document.getElementById('go').className='evil';", '<button id="go">x</button>') &&
      failsMixed('.evil{height:20px}', "document.getElementsByClassName('go')[0].className='evil';", '<button class="go">x</button>') &&
      failsMixed('.evil{height:20px}', "const b=document.getElementById('go');b.classList.add('evil');", '<button id="go">x</button>') &&
      failsMixed('.evil{height:20px}', "const b=document.querySelector('#go');b.className='evil';", '<button id="go">x</button>') &&
      passesMixed('.evil{height:20px}', "document.getElementById('go').className='evil';", '<div id="go">x</div>')],
    /* Tenth hostile round (review BLOCK on 7b1203d, six
     * generalized groups): toggleAttribute/setAttribute CONTROLS
     * case/setAttributeNS controls and area coords size; cssText
     * min inherit; nested style containers (Map/Set/Array.from/
     * at/pop/IIFE return/ternary/or/nullish/comma) and style
     * append/replaceChildren; structuredClone/spread object/
     * Reflect.get literal values; Object.assign/Reflect.set/
     * defineProperty className and document.links; location
     * data:text/html payload scan. Twelve seeded cases, two
     * per group. */
    ['media controls toggle/setAttribute case/NS gate CSS cap, bare passes',
      failsMixed('.evil{height:20px}', "const a=document.createElement('audio');a.toggleAttribute('controls');a.className='evil';") &&
      failsMixed('.evil{height:20px}', "const a=document.createElement('video');a.toggleAttribute('CONTROLS',true);a.className='evil';") &&
      failsMixed('.evil{height:20px}', "const a=document.createElement('audio');a.setAttribute('CONTROLS','');a.className='evil';") &&
      failsMixed('.evil{height:20px}', "const a=document.createElement('audio');a.setAttributeNS(null,'controls','');a.className='evil';") &&
      failsMixed('.evil{height:20px}', "const a=document.createElement('video');a.setAttributeNS(null,'CONTROLS','');a.className='evil';") &&
      failsMixed('.evil{height:20px}', "const a=document.createElement('audio');Object.assign(a,{controls:true});a.className='evil';") &&
      passesMixed('.evil{height:20px}', "const a=document.createElement('audio');a.className='evil';")],
    ['area coords rect/circle/poly size fails, 48/no-href passes',
      failsHtml('<map name="m"><area shape="rect" coords="0,0,20,20" href="#x"></map>') &&
      failsHtml('<area shape="circle" coords="10,10,10" href="#x">') &&
      failsHtml('<area shape="poly" coords="0,0,20,0,20,20,0,20" href="#x">') &&
      failsHtml('<area coords="0,0,20,60" href="#x">') &&
      failsMixed('.evil{height:20px}', null, '<area coords="0,0,60,60" href="#x" class="evil">') &&
      failsJs("const a=document.createElement('area');a.shape='rect';a.coords='0,0,20,20';a.href='#x';") &&
      failsJs("const a=document.createElement('area');a.setAttribute('coords','0,0,20,20');") &&
      failsJs("const a=document.createElement('area');Object.assign(a,{shape:'circle',coords:'24,24,10'});") &&
      passesHtml('<area shape="rect" coords="0,0,48,48" href="#x">') &&
      passesHtml('<area shape="circle" coords="24,24,24" href="#x">') &&
      passesHtml('<area shape="rect" coords="0,0,20,20">')],
    ['cssText min inherit/keyword floor removal fails, 48 passes',
      failsJs("b.style.cssText='min-height:inherit'") &&
      failsJs("b.style.cssText='min-width:inherit'") &&
      failsJs("b.style.cssText='min-height:inherit !important'") &&
      failsJs("b.setAttribute('style','min-height:inherit')") &&
      failsJs("b.style.cssText='min-height:min-content'") &&
      passesJs("b.style.cssText='min-height:48px'") &&
      passesJs("b.style.cssText='height:unset'")],
    ['cssText all inherit and direct min inherit fail, redeclared passes',
      failsJs("b.style.cssText='all:inherit'") &&
      failsCss('button{all:inherit}') &&
      failsJs("b.style.minHeight='inherit'") &&
      failsJs("b.style.setProperty('min-height','inherit')") &&
      passesCss('button{all:inherit;min-height:48px}')],
    ['JS style Map/Set/Array.from/at/pop containers fail, non-style passes',
      failsJs("new Map([['s',b.style]]).get('s').minHeight='20px'") &&
      failsJs("const m=new Map([['s',b.style]]);m.get('s').minHeight='20px'") &&
      failsJs("const m=new Map();m.set('s',b.style);m.get('s').minHeight='20px'") &&
      failsJs("[...new Set([b.style])][0].minHeight='20px'") &&
      failsJs("const s=new Set([b.style]);[...s][0].minHeight='20px'") &&
      failsJs("new Set([b.style]).values().next().value.minHeight='20px'") &&
      failsJs("Array.from([b.style])[0].minHeight='20px'") &&
      failsJs("Array.from(new Set([b.style]))[0].minHeight='20px'") &&
      failsJs("[b.style].at(0).minHeight='20px'") &&
      failsJs("[b.style].pop().minHeight='20px'") &&
      failsJs("[b.style].shift().cssText='height:20px'") &&
      failsJs("const a=[b.style];a.pop().minHeight='20px'") &&
      failsJs("const a=[b.style];a.at(-1).minHeight='20px'") &&
      passesJs("const a=[x];a.pop().minHeight='20px'") &&
      passesJs("[b.style].pop().minHeight='48px'")],
    ['JS style IIFE-return/ternary/or/nullish/comma/nested and append fail',
      failsJs("(()=>b.style)().minHeight='20px'") &&
      failsJs("(()=>{return b.style})().minHeight='20px'") &&
      failsJs("((s)=>s)(b.style).minHeight='20px'") &&
      failsJs("(true?b.style:b.style).minHeight='20px'") &&
      failsJs("(b.style||b.style).minHeight='20px'") &&
      failsJs("(b.style??b.style).minHeight='20px'") &&
      failsJs("(0,b.style).minHeight='20px'") &&
      failsJs("[[b.style]][0][0].minHeight='20px'") &&
      failsJs("({a:{s:b.style}}).a.s.minHeight='20px'") &&
      failsJs("const a=[[b.style]];a[0][0].minHeight='20px'") &&
      failsJs("const s=document.createElement('style');s.append('button{height:20px}')") &&
      failsJs("const s=document.createElement('style');s.replaceChildren('button{height:20px}')") &&
      failsJs("const s=document.createElement('style');s.prepend('button{height:20px}')") &&
      passesJs("(()=>b.style)().minHeight='48px'") &&
      passesJs("const s=document.createElement('style');s.append('button{min-height:48px}')")],
    ['JS structuredClone literal values fail, 48 passes',
      failsJs("b.style.minHeight=structuredClone('20px')") &&
      failsJs("b.style.minHeight=structuredClone({v:'20px'}).v") &&
      failsJs("b.style.minHeight=structuredClone([2,0]).join('')+'px'") &&
      failsJs("const o=structuredClone({v:'20px'});b.style.minHeight=o.v") &&
      failsJs("b.style.cssText=structuredClone('min-height:20px')") &&
      passesJs("b.style.minHeight=structuredClone('48px')")],
    ['JS spread object/array and Reflect.get literal values fail, 48 passes',
      failsJs("b.style.minHeight=({...{v:'20px'}}).v") &&
      failsJs("Object.assign(b.style,{...{minHeight:'20px'}})") &&
      failsJs("b.style.minHeight=[...'20'].join('')+'px'") &&
      failsJs("const o={...{v:'20px'}};b.style.minHeight=o.v") &&
      failsJs("b.style.minHeight=Reflect.get({v:'20px'},'v')") &&
      failsJs("b.style.minHeight=Reflect.get(['20px'],0)") &&
      failsJs("const o={v:'20px'};b.style.minHeight=Reflect.get(o,'v')") &&
      passesJs("b.style.minHeight=Reflect.get({v:'48px'},'v')") &&
      passesJs("b.style.minHeight=({...{v:'48px'}}).v")],
    ['JS Object.assign/Reflect.set/defineProperty className gate CSS cap',
      failsMixed('.evil{height:20px}', "const b=document.createElement('button');Object.assign(b,{className:'evil'});") &&
      failsMixed('.evil{height:20px}', "const b=document.createElement('button');Reflect.set(b,'className','evil');") &&
      failsMixed('.evil{height:20px}', "const b=document.createElement('button');Object.defineProperty(b,'className',{value:'evil'});") &&
      failsMixed('.evil{height:20px}', "const b=document.createElement('button');Reflect.defineProperty(b,'className',{value:'evil'});") &&
      failsMixed('.evil{height:20px}', "const b=document.createElement('button');Object.defineProperties(b,{className:{value:'evil'}});") &&
      passesMixed('.evil{height:20px}', "const b=document.createElement('div');Object.assign(b,{className:'evil'});")],
    ['JS document.links class assignment gates CSS cap',
      failsMixed('.evil{height:20px}', "document.links[0].className='evil';") &&
      failsMixed('.evil{height:20px}', "document.links.item(0).className='evil';") &&
      failsMixed('.evil{height:20px}', "for(const l of document.links)l.className='evil';") &&
      failsMixed('.evil{height:20px}', "const l=document.links[0];l.className='evil';") &&
      failsMixed('.evil{height:20px}', "Object.assign(document.links[0],{className:'evil'});") &&
      failsMixed('.evil{height:20px}', "document.links[0].classList.add('evil');")],
    ['JS location data:text/html payload scan fails, 48 passes',
      failsJs('location=\'data:text/html,<button style="height:20px">x</button>\'') &&
      failsJs("location.href='data:text/html,<style>button{height:20px}</style>'") &&
      failsJs('location.assign(\'data:text/html,<button style="height:20px">\')') &&
      failsJs("window.location='data:text/html,<button style=\"height:20px\">'") &&
      passesJs('location=\'data:text/html,<button style="min-height:48px">x</button>\'') &&
      passesJs("location='https://example.com/'")],
    ['JS location data payload encoded/base64/replace/open scan fails',
      failsJs("location.replace('data:text/html,%3Cbutton%20style%3D%22height%3A20px%22%3E')") &&
      failsJs("location='data:text/html;base64,PGJ1dHRvbiBzdHlsZT0iaGVpZ2h0OjIwcHgiPg=='") &&
      failsJs('window.open(\'data:text/html,<button style="height:20px">\')') &&
      failsHtml('<a href="data:text/html,%3Cbutton%20style%3D%22height%3A20px%22%3E">x</a>')],
    /* Eleventh hostile round (review BLOCK on 82a9ed2, seven
     * generalized groups): JS role/onclick/addEventListener/
     * tabIndex tappability gates a class cap; dataset/
     * setAttribute data-* gates an attribute selector;
     * classList.value; identifier unicode escapes on DOM/style
     * members; sheet.addRule; SVG path/polygon/line in a link;
     * legend subject. Fourteen seeded cases, two per group. */
    ['JS role/onclick tappability gates CSS cap, plain div passes',
      failsMixed('.evil{height:20px}', "const b=document.createElement('div');b.className='evil';b.role='button';") &&
      failsMixed('.evil{height:20px}', "const b=document.createElement('div');b.setAttribute('role','button');b.className='evil';") &&
      failsMixed('.evil{height:20px}', "const b=document.createElement('div');b.className='evil';b.onclick=()=>{};") &&
      failsMixed('.evil{height:20px}', "b.className='evil';b['onclick']=handler;") &&
      failsMixed('.evil{height:20px}', "document.querySelector('.evil').onclick=()=>{};") &&
      failsMixed('.evil{height:20px}', "const b=document.querySelector('.evil');b.setAttribute('role','tab');") &&
      failsMixed('.evil{height:20px}', "const b=document.createElement('div');Object.assign(b,{role:'button',className:'evil'});") &&
      passesMixed('.evil{height:20px}', "const b=document.createElement('div');b.className='evil';") &&
      passesMixed('.evil{height:20px}', "const b=document.createElement('div');b.className='evil';b.onclick=null;") &&
      passesMixed('.evil{height:20px}', "const b=document.createElement('div');b.className='evil';b.role='note';")],
    ['JS addEventListener/tabIndex tappability gates CSS cap, -1 passes',
      failsMixed('.evil{height:20px}', "const b=document.createElement('div');b.className='evil';b.addEventListener('click',()=>{});") &&
      failsMixed('.evil{height:20px}', "document.querySelector('.evil').addEventListener('pointerdown',handler);") &&
      failsMixed('.evil{height:20px}', "const b=document.createElement('div');b.className='evil';b['addEventListener']('touchstart',handler);") &&
      failsMixed('.evil{height:20px}', "const b=document.createElement('div');b.className='evil';b.tabIndex=0;") &&
      failsMixed('.evil{height:20px}', "const b=document.createElement('div');b.className='evil';b.setAttribute('tabindex','0');") &&
      failsMixed('.evil{height:20px}', "const b=document.createElement('div');b.className='evil';Object.assign(b,{tabIndex:0});") &&
      passesMixed('.evil{height:20px}', "const b=document.createElement('div');b.className='evil';b.tabIndex=-1;") &&
      passesMixed('.evil{height:20px}', "const b=document.createElement('div');b.className='evil';b.addEventListener('mouseover',handler);")],
    ['JS dataset data-* gates attribute selector, div/value mismatch passes',
      failsMixed('[data-evil]{height:20px}', "const b=document.createElement('button');b.dataset.evil='1';") &&
      failsMixed('[data-mode="on"]{height:20px}', "const b=document.createElement('button');b.dataset.mode='on';") &&
      failsMixed('[data-evil-mode="on"]{height:20px}', "const b=document.createElement('button');b.dataset.evilMode='on';") &&
      failsMixed('.x[data-evil]{height:20px}', "const b=document.createElement('button');b.dataset['evil']='1';") &&
      failsMixed('[data-mode~=on]{height:20px}', "const b=document.createElement('button');Object.assign(b.dataset,{mode:'on off'});") &&
      failsMixed('[data-evil]{height:20px}', null, '<button data-evil>x</button>') &&
      passesMixed('[data-evil]{height:20px}', "const b=document.createElement('div');b.dataset.evil='1';") &&
      passesMixed('[data-mode="off"]{height:20px}', "const b=document.createElement('button');b.dataset.mode='on';")],
    ['JS setAttribute data-* gates attribute selector, computed value fails closed',
      failsMixed('[data-evil]{height:20px}', "const b=document.createElement('button');b.setAttribute('data-evil','');") &&
      failsMixed('[data-mode="on"]{height:20px}', "const b=document.createElement('button');b.setAttributeNS(null,'data-mode','on');") &&
      failsMixed('[data-evil]{height:20px}', "const b=document.createElement('button');b.toggleAttribute('data-evil');") &&
      failsMixed('[data-mode="on"]{height:20px}', "const b=document.createElement('button');b.setAttribute('data-mode',mode);") &&
      failsMixed('[data-evil]{height:20px}', "document.querySelector('button').setAttribute('data-evil','1');") &&
      failsMixed('[data-evil]{height:20px}', "const b=document.createElement('div');b.className='x';b.onclick=()=>{};b.dataset.evil='1';") &&
      passesMixed('[data-evil]{height:20px}', "const b=document.createElement('div');b.setAttribute('data-evil','');")],
    ['JS classList.value gates CSS cap, div passes',
      failsMixed('.evil{height:20px}', "const b=document.createElement('button');b.classList.value='evil';") &&
      failsMixed('.evil{height:20px}', "document.createElement('button').classList.value='evil';") &&
      failsMixed('.evil{height:20px}', "const b=document.querySelector('button');b.classList.value+=' evil';") &&
      failsMixed('.evil{height:20px}', "const b=document.createElement('button');b.classList['value']='evil';") &&
      passesMixed('.evil{height:20px}', "const b=document.createElement('div');b.classList.value='evil';")],
    ['JS classList.value object/chain forms gate CSS cap',
      failsMixed('.evil{height:20px}', "const b=document.createElement('button');Object.assign(b.classList,{value:'evil'});") &&
      failsMixed('.evil{height:20px}', "const b=document.createElement('button');Reflect.set(b.classList,'value','evil');") &&
      failsMixed('.evil{height:20px}', "document.links[0].classList.value='evil';") &&
      failsMixed('.evil{height:20px}', "const b=document.createElement('div');b.classList.value='evil';b.addEventListener('click',handler);")],
    ['JS identifier unicode escapes on style members fail, string passes',
      failsJs("b.styl\\u0065.minHeight='20px'") &&
      failsJs("b.styl\\u{65}.minHeight='20px'") &&
      failsJs("b.style.min\\u0048eight='20px'") &&
      failsJs("b.style.set\\u0050roperty('min-height','20px')") &&
      failsJs("const \\u0062=document.createElement('button');b.style.height='20px';") &&
      passesJs("b.styl\\u0065.minHeight='48px'") &&
      passesJs("const label='styl\\u0065.minHeight';")],
    ['JS identifier unicode escapes on DOM members gate CSS cap',
      failsMixed('.evil{height:20px}', "const b=document.create\\u0045lement('button');b.className='evil';") &&
      failsMixed('.evil{height:20px}', "const b=document.createElement('button');b.class\\u004cist.add('evil');") &&
      failsMixed('.evil{height:20px}', "const b=document.createElement('div');b.className='evil';b.add\\u0045ventListener('click',handler);") &&
      failsMixed('[data-evil]{height:20px}', "const b=document.createElement('button');b.datas\\u0065t.evil='1';") &&
      failsMixed('.evil{height:20px}', "const b=document.createElement('div');b.className='evil';b.tab\\u0049ndex=0;")],
    ['JS sheet.addRule selector/declarations fail, 48/non-control passes',
      failsJs("sheet.addRule('button','height:20px')") &&
      failsJs("document.styleSheets[0].addRule('button','height:20px',0)") &&
      failsJs("sheet.addRule('.btn','max-height:20px')") &&
      passesJs("sheet.addRule('button','min-height:48px')") &&
      passesJs("sheet.addRule('.glyph','height:20px')")],
    ['JS sheet.addRule bracket/alias/bound forms fail',
      failsJs("sheet['addRule']('button','height:20px')") &&
      failsJs("sheet['add'+'Rule']('button','height:20px')") &&
      failsJs("sheet?.addRule('button','height:20px')") &&
      failsJs("const sel='button';const decl='height:20px';sheet.addRule(sel,decl)") &&
      failsJs("const ar=sheet.addRule.bind(sheet);ar('button','height:20px')")],
    ['SVG path/polygon in a link fail, 48 passes',
      failsHtml('<a href="#"><svg><path d="M0 0h20v20H0z"/></svg></a>') &&
      failsHtml('<a href="#"><svg><path d="M0 0 L20 0 L20 20 L0 20 Z"/></svg></a>') &&
      failsHtml('<a href="#"><svg><polygon points="0,0 20,0 20,20 0,20"/></svg></a>') &&
      failsHtml('<button><svg><polygon points="0 0, 60 0, 60 20, 0 20"/></svg></button>') &&
      passesHtml('<a href="#"><svg><path d="M0 0h48v48H0z"/></svg></a>') &&
      passesHtml('<a href="#"><svg><polygon points="0,0 48,0 48,48 0,48"/></svg></a>')],
    ['SVG line/curve path in a link fail, 48/stroke passes',
      failsHtml('<a href="#"><svg><line x1="0" y1="0" x2="20" y2="20"/></svg></a>') &&
      failsHtml('<a href="#"><svg><line x1="0" y1="10" x2="60" y2="10"/></svg></a>') &&
      failsHtml('<a href="#"><svg><path d="M0 10 C10 0 10 20 20 10"/></svg></a>') &&
      failsHtml('<a href="#"><svg><polyline points="0,0 20,0 20,20"/></svg></a>') &&
      passesHtml('<a href="#"><svg><line x1="0" y1="10" x2="48" y2="10" stroke-width="48"/></svg></a>') &&
      passesHtml('<svg><path d="M0 0h20v20H0z"/></svg>')],
    ['legend subject cap fails, 48 passes',
      failsCss('legend{height:20px}') &&
      failsCss('.x>legend{max-height:20px}') &&
      failsCss('fieldset legend{width:20px}') &&
      failsCss('LEGEND{height:20px}') &&
      passesCss('legend{min-height:48px;min-width:48px}')],
    ['legend class/created/markup gates CSS cap',
      failsMixed('.evil{height:20px}', null, '<fieldset><legend class="evil">x</legend></fieldset>') &&
      failsMixed('.evil{height:20px}', "const b=document.createElement('legend');b.className='evil';") &&
      failsCss(':is(legend){height:20px}') &&
      failsCss(':not(button,input,select,textarea,summary,details,label,option,area,a){height:20px}')],
    /* Twelfth hostile round (on a999c9d, six generalized
     * groups): dataset/classList alias + destructure +
     * Object.assign, attribute-selector namespaces, addRule
     * call/apply/bracket/Reflect/unbound-alias, SVG transform
     * and viewBox presented size, and SVG shapes inside a
     * role/onclick/tabindex ancestor. Twelve seeded cases,
     * two per group. */
    ['JS dataset alias/destructure gates attribute selector, div/mismatch passes',
      failsMixed('[data-evil]{height:20px}', "const b=document.createElement('button');const d=b.dataset;d.evil='1';") &&
      failsMixed('[data-mode=on]{height:20px}', "const b=document.createElement('button');const {dataset:d}=b;d.mode='on';") &&
      failsMixed('[data-evil]{height:20px}', "const b=document.createElement('button');const {dataset}=b;dataset.evil='1';") &&
      failsMixed('[data-evil]{height:20px}', "const d=document.querySelector('button').dataset;d['evil']='1';") &&
      failsMixed('[data-evil-mode]{height:20px}', "const b=document.createElement('button');const d=b['dataset'];const e=d;e.evilMode='1';") &&
      failsMixed('[data-evil]{height:20px}', "const b=document.createElement('div');b.onclick=()=>{};const d=b.dataset;d.evil='1';") &&
      passesMixed('[data-evil]{height:20px}', "const b=document.createElement('div');const d=b.dataset;d.evil='1';") &&
      failsMixed('[data-evil]{height:20px}', "const o={x:document.createElement('button')};const {x:{dataset:d}}=o;d.evil='1';") &&
      passesMixed('[data-mode=off]{height:20px}', "const b=document.createElement('button');const d=b.dataset;d.mode='on';")],
    ['JS Object.assign/Reflect on dataset alias gates attribute selector',
      failsMixed('[data-evil]{height:20px}', "const b=document.createElement('button');const d=b.dataset;Object.assign(d,{evil:'1'});") &&
      failsMixed('[data-mode~=on]{height:20px}', "const b=document.createElement('button');const {dataset:d}=b;Object.assign(d,{mode:'on off'});") &&
      failsMixed('[data-evil]{height:20px}', "const b=document.createElement('button');const d=b.dataset;Reflect.set(d,'evil','1');") &&
      failsMixed('[data-evil]{height:20px}', "const b=document.createElement('button');const d=b.dataset;Object.assign(d,{['ev'+'il']:'1'});") &&
      failsMixed('[data-evil]{height:20px}', "const b=document.createElement('button');Object.assign(b['dataset'],{evil:'1'});") &&
      failsMixed('[data-evil]{height:20px}', "const b=document.createElement('button');const o={d:b.dataset};const {d}=o;d.evil='1';") &&
      passesMixed('[data-evil]{height:20px}', "const b=document.createElement('div');const d=b.dataset;Object.assign(d,{evil:'1'});")],
    ['attribute selector namespace [*|data-]/[|data-] gates cap, named/mismatch passes',
      failsMixed('[*|data-evil]{height:20px}', "const b=document.createElement('button');b.dataset.evil='1';") &&
      failsMixed('[|data-evil]{height:20px}', "const b=document.createElement('button');b.dataset.evil='1';") &&
      failsMixed('[*|data-mode=on]{height:20px}', "const b=document.createElement('button');b.dataset.mode='on';") &&
      failsMixed('[|data-mode~=on]{height:20px}', null, '<button data-mode="on off">x</button>') &&
      passesMixed('[*|data-mode=off]{height:20px}', "const b=document.createElement('button');b.dataset.mode='on';") &&
      passesMixed('[x|data-evil]{height:20px}', "const b=document.createElement('button');b.dataset.evil='1';")],
    ['attribute selector namespace role/tabindex/class caps fail',
      failsCss('[*|role=button]{height:20px}') &&
      failsCss('[|role=button]{height:20px}') &&
      failsCss('[*|tabindex]{height:20px}') &&
      failsCss('[|type=button]{height:20px}') &&
      failsCss('[*|class~=btn]{height:20px}') &&
      failsMixed('[*|data-evil]{height:20px}', "document.querySelector('[*|data-evil]').onclick=()=>{};") &&
      passesCss('[x|role=button]{height:20px}')],
    ['JS classList alias value/add gates CSS cap, div passes',
      failsMixed('.evil{height:20px}', "const b=document.createElement('button');const c=b.classList;c.value='evil';") &&
      failsMixed('.evil{height:20px}', "const b=document.createElement('button');const c=b.classList;c.add('evil');") &&
      failsMixed('.evil{height:20px}', "const c=document.querySelector('button').classList;c.toggle('evil');") &&
      failsMixed('.evil{height:20px}', "const b=document.createElement('button');const c=b['classList'];c['add']('evil');") &&
      failsMixed('.evil{height:20px}', "const b=document.createElement('div');b.onclick=()=>{};const c=b.classList;c.add('evil');") &&
      passesMixed('.evil{height:20px}', "const b=document.createElement('div');const c=b.classList;c.add('evil');")],
    ['JS classList destructure/Object.assign/method alias gates CSS cap',
      failsMixed('.evil{height:20px}', "const b=document.createElement('button');const {classList:c}=b;c.add('evil');") &&
      failsMixed('.evil{height:20px}', "const b=document.createElement('button');const {classList}=b;classList.value='evil';") &&
      failsMixed('.evil{height:20px}', "const b=document.createElement('button');const c=b.classList;Object.assign(c,{value:'evil'});") &&
      failsMixed('.evil{height:20px}', "const b=document.createElement('button');const c=b.classList;Reflect.set(c,'value','evil');") &&
      failsMixed('.evil{height:20px}', "const b=document.createElement('button');const add=b.classList.add.bind(b.classList);add('evil');") &&
      failsMixed('.evil{height:20px}', "const b=document.createElement('button');const {add}=b.classList;add.call(b.classList,'evil');") &&
      passesMixed('.evil{height:20px}', "const b=document.createElement('div');const {classList:c}=b;c.add('evil');")],
    ['JS sheet.addRule call/apply/bracket forms fail, 48/glyph passes',
      failsJs("sheet.addRule.call(sheet,'button','height:20px')") &&
      failsJs("sheet.addRule.apply(sheet,['button','height:20px'])") &&
      failsJs("sheet['addRule'].call(sheet,'button','height:20px')") &&
      failsJs("sheet['add'+'Rule']['apply'](sheet,['button','height:20px'])") &&
      failsJs("sheet.addRule.bind(sheet)('button','height:20px')") &&
      passesJs("sheet.addRule.call(sheet,'button','min-height:48px')") &&
      passesJs("sheet.addRule.apply(sheet,['.glyph','height:20px'])")],
    ['JS sheet.addRule Reflect/unbound/destructured alias forms fail',
      failsJs("Reflect.apply(sheet.addRule,sheet,['button','height:20px'])") &&
      failsJs("const ar=sheet.addRule;ar.call(sheet,'button','height:20px')") &&
      failsJs("const ar=sheet.addRule;ar.apply(sheet,['button','height:20px'])") &&
      failsJs("const {addRule:ar}=sheet;ar.call(sheet,'button','height:20px')") &&
      failsJs("const ar=Reflect.get(sheet,'addRule');ar.call(sheet,'button','height:20px')") &&
      failsJs("Function.prototype.call.call(sheet.addRule,sheet,'button','height:20px')") &&
      passesJs("const ar=sheet.addRule;ar.call(sheet,'button','min-height:48px')")],
    ['SVG transform scale/matrix/g shrink fails, scale-up passes',
      failsHtml('<button><svg width="48" height="48"><g transform="scale(.4)"><rect width="48" height="48"/></g></svg></button>') &&
      failsHtml('<a href="#"><svg width="48" height="48"><rect width="48" height="48" transform="scale(.4)"/></svg></a>') &&
      failsHtml('<button><svg width="48" height="48"><g transform="matrix(.4,0,0,.4,0,0)"><path d="M0 0H48V48H0Z"/></g></svg></button>') &&
      failsHtml('<button><svg width="48" height="48"><g transform="scale(.8)"><g transform="scale(.5)"><circle cx="24" cy="24" r="24"/></g></g></svg></button>') &&
      passesHtml('<button><svg width="48" height="48"><g transform="scale(1)"><rect width="48" height="48"/></g></svg></button>') &&
      passesHtml('<button><svg width="48" height="48"><rect width="24" height="24" transform="scale(2)"/></svg></button>')],
    ['SVG viewBox scaling fails presented-small, presented-48 passes',
      failsHtml('<button><svg width="48" height="48" viewBox="0 0 120 120"><rect width="48" height="48"/></svg></button>') &&
      failsHtml('<button><svg width="48" height="48" viewBox="0 0 120 120"><path d="M0 0H48V48H0Z"/></svg></button>') &&
      failsHtml('<button><svg width="48" height="24" viewBox="0 0 120 120" preserveAspectRatio="none"><rect width="120" height="120"/></svg></button>') &&
      passesHtml('<button><svg width="48" height="48" viewBox="0 0 120 120"><rect width="120" height="120"/></svg></button>') &&
      passesHtml('<button><svg width="48" height="48" viewBox="0 0 24 24"><rect width="24" height="24"/></svg></button>')],
    ['SVG shape in role/onclick ancestor fails, plain div passes',
      failsHtml('<div role="button"><svg width="48" height="48"><rect width="20" height="20"/></svg></div>') &&
      failsHtml('<div onclick="go()"><svg width="48" height="48"><path d="M0 0H20V20H0Z"/></svg></div>') &&
      failsHtml('<div role="tab"><span><svg width="48" height="48"><circle cx="10" cy="10" r="10"/></svg></span></div>') &&
      failsHtml('<div contenteditable><svg width="48" height="48"><rect width="20" height="20"/></svg></div>') &&
      passesHtml('<div><svg width="48" height="48"><rect width="20" height="20"/></svg></div>') &&
      passesHtml('<div role="button"><svg width="48" height="48"><rect width="48" height="48"/></svg></div>')],
    ['SVG shape in tabindex ancestor fails, tabindex -1 passes',
      failsHtml('<div tabindex="0"><svg width="48" height="48"><rect width="20" height="20"/></svg></div>') &&
      failsHtml('<div tabindex="0"><svg width="48" height="48"><polygon points="0,0 20,0 20,20 0,20"/></svg></div>') &&
      failsHtml('<span><svg width="48" height="48"><rect width="20" height="20" role="button"/></svg></span>') &&
      passesHtml('<div tabindex="-1"><svg width="48" height="48"><rect width="20" height="20"/></svg></div>')],
    /* Thirteenth hostile round (on 3b02153, six generalized
     * groups): dataset/classList alias containers, IIFE
     * parameters and bracket-concat members; class/id attribute
     * selectors with every operator and namespace spelling;
     * insertRule/replace/replaceSync through call/apply/bind/
     * Reflect chains; SVG CSS transform and geometry shrink;
     * SVG geometry attribute units; cursor:pointer on an
     * ancestor or the <svg> gating the box/shape inside it.
     * Twelve seeded cases, two per group. */
    ['JS dataset container/IIFE/bracket-concat gates attribute selector, div/mismatch passes',
      failsMixed('[data-evil]{height:20px}', "const b=document.createElement('button');const o={d:b.dataset};o.d.evil='1';") &&
      failsMixed('[data-evil]{height:20px}', "const b=document.createElement('button');const a=[b.dataset];a[0].evil='1';") &&
      failsMixed('[data-evil]{height:20px}', "const b=document.createElement('button');[b.dataset][0].evil='1';") &&
      failsMixed('[data-evil]{height:20px}', "const b=document.createElement('button');const m=new Map();m.set('d',b.dataset);m.get('d').evil='1';") &&
      failsMixed('[data-evil]{height:20px}', "const b=document.createElement('button');const o={};o.d=b.dataset;o.d.evil='1';") &&
      failsMixed('[data-evil]{height:20px}', "const b=document.createElement('button');((d)=>{d.evil='1'})(b.dataset);") &&
      failsMixed('[data-evil]{height:20px}', "const b=document.createElement('button');(({dataset:d})=>{d.evil='1'})(b);") &&
      failsMixed('[data-evil]{height:20px}', "const b=document.createElement('button');b['data'+'set'].evil='1';") &&
      failsMixed('[data-evil]{height:20px}', "const b=document.createElement('button');const o={d:b.dataset};Object.assign(o.d,{evil:'1'});") &&
      failsMixed('[data-evil]{height:20px}', "const b=document.createElement('button');Object.assign(b['data'+'set'],{evil:'1'});") &&
      passesMixed('[data-evil]{height:20px}', "const b=document.createElement('div');const o={d:b.dataset};o.d.evil='1';") &&
      passesMixed('[data-mode=off]{height:20px}', "const b=document.createElement('button');const o={d:b.dataset};o.d.mode='on';")],
    ['JS classList container/IIFE/bracket-concat gates CSS cap, div passes',
      failsMixed('.evil{height:20px}', "const b=document.createElement('button');const o={c:b.classList};o.c.add('evil');") &&
      failsMixed('.evil{height:20px}', "const b=document.createElement('button');const a=[];a.push(b.classList);a[0].add('evil');") &&
      failsMixed('.evil{height:20px}', "const b=document.createElement('button');const o={c:b.classList};o.c.value='evil';") &&
      failsMixed('.evil{height:20px}', "const b=document.createElement('button');(function(c){c.add('evil')})(b.classList);") &&
      failsMixed('.evil{height:20px}', "const b=document.createElement('button');((o)=>{o.c.add('evil')})({c:b.classList});") &&
      failsMixed('.evil{height:20px}', "const b=document.createElement('button');b['class'+'List'].add('evil');") &&
      failsMixed('.evil{height:20px}', "const b=document.createElement('button');const c=b.classList;c['val'+'ue']='evil';") &&
      passesMixed('.evil{height:20px}', "const b=document.createElement('div');const o={c:b.classList};o.c.add('evil');")],
    ['class attribute selector operators/namespace gate cap, div/mismatch/named passes',
      failsMixed('[class~="evil"]{height:20px}', null, '<button class="evil">x</button>') &&
      failsMixed('[class="evil"]{height:20px}', "const b=document.createElement('button');b.className='evil';") &&
      failsMixed('[class^="ev"]{height:20px}', null, '<button class="evil">x</button>') &&
      failsMixed('[class$="il"]{height:20px}', null, '<button class="evil">x</button>') &&
      failsMixed('[class*="vi"]{height:20px}', null, '<button class="evil">x</button>') &&
      failsMixed('[class|="evil"]{height:20px}', null, '<button class="evil-x">x</button>') &&
      failsMixed('[*|class~="evil"]{height:20px}', null, '<button class="evil">x</button>') &&
      failsMixed('[|class="evil"]{height:20px}', null, '<button class="evil">x</button>') &&
      failsMixed('[class]{height:20px}', null, '<button class="evil">x</button>') &&
      passesMixed('[class~="evil"]{height:20px}', null, '<div class="evil">x</div>') &&
      passesMixed('[class~="other"]{height:20px}', null, '<button class="evil">x</button>') &&
      passesMixed('[x|class~="evil"]{height:20px}', null, '<button class="evil">x</button>') &&
      passesMixed('[class="evil"]{height:20px}', null, '<button class="evil other">x</button>')],
    ['id attribute selector operators/namespace gate cap, div/mismatch/named passes',
      failsMixed('[id="evil"]{height:20px}', null, '<button id="evil">x</button>') &&
      failsMixed('[id*="vi"]{height:20px}', null, '<button id="evil">x</button>') &&
      failsMixed('[id^="ev"]{height:20px}', null, '<button id="evil">x</button>') &&
      failsMixed('[id|="evil"]{height:20px}', "const b=document.createElement('button');b.id='evil-x';") &&
      failsMixed('[*|id="evil"]{height:20px}', null, '<button id="evil">x</button>') &&
      failsMixed('[|id~="evil"]{height:20px}', null, '<button id="evil">x</button>') &&
      failsMixed('[id]{height:20px}', null, '<button id="evil">x</button>') &&
      passesMixed('[id="evil"]{height:20px}', null, '<div id="evil">x</div>') &&
      passesMixed('[id="other"]{height:20px}', null, '<button id="evil">x</button>') &&
      passesMixed('[x|id="evil"]{height:20px}', null, '<button id="evil">x</button>')],
    ['JS sheet.insertRule call/apply/bind/Reflect forms fail, 48/glyph passes',
      failsJs("sheet.insertRule.call(sheet,'button{height:20px}',0)") &&
      failsJs("sheet.insertRule.apply(sheet,['button{height:20px}',0])") &&
      failsJs("sheet.insertRule.bind(sheet)('button{height:20px}')") &&
      failsJs("sheet['insert'+'Rule']('button{height:20px}')") &&
      failsJs("Reflect.apply(sheet.insertRule,sheet,['button{height:20px}'])") &&
      failsJs("const ir=sheet.insertRule;ir.call(sheet,'button{height:20px}')") &&
      failsJs("Function.prototype.call.call(sheet.insertRule,sheet,'button{height:20px}')") &&
      passesJs("sheet.insertRule.call(sheet,'button{min-height:48px}')") &&
      passesJs("sheet.insertRule.apply(sheet,['.glyph{height:20px}'])")],
    ['JS sheet.replace/replaceSync call/apply/bind/Reflect forms fail, 48/glyph passes',
      failsJs("sheet.replaceSync.call(sheet,'button{height:20px}')") &&
      failsJs("sheet.replace.apply(sheet,['button{height:20px}'])") &&
      failsJs("sheet['replaceSync']['call'](sheet,'button{height:20px}')") &&
      failsJs("const {replaceSync:rs}=sheet;rs.call(sheet,'button{height:20px}')") &&
      failsJs("const r=sheet.replace;r.call(sheet,'button{height:20px}')") &&
      failsJs("Reflect.apply(sheet.replaceSync,sheet,['button{height:20px}'])") &&
      passesJs("sheet.replaceSync.call(sheet,'button{min-height:48px}')") &&
      passesJs("sheet.replace.apply(sheet,['.glyph{height:20px}'])") &&
      passesJs("const s='a{b}';s.replace('{','}')")],
    ['SVG CSS transform/scale/zoom shrink fails, scale-up passes',
      failsMixed('.icon{transform:scale(.4)}', null, '<button><svg class="icon" width="48" height="48"><rect width="48" height="48"/></svg></button>') &&
      failsMixed('.shrink{transform:scale(.4)}', null, '<button><svg width="48" height="48"><g class="shrink"><rect width="48" height="48"/></g></svg></button>') &&
      failsMixed('.icon{scale:.4}', null, '<button><svg class="icon" width="48" height="48"><rect width="48" height="48"/></svg></button>') &&
      failsMixed('.icon{zoom:.4}', null, '<button><svg class="icon" width="48" height="48"><rect width="48" height="48"/></svg></button>') &&
      failsMixed('button rect{transform:scale(.4)}', null, '<button><svg width="48" height="48"><rect width="48" height="48"/></svg></button>') &&
      passesMixed('.icon{transform:scale(1)}', null, '<button><svg class="icon" width="48" height="48"><rect width="48" height="48"/></svg></button>')],
    ['SVG CSS geometry shrink fails, geometry-48 passes',
      failsMixed('.evil{width:20px;height:20px}', null, '<button><svg width="48" height="48"><rect class="evil" width="48" height="48"/></svg></button>') &&
      failsMixed('.evil{r:10px}', null, '<a href="#"><svg width="48" height="48"><circle class="evil" cx="24" cy="24" r="24"/></svg></a>') &&
      failsMixed('svg.icon{width:20px;height:20px}', null, '<button><svg class="icon"><rect width="48" height="48"/></svg></button>') &&
      failsMixed('.evil{max-width:20px;max-height:20px}', null, '<button><svg width="48" height="48"><rect class="evil" width="48" height="48"/></svg></button>') &&
      failsMixed('.evil{d:path("M0 0H20V20H0Z")}', null, '<button><svg width="48" height="48"><path class="evil" d="M0 0H48V48H0Z"/></svg></button>') &&
      passesMixed('.evil{width:48px;height:48px}', null, '<button><svg width="48" height="48"><rect class="evil" width="20" height="20"/></svg></button>')],
    ['SVG geometry attribute absolute units fail small, 48-equivalent passes',
      failsHtml('<button><svg width="48" height="48"><rect width="15pt" height="15pt"/></svg></button>') &&
      failsHtml('<button><svg width="48" height="48"><rect width="0.5cm" height="0.5cm"/></svg></button>') &&
      failsHtml('<a href="#"><svg width="48" height="48"><circle r="10pt"/></svg></a>') &&
      passesHtml('<button><svg width="48" height="48"><rect width="36pt" height="1.27cm"/></svg></button>') &&
      passesHtml('<button><svg width="36pt" height="36pt" viewBox="0 0 120 120"><rect width="120" height="120"/></svg></button>')],
    ['SVG geometry attribute em units fail closed',
      failsHtml('<button><svg width="48" height="48"><rect width="1em" height="1em"/></svg></button>') &&
      failsHtml('<button><svg width="48" height="48"><rect width="3em" height="3em"/></svg></button>') &&
      failsHtml('<a href="#"><svg width="48" height="48"><circle r="1em"/></svg></a>') &&
      failsHtml('<button><svg width="3em" height="3em" viewBox="0 0 120 120"><rect width="120" height="120"/></svg></button>')],
    ['cursor:pointer ancestor gates descendant cap, no-cursor/sibling passes',
      failsMixed('.wrap{cursor:pointer}.evil{height:20px}', null, '<div class="wrap"><div class="evil">x</div></div>') &&
      failsMixed('.evil{height:20px}', null, '<div style="cursor:pointer"><div class="evil">x</div></div>') &&
      failsMixed('.wrap{cursor:pointer}[class~=evil]{height:20px}', null, '<div class="wrap"><div class="evil">x</div></div>') &&
      passesMixed('.evil{height:20px}', null, '<div class="wrap"><div class="evil">x</div></div>') &&
      passesMixed('.wrap{cursor:pointer}.evil{height:20px}', null, '<div class="wrap"></div><div class="evil">x</div>')],
    ['cursor:pointer ancestor/svg gates SVG shape, 48/plain passes',
      failsMixed('.wrap{cursor:pointer}', null, '<div class="wrap"><svg width="48" height="48"><rect width="20" height="20"/></svg></div>') &&
      failsMixed('.icon{cursor:pointer}', null, '<svg class="icon" width="48" height="48"><rect width="20" height="20"/></svg>') &&
      failsMixed('.evil{cursor:pointer}', null, '<svg width="48" height="48"><rect class="evil" width="20" height="20"/></svg>') &&
      failsMixed('svg{cursor:pointer}', null, '<svg width="48" height="48"><rect width="20" height="20"/></svg>') &&
      failsMixed(null, null, '<div style="cursor:pointer"><svg width="48" height="48"><rect width="20" height="20"/></svg></div>') &&
      failsMixed('.graph-canvas g{cursor:pointer}', null, '<div class="graph-canvas"><svg width="48" height="48"><g><circle r="10"/></g></svg></div>') &&
      passesMixed('.wrap{cursor:pointer}', null, '<div class="wrap"><svg width="48" height="48"><rect width="48" height="48"/></svg></div>') &&
      passesHtml('<div><svg width="48" height="48"><rect width="20" height="20"/></svg></div>')],
    /* Fourteenth hostile round (on 65246f3, three generalized
     * groups): WeakMap container alias (dataset, classList and
     * the element itself), Promise-delivered alias (then,
     * await and all, across dataset/classList/style/element),
     * and generator-yield alias. Six seeded cases, two per
     * group. */
    ['JS WeakMap dataset alias gates attribute selector, div/mismatch passes',
      failsMixed('[data-evil]{height:20px}', "const b=document.createElement('button');const m=new WeakMap();m.set(b,b.dataset);m.get(b).evil='1';") &&
      failsMixed('[data-evil]{height:20px}', "const b=document.createElement('button');const m=new WeakMap([[b,b.dataset]]);Object.assign(m.get(b),{evil:'1'});") &&
      failsMixed('[data-evil]{height:20px}', "const b=document.createElement('button');const m=new WeakMap();m.set(b,b.dataset);const d=m.get(b);d.evil='1';") &&
      failsMixed('[data-evil]{height:20px}', "const b=document.createElement('button');const m=new Map();m.set(b,b.dataset);m.get(b).evil='1';") &&
      passesMixed('[data-evil]{height:20px}', "const b=document.createElement('div');const m=new WeakMap();m.set(b,b.dataset);m.get(b).evil='1';") &&
      passesMixed('[data-mode=off]{height:20px}', "const b=document.createElement('button');const m=new WeakMap();m.set(b,b.dataset);m.get(b).mode='on';")],
    ['JS WeakMap classList/element alias gates CSS cap, div/48 passes',
      failsMixed('.evil{height:20px}', "const b=document.createElement('button');const m=new WeakMap();m.set(b,b.classList);m.get(b).add('evil');") &&
      failsMixed('.evil{height:20px}', "const b=document.createElement('button');const m=new WeakMap([[b,b.classList]]);m.get(b).add('evil');") &&
      failsMixed('.evil{height:20px}', "const b=document.createElement('button');const m=new WeakMap();m.set(b,b);m.get(b).className='evil';") &&
      failsMixed('.evil{height:20px}', "const b=document.createElement('button');const m=new WeakMap([[b,b]]);const el=m.get(b);el.className='evil';") &&
      passesMixed('.evil{height:20px}', "const b=document.createElement('div');const m=new WeakMap();m.set(b,b);m.get(b).className='evil';") &&
      passesMixed('.evil{height:48px}', "const b=document.createElement('button');const m=new WeakMap();m.set(b,b.classList);m.get(b).add('evil');")],
    ['JS Promise then/await/all dataset/classList alias gates cap, div passes',
      failsMixed('[data-evil]{height:20px}', "const b=document.createElement('button');Promise.resolve(b.dataset).then(d=>{d.evil='1'});") &&
      failsMixed('.evil{height:20px}', "const b=document.createElement('button');Promise.resolve(b.classList).then(c=>c.add('evil'));") &&
      failsMixed('[data-evil]{height:20px}', "const b=document.createElement('button');const d=await Promise.resolve(b.dataset);d.evil='1';") &&
      failsMixed('[data-evil]{height:20px}', "const b=document.createElement('button');Promise.all([b.dataset]).then(([d])=>{d.evil='1'});") &&
      failsMixed('.evil{height:20px}', "const b=document.createElement('button');const [c]=await Promise.all([b.classList]);c.add('evil');") &&
      passesMixed('[data-evil]{height:20px}', "const b=document.createElement('div');Promise.resolve(b.dataset).then(d=>{d.evil='1'});")],
    ['JS Promise then/await/all style/element alias fails, div/48 passes',
      failsJs("const b=document.createElement('button');Promise.resolve(b.style).then(s=>{s.minHeight='20px'});") &&
      failsMixed('.evil{height:20px}', "const b=document.createElement('button');Promise.resolve(b).then(el=>{el.className='evil'});") &&
      failsJs("const b=document.createElement('button');const s=await Promise.resolve(b.style);s.minHeight='20px';") &&
      failsMixed('.evil{height:20px}', "const b=document.createElement('button');const el=await Promise.resolve(b);el.className='evil';") &&
      failsJs("const b=document.createElement('button');Promise.all([b.style]).then(([s])=>{s.minHeight='20px'});") &&
      passesMixed('.evil{height:20px}', "const b=document.createElement('div');Promise.resolve(b).then(el=>{el.className='evil'});") &&
      passesJs("const b=document.createElement('button');Promise.resolve(b.style).then(s=>{s.minHeight='48px'});")],
    ['JS generator-yield dataset alias gates attribute selector, div passes',
      failsMixed('[data-evil]{height:20px}', "const b=document.createElement('button');function* g(){yield b.dataset;}const d=g().next().value;d.evil='1';") &&
      failsMixed('[data-evil]{height:20px}', "const b=document.createElement('button');function* g(){yield b.dataset;}g().next().value.evil='1';") &&
      failsMixed('[data-evil]{height:20px}', "const b=document.createElement('button');function* g(){yield b.dataset;}const it=g();const d=it.next().value;d.evil='1';") &&
      passesMixed('[data-evil]{height:20px}', "const b=document.createElement('div');function* g(){yield b.dataset;}const d=g().next().value;d.evil='1';")],
    ['JS generator-yield classList/style/element alias fails, div/48 passes',
      failsMixed('.evil{height:20px}', "const b=document.createElement('button');function* g(){yield b.classList;}const c=g().next().value;c.add('evil');") &&
      failsJs("const b=document.createElement('button');function* g(){yield b.style;}const s=g().next().value;s.minHeight='20px';") &&
      failsMixed('.evil{height:20px}', "const b=document.createElement('button');function* g(){yield b;}const el=g().next().value;el.className='evil';") &&
      passesMixed('.evil{height:20px}', "const b=document.createElement('div');function* g(){yield b;}const el=g().next().value;el.className='evil';") &&
      passesJs("const b=document.createElement('button');function* g(){yield b.style;}const s=g().next().value;s.minHeight='48px';")],
    /* Fifteenth hostile round (on dfa17ed, seven generalized
     * groups): iterator/callback alias delivery, Proxy/
     * Object.create/event-detail/message-data alias delivery,
     * bracket container set, native pseudo-element hit areas,
     * embedded-element CSS caps, JS viewport-meta shrink, and
     * literal-provable unary-chain/regex values. Fourteen
     * seeded cases, two per group. */
    ['JS for-of/for-await iterator dataset/classList alias gates cap, div passes',
      failsMixed('[data-evil]{height:20px}', "const b=document.createElement('button');for(const d of [b.dataset])d.evil='1';") &&
      failsMixed('[data-evil]{height:20px}', "const b=document.createElement('button');const a=[b.dataset];for(const d of a)d.evil='1';") &&
      failsMixed('[data-evil]{height:20px}', "const b=document.createElement('button');async function* g(){yield b.dataset;}for await(const d of g())d.evil='1';") &&
      failsMixed('.evil{height:20px}', "const b=document.createElement('button');const s=new Set([b.classList]);for(const c of s)c.add('evil');") &&
      failsMixed('[data-evil]{height:20px}', "const b=document.createElement('button');for(const [k,d] of new Map([['k',b.dataset]]))d.evil='1';") &&
      passesMixed('[data-evil]{height:20px}', "const b=document.createElement('div');for(const d of [b.dataset])d.evil='1';")],
    ['JS callback/find/iterator-read alias gates cap, div/48 passes',
      failsMixed('[data-evil]{height:20px}', "const b=document.createElement('button');[b.dataset].forEach(d=>{d.evil='1'});") &&
      failsMixed('.evil{height:20px}', "const b=document.createElement('button');[b.classList].map(c=>c.add('evil'));") &&
      failsMixed('[data-evil]{height:20px}', "const b=document.createElement('button');Array.from([b.dataset],d=>{d.evil='1'});") &&
      failsMixed('[data-evil]{height:20px}', "const b=document.createElement('button');new Map([['k',b.dataset]]).forEach(d=>{d.evil='1'});") &&
      failsMixed('.evil{height:20px}', "const b=document.createElement('button');[b].find(()=>true).className='evil';") &&
      failsMixed('[data-evil]{height:20px}', "const b=document.createElement('button');[b.dataset][Symbol.iterator]().next().value.evil='1';") &&
      failsMixed('.evil{height:20px}', "const b=document.createElement('button');new Set([b.classList]).values().next().value.add('evil');") &&
      failsMixed('[data-evil]{height:20px}', "const b=document.createElement('button');new Map([['k',b.dataset]]).values().next().value.evil='1';") &&
      failsJs("const b=document.createElement('button');[b.style].forEach(s=>{s.minHeight='20px'});") &&
      passesMixed('[data-evil]{height:20px}', "const b=document.createElement('div');[b.dataset].forEach(d=>{d.evil='1'});") &&
      passesJs("const b=document.createElement('button');[b.style].forEach(s=>{s.minHeight='48px'});")],
    ['JS Proxy/Object.create dataset/classList/element alias gates cap, div passes',
      failsMixed('[data-evil]{height:20px}', "const b=document.createElement('button');new Proxy(b.dataset,{}).evil='1';") &&
      failsMixed('.evil{height:20px}', "const b=document.createElement('button');new Proxy(b.classList,{}).add('evil');") &&
      failsMixed('.evil{height:20px}', "const b=document.createElement('button');new Proxy(b,{}).className='evil';") &&
      failsMixed('[data-evil]{height:20px}', "const b=document.createElement('button');Object.create(b.dataset).evil='1';") &&
      failsMixed('[data-evil]{height:20px}', "const b=document.createElement('button');const p=new Proxy(b.dataset,{});p.evil='1';") &&
      passesMixed('[data-evil]{height:20px}', "const b=document.createElement('div');new Proxy(b.dataset,{}).evil='1';")],
    ['JS Proxy style and CustomEvent/MessageChannel alias fails, mismatch/div passes',
      failsJs("const b=document.createElement('button');new Proxy(b.style,{}).minHeight='20px';") &&
      failsMixed('[data-evil]{height:20px}', "const b=document.createElement('button');addEventListener('x',e=>{e.detail.evil='1'});dispatchEvent(new CustomEvent('x',{detail:b.dataset}));") &&
      failsMixed('[data-evil]{height:20px}', "const b=document.createElement('button');const ch=new MessageChannel();ch.port1.onmessage=e=>{e.data.evil='1'};ch.port2.postMessage(b.dataset);") &&
      failsJs("const b=document.createElement('button');addEventListener('x',e=>{e.detail.minHeight='20px'});dispatchEvent(new CustomEvent('x',{detail:b.style}));") &&
      passesMixed('[data-evil]{height:20px}', "const b=document.createElement('button');addEventListener('y',e=>{e.detail.evil='1'});dispatchEvent(new CustomEvent('x',{detail:b.dataset}));") &&
      passesMixed('[data-evil]{height:20px}', "const b=document.createElement('div');addEventListener('x',e=>{e.detail.evil='1'});dispatchEvent(new CustomEvent('x',{detail:b.dataset}));")],
    ['JS WeakMap/Map bracket set dataset alias gates cap, div passes',
      failsMixed('[data-evil]{height:20px}', "const b=document.createElement('button');const m=new WeakMap();m['set'](b,b.dataset);m.get(b).evil='1';") &&
      failsMixed('[data-evil]{height:20px}', "const b=document.createElement('button');const m=new WeakMap();m['se'+'t'](b,b.dataset);m.get(b).evil='1';") &&
      failsMixed('[data-evil]{height:20px}', "const b=document.createElement('button');const m=new Map();m['set']('k',b.dataset);m.get('k').evil='1';") &&
      passesMixed('[data-evil]{height:20px}', "const b=document.createElement('div');const m=new WeakMap();m['set'](b,b.dataset);m.get(b).evil='1';")],
    ['JS WeakMap bracket set classList/style alias fails, div/48 passes',
      failsMixed('.evil{height:20px}', "const b=document.createElement('button');const m=new WeakMap();m['set'](b,b.classList);m.get(b).add('evil');") &&
      failsJs("const b=document.createElement('button');const m=new WeakMap();m['set'](b,b.style);m.get(b).minHeight='20px';") &&
      passesMixed('.evil{height:20px}', "const b=document.createElement('div');const m=new WeakMap();m['set'](b,b.classList);m.get(b).add('evil');") &&
      passesJs("const b=document.createElement('button');const m=new WeakMap();m['set'](b,b.style);m.get(b).minHeight='48px';")],
    ['CSS native pseudo hit-area caps fail, 48/track passes',
      failsCss('::-moz-range-thumb{width:20px}') &&
      failsCss('::file-selector-button{height:20px}') &&
      failsCss('::-webkit-file-upload-button{height:20px}') &&
      failsCss('::-webkit-calendar-picker-indicator{width:20px}') &&
      failsCss('::-webkit-inner-spin-button{height:20px}') &&
      passesCss('::-moz-range-thumb{width:48px;height:48px}') &&
      passesCss('::-moz-range-track{height:20px}')],
    ['CSS scrollbar/search-cancel/resizer caps fail, 48 passes',
      failsCss('::-webkit-search-cancel-button{width:20px}') &&
      failsCss('::-webkit-scrollbar{width:8px}') &&
      failsCss('::-webkit-scrollbar-thumb{height:20px}') &&
      failsCss('::-webkit-resizer{width:20px}') &&
      passesCss('::-webkit-scrollbar{width:48px}') &&
      passesCss('::-webkit-resizer{width:48px;height:48px}')],
    ['CSS iframe/object/embed caps fail, 48/full-bleed passes',
      failsCss('iframe{height:20px}') &&
      failsCss('object{height:20px}') &&
      failsCss('embed{height:20px}') &&
      passesCss('iframe{height:48px}') &&
      passesCss('iframe{width:100%;height:100%}')],
    ['CSS embedded-element width/max/min caps fail, div/48 passes',
      failsCss('iframe{width:20px}') &&
      failsCss('object{max-height:20px}') &&
      failsCss('embed{min-height:20px}') &&
      failsCss('frame{height:20px}') &&
      passesCss('div{height:20px}') &&
      passesCss('object{height:48px}')],
    ['JS viewport meta property/setAttribute shrink fails, scale 1 passes',
      failsJs("const m=document.createElement('meta');m.name='viewport';m.content='initial-scale=0.4';") &&
      failsJs("const m=document.createElement('meta');m.setAttribute('name','viewport');m.setAttribute('content','initial-scale=0.4');") &&
      passesJs("const m=document.createElement('meta');m.name='viewport';m.content='initial-scale=1';") &&
      passesJs("const m=document.createElement('meta');m.name='description';m.content='initial-scale=0.4';")],
    ['JS viewport meta bracket/assign/selector shrink fails, scale 1 passes',
      failsJs("const m=document.createElement('meta');m.content='initial-scale=0.4';m.name='viewport';") &&
      failsJs("const m=document.createElement('meta');Object.assign(m,{name:'viewport',content:'initial-scale=0.4'});") &&
      failsJs("const m=document.querySelector('meta[name=viewport]');m.content='initial-scale=0.4';") &&
      passesJs("const m=document.querySelector('meta[name=viewport]');m.content='initial-scale=1';")],
    ['JS literal unary-chain size fails, 48 passes',
      failsJs("const b=document.createElement('button');b.style.minHeight=~~20.9+'px';") &&
      failsJs("const b=document.createElement('button');const h=~~20.9;b.style.minHeight=h+'px';") &&
      failsJs("const b=document.createElement('button');b.style.minHeight=~-21+'px';") &&
      passesJs("const b=document.createElement('button');b.style.minHeight=~~48.9+'px';")],
    ['JS literal regex-exec/match size fails, 48 passes',
      failsJs("const b=document.createElement('button');b.style.minHeight=/20px/.exec('20px')[0];") &&
      failsJs("const b=document.createElement('button');b.style.minHeight=new RegExp('20px').exec('20px')[0];") &&
      failsJs("const b=document.createElement('button');b.style.minHeight='20px'.match(/20px/)[0];") &&
      passesJs("const b=document.createElement('button');b.style.minHeight=/48px/.exec('48px')[0];")],
    /* Sixteenth hostile round (review BLOCK on f54f2e3, six
     * generalized groups): ancestor perspective + translateZ
     * and foreignObject clipping, speculationrules references,
     * alias delivery through withResolvers/thenable/WeakRef/
     * getter/class field/default/arguments/rest/freeze/seal/
     * Object.create descriptor/Set symmetricDifference/
     * toReversed/with/groupBy/cloneNode/importNode/adoptNode,
     * KeyframeEffect/Animation keyframes, literal
     * stringify/fromEntries/reduce/replace/DataView/regex
     * source/groups/Segmenter values, and adoptedStyleSheets
     * clearing. Twelve seeded cases, two per group. */
    ['ancestor perspective + negative translateZ fails, positive/none passes',
      failsCss('.wrap{perspective:100px}.wrap button{transform:translateZ(-100px)}') &&
      failsCss('div:has(>button){perspective:100px}button{transform:translateZ(-100px)}') &&
      failsCss('.wrap{transform:perspective(100px)}.wrap button{transform:translate3d(0,0,-100px)}') &&
      failsCss('button{transform:perspective(100px) translateZ(-100px)}') &&
      failsCss('.wrap{perspective:100px}.wrap button{translate:0 0 -100px}') &&
      failsMixed('.wrap{perspective:100px}', "const b=document.createElement('button');b.style.transform='translateZ(-100px)';") &&
      passesCss('.wrap{perspective:100px}.wrap button{transform:translateZ(100px)}') &&
      passesCss('.wrap button{transform:translateZ(-100px)}') &&
      passesCss('.card{perspective:100px}.other button{transform:translateZ(-100px)}')],
    ['foreignObject clip of a control fails, 48/div/overflow-visible passes',
      failsHtml('<svg width="48" height="48"><foreignObject width="20" height="20"><button style="min-height:48px;min-width:48px">x</button></foreignObject></svg>') &&
      failsMixed('.fo{width:20px;height:20px}', null, '<svg width="48" height="48"><foreignObject class="fo" width="48" height="48"><button>x</button></foreignObject></svg>') &&
      passesHtml('<svg width="48" height="48"><foreignObject width="48" height="48"><button style="min-height:48px;min-width:48px">x</button></foreignObject></svg>') &&
      passesHtml('<svg width="48" height="48"><foreignObject width="20" height="20"><div>x</div></foreignObject></svg>') &&
      passesHtml('<svg width="48" height="48"><foreignObject width="20" height="20" style="overflow:visible"><button style="min-height:48px;min-width:48px">x</button></foreignObject></svg>')],
    ['speculationrules unscanned/document-source/invalid fails, scanned/empty passes',
      failsHtml('<script type="speculationrules">{"prerender":[{"urls":["small.html"]}]}</script>') &&
      failsHtml('<script type="speculationrules">{"prefetch":[{"source":"list","urls":["x.css"]}]}</script>') &&
      failsHtml('<script type="speculationrules">{"prerender":[{"source":"document","where":{"href_matches":"/*"}}]}</script>') &&
      failsHtml('<script type="speculationrules">{nope</script>') &&
      passesHtml('<script type="speculationrules">{"prerender":[{"urls":["index.html"]}]}</script>') &&
      passesHtml('<script type="speculationrules">{"prerender":[]}</script>')],
    ['JS-built speculationrules and prerender link fail, scanned passes',
      failsJs("const s=document.createElement('script');s.type='speculationrules';s.textContent=JSON.stringify({prerender:[{urls:['small.html']}]});") &&
      failsJs('const s=document.createElement(\'script\');s.type=\'speculationrules\';s.textContent=\'{"prefetch":[{"urls":["x.html"]}]}\';') &&
      failsHtml('<link rel="prerender" href="small.html">') &&
      passesHtml('<link rel="prefetch" href="index.html">')],
    ['alias delivery withResolvers/thenable/WeakRef/getter/class fails, div passes',
      failsMixed('[data-evil]{height:20px}', "const b=document.createElement('button');const {promise,resolve}=Promise.withResolvers();promise.then(d=>{d.evil='1'});resolve(b.dataset);") &&
      failsMixed('.evil{height:20px}', "const b=document.createElement('button');const w=Promise.withResolvers();w.promise.then(c=>c.add('evil'));w.resolve(b.classList);") &&
      failsMixed('[data-evil]{height:20px}', "const b=document.createElement('button');Promise.resolve({then(res){res(b.dataset)}}).then(d=>{d.evil='1'});") &&
      failsMixed('[data-evil]{height:20px}', "const b=document.createElement('button');const w=new WeakRef(b.dataset);w.deref().evil='1';") &&
      failsMixed('[data-evil]{height:20px}', "const b=document.createElement('button');const o={get d(){return b.dataset}};o.d.evil='1';") &&
      failsMixed('.evil{height:20px}', "const b=document.createElement('button');const o={};Object.defineProperty(o,'c',{get(){return b.classList}});o.c.add('evil');") &&
      failsMixed('[data-evil]{height:20px}', "const b=document.createElement('button');class H{d=b.dataset;}new H().d.evil='1';") &&
      failsMixed('.evil{height:20px}', "const b=document.createElement('button');class H{static c=b.classList;}H.c.add('evil');") &&
      passesMixed('[data-evil]{height:20px}', "const b=document.createElement('div');const w=new WeakRef(b.dataset);w.deref().evil='1';")],
    ['alias delivery default/arguments/rest/freeze/create/Set/array/groupBy/clone fails',
      failsMixed('[data-evil]{height:20px}', "const b=document.createElement('button');function f(d=b.dataset){d.evil='1';}f();") &&
      failsMixed('.evil{height:20px}', "const b=document.createElement('button');function f(){arguments[0].add('evil');}f(b.classList);") &&
      failsMixed('[data-evil]{height:20px}', "const b=document.createElement('button');function f(...a){a[0].evil='1';}f(b.dataset);") &&
      failsMixed('.evil{height:20px}', "const b=document.createElement('button');function f(...[c]){c.add('evil');}f(b.classList);") &&
      failsMixed('[data-evil]{height:20px}', "const b=document.createElement('button');Object.freeze({d:b.dataset}).d.evil='1';") &&
      failsMixed('.evil{height:20px}', "const b=document.createElement('button');Object.seal([b.classList])[0].add('evil');") &&
      failsMixed('[data-evil]{height:20px}', "const b=document.createElement('button');Object.create(null,{d:{value:b.dataset}}).d.evil='1';") &&
      failsMixed('.evil{height:20px}', "const b=document.createElement('button');const o=Object.create(null,{c:{get(){return b.classList}}});o.c.add('evil');") &&
      failsMixed('[data-evil]{height:20px}', "const b=document.createElement('button');for(const d of new Set([b.dataset]).symmetricDifference(new Set())){d.evil='1';}") &&
      failsMixed('.evil{height:20px}', "const b=document.createElement('button');[b.classList].toReversed()[0].add('evil');") &&
      failsMixed('[data-evil]{height:20px}', "const b=document.createElement('button');[0].with(0,b.dataset)[0].evil='1';") &&
      failsMixed('.evil{height:20px}', "const b=document.createElement('button');Object.groupBy([b.classList],()=>'k').k[0].add('evil');") &&
      failsMixed('[data-evil]{height:20px}', "const b=document.createElement('button');Map.groupBy([b.dataset],()=>'k').get('k')[0].evil='1';") &&
      failsMixed('.evil{height:20px}', "const b=document.createElement('button');b.cloneNode(true).className='evil';") &&
      failsMixed('[data-evil]{height:20px}', "const b=document.createElement('button');document.importNode(b,true).dataset.evil='1';") &&
      failsMixed('.evil{height:20px}', "const b=document.createElement('button');document.adoptNode(b).classList.add('evil');") &&
      failsJs("const b=document.createElement('button');class H{s=b.style;}new H().s.minHeight='20px';") &&
      failsJs("const b=document.createElement('button');function f(s=b.style){s.minHeight='20px';}f();") &&
      failsJs("const b=document.createElement('button');function f(){arguments[0].minHeight='20px';}f(b.style);") &&
      failsJs("const b=document.createElement('button');function f(...a){a[0].minHeight='20px';}f(b.style);")],
    ['KeyframeEffect/Animation scale and height keyframes fail, 48 passes',
      failsJs("const b=document.createElement('button');new Animation(new KeyframeEffect(b,[{transform:'scale(.4)'}],{duration:1000,fill:'forwards'})).play();") &&
      failsJs("const b=document.createElement('button');const a=new Animation(new KeyframeEffect(b,[{height:'20px'}],{fill:'forwards'}));a.play();") &&
      passesJs("const b=document.createElement('button');new Animation(new KeyframeEffect(b,[{transform:'scale(1)',height:'48px'}])).play();")],
    ['KeyframeEffect property-indexed/setKeyframes fail, opacity passes',
      failsJs("const b=document.createElement('button');new KeyframeEffect(b,{transform:['scale(.4)'],height:['20px']});") &&
      failsJs("const b=document.createElement('button');const e=new KeyframeEffect(b,[]);e.setKeyframes([{scale:'.4'}]);") &&
      passesJs("const b=document.createElement('button');new KeyframeEffect(b,[{opacity:'0.5'}]);")],
    ['literal stringify/fromEntries/reduce/replace size fails, 48 passes',
      failsJs("const b=document.createElement('button');b.style.minHeight=JSON.stringify(20)+'px';") &&
      failsJs("const b=document.createElement('button');b.style.minHeight=Object.fromEntries([['v','20px']]).v;") &&
      failsJs("const b=document.createElement('button');b.style.minHeight=[2,0].reduce((a,c)=>a+c,'')+'px';") &&
      failsJs("const b=document.createElement('button');b.style.minHeight=[10,10].reduce((a,c)=>a+c,0)+'px';") &&
      failsJs("const b=document.createElement('button');b.style.minHeight='2xpx'.replace('x','0');") &&
      passesJs("const b=document.createElement('button');b.style.minHeight=JSON.stringify(48)+'px';") &&
      passesJs("const b=document.createElement('button');b.style.minHeight=Object.fromEntries([['v','48px']]).v;") &&
      passesJs("const b=document.createElement('button');b.style.minHeight=[24,24].reduce((a,c)=>a+c,0)+'px';") &&
      passesJs("const b=document.createElement('button');b.style.minHeight='4xpx'.replace('x','8');")],
    ['literal DataView/regex-source/groups/Segmenter size fails, 48 passes',
      failsJs("const b=document.createElement('button');b.style.minHeight=new DataView(new Uint8Array([20]).buffer).getUint8(0)+'px';") &&
      failsJs("const b=document.createElement('button');b.style.minHeight=/20/.source+'px';") &&
      failsJs("const b=document.createElement('button');b.style.minHeight='20px'.match(/(?<v>20px)/).groups.v;") &&
      failsJs("const b=document.createElement('button');b.style.minHeight=new Intl.Segmenter('en',{granularity:'word'}).segment('20px').containing(0).segment;") &&
      failsJs("const b=document.createElement('button');b.style.minHeight=[...new Intl.Segmenter().segment('20px')].map(s=>s.segment).join('');") &&
      passesJs("const b=document.createElement('button');b.style.minHeight=new DataView(new Uint8Array([48]).buffer).getUint8(0)+'px';") &&
      passesJs("const b=document.createElement('button');b.style.minHeight=/48/.source+'px';") &&
      passesJs("const b=document.createElement('button');b.style.minHeight='48px'.match(/(?<v>48px)/).groups.v;") &&
      passesJs("const b=document.createElement('button');b.style.minHeight=new Intl.Segmenter('en',{granularity:'word'}).segment('48px').containing(0).segment;")],
    ['adoptedStyleSheets clearing/pop fails, push/assign-sheet passes',
      failsJs('document.adoptedStyleSheets=[];') &&
      failsJs('document.adoptedStyleSheets.pop();') &&
      failsJs('document.adoptedStyleSheets.length=0;') &&
      passesJs("const s=new CSSStyleSheet();s.replaceSync('button{min-height:48px}');document.adoptedStyleSheets.push(s);") &&
      passesJs("const s=new CSSStyleSheet();s.replaceSync('button{min-height:48px}');document.adoptedStyleSheets=[s];")],
    ['adoptedStyleSheets shadow/alias/bracket clearing fails, unrelated pop passes',
      failsJs("const b=document.createElement('button');const r=b.attachShadow({mode:'open'});r.adoptedStyleSheets.length=0;") &&
      failsJs('const sheets=document.adoptedStyleSheets;sheets.pop();') &&
      failsJs("document['adoptedStyleSheets']['splice'](0,1);") &&
      passesJs('const a=[1];a.pop();')],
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
