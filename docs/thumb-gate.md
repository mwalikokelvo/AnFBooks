# Thumb gate — hit areas

Dec 28 2026 thumb test: a ~7mm thumb pad fails a 24px icon. WCAG 2.2
minimum is 24 CSS px, Apple asks 44pt, Material 48dp (~9mm). House
rule: every tappable presents at least **48px** of hit area in each
dimension it declares; the glyph may stay small, padding and min-size
grow the target. **44px is a labelled floor only** — never the target.

AnF, AnFSpanish and KevoRoom landed 48px gates on Dec 28; AnFBooks
had none on main (Dec 31 dissection) and its shipped CSS sat at a
44px floor. This gate closes that gap for the declared sizes.

## Gate

`node work/thumb-gate/check-thumb.cjs` (seeded self-test first, then
the scan; `--self-test` runs only the seeds). Wired into the required
Portable tests workflow before the browser suite, and covered by
`work/tests/thumb-gate.cjs` in the portable regression run.

Scope, adapted to this repo's structure:

- Every shipped stylesheet, page and top-level JS module discovered
  under `outputs/ThingsBook/` and `outputs/ThingsBook/vendor/` — a
  new shipped file is scanned automatically, not skipped. Pages
  include `<style>` blocks, inline styles in every attribute form
  (double/single/unquoted, spaced), inline scripts and event
  handlers; JS includes size assignments in every literal form
  (below) — inline and injected styles beat the stylesheet, so they
  must carry the size themselves.
  The first-party OCR controller (`vendor/ocr/controller.js`) is
  scanned explicitly. Third-party worker/wasm bundles
  (`pdf.worker.mjs`, tesseract, `wasm/`) ship no first-party
  controls and are reached only through exact reference-allowlist
  entries; a first-party control moving there must grow this gate
  in the same change. Any reference to unscanned code or styles
  (`@import`, stylesheet link, script src, dynamic `import()`,
  `.src`/`.href`/`workerSrc`, external URL) fails closed; `data:`
  payloads are decoded and scanned.

Rules:

- A 44–47px hit-area declaration fails unless allowlisted as kind
  `floor` with the reason 48 breaks that layout. No floor entries
  were needed: every declared 44px grew to 48px.
- Under 44px passes only as a glyph inside a >=48px label/proxy, a
  non-tappable decoration/status box, hidden chrome, or an inline
  link inside a sentence — allowlisted by exact file, selector and
  property, with its reason, and reported on every run.
- A stale allowlist entry (matching nothing) fails, a `floor` entry
  cannot cover an under-44 declaration, and the label floors the
  glyph reasons rely on are checked mechanically
  (`REQUIRED_FLOORS`), so the reasons cannot be prose alone.
- `max-height`/`max-width` caps and `min-height:0` shrink traps on
  controls fail the same way. `min-width:0` is a flex-overflow
  guard, not a cap, and is not flagged.
