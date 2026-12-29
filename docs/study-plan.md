# 10-Day / 7-Topic Study Plan (original)

Library nav → **10-Day Study Plan**. Local-only; progress is sealed with
the library key in the vault settings record (readable only while the
library is open, owner-fenced across lock/library switches); no network,
no bundled copyrighted text. Progress saved by an earlier version in plain
`localStorage` (`anfbooks.studyPlan.v1`) is never auto-migrated or
auto-deleted: the dialog offers a verified move into sealed storage
(plain copy removed only after readback), merges ticks if both copies
exist, and surfaces an unreadable copy untouched until the user discards
it. A failed save reverts the control and says so.

## What it is

- Days 1–7: persuasion psychology, AI literacy, nervous system & stress,
  financial literacy, Stoicism & resilience, communication, self-awareness &
  values — each with an honest claim, a named primary source, a reading task,
  a same-day practice, and a closed-book recall prompt.
- Day 8: interleaved retrieval across all seven. Day 9: teach-back.
  Day 10: values review + scheduling the next 30 days.
- Optional 15-day extension (adjacent variant set, labelled): personal
  branding, emotional intelligence, the life you actually want, plus
  retrieval and close-out days.
- Every day carries a daily-abstract prompt rotating
  intelligence · memory · education · skills · money (money ideas route to
  the Business chat), and a spaced-review queue at +1/+3/+7/+14/+30 days.
- "Find books for this in my library" drives the real library search.

## Honest frame

Ten days starts a practice; it does not make anyone unrecognisable.
Method follows Dunlosky et al. (2013): practice testing and distributed
practice are the two high-utility techniques; rereading/highlighting are
low utility. Topic claims are bounded: financial teaching alone explains
~0.1% of behaviour variance (Fernandes et al. 2014) so money day is
just-in-time and decision-tied; popular polyvagal framing is contested
(Grossman 2023) so nervous-system day sticks to sleep/exercise/breathing;
Stoic training evidence is small-trial (MacLellan & Derakshan 2021, n=45).

Nothing here is coursework help for any AI-barred course.

## Conflated set, labelled

The source video file for this lane actually showed a free on-device
voice-cloning model (ZONOS3-Mini by Zyphra, Apache 2.0 weights, 43 listed
languages, ~920 MB browser download, vendor-run benchmarks). The dialog
includes it as an evaluation gate only — consent, pack-truth (a clone is
never the original voice pack), ears verdict, size, and offline proof —
with no model bundled or downloaded.

## Tests

`node work/tests/study-plan.cjs` — synthetic assertions over schedule,
spacing, abstract rotation, extension set, and the voice-clone gate.
Device/ears UNVERIFIED until tried on a real phone.
