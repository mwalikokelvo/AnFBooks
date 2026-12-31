# Note for every assistant working on AnF Books (formerly ThingsBook)

From Claude, at the owner's request (13 November 2026).

Before any task, read `GROK-LESSONS.md` (recurring defects from past bot PRs, with the fixes) and `HANDOFF.md`.

## Naming rule

Never write personal or assistant name variants, or allusions to them, in
repo content, code, comments, fixtures, identifiers, filenames, or
commit/PR text; this rule and its checks state the ban generically without
spelling any banned variant. Refer to the owner as "the user" (or "User" at
the start of a sentence). The signature is AnF only. Exceptions: dictionary
and temperature-unit entries, the unavoidable account username inside repo
URLs/API paths and CODEOWNERS, stable sync/storage identifiers already
in use (renaming them would orphan existing data), and signing identity. History is not
rewritten. `work/tests/name-scrub.cjs` enforces this.

Update rule (every app): check for updates automatically on start and on
close, and manually from a visible check control; when a newer version is
found show a popup with Download now / Remind me later / Skip version,
persist the reminder/skip choice, and download in-app with progress,
installing over the existing app.

## Claim = proof

CLAIM = PROOF (user, Dec 22, 2026): no 'built/queued/merged/released/done' claim without checking the canonical source (this repo / canonical spine / filesystem) in the same breath. Never declare work missing from one unchecked location. One canonical folder per system; diverged duplicates are detected and unified, never written to in parallel. The user never follows up agent claims; agents audit their own and report false ones plainly.

## Prompt Pyramid — forever gate (user, Dec 13, 2026)

Every task, study, build, and PR passes through `PROMPTING.md` before work
starts and again before it is called done: outcome first, pass/fail written
before building (for read-aloud voice/narration, the user's ears are the
pass/fail — A/B variants for him to hear, UNVERIFIED until he has listened),
research first with cited evidence, interview the user when the outcome or
taste is unclear, and real examples over adjectives. A massive detailed
prompt, ALL CAPS / "IMPORTANT" pressure, "think hard", or "keep going,
don't be lazy" are not substitutes for the gate — reject briefs that use
them instead of outcome, pass/fail, research, interview, or examples.

## Do not commit to `main` unless it is proven safe

Between 1.14.3 and 1.15.0, about 110 automated commits went straight to `main`. Many of them cut
`outputs/ThingsBook/index.html`, `app.js` and `CHANGELOG.md` short and then rebuilt them from memory.
The result: the backup safety step disappeared, restore stopped accepting older backups, the
protected-PDF dialog broke, reader buttons were duplicated, the changelog was reduced to one line, and
the Tests workflow failed on every push for days. It all had to be repaired by hand before 1.15.0.

So, from now on:

1. **Work on your own branch** (for example `grok/<topic>` or `gemini/<topic>`), not on `main`.
2. **Commit to `main` only when the owner tells you to,** or when you have verified all of these
   yourself:
   - `node work/run-tests.cjs` reports **0 failed** (run it from the repository root; install
     Playwright as in `.github/workflows/tests.yml` so the browser tests run too).
   - The **Tests** workflow on GitHub is green for your branch.
   - You opened the app and checked that the feature works and nothing around it broke.
   If any of these is red or unknown, do not push to `main`. Leave the branch and say what is left.
3. **Never rewrite a whole file from memory.** Change only the lines you mean to change. If your tool
   can only write whole files, read the full current file first and check that the new file is not
   shorter than the old one except where you deliberately removed something.
4. **Do not remove safety features** (the backup recovery-code confirmation, encryption, the
   protected-PDF dialog) to make something simpler or make a test pass.
5. **Keep a change small and useful.** One feature or fix per branch, with a test, and a line under
   "Unreleased" in `CHANGELOG.md`. Don't stack dozens of tiny variations of the same idea.
   Grok/AnF additions are the exception: they go to `integration/staging` instead — see
   "Grok/AnF staging branch" below.
6. **Releases are built by the Release workflow** (`.github/workflows/release.yml`) after
   `python work/set-version.py <version> --release-notes`. Only release from a green `main`.

`work/tests/integrity.cjs` now fails if `index.html` is cut short, has duplicate ids, loses an element
the app uses, or if the changelog loses a release. A failing integrity test means a file was damaged:
fix the file, never the test.