- Syntax cannot evade the gate (independent-review BLOCKs, Dec 31):
  case (`MIN-HEIGHT:20PX`), signs, exponents (`2e1px`), every unit
  (`15pt`, `0.5cm`, `1.25rem`, `3em` at a 12px font, `3rem` under a shrunk root,
  `min-height:100%`, `3svh`, `3cqw`, `3ch`, `1lh`),
  logical properties (`min-block-size`, `inline-size`),
  `flex`/`flex-basis`/`grid-template-*`/`contain-intrinsic-size`
  shorthand caps, content keywords (`width:max-content`),
  `inherit`, unknown/unprovable functions (`round()`, `mod()`,
  `hypot()`, `var()` with any fallback, `min(48px,100%)` as a
  floor, `clamp(0,20px,100px)` as a cap), quoted/spaced/`~=`
  role and type selectors, `label`/`legend`/`option`/`area` subjects,
  CSS escapes, comments (including inside a property name),
  `@media`/`@supports`/`@layer`/`@container` nested inside a
  rule, `&` nesting, `@keyframes` sizes, `zoom`/`scale`/
  `transform:matrix()`/`clip-path` shrink, `all:unset` floor
  resets, entity-encoded inline styles, `iframe srcdoc`, and JS
  backtick/bracket/`setProperty` (any case/concat property name)/
  `cssText`/object/concat/template/ternary/`let`-`var`-bound/
  style-alias/`animate`/`attributeStyleMap`/`innerHTML`/
  `insertRule` forms are classified exactly like a plain px
  declaration. Relative, `var()` and function sizes that cannot
  be proven >= 48px fail unless allowlisted by exact
  file+selector+property+value or floored by a proven min-size
  in the same block (`width:max-content;min-width:48px`).
  A glyph/non-tappable allowlist entry cannot cover the 44-47px
  band — that band needs a `floor` entry, and a required label
  floor must be a proven 48px, not a full-bleed percentage.
  A third hostile round (on d064664) closed font-relative
  `em`/`rem` floors (they prove nothing: `3em` at a 12px font is
  36px), percentage min-sizes, `cursor:pointer` split into
  another rule, generic classes/ids shipped markup puts on a
  control, caps on required-floor selector variants,
  selector-list nesting, comment-split inline/`cssText`
  declarations, escaped at-rule names (`@\69mport`),
  `::part`/class-attribute selectors, persistent (fill/infinite)
  keyframe shrink, computed style property names, prototype/
  `Reflect`/descriptor/attribute-node style writes, encoded
  literal values (`atob`/`fromCharCode`/`join`), DOMParser/
  fragment/`setHTML`/Blob/tagged-template injection, computed
  `eval`/`Function` bodies, computed dynamic `import()`/worker/
  service-worker/`importScripts`/`fetch` loads, computed
  script-element loads, and embedded-document references
  (`iframe`/`object`/`embed`, modulepreload, importmap, SVG
  shapes inside a link). Exact computed-site and code-exec
  allowlist entries cover only reviewed third-party bundle sites
  and lazy loaders whose callers pass literal filenames of
  scanned files; stale entries fail. Two shipped declarations
  grew to proven px instead of being allowlisted (writing-desk
  bar number `min-width:3em` → `48px`, reader passage panel
  `max-width:min(24rem,90vw)` → `min(384px,90vw)`).
  181 seeded self-test cases cover each spelling.
  A fourth hostile round (on 67a3e3f) closed ancestor/universal
  shrink and clip (`body{zoom:.4}`, a wrapper's
  `transform:scale(.4)`/`clip-path`, an ancestor
  `overflow:hidden` cap, `rotateX` foreshortening), bracket
  style access (`el['style']`, concat/optional forms,
  `attributes.style.value`), static `import`/`export ... from`
  references, JS-created control classes (`innerHTML`,
  `createElement` + `className`/`classList`) and JS-assigned
  `cursor:pointer`, animation persistence split across rules or
  behind `var()`, literal-provable JS values (`(10+10)+'px'`,
  `at(0)`, `String.raw`, `Number()`, spread `setProperty`, a
  bound `setProperty` alias, `Object.assign` computed keys in
  any position and getters), floor removal
  (`removeProperty`, `cssText=''`, stylesheet `disabled`,
  `deleteRule`), computed loaders (`fetch(name)`, XHR,
  `setAttribute('src', name)`, bracket `serviceWorker`/`eval`,
  an `eval` alias, `setTimeout(code)`), and `<base href>`, SVG
  circle/ellipse diameters in a link, iframe height attributes,
  Blob concat payloads and viewport `initial-scale` shrink.
  Exact computed-site allowlist entries now also cover reviewed
  data fetches (catalog/dictionary/model/cover), Promise-resolve
  timer callbacks, and book-content attribute writes in the
  EPUB/FB2/ODT/web-document sanitiser paths; stale entries
  fail. 206 seeded self-test cases cover each spelling; census
  still 0 (539 declarations, 63 under 48px all allowlisted,
  121 reported lines).
  A fifth hostile round (on 09f2f03, groups 1/2/4/6/7) closed
  `:has()` ancestor shrink/clip/overflow
  (`div:has(>button){zoom:.4}`, a `clip-path`, an
  `overflow:hidden` cap same-block or split across rules; a
  sibling `:has(+button)` and a non-control `:has(>span)` still
  pass), bracket `setProperty` (`el['style']['setProperty']`,
  concat/backtick/optional/spread method names) and
  `Reflect.get(el,'style')` used directly or bound to an alias,
  uppercase/backtick/concat `createElement` control classes
  (`createElement('BUTTON')`, ``createElement(`button`)``,
  direct-chain `className`), numeric `toString` literal values
  (`(20).toString()+'px'`, `20..toString()+'px'`, radix forms),
  and `cssText=null`/`undefined`/`void 0` clearing (bound names
  and a declaration-free string included). 213 seeded self-test
  cases cover each spelling; census still 0 (539 declarations,
  63 under 48px all allowlisted, 121 reported lines).
  A sixth hostile round (on fb574bf, groups 1/2/4/6/7 spelling
  variants) closed `:has()` overflow pairing across overlapping
  selector spellings (`div:has(>button){overflow:hidden}` with a
  `div:has(button){height:20px}` cap, whitespace and
  element-case variants; a sibling `:has(+button)` and a
  non-control `:has(>span)` still pass), `Reflect?.get` style
  access and backtick/optional `bind` spellings of a bound
  `setProperty` alias, `createElement` receiver spellings
  (`window.document`, `document?.createElement`,
  `document['createElement']`) for JS-created control classes,
  optional/bracket numeric `toString` values
  (`(20).toString?.()+'px'`, `(20)['toString']()+'px'`), and
  `cssText=void(0)`/`void 1`/`(null)` clearing. 218 seeded
  self-test cases cover each spelling; census still 0 (539
  declarations, 63 under 48px all allowlisted, 121 reported
  lines).
  A seventh hostile round (on c62dd28, four generalized
  groups) closed optional/bracket/concat/backtick spellings of
  every style/DOM method — `setProperty`, `removeProperty`,
  `removeAttribute`, `setAttribute` — including through
  `bind`/`call`/`apply` chains, bound and unbound method
  aliases, `Reflect.apply` and `Function.prototype.call.call`;
  document-alias `createElement` control classes and loaders
  (`const d = document; d.createElement('button')`, window
  aliases, alias chains, destructured and bound
  `createElement` function aliases; a `div` still passes);
  numeric literal values `(20).toLocaleString()+'px'`,
  `(20).toFixed()+'px'` (with `toPrecision`/`toExponential`),
  `[2,0].join('')+'px'` and bound-array joins, and
  `String`/`Number` in optional/receiver/bound-alias
  spellings; and `cssText=false` / any non-string clearing
  (`true`/`{}`/`[]`/`NaN`/`Symbol()`, bound names,
  `setAttribute`/`Object.assign` forms). Eight seeded cases
  (226 total) cover the four groups; census still 0 (539
  declarations, 63 under 48px all allowlisted, 121 reported
  lines).
  An eighth hostile round (on 1833f9e, four generalized
  groups) closed `Function.prototype` apply/call chains of any
  length/spelling (`apply.call`, `call.apply`, `apply.apply`,
  `call.call.call`, bracket forms, a `bind` result invoked
  immediately) and parenthesised method `.call`/`.apply`
  (`(el.style.setProperty).call(...)`, a parenthesised alias);
  document sources for `createElement` control classes and
  loaders (`el.ownerDocument`, nested destructuring
  `{x:{document:d}}`/`{document:{createElement:ce}}`, an
  object-property or array-slot document, an IIFE returning or
  receiving the document, `Reflect.get(window,'document')` and
  `Reflect.get(document,'createElement')`) and control classes
  assigned to a control found by
  `querySelector`/`querySelectorAll`/`getElementsByTagName`/
  `closest` (variable, indexed, iterated and direct-chain
  forms; a `div`/`span` still passes); numeric literal values
  `20n`/`BigInt(20)`, `(20).valueOf()`, `[20].toString()`,
  hex/binary/octal/separator numerals, `Math.floor`/`min`/
  `round` (alias and destructured included), `slice`/
  `substring`, unary `+'20'`, `new String(20)`, and
  `[[2,0]].flat().join('')` with bound-array flat joins; and
  bare `:not(span)`/`:is(:not(span))` caps (a specific
  non-control element and a `:not()` list excluding every
  control tag still pass) with `:has()` overflow subset
  pairing (`div:has(>button,>span){overflow:hidden}` against a
  `div:has(>button)` cap and the reverse; a sibling and a
  non-control subset still pass). Eight seeded cases (234
  total) cover the four groups; census still 0 (539
  declarations, 63 under 48px all allowlisted, 121 reported
  lines).
  A ninth hostile round (on be49ab6, five generalized groups)
  closed native media controls (`audio[controls]`/
  `video[controls]` caps, shrink, inline/height-attribute and
  markup/created-with-controls classes; bare `audio`/`video`
  still pass); min-size keyword floor removal through JS
  (`setProperty('min-height','unset'/'initial')`, direct
  `minHeight='unset'`, style-object and cssText forms; a
  `height`/`max-height` keyword still passes); style-object
  sources through an array/object container
  (`[el.style][0]`, `({s:el.style}).s`), a bound container
  alias, destructuring out of one, and an IIFE parameter, plus
  a `<style>` element's `innerHTML`/`innerText` stylesheet
  text; literal values `Number.parseInt`/`parseFloat`,
  `'20'.concat('px')`, `({v:'20px'}).v`, bitwise
  `(20|0)`/`(20&31)`/shift/`~-21`, `Array.of(2,0).join('')`
  (with `Array.from`), `unescape`/`decodeURI`, `JSON.parse`
  (member forms included) and `Object.values`/`entries`
  (bound-object forms included); and control-class spellings
  through template interpolation
  (``createElement(`but${'ton'}`)``, ``classList.add(`ev${'il'}`)``),
  `className='ev'+'il'`, `setAttributeNS(null,'class',...)`,
  and a markup button found by `getElementById`/
  `getElementsByClassName` (variable and direct-chain forms; a
  markup `div` with the same id still passes). Ten seeded
  cases (244 total), two per group; census still 0 (539
  declarations, 63 under 48px all allowlisted, 121 reported
  lines). A tenth hostile round (on 7b1203d, six generalized
  groups) closed media controls switched on by
  `toggleAttribute('controls')`, `setAttribute('CONTROLS','')`
  in any case, and `setAttributeNS(null,'controls','')`, plus
  an `<area href>` whose `coords` present a small hit area
  (rect/circle/poly bounding box, markup or JS-assigned; a
  48px box and a href-less area still pass); `cssText`
  min-size `inherit` (and `min-content`, `all:inherit`)
  floor removal; style objects through nested containers,
  `Map`/`Set`/`Array.from`/`at`/`pop`/`shift`, IIFE return,
  and ternary/or/nullish/comma branches, plus a `<style>`
  element's `append`/`prepend`/`replaceChildren` stylesheet
  text; literal values through `structuredClone`, spread
  object/array, and `Reflect.get` of a literal; control
  classes put on by `Object.assign`/`Reflect.set`/
  `defineProperty` `className` and through `document.links`;
  and `location`/`location.href`/`assign`/`replace` (plus
  `window.open`, href/action and meta-refresh) navigation to
  a `data:text/html` payload, decoded (percent/base64) and
  scanned as a page. Twelve seeded cases (256 total), two per
  group; census still 0 (539 declarations, 63 under 48px all
  allowlisted, 121 reported lines, identical to 7b1203d).
  An eleventh hostile round (on 82a9ed2, seven generalized
  groups) closed JS tappability gating a class cap — an element
  JS makes tappable by `role` (property, `setAttribute`,
  `Object.assign`/`Reflect.set`/`defineProperty`), an
  `onclick`/pointer/touch handler, `addEventListener('click')`
  (concat/bracket/optional spellings), `tabIndex >= 0`
  (property or attribute; `-1` and a plain `div` still pass),
  `contentEditable` or `draggable` carries its class/id as a
  control selector, including an element found by
  `querySelector('.evil')`/`getElementById`; `dataset`/
  `setAttribute`/`setAttributeNS`/`toggleAttribute` `data-*`
  (camelCase `dataset.evilMode` included, markup `data-*` on a
  control too) gating an attribute selector naming it, with
  presence and `=`/`~=`/`|=`/`^=`/`$=`/`*=` conditions matched
  by their real semantics (a computed value matches any, a
  value mismatch and a plain `div` still pass);
  `classList.value` (dot/bracket, direct-chain, `Object.assign`/
  `Reflect.set` on `classList`) putting the class on like
  `className`; identifier unicode escapes on DOM/style members
  (`b.styl\u0065.minHeight`, `create\u0045lement`,
  `class\u004cist`, `\u{...}` forms — string contents keep
  their bytes); the legacy `sheet.addRule(selector,
  declarations)` in dot/bracket/concat/optional/bound-alias
  spellings; SVG `path`/`polygon`/`polyline`/`line` bounding
  boxes inside a link/button (curves and arcs sampled, an
  explicit `stroke-width` counted; a 48px box still passes);
  and `legend` as a tappable subject (cap, variant, markup/
  created class, `:is(legend)` and a `:not()` list that fails
  to exclude it). Fourteen seeded cases (270 total), two per
  group; census still 0 (539 declarations, 63 under 48px all
  allowlisted, 121 reported lines, identical to 82a9ed2).
  A twelfth hostile round (on a999c9d, six generalized
  groups) closed dataset aliases and destructuring
  (`const d = b.dataset; d.evil = '1'`, `const {dataset: d} =
  b`, container/Reflect.get/alias-chain spellings, and
  `Object.assign`/`Reflect.set`/`defineProperty` on the alias,
  computed keys included; a plain `div` and a value mismatch
  still pass) gating an attribute selector; attribute-selector
  namespaces (`[*|data-evil]`/`[|data-evil]` and the same
  spellings for `role`/`tabindex`/`type`/`class` name the
  no-namespace attribute a control carries; a named namespace
  `[x|data-evil]` and a value mismatch still pass); classList
  aliases and destructuring (`c.value`, `c.add`/`toggle`/
  `replace`, `Object.assign`/`Reflect.set` on the alias, a
  bound or destructured `add` method; a plain `div` still
  passes); `sheet.addRule` through `call`/`apply`/`bind`
  chains, bracket/concat member spellings, `Reflect.apply`,
  `Function.prototype` call/apply chains, and bound/unbound/
  destructured/`Reflect.get` aliases (a 48px rule and a
  non-control selector still pass); SVG presented size under
  `transform` scale/matrix lists on the shape or a `<g>`
  ancestor and under viewBox-to-viewport scaling
  (`preserveAspectRatio` meet/slice/none; a 48-unit rect in a
  120-unit viewBox shown at 48px fails, a 24-unit rect scaled
  x2 or in a 24-unit viewBox shown at 48px passes, a viewBox
  with no provable viewport fails closed); and SVG shapes
  inside a `role`/`onclick`/`tabindex >= 0`/`contenteditable`
  ancestor (the shape itself included; a plain `div` and
  `tabindex="-1"` still pass). Twelve seeded cases (282
  total), two per group; census still 0 (539 declarations, 63
  under 48px all allowlisted, 121 reported lines, identical
  to a999c9d).
  A thirteenth hostile round (on 3b02153, six generalized
  groups) closed dataset/classList aliases held in containers
  (object/array slots, a Map value, a mutated or pushed
  container, nested slots), arriving as an IIFE parameter
  (including a destructured `{dataset: d}` parameter and an
  element parameter), or spelled with a bracket-concat member
  (`b['data'+'set'].evil`, `b['class'+'List'].add('evil')`,
  `c['val'+'ue']`, `Object.assign` on a container slot or a
  bracket-concat receiver; a plain `div` and a value mismatch
  still pass); class/id attribute selectors naming a control's
  class/id with every operator and namespace spelling
  (`[class~="evil"]`, `[class^="ev"]`, `[*|id="evil"]`,
  `[|class="evil"]`, presence; a named namespace, a value
  mismatch, a plain `div`, and `[class="evil"]` against a box
  classed `evil other` still pass); `sheet.insertRule` /
  `sheet.replace` / `sheet.replaceSync` stylesheet text
  through `call`/`apply`/`bind` chains, bracket/concat
  members, `Reflect.apply`, `Function.prototype` chains, and
  bound/unbound/destructured/`Reflect.get` aliases (a 48px
  rule, a non-control selector and a plain string `replace`
  still pass); SVG CSS transform/geometry shrink — a
  stylesheet `transform`/`scale`/`zoom` rule or a CSS geometry
  property (`width`/`height`/`r`/`rx`/`ry`/`d`, `max-width`
  caps) matching the shape, its `<svg>`/`<g>` or an ancestor
  presents the small box the attributes deny (`.icon{transform:
  scale(.4)}` on a 48-unit rect, `.evil{width:20px}` on a
  `width="48"` rect; geometry grown to 48px in CSS passes);
  SVG geometry attribute units — absolute units convert
  exactly (`15pt`/`0.5cm` fail, `36pt`/`1.27cm` present 48px
  and pass, a `36pt` viewport scales its viewBox) and
  font-relative units (`1em`, `3em`) fail closed; and
  `cursor:pointer` on a markup ancestor gating the capped box
  inside it, and on an ancestor/`<svg>`/`<g>`/shape gating the
  SVG shape inside it (`.wrap{cursor:pointer}` over a 20-unit
  rect, `svg{cursor:pointer}`, an inline cursor ancestor; a
  48-unit shape, a sibling, and a plain `div` still pass).
  Twelve seeded cases (294 total), two per group; census
  still 0 (539 declarations, 63 under 48px all allowlisted,
  121 reported lines, identical to 3b02153).
  A fourteenth hostile round (on 65246f3, three generalized
  groups) closed alias delivery through a WeakMap container
  (dataset, classList and the element itself held keyed by
  the element, constructor pairs, a bound read and
  `Object.assign` on the read included; a plain `div` and a
  value mismatch still pass), through Promise resolution
  (`Promise.resolve(...).then(...)`, `await` and
  `Promise.all([...])` destructuring, across dataset,
  classList, style and the element itself; a plain `div`
  and a 48px style still pass), and through a generator
  yield (`g().next().value`, an iterator variable and a
  direct chain, across dataset, classList, style and the
  element; a plain `div` and 48px still pass). Six seeded
  cases (300 total), two per group; census still 0 (541
  declarations, 63 under 48px all allowlisted, 121 reported
  lines; the two extra declarations are pass-valued
  `height:auto`/`width:auto` writes on a style-object
  parameter in the PDF bundle that the new parameter
  binding now counts, with no new failure or report).
  A fifteenth hostile round (on dfa17ed, seven generalized
  groups) closed alias delivery through iteration and
  callbacks (`for-of`/`for-await`, `forEach`/`map`/`filter`/
  `find` and the callback family, `Array.from`, Map/Set
  `values()` and `Symbol.iterator` reads, bound containers
  included), through `Proxy`/`Object.create` wrappers
  (fail-closed) and as a `CustomEvent` detail or
  `MessageChannel`/`postMessage` data payload (event names
  match when both are literal; a mismatch and a plain `div`
  still pass), and through a bracket/concat container `set`
  (`m['set']`, `m['se'+'t']`) on Map/WeakMap alike. It also
  gates native pseudo-element hit areas bare or
  element-qualified (`::-moz-range-thumb`,
  `::file-selector-button`, calendar/spin/search-cancel/
  scrollbar/resizer; the range track is not a thumb and 48px
  passes), `iframe`/`object`/`embed`/`frame` CSS caps
  (48px and full-bleed `100%` pass), a JS-created or JS-found
  viewport meta with `initial-scale` below 1 (property,
  bracket, `setAttribute` and `Object.assign` spellings;
  scale 1 and a non-viewport meta pass), and literal-provable
  unary-chain/regex values (`~~20.9+'px'`,
  `/20px/.exec('20px')[0]` and the RegExp/string-match twins;
  48px forms pass). Fourteen seeded cases (314 total), two
  per group; census still 0 (541 declarations, 63 under
  48px all allowlisted, 121 reported lines, identical to
  dfa17ed).
  A sixteenth hostile round (on f54f2e3, six generalized
  groups) closed ancestor `perspective` (property,
  `perspective()` transform, `:has()`/universal/inline/
  JS-set) with a negative or unprovable
  `translateZ`/`translate3d`/`matrix3d`/`translate` z on the
  tappable box (positive z, no perspective and an unrelated
  perspective selector pass) and `foreignObject` clipping a
  control descendant below 48px (48px, a plain `div` and
  `overflow:visible` pass); `speculationrules`
  prerender/prefetch references in markup or JS-built
  scripts and prerender/prefetch links (listed URLs must be
  scanned; document-source rules and unparsable rules fail
  closed; scanned and empty rules pass); alias delivery
  through `Promise.withResolvers`, thenables,
  `WeakRef.deref()`, object and `defineProperty` getters,
  class fields/static fields/getters/constructor slots,
  default parameters, `arguments`, rest and
  rest-destructured parameters, `Object.freeze`/`seal`
  containers, `Object.create` descriptor value/get slots,
  Set `symmetricDifference`/`union`/`intersection`/
  `difference`, `toReversed`/`toSorted`/`toSpliced`/`with`,
  `Object`/`Map` `groupBy`, and
  `cloneNode`/`importNode`/`adoptNode`, across dataset,
  classList, style and the element (a plain `div` passes);
  `KeyframeEffect`/`Animation`/`setKeyframes` scale and
  size keyframes including property-indexed arrays (48px
  and opacity-only pass); literal-provable
  `JSON.stringify`/`Object.fromEntries`/`reduce`/string
  `replace`/`DataView`/typed-array/regex-`.source`/named
  groups/`Intl.Segmenter` size values (48px forms pass);
  and `adoptedStyleSheets` clearing (assign `[]`, length,
  pop/shift/splice, delete; document or shadow root, bound
  alias and bracket spellings; adding sheets and an
  unrelated array pop pass). Twelve seeded cases (326
  total), two per group; census still 0 (541 declarations,
  63 under 48px all allowlisted, 121 reported lines,
  identical to f54f2e3).
