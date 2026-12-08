# AnF Books handoff

## 2026-12-08 — Cycle 33: library-stats voice answers (Kevo, branch `kevo/recover-library-stats-6`)

- Three new library voice answers in `outputs/ThingsBook/app.js`, each wired as a `window.*` function in the library-answers block alongside the others, with a test in `work/tests/` and one CHANGELOG line each under `## Unreleased`:
  - `window.booksFinishedLastWeek(nowMs)` — count + titles of books finished in the previous local calendar week (Monday–Sunday in the user's local calendar), most recently finished first, from the same finish-date proxy `booksFinishedThisMonth` uses (`finishedAt` when stamped, else `lastRead`).
  - `window.pagesReadThisMonth(nowMs)` — total pages read in the current local calendar month: a book finished this month contributes its full real `book.pages`; a book still in progress and touched this month contributes its progress percent of its pages, rounded (capped at 99 percent for an unfinished book), with an honest note of how many books were left out for having no known page count.
  - `window.recommendShortestUnread()` — the shortest never-started book (not finished and 0 percent progress) by the real `book.pages`, with no page cap and an honest note of how many unread books were left out for having no known page count.
- Verify-first: all three names were confirmed absent from main before building (grep at `e425f42`); no substitution was needed. Week check: the app has no calendar-week helper — `readingStats` counts a rolling 7 days — so the Monday–Sunday week is defined in the function with local `setDate` arithmetic (DST-safe), and the choice is stated in the code comment and PR body. `recommendShortestUnread` is distinct from `recommendShortBook` (shortest unfinished under a 150-page limit, includes in-progress books, best-rated ties) and from `longestAndShortestBook` (library extremes regardless of started): no cap, never-started only.
- Known limits: a finished book with neither a `finishedAt` nor a `lastRead` date cannot be placed in a week or month, so `booksFinishedLastWeek` / `pagesReadThisMonth` do not count it; a book not touched this month contributes no pages to `pagesReadThisMonth`; a 0-percent in-progress book contributes 0 known pages either way, so it is not counted as unknown; the week/month are the user's local calendar week/month.
- Verification: `node work/run-tests.cjs` 68 passed, 0 failed, 48 skipped in both `TZ=America/Chicago` and `TZ=UTC` (base at `e425f42` was 65/0/48); all three new tests fail against base `app.js` (negative control). All week/month boundary test datums are noon UTC, per the cycle-29 timezone discipline. The app was not opened in a browser (no live browser in this session) — flagged in the PR body for the reviewer/coordinator. Not merged — left for the coordinator.
- Note: one execution-risk notice appeared on the clone output (false positive on Kelvin's own repo under his authorized overnight instruction); logged here, work continued with a fresh clone and plain file reads only.

## 2026-12-08 — Cycle 31: library-stats voice answers (Kevo, branch `kevo/recover-library-stats-5`)

- Three new library voice answers in `outputs/ThingsBook/app.js`, each wired as a `window.*` function in the library-answers block alongside the others, with a test in `work/tests/` and one CHANGELOG line each under `## Unreleased`:
  - `window.booksFinishedLastMonth(nowMs)` — count + titles of books finished in the previous local calendar month, most recently finished first, from the same finish-date proxy `booksFinishedThisMonth` uses (`finishedAt` when stamped, else `lastRead`); the January case correctly reaches back into the previous December.
  - `window.recentlyAddedBooks()` — up to 3 most recently added books from the real `book.added` date, most recently added first. A book with no `added` date cannot be ranked, so it is not listed (the same exclusion `booksAddedThisMonth` applies).
  - `window.booksByRating(rating)` — up to 3 books rated exactly N stars on the real `book.rating` field, most recently read first; 0 or absent means "Not rated" and never matches, and a rating outside 1–5 (or fractional) gets an honest "ratings run 1 to 5" answer instead of a crash. Distinct from `booksRatedAtLeast` (at or above a minimum) and `topRatedBooks` (the top of the library).
- Verify-first: all three names were confirmed absent from main before building (grep at `c5a48076`); no substitution was needed. No existing function lists recently added books without a month window, and no existing function answers an exact-rating question.
- Known limits: a finished book with neither a `finishedAt` nor a `lastRead` date cannot be placed in a month, so `booksFinishedLastMonth` does not count it; the month is the user's local calendar month (same `monthStart()` as `readingStats`); a book with no `added` date is excluded from `recentlyAddedBooks` rather than ranked last.
- Verification: `node work/run-tests.cjs` 65 passed, 0 failed, 48 skipped in both `TZ=America/Chicago` and `TZ=UTC` (base at `c5a48076` was 62/0/48); all three new tests fail against base `app.js` (negative control). All test datums on month boundaries are noon UTC, per the cycle-29 timezone discipline. The app was not opened in a browser (no live browser in this session) — flagged in the PR body for the reviewer/coordinator. Not merged — left for the coordinator.
- Note: one execution-risk notice appeared on the clone output (false positive on Kelvin's own repo under his authorized overnight instruction); logged here, work continued with a fresh clone and plain file reads only.

## 2026-12-08 — Cycle 29: library-stats voice answers (Kevo, branch `kevo/recover-library-stats-4`)

- Three new library voice answers in `outputs/ThingsBook/app.js`, each wired as a `window.*` function in the library-answers block alongside the others, with a test in `work/tests/` and one CHANGELOG line each under `## Unreleased`:
  - `window.topRatedBooks()` — up to 3 highest-rated books, best rated first, ties by most recently read, from the real `book.rating` field (1–5 stars; 0 or absent means unrated and never ranks). Distinct from `booksRatedAtLeast` (caller-chosen minimum) and `unratedBooks` (the opposite end).
  - `window.inProgressBooks()` — up to 3 books started (real progress above 0 percent) but not finished, most recently read first, with their progress percent. Substitute for the planned `unfinishedBooks` (see below).
  - `window.booksAddedThisMonth(nowMs)` — count + titles of books added in the current calendar month (the user's local calendar month), most recently added first, from the real `book.added` date, on the same local-calendar `monthStart()` rule and "and N more" pattern as `booksFinishedThisMonth`.
- Verify-first substitution: `unfinishedBooks` was NOT built — `listUnfinished()` already exists on main (`outputs/ThingsBook/app.js:762`) and already answers "which books haven't I finished?" with the same shape (up to 3 unfinished books, most recently read first, title + progress percent / "not started"), so a second function under that name would be a duplicate (AGENTS.md landing checklist item 2). `inProgressBooks` is the substitute in the same spirit: it isolates the started-but-unfinished middle, which nothing landed answers (`listUnfinished` includes never-started books; `readingStats` only counts in-progress books without naming them). `topRatedBooks` and `booksAddedThisMonth` were confirmed absent from main before building (grep at `6ca4599c`).
- Known limits: a book with status "reading" but 100 percent progress counts as finished, as in `readingStats`, so `inProgressBooks` never lists it; a book with no `added` date cannot be placed in a month, so `booksAddedThisMonth` does not count it; the month is the user's local calendar month (same `monthStart()` as `readingStats`).
- Verification: `node work/run-tests.cjs` 62 passed, 0 failed, 48 skipped (base at `6ca4599c` was 59/0/48); all three new tests fail against base `app.js` (negative control). The app was not opened in a browser (no live browser in this session) — flagged in the PR body for the reviewer/coordinator. Not merged — left for the coordinator.
- Note: one execution-risk notice appeared on the clone output (false positive on Kelvin's own repo under his authorized overnight instruction); logged here, work continued with a fresh clone and plain file reads only.

## 2026-12-08 — Cycle 26: library-stats voice answers (Kevo, branch `kevo/recover-library-stats-3`)

- Three new library voice answers in `outputs/ThingsBook/app.js`, each wired as a `window.*` function in the library-answers block alongside the others, with a test in `work/tests/` and one CHANGELOG line each under `## Unreleased`:
  - `window.longestAndShortestBook()` — longest and shortest books by the real `book.pages`; only books with a known page count are ranked, and the answer says how many were left out for having none. Written fresh — nothing landed answers for page-count extremes.
  - `window.booksFinishedThisYear(nowMs)` — count + titles of books finished in the current calendar year (the user's local calendar year), most recently finished first, from the same finish-date proxy `booksFinishedThisMonth` uses (`finishedAt` when stamped, else `lastRead`).
  - `window.recommendFromTopAuthor()` — the next unread book by the most-read author (best rated, then most recently added, never started). It calls the shared `topAuthor()` ranking `mostReadAuthor` answers from, so the ranking is defined once, not copied; `mostReadAuthor` is now a thin wrapper over `topAuthor()` with identical wording (its test still passes unchanged).
- Verify-first: all three names were confirmed absent from main before building (grep at `fc789ca4`); no substitution was needed.
- Known limits: a finished book with neither a `finishedAt` nor a `lastRead` date cannot be placed in a year, so `booksFinishedThisYear` does not count it; the year is the user's local calendar year (same `setMonth(0, 1)` start as the monthly one's `setDate(1)`); a never-started book for `recommendFromTopAuthor` means not finished, 0 percent, never opened — a book already started is never recommended as the next one to start.
- Verification: `node work/run-tests.cjs` 59 passed, 0 failed, 48 skipped (base at `fc789ca4` was 56/0/48); all three new tests fail against base `app.js` (negative control). Not merged — left for the coordinator.

## 2026-12-08 — Cycle 24: library-stats voice answers (Kevo, branch `kevo/recover-library-stats-2`)

- Three new library voice answers in `outputs/ThingsBook/app.js`, each wired as a `window.*` function in the library-answers block alongside the others, with a test in `work/tests/` and one CHANGELOG line each under `## Unreleased`:
  - `window.booksFinishedThisMonth(nowMs)` — count + titles of books finished in the current calendar month (the user's local calendar month), most recently finished first, from the real finish date (`finishedAt` when stamped, else `lastRead` — the same proxy `readingStats` uses). Distinct from `readingStats`, which only counts them.
  - `window.libraryCompletion()` — total books, finished and unfinished counts, and the finished percentage (finished means status finished or 100 percent, as in `readingStats`). Distinct from `librarySummary`, which gives counts by status and average progress but no finished percentage.
  - `window.unratedBooks()` — up to 3 books with no rating at all on the real `book.rating` field, most recently read first. Substitute for the planned `listBooksByAuthor` (see below).
- Verify-first substitution: `listBooksByAuthor` was NOT built — `booksByAuthor(authorQuery)` already exists on main (`outputs/ThingsBook/app.js:1389`, landed in 1.17.0) and already answers "what books do I have by X" on the real `book.author` field, so a second function with the same purpose would be a duplicate (AGENTS.md landing checklist item 2). `unratedBooks` is the substitute in the same spirit (list books by a real field, honest no-match). `booksFinishedThisMonth` and `libraryCompletion` were confirmed absent from main before building (grep at `14f0f8b`).
- Known limits: a finished book with neither a `finishedAt` nor a `lastRead` date cannot be placed in a month, so `booksFinishedThisMonth` does not count it; the month is the user's local calendar month (same `monthStart()` as `readingStats`).
- Verification: `node work/run-tests.cjs` 56 passed, 0 failed, 48 skipped (base at `14f0f8b` was 53/0/48); all three new tests fail against base `app.js` (negative control). Not merged — left for the coordinator.

## 2026-12-08 — Cycle 22: discover-more voice answers (Kevo, branch `kevo/recover-discover-more`)

- Three new library voice answers in `outputs/ThingsBook/app.js`, each wired as a `window.*` function in the library-answers block alongside the others, with a test in `work/tests/` and one CHANGELOG line each under `## Unreleased`:
  - `window.similarBooks(query)` — up to 3 similar books: same series, then same author, then most shared tags; never the book itself; honest no-match (audit family #6, written fresh).
  - `window.listBooksByTag(tag)` — books carrying the tag in real `book.tags[]`, best rated first (audit family #5, written fresh — the audit's pick on `grok/library-books-by-genre` exists only as a snippet in GROK-NOTE.md). Books have tags, not genres; no `book.genre` field invented.
  - `window.staleBooks(days)` — unfinished books untouched ≥N days (default 30), longest untouched first, from real `book.lastRead` / `book.added`. Kevo's pick, not in the audit, not a duplicate of anything landed.
- Verification: `node work/run-tests.cjs` 50 passed, 0 failed, 48 skipped (base at #45 head was 47/0/48); all three new tests fail against base `app.js` (negative control). Not merged — left for the coordinator.
- Rebase note (Dec 8, after PR #46 merged as `a342b43`): branch rebased onto the new main with no conflicts. The rebase exposed a stale test-harness regex in the three new tests — they copied the old unanchored `/window\.\w+ = \w+;/g` export strip, which mangles PR #46's `window.ThingsDefaultReadingTheme = theme;` assignment inside `restoreVoiceSettings()` and breaks the sliced code with `SyntaxError: Unexpected token 'const'`. Fixed to the anchored `/^window\.\w+ = \w+;$/gm` whole-line strip that #46 itself uses in the older tests. After the fix: 53 passed, 0 failed, 48 skipped (new main's baseline is 50).
- Verify-first note: `similarBooks` / `listBooksByTag` / `staleBooks` were all confirmed absent from main before building (grep of `outputs/ThingsBook/app.js` and `work/*.cjs` at `3ed6923`).

## 2026-12-02 — Landing checklist + Grok lessons memory (Kevo, branch `claude/grok-landing-checklist-20261202`)

- Added the landing checklist to `AGENTS.md` and a step-0 landing check to `.claude/agents/verifier.md`, plus `GROK-LESSONS.md` (recurring defects from past Grok PRs, with the fixes). `AGENTS.md` now says to read `GROK-LESSONS.md` before any task.
- AnF Books #28 (voice style helpers) was merged by the owner on 2026-12-02; its helpers remain unwired into `app.js` until the owner decides otherwise — that is not a defect to re-fix here.
- AnF Books #27 (CI + release drafter) is still open and red; its workflow files are still blocked on the Muse GitHub App `workflows` permission (403, last retry 2026-12-01 20:18 CST). Nothing in this change touches `.github/workflows/*`.

## 2026-11-22 — Install test of AnF Books 1.16.0 on Windows PC

Tested by Antigravity on the owner's Windows PC.

### What was checked & what worked
- **Release download & integrity**: downloaded `AnF-Books-Independent-1.16.0.exe` and `AnF-Books-1.16.0-SHA256SUMS.txt` from GitHub release `v1.16.0`. SHA256 matches `6c0579b50504b3d6713e147d1825167a8a870e95c057b8d9c70673abade3c6df` exactly.
- **Installed on the PC**: extracted runtime 1.16.0 and launched `AnF-Books-Independent-1.16.0.exe`.
- **Window title**: confirmed title displays `AnF Books · Your private reading room`.
- **Existing library unlock**: unlocked automatically with Windows DPAPI device protection; 0 data lost, all 7 existing books preserved in the vault.
- **Reading & page turns**: opened existing book (*Five Loaves and Two Fish*), verified initial position at page 15, turned page to page 16, and closed reader cleanly.
- **Encrypted backup export & recovery code**: clicked Export encrypted backup; backup dialog opened showing summary (7 books · 2 shelves · 26.9 MB) and 9-character recovery code step for transfer to another device. Cancelled and closed dialog before saving anything.
- **Safety**: did not change the owner's password, did not delete any books, did not restore a backup.
- **Automated test suite**: ran `node work/run-tests.cjs` — 27 passed, 0 failed, 48 skipped.

### Superseded builds & files
- Inspected `Downloads` and build output folders (`outputs/`). No older ThingsBook / AnF Books installer or portable build files below 1.16.0 were present to delete.
- Android APK `AnF-Books-Android-1.16.0.apk` is present on the v1.16.0 GitHub release and left for the owner.
