# AnF Books — release notes (DRAFT)

**Status: draft, nothing published.** Covers changes merged to `main` since v1.17.0 (Dec 7, 2026), through PR #87.
The next version number is not set; the release tooling treats new features as a minor bump, so it would be 1.18.0 (Kelvin's call).
Changes that are only on `integration/grok-kevo` are not included.

"Tested" means the automated suite passed (`node work/run-tests.cjs`: 127 passed, 0 failed, 28 skipped with Playwright Chromium installed, per COORDINATION.md; without Chromium on the docs box it was 107 passed, 1 failed, 47 skipped, the one failure being the known `shelves-browser.cjs` Chromium-missing failure). Anything that needs a real device is marked UNVERIFIED.

## Read aloud

- Read aloud no longer fails silently when the voice list stalls (#84).
- A free offline voice (Piper) narrates ahead of playback, cleans page numbers, headers and web addresses from the text, caches audio, and keeps a reading place that survives restarts (#85).
- Word highlighting, speed from 0.25x to 4x, sleep timer up to 120 minutes, and bookmarks that resume at the words they were made on (#87).
- Piper is not bundled; the app shows install instructions when it is missing.
- UNVERIFIED: narration with real Piper audio has not been run, and the highlighted word is an estimate from playback time. Takes effect only after the updated build is installed.

## Library answers for a voice assistant or script

About 55 new one-sentence answers, all computed on the device from your own library (#37 to #81): reading streaks and longest streak, reading stats overall and by tag, resume reading, set progress, rate a book, add a note, jump to a chapter, annual reading goal and progress, shelf and series progress, books finished or added by week, month, year, tag, author or shelf, pages read and reading time by day, week, month and year, longest and shortest unread book, average pages, duplicates, largest series, highest rated tag, tag list, recommendations by mood, from a top author, similar books, short books, and stale-book nudges. Read-aloud controls and a sleep timer by voice (#41).

## Not in this draft

- Staging-only wording fixes for `pagesLeftToRead`, `finishedSeries` and `shelfProgress` tests are not merged yet.
- PR #83 (offline OCR for Spanish and Kiswahili) is still open; the screenshot-block removal has no PR yet.
