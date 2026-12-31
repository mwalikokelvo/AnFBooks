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

- Shipped stylesheets: `outputs/ThingsBook/style.css`, `reader.css`,
  `vendor/link.css`.
- Pages: `<style>` block and inline styles in `index.html` and
  `tools.html`.
- JS: `min-height`/`min-width` declarations in `app.js`, `reader.js`
  and the top-level `vendor/` modules — inline and injected styles
  beat the stylesheet, so they must carry the size themselves.
  Third-party worker/wasm bundles (`pdf.worker.mjs`, `vendor/ocr/`,
  `wasm/`) ship no first-party controls and are out of scope; a
  first-party control moving there must grow this gate in the same
  change.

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
- Editing the checker or its test needs independent review: both
  paths are in the correction-to-check label gate and CODEOWNERS.

## Census (checker on main, then on this change)

| | failures | at 44px floor | under-floor tappable | missing required floors | allowlisted |
|---|---|---|---|---|---|
| before | 72 | 51 | 12 | 9 | 61 reported (63 in full CI scan) |
| after | 0 | 0 | 0 | 0 | 61 reported (63 in full CI scan) |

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
Startup CSS stays inside the 70,000-byte budget (69,392 bytes).

## Honest limits

This is a static declaration gate. It cannot measure a control sized
only by padding/font, and it is not a rendered or device audit.
Rendered rects, neighbour overlap and the installed-app thumb remain
**device UNVERIFIED**. The earlier rendered-floor attempt is PR #248
(conflicting, not on main); this gate is the enforcement half that
lands on main regardless, and any rendered floor sheet must still
pass it.
