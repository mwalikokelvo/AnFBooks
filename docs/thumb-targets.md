# Thumb targets

Thumb pad ~7mm; WCAG 2.2 AA floor 24px, Apple 44pt, Material 48dp (~9mm). The floor sheet `outputs/ThingsBook/thumb-targets.css` loads last and grows hit areas in-flow (min-width/min-height) so expanded areas cannot overlap a neighbour and icons/glyphs never enlarge. `!important` is the floor: component rules (several set 38-44px) cannot shrink a target under it.

Labelled exceptions only: prose links in a sentence/book text (48px would tear the line; WCAG inline exception), checkbox/radio boxes stay 24px visual with their label as the 48px hit area, `.visually-hidden` is a file input behind a real 48px proxy button (tabIndex -1), and caption labels point at a 48px control that is the target.

Gate: `work/check-thumb-targets.cjs` (seeded sub-44/sub-48 caps fail). Device UNVERIFIED.