- Editing the checker or its test needs independent review: both
  paths are in the correction-to-check label gate and CODEOWNERS.

## Census (checker on main, then on this change)

| | failures | at 44px floor | under-floor tappable | missing required floors | allowlisted |
|---|---|---|---|---|---|
| before | 72 | 51 | 12 | 9 | 61 reported (63 in full CI scan) |
| after | 0 | 0 | 0 | 0 | 67 reported in full scan (63 under-48px + exact-value relative exceptions) + 3 exact third-party worker references |

Fixed by growing, never deleting: all 51 declared 44px hit areas to
48px (sidebar/library nav, dialog close, reader dock bar/categories/
buttons/selects/inputs, heading actions, timeline scrub and buttons,
catalog chips/buttons/borrow, discovery, audiobook extras, release
and in-app download actions, syllabus planner, library triage,
offline share, account sync, free-shelf check/import/actions, mobile
actions, tools/view toggle, book spines, narrator stop, link-player
buttons, writing-desk controls, local book picker), the 12
under-floor tappable caps (view-toggle width/min-width, close
33px box, colour input 40px, reader toolbar/narrator buttons 38px,
dock categories 42px/38px, heading actions 38px, note textarea
42px), and 9 missing floors (checkbox label rows: backup ack,
catalog consent, import copies, free-shelf check, narrator bar,
sanctuary tools, reader dock; plus primary/secondary buttons).
Startup CSS stays inside the 70,000-byte budget (69,407 bytes). Full scan after the sixteenth hardening round: 3 stylesheets, 2 pages, 103 JS files, 541 size declarations, 63 under 48px all allowlisted, 0 failures (121 reported lines: 67 allowlisted declarations, 4 exact reference allowlist sites, 50 exact computed-site/code-exec allowlist sites).

## Honest limits

This is a static declaration gate. It cannot measure a control sized
only by padding/font or absolute inset geometry, a generic class
applied to a control only at runtime with no markup/cursor signal,
a JS size or markup/stylesheet payload computed at runtime
(canvas/selection geometry, book content), a full-bleed
`height:100%` whose parent is small, or a transient keyframe
scale/zoom, and it is not a rendered or device audit.
Rendered rects, neighbour overlap and the installed-app thumb remain
**device UNVERIFIED**. The earlier rendered-floor attempt is PR #248
(conflicting, not on main); this gate is the enforcement half that
lands on main regardless, and any rendered floor sheet must still
pass it.
