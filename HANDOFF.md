# AnF Books handoff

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
