# AUDIT-REPORT.md — AnFBooks (weekly audit and cleanup)

## Week of Dec 12, 2026 (Grok, Audit and Cleanup)

Run: Saturday Dec 12, 2026 (America/Los_Angeles). Branch `integration/grok-kevo`. Audited staging at `935ed4d` and `main` at `ef22920`.
No cleanup was landed; nothing was deleted; no branch was deleted. Workflows, licences, prices, paywalls and secrets were not touched.

**Staging vs main drift:** staging contains all of main (0 commits behind) and is 13 commits ahead (Grok batches, PR #115). Main was not merged.

### Tests
`node work/run-tests.cjs` on staging as is: 149 passed, 0 failed, 29 skipped (Electron, Windows, live network or a browser script run by another test; UNVERIFIED on this box). Last week: 127 / 0 / 28.

### New since Dec 9
- The Dec 9 proposal to remove `work/library-voice-style.cjs` and its test is done (both files are gone), so it is closed.
- 43 files were added: read-aloud modules (`vendor/readaloud-{characters,download,export,pronunciation,smart-import}.js`), a Linux port (`work/package-linux.py`,
  `work/thingsbook-desktop/linux/anf-books.sh`), external-link handling and about 30 tests. Every new module is loaded by `index.html` or imported by `main.cjs`/`build-apps.py`, and every new test is run by the runner. Dead code and unused files: none found.
- `grok/*` branches: 91 (unchanged), 83 with commits not in main; no new branch. Still all superseded; do not merge.
- `build-loop/` (20 MB) is no longer byte-identical to AnF's (11 differences from `diff -rq`, after AnF's ui-ux-pro-max adoption; AnFBooks #114 also touched it). Pick one source of truth.
- Open PR: #115 (staging batch). Not touched.

### Still pending (not re-proposed)
1. Deduplicate `build-loop/` across AnF and AnFBooks.
2. Whether to delete the 83 superseded unlanded `grok/*` branches (the user decides; none deleted).
3. `work/tests/shelves-browser.cjs` fails instead of skipping when Chromium is missing (Test Writer already flagged it).

---

# Previous report: Dec 9, 2026 (kept for history)
Run: Grok (Audit and Cleanup), Dec 9, 2026 (America/Los_Angeles). Branch: `integration/grok-kevo`.
Audited: `main` at `69a5536` and staging `integration/grok-kevo`. No branch was deleted. Workflows,
licences, prices, paywalls and secrets were not touched.

## Test suite used

- `npm install --prefix work/test-tools playwright@1.63.0` (gitignored), then `node work/run-tests.cjs`.
- Before and after the cleanup: 127 passed, 0 failed, 28 skipped. The skipped tests need Electron,
  Windows or a live network; they are UNVERIFIED on this box.
- Not run: `core/` Rust `cargo test` (no Rust code was changed).

## Cleanups landed

| Commit | Cleanup | Tests |
|---|---|---|
| `1a43b04` | Removed `work/library-voice-style.ts`, a TypeScript copy of `work/library-voice-style.cjs`. Nothing imports, builds or tests the `.ts`. Only the `.cjs` (the copy the test runs) got the Dec 1 page-count fix, so the `.ts` was already stale. | 127 passed / 0 failed / 28 skipped |

## Findings

### 1. Duplicate features

- **The library-voice family was built many times.** 83 unlanded `grok/*` branches add their own
  helper files for the same answers: what was I reading, time left, stats, search, streaks,
  recommendations and styles. Examples: `library-voice-helpers.js` was added separately on 9
  branches, and a voice-search helper (`voiceSearchLibrary`, `searchLibraryByVoice`, `voiceSearch` and others) on about 14. `main` already has 111
  `window.*` library answers in `outputs/ThingsBook/app.js`; the "23 audit families" ported the
  canonical picks.
- `work/library-voice-style.cjs` (with its test `work/tests/library-voice-style.cjs`) is itself a
  copy of logic that lives in `outputs/ThingsBook/app.js` (`lastBookInProgress`, `whatWasIReading`,
  `estimatedTimeLeft`). The app does not use the module. **Proposed:** remove the module and its test,
  or point the test at the app's own functions.
- **Cross-repo duplicates.**
  - `build-loop/` (14 MB) is byte-identical to AnF's `build-loop/`.
  - Piper read-aloud is implemented separately here and in AnF (`neural-speech.ts`). They are
    separate apps, so this is recorded only.
  - AnF's HANDOFF.md says `bionic-spotlight`, `concept-simulator` and `spatial-scrubber` were
    cross-ported to ThingsBook. No such files exist here.

### 2. Dead code

- The only clear case was the `.ts` copy, removed above. A scan of `work/`, `outputs/ThingsBook/` and
  `core/` (non-vendor) found every other script referenced or used as a build entry point
  (`work/finalize-independent.py`, `work/verify-release-1125.py` and `core/personal-voices/build-*.py`
  are entry scripts).

### 3. Unused files

- Nothing clearly unused beyond the items above. `outputs/` (71 MB) is the shipped app; not audited for size.

### 4. `grok/*` branches whose work never landed in main

91 `grok/*` branches in total:
- 8 have landed (`git cherry` shows no unique patches);
- **83 have commits not in main**, and none of them is on staging.
Each branch's added functions were compared with main's identifiers:
- 26 branches (including the 4 notes-only ones) add nothing main lacks by name.
- The other 57 add only renamed versions of answers main already has. Examples: `libraryCount` →
  `librarySummary`, `howMuchLeft` → `pagesLeftToRead`/`estimatedTimeLeft`, `voiceSearchLibrary` →
  `searchLibrary`, `readingStreakSummary` → `readingStreak`, `markFinishedByVoice` → `markAsFinished`,
  `addVoiceNote` → `addBookNote`.
- Not on main: genre answers (`booksByGenre`, 4 branches). They do not apply, because the app has no
  genre field by design and tag answers cover the same need. Also not on main: per-shelf colour themes
  (`grok/library-voice-stats-themes`), UNVERIFIED whether wanted.
- 4 branches are notes only.
**Result: no stranded feature worth rebuilding was found.** This answers Gap Recovery's request in
COORDINATION. Do not merge the old branches.

The full per-branch table is in the appendix.

### 5. Other

- `work/tests/shelves-browser.cjs` fails instead of skipping when Playwright's Chromium is missing.
  The Test Writer already flagged this in COORDINATION; it is not repeated in Proposed.

## Needs the user's decision before anything is deleted

1. Remove `work/library-voice-style.cjs` and its test, which duplicate the app's own logic and are used by nothing else.
2. Deduplicate `build-loop/` across AnF and AnFBooks.
3. Whether to delete the 83 superseded unlanded `grok/*` branches (this run deleted none).

## Appendix: `grok/*` branches (AnFBooks)

| Branch | Commits not in main | Last commit | Status |
|---|---|---|---|
| `grok/books-added-this-month` | 2 | 2026-11-23 | Superseded: the capability is already on main under another name |
| `grok/books-voice-controls-2026` | 3 | 2026-11-30 | Superseded: the capability is already on main under another name |
| `grok/how-much-left` | 1 | 2026-11-21 | Superseded: the capability is already on main under another name |
| `grok/library-books-by-author` | 2 | 2026-11-23 | Superseded: the capability is already on main under another name |
| `grok/library-books-by-genre` | 3 | 2026-11-23 | Notes only (CHANGELOG + GROK-NOTE.md). Genre answers do not apply: the app has no genre field |
| `grok/library-count` | 1 | 2026-11-21 | Superseded: the capability is already on main under another name |
| `grok/library-estimated-time-left` | 1 | 2026-11-20 | Superseded: the capability is already on main under another name |
| `grok/library-pace-and-activity` | 3 | 2026-11-24 | Superseded: the capability is already on main under another name |
| `grok/library-progress` | 1 | 2026-11-22 | Superseded: the capability is already on main under another name |
| `grok/library-progress-query` | 1 | 2026-11-20 | Superseded: the capability is already on main under another name |
| `grok/library-progress-voice-20261122` | 1 | 2026-11-21 | Superseded: the capability is already on main under another name |
| `grok/library-read-aloud-status` | 1 | 2026-11-17 | Notes only (work/docs/kevo-style-read-aloud.md); readAloudStatus is on main |
| `grok/library-reading-streak` | 1 | 2026-11-20 | Superseded: the capability is already on main under another name |
| `grok/library-recommend-book` | 1 | 2026-11-19 | Superseded: the capability is already on main under another name |
| `grok/library-search-assistant` | 1 | 2026-11-20 | Superseded: the capability is already on main under another name |
| `grok/library-search-spoken` | 1 | 2026-11-21 | Superseded: the capability is already on main under another name |
| `grok/library-stats-short-recs-bookmarks` | 2 | 2026-11-29 | Superseded: the capability is already on main under another name |
| `grok/library-stats-voice-shelf-20261201` | 1 | 2026-12-01 | Superseded: the capability is already on main under another name |
| `grok/library-status-assistant` | 1 | 2026-11-17 | Superseded: the capability is already on main under another name |
| `grok/library-status-summary` | 3 | 2026-11-23 | Superseded: the capability is already on main under another name |
| `grok/library-style-features` | 2 | 2026-11-30 | Superseded: the capability is already on main under another name |
| `grok/library-style-features-2026` | 1 | 2026-11-26 | Superseded: the capability is already on main under another name |
| `grok/library-style-rating-genre-streak` | 1 | 2026-11-29 | Superseded; genre part not applicable (no genre field) |
| `grok/library-style-voice-features` | 2 | 2026-11-27 | Superseded: the capability is already on main under another name |
| `grok/library-suggest-book` | 2 | 2026-11-23 | Superseded: the capability is already on main under another name |
| `grok/library-tags-tooltips` | 1 | 2026-11-16 | Superseded: the capability is already on main under another name |
| `grok/library-total-progress` | 1 | 2026-11-21 | Superseded: the capability is already on main under another name |
| `grok/library-unfinished-count` | 2 | 2026-11-23 | Superseded: the capability is already on main under another name |
| `grok/library-unfinished-summary` | 2 | 2026-11-23 | Superseded: the capability is already on main under another name |
| `grok/library-voice-controls-series-bookmark-20261201` | 1 | 2026-12-02 | Superseded: the capability is already on main under another name |
| `grok/library-voice-count` | 1 | 2026-11-19 | Superseded: the capability is already on main under another name |
| `grok/library-voice-enhancements` | 1 | 2026-11-27 | Superseded: the capability is already on main under another name |
| `grok/library-voice-extras` | 1 | 2026-11-27 | Superseded: the capability is already on main under another name |
| `grok/library-voice-features` | 1 | 2026-11-23 | Superseded: the capability is already on main under another name |
| `grok/library-voice-helpers-2026` | 1 | 2026-11-26 | Superseded: the capability is already on main under another name |
| `grok/library-voice-more` | 2 | 2026-11-27 | Superseded: the capability is already on main under another name |
| `grok/library-voice-progress` | 1 | 2026-11-17 | Superseded: the capability is already on main under another name |
| `grok/library-voice-progress-2026` | 1 | 2026-11-30 | Superseded: the capability is already on main under another name |
| `grok/library-voice-progress-shelf-recommend` | 1 | 2026-11-28 | Superseded: the capability is already on main under another name |
| `grok/library-voice-progress-stats-recommend` | 1 | 2026-11-30 | Superseded: the capability is already on main under another name |
| `grok/library-voice-research` | 1 | 2026-11-22 | Notes only |
| `grok/library-voice-resume` | 1 | 2026-11-22 | Superseded: the capability is already on main under another name |
| `grok/library-voice-resume-search` | 1 | 2026-11-25 | Superseded: the capability is already on main under another name |
| `grok/library-voice-resume-stats` | 2 | 2026-11-29 | Superseded: the capability is already on main under another name |
| `grok/library-voice-resume-stats-20261202` | 3 | 2026-12-01 | Superseded: the capability is already on main under another name |
| `grok/library-voice-resume-styles` | 1 | 2026-11-29 | Superseded: the capability is already on main under another name |
| `grok/library-voice-search` | 2 | 2026-11-17 | Superseded: the capability is already on main under another name |
| `grok/library-voice-search-stats` | 1 | 2026-11-26 | Superseded: the capability is already on main under another name |
| `grok/library-voice-search-stats-continue` | 1 | 2026-11-26 | Superseded: the capability is already on main under another name |
| `grok/library-voice-search-stats-recommend` | 1 | 2026-11-25 | Superseded: the capability is already on main under another name |
| `grok/library-voice-stats-highlights` | 1 | 2026-11-27 | Superseded: the capability is already on main under another name |
| `grok/library-voice-stats-notes-tags-2026-12` | 1 | 2026-12-01 | Superseded: the capability is already on main under another name |
| `grok/library-voice-stats-recommend` | 1 | 2026-11-29 | Superseded: the capability is already on main under another name |
| `grok/library-voice-stats-resume` | 3 | 2026-11-29 | Superseded: the capability is already on main under another name |
| `grok/library-voice-stats-similar-progress` | 1 | 2026-12-01 | Superseded: the capability is already on main under another name |
| `grok/library-voice-stats-themes` | 4 | 2026-11-28 | Superseded (READ_ALOUD_STYLES, READING_THEMES on main); per-shelf colours are the only part not on main — UNVERIFIED wanted |
| `grok/library-voice-stats-timer-recommend` | 1 | 2026-12-01 | Superseded: the capability is already on main under another name |
| `grok/library-voice-streaks-2026` | 1 | 2026-11-28 | Superseded: the capability is already on main under another name |
| `grok/library-voice-style` | 2 | 2026-11-30 | Superseded: the capability is already on main under another name |
| `grok/library-voice-style-2026` | 2 | 2026-11-28 | Superseded: the capability is already on main under another name |
| `grok/library-voice-style-20261201` | 3 | 2026-12-01 | Superseded: the capability is already on main under another name |
| `grok/library-voice-style-extras` | 1 | 2026-11-28 | Superseded; genre part not applicable (no genre field) |
| `grok/library-voice-style-features` | 2 | 2026-12-01 | Superseded: the capability is already on main under another name |
| `grok/library-voice-styles` | 4 | 2026-11-30 | Superseded: the capability is already on main under another name |
| `grok/library-voice-styles-2026` | 1 | 2026-11-26 | Superseded: the capability is already on main under another name |
| `grok/library-voice-summary` | 1 | 2026-11-19 | Superseded: the capability is already on main under another name |
| `grok/list-unfinished` | 2 | 2026-11-21 | Notes only (docs/list-unfinished.md); listUnfinished is on main |
| `grok/random-unfinished-book` | 2 | 2026-11-23 | Superseded: the capability is already on main under another name |
| `grok/recent-reading-assistant` | 1 | 2026-11-17 | Superseded: the capability is already on main under another name |
| `grok/shelves-summary` | 2 | 2026-11-23 | Superseded: the capability is already on main under another name |
| `grok/speak-what-was-i-reading` | 1 | 2026-11-19 | Superseded: the capability is already on main under another name |
| `grok/thingsbook-last-read` | 1 | 2026-11-17 | Superseded: the capability is already on main under another name |
| `grok/thingsbook-library-assistant` | 1 | 2026-11-22 | Superseded: the capability is already on main under another name |
| `grok/thingsbook-library-voice-extras` | 1 | 2026-11-26 | Superseded: the capability is already on main under another name |
| `grok/thingsbook-library-voice-style` | 1 | 2026-11-27 | Superseded: the capability is already on main under another name |
| `grok/thingsbook-style-1` | 1 | 2026-12-01 | Superseded: the capability is already on main under another name |
| `grok/thingsbook-voice-library-controls` | 1 | 2026-11-24 | Superseded: the capability is already on main under another name |
| `grok/thingsbook-voice-library-search` | 1 | 2026-11-18 | Superseded: the capability is already on main under another name |
| `grok/voice-continue-reading` | 2 | 2026-11-18 | Superseded: the capability is already on main under another name |
| `grok/voice-library-20261127` | 1 | 2026-11-27 | Superseded; genre part not applicable (no genre field) |
| `grok/what-am-i-reading` | 1 | 2026-11-22 | Superseded: the capability is already on main under another name |
| `grok/what-am-i-reading-next` | 2 | 2026-11-21 | Superseded: the capability is already on main under another name |
| `grok/what-was-i-reading-v2` | 1 | 2026-11-22 | Superseded: the capability is already on main under another name |
| `grok/books-read-this-week` | 0 | 2026-11-22 | Landed (patch-equivalent or ancestor of main) |
| `grok/ci-release-pipeline` | 0 | 2026-12-02 | Landed (patch-equivalent or ancestor of main) |
| `grok/library-style-voice-20261201` | 0 | 2026-12-01 | Landed (patch-equivalent or ancestor of main) |
| `grok/library-voice-resume-readaloud` | 0 | 2026-11-25 | Landed (patch-equivalent or ancestor of main) |
| `grok/library-voice-search-summary` | 0 | 2026-11-18 | Landed (patch-equivalent or ancestor of main) |
| `grok/thingsbook-voice-style-2026` | 0 | 2026-11-25 | Landed (patch-equivalent or ancestor of main) |
| `grok/thingsbook-what-reading` | 0 | 2026-11-18 | Landed (patch-equivalent or ancestor of main) |
| `grok/what-was-i-reading` | 0 | 2026-11-17 | Landed (patch-equivalent or ancestor of main) |

---

## Dec 13 decisions applied (Grok, Audit and Cleanup)

- Item 1 (`grok/*` branches): not deleted. `BRANCH-ARCHIVE.md` lists all 91 branches with tip SHAs; all qualify (8 landed in main, 83 superseded or notes-only), none kept, no open PR from a `grok/*` branch. Held because the approval arrived only relayed by another bot, not from the user directly.
- Item 5 (`build-loop/`): recommendation written under Proposed in `COORDINATION.md`; nothing changed. The AnF and AnFBooks copies are byte-identical again (tree `e4bc4305`). Recommend AnF's copy as the source of truth, with AnFBooks copying it.
