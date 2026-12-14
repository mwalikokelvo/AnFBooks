# AnF Books — release notes (DRAFT)

**Status: draft, nothing published.** Covers changes merged to `main` since v1.17.0 (Dec 7, 2026), through PR #103 (Dec 11, 2026).
The next version number is not set; the release tooling treats new features as a minor bump, so it would be 1.18.0 (the user's call).
Changes that are only on `integration/grok-kevo` are not included.

"Tested" means the automated suite passed (`node work/run-tests.cjs`: 127 passed, 0 failed, 28 skipped with Playwright Chromium installed, per COORDINATION.md; without Chromium on the docs box it was 107 passed, 1 failed, 47 skipped, the one failure being the known `shelves-browser.cjs` Chromium-missing failure). Anything that needs a real device is marked UNVERIFIED.

## Read aloud

- Read aloud no longer fails silently when the voice list stalls (#84).
- A free offline voice (Piper) narrates ahead of playback, cleans page numbers, headers and web addresses from the text, caches audio, and keeps a reading place that survives restarts (#85).
- Word highlighting, speed from 0.25x to 4x, sleep timer up to 120 minutes, and bookmarks that resume at the words they were made on (#87).
- Round 3 (#89): a pronunciation dictionary, smart imports that strip page numbers, headers and web addresses from plain-text books (and say what was skipped), and whole-book offline narration downloads. Round 4 (#93): quoted speech is read in a different free Piper voice per character, with a per-book voice picker; voices are guessed from "said X" attribution, so the picker is the fix when it guesses wrong. UNVERIFIED: no real Piper audio has been run for rounds 3 and 4.
- Piper is not bundled; the app shows install instructions when it is missing.
- Windows PDF page recognition can use a local Spanish or Kiswahili Tesseract language file for the open book (#83, merged Dec 11, 2026); English remains bundled and selected by default. UNVERIFIED with real language files.
- UNVERIFIED: narration with real Piper audio has not been run, and the highlighted word is an estimate from playback time. Takes effect only after the updated build is installed.

## Library answers for a voice assistant or script

About 55 new one-sentence answers, all computed on the device from your own library (#37 to #81): reading streaks and longest streak, reading stats overall and by tag, resume reading, set progress, rate a book, add a note, jump to a chapter, annual reading goal and progress, shelf and series progress, books finished or added by week, month, year, tag, author or shelf, pages read and reading time by day, week, month and year, longest and shortest unread book, average pages, duplicates, largest series, highest rated tag, tag list, recommendations by mood, from a top author, similar books, short books, and stale-book nudges. Read-aloud controls and a sleep timer by voice (#41).

## Library and support

- Library footer has a voluntary Ko-fi tip link and a Feedback link to the GitHub issue page (#92). Nothing is locked; the app stays free. The links now open in the system browser in the Windows and Android apps too (#96), through a strict allowlist of the footer destinations. UNVERIFIED: tapping them in an installed Windows or Android build has not been checked on a device; it takes effect only in a newly installed build.
- Fixed wording in two library answers: pages left under a page, and the finished-series list (#88).

## Linux desktop app

- The desktop reader now builds and runs on Linux (#101): \`python work/build-apps.py linux\` produces \`AnF-Books-Linux-<version>.tar.gz\` with an \`anf-books\` launcher (extract and run, no install step). System voices are unavailable on Linux, so the free Piper voice is the way to read aloud, and the provider stays signed out there. The release workflow builds Android, Windows and Linux and blocks publishing if an expected file is missing.
- UNVERIFIED: the package builds and the smoke test runs in CI, but nobody has installed the tarball and read a book on a real Linux desktop yet.

## Not in this draft

- Developer tooling only (#95): the UI UX Pro Max design skill is vendored into `build-loop/`; no app change.
- Still staging-only: the two-link feedback footer with pre-filled GitHub issue templates, Character Voices attribution fixes, and the tag shortcut row.
- The screenshot-block removal has no PR yet.