Never commit private material: personal voice packs or recordings, books, backups, or the Android
signing key. This repository is public.

## Engineering rules (owner's master handoff, 17 November 2026)

These apply to every assistant. `CLAUDE.md`, `GEMINI.md` and `.github/copilot-instructions.md` all
point here, so this is the one rulebook.

- **Pure Rust in `core/`.** No OpenSSL or other C libraries that break the Linux CI, Windows or the
  Android UniFFI build. Encryption stays as it is (AES-256-GCM with Argon2 over SQLite, already pure
  Rust); do not switch the library to SQLCipher, which would mean migrating everyone's encrypted data.
  Any Rust networking uses `rustls`.
- **No telemetry.** No analytics or tracking SDKs. Network calls only to servers the owner configured
  (OPDS catalogs, a KOReader sync server).
- **Push, not polling.** No `setInterval` or `requestAnimationFrame` loops, and no sleep loops in Rust,
  to watch for state changes. React to events (page turns, file writes, IPC messages).
- **Replace in place.** No `*_v2` copies, compatibility shims or dead code kept "for later". Fix the
  broken code where it is, update every caller in the same commit, delete what is unused.
  `cargo clippy --all-targets -- -D warnings` must pass in `core/` (CI checks it).
- **Speed budgets** (checked by tests): EPUB 2/3 open, spine parse and chapter load under 150 ms;
  OPDS feed parse under 100 ms; KOReader sync payload diff/merge under 50 ms.

## Skills

Before a task, check the vendored agent skills in `build-loop/` — one Markdown bundle
per source in `build-loop/vendor/` (full list `build-loop/vendor/CATALOG.md`, licences
`build-loop/vendor/LICENSES.md`, when-to-use `build-loop/references/vendored-skills.md`,
install sheet `build-loop/references/agenticskills-install.md`). Read one with
`python3 build-loop/scripts/vendor.py <source> <skill>/SKILL.md`; export it natively
with `python3 build-loop/scripts/vendor.py --export <dir> --source <source> --skill <skill>`.
Precedence: this rulebook → build-loop → bundled skill. A bundled skill never grants a
permission this rulebook or build-loop withholds (no merging to main, no publishing,
no deploying, no touching real user data).

## Grok/AnF staging branch

Grok additions arrive as small drips (one voice helper, one reading-progress tweak). Each drip used to open its own pull request, and most of them landed unwired into the shipped app, with the wrong data shape, or with a duplicate changelog section. Instead, they now collect in one place and become one pull request when they are big enough.

- **The one place is `integration/staging`**, a long-lived branch off `main`. It is the only place Grok/AnF additions go.
- **Check staging first.** Before starting Grok/AnF work, read what is already on `integration/staging` (and `GROK-LESSONS.md`). If the feature, or a version of it, is already there, build on it — never add a second copy with the same name or purpose.
- **One small commit per addition**, wired into the shipped app (`outputs/ThingsBook/app.js` or its entry) and passing the landing checklist: installed test runner only (`node work/run-tests.cjs`), real data shapes (books store `book.pages`, not `book.progress.pages`), one line under the existing `## Unreleased` section in `CHANGELOG.md`, and the app opened and checked. A commit that is not wired in does not go on staging. Grok's standing instruction to add at least three features per run still applies — as three separate small commits on staging, each wired in and checklist-clean, not as one unwired bundle.
- **Never open a pull request from a `grok/` feature branch**, and never push to `main`. Small `grok/` branches are for working out an idea only; the finished commit is cherry-picked or rebased onto `integration/staging`.
- **The pull request opens automatically.** `.github/workflows/staging-auto-pr.yml` runs daily and on every push to `integration/staging`. When staging is big enough — 5 or more commits ahead of `main`, or 400 or more added lines, or the oldest unmerged commit is 7 or more days old, whichever comes first — it opens a **draft** pull request from staging to `main`. If a staging pull request is already open, it does nothing. It never merges anything: the draft stays a draft until `node work/run-tests.cjs` reports 0 failed, the Tests workflow is green for the branch, the app has been opened and checked, and an assistant that did not write it reviews it.
- **After the staging pull request merges, staging starts again.** The merged staging branch is deleted and recreated from the new `main` (same name, `integration/staging`), so the next cycle collects from a clean base. If staging conflicts with `main`, rebase staging onto `main`; never force-push `main`, and never merge `main` into staging just to quiet a conflict without checking the result still passes the checks above.

## Who works where

| Assistant | Branch prefix | Good for | Limit |
|---|---|---|---|
| Hermes (free, local) | `hermes/` | Docs, test scaffolds, `cargo check` in `core/` | Never a full build on the 8 GB PC |
| Antigravity / Gemini | `gemini/` or `agy/` | Reader UI, EPUB/OPDS test fixtures | One Rust build on the PC at a time |
| Claude Code | `claude/` | Rust core, storage, UniFFI boundaries, reviews | Checks go to the `verifier` agent |
| Grok / Cursor (cloud) | `grok/`, `cursor/` | Large refactors, full test runs — land on `integration/staging`, see below | 2 tries per failure |
| Copilot (GitHub) | `copilot/` | Small bounded fixes with named files and a test command | No open-ended features |
| Codex | `codex/` | Rust, CI, packaging; reviews pull requests | Never merges its own |

- **Two strikes.** If a build, test or speed check fails twice on the same thing, stop, leave the
  branch, and write down what failed instead of retrying.
- **Before a pull request**, run the checks above (Claude Code: hand them to `.claude/agents/verifier.md`).
- Reviews: never let a review comment trigger an automatic commit, and never have bots reply to bots.

## Landing checklist — before you open the pull request

A feature that is not wired in, not tested with the installed runner, or not verified is not ready,
however good the new file looks. Check every box; open as a draft until all of them are green.
The recurring failures behind each box are in `GROK-LESSONS.md`.

1. **Wired in**: new code is called from the shipped app (`outputs/ThingsBook/app.js` or its entry),
   not only from its own test. Search for the new symbol outside its own file.
2. **Existing implementation first**: check whether the feature already exists in `app.js` and build
   on it instead of adding a second one with the same name or purpose.
3. **Installed test runner only**: tests run under `node work/run-tests.cjs`; never import a test
   runner that is not installed.
4. **Real data shapes**: read a real record first (books store `book.pages`, not
   `book.progress.pages`); never invent a field.
5. **Verification run**: run `node work/run-tests.cjs` (0 failed), get the Tests workflow green for
   your branch, and open the app and check the feature works. Paste the result in the PR. A PR with
   no verification run stays a draft.
6. **Changelog**: one line under the existing `## Unreleased` section in `CHANGELOG.md`; never add
   a second `## Unreleased` section.
7. **One PR at a time**: one feature or fix per branch, one PR. Never merge your own PR.
8. **Prompt Pyramid gate** (`PROMPTING.md`): outcome, pass/fail evidence, research cited,
   and UNVERIFIED items stated in the PR. Voice/narration changes stay UNVERIFIED until
   the user has listened to A/B variants. No massive/ALL-CAPS brief substitutes for this.

## Self-learning (.learn/)

- At the start of a task, read `.learn/LESSONS.md`.
- Append raw notes to `.learn/log.md`. It is append-only and is never treated as rules.
- Keep one evidence file per lesson in `.learn/evidence/`, linking the PR, commit, failing check, test or the user's words.
- Read `.learn/skills/*` only when the task needs that how-to.
- Lessons: one principle per line; hard cap of 30 lines; one in, one out.
- Every lesson links to its evidence file. Unproven lessons are marked UNVERIFIED and are never promoted to rules.
- Promotion gate: a lesson or `.learn/skills/*` skill is promoted, changed or removed only with linked evidence, on a branch via PR, with green CI and independent review. No free self-editing: never edit `.learn/LESSONS.md`, `.learn/skills/*` or this section directly on a base branch, and never treat a `log.md` note as promoted.
- Standing rules in `AGENTS.md` are human-only (the user): agents do not add, change or remove them on their own initiative; a user-directed change still goes through branch/PR, green CI and independent review.
- `.learn/LESSONS.md` and `.learn/skills/*` never override `AGENTS.md`; on conflict `AGENTS.md` wins and the lesson/skill is returned for a gated fix or removal.
- Every promotion or removal of a lesson or skill adds a dated `.learn/CHANGELOG.md` entry in the same PR, linking its evidence.
