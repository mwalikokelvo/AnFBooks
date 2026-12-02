# Grok lessons — recurring defects in bot PRs

Read this before any task in this repo. It is the memory of what past
Grok (and other bot) PRs got wrong, with the concrete fix each time. The
landing checklist in `AGENTS.md` is the short version; this file is why
each box exists. If you hit a new recurring defect, add it here with the
PR number and the fix — do not just fix your own PR and move on.

## The pattern

Grok PRs arrive about once every 2 days, in bursts. The usual shape is a
small additive "Ponytail" module plus one isolated test that passes on its
own — and the module is never wired into the production path, uses the
wrong data shape, or the wrong toolchain. Codex then flags it as a P1,
and no fix pass follows. Fixing in place, one PR at a time, is the only
thing that has worked.

## #28 — voice style helpers (merged by the owner 2026-12-02)

Branch `grok/library-style-voice-20261201`. What broke, and the fix:

- **Wrong data shape.** `timeLeftEstimate` read `book.progress.pages`
  while real books store `book.pages`. Fix: read `book.pages` first,
  then legacy `book.progress.pages`, fall back to 300 only when no count
  exists (500 pages at 40% → about 300 pages left, ~10.0 hours).
- **Not wired into the shipped app.** The helpers live in their own
  module, referenced only by their own test; production
  `outputs/ThingsBook/app.js` already has `whatWasIReading()` /
  `estimatedTimeLeft()` with different signatures and behaviour. The
  owner merged the helpers as unshipped scaffolding on 2026-12-02;
  wiring them into `app.js` is a separate redesign decision for the
  owner, not a defect to re-fix here.
- **In-progress predicate was wrong.** `whatWasIReading` now uses the
  production predicate (requires `lastRead`, excludes finished books,
  excludes 100%), and unfinished progress is clamped to
  `Math.min(99, Math.round(...))`. Production `app.js:273-278` still uses
  bare `Math.round` without the 99-clamp — left untouched, out of scope.
- **Duplicate changelog section.** The PR added a second
  `## Unreleased` section. Fix: removed it; exactly one remains.
- **Hint named a control that does not exist.** The night-mode hint told
  users to use a "larger text" command. Fix: it now names the real
  controls (Theme → Dark slate, Text size).

## #27 — CI + release drafter (still open, red)

Branch `grok/ci-release-pipeline`. What broke:

- **Wrong Rust action**: `dtolnay/rust-action@stable` instead of
  `dtolnay/rust-toolchain`. The prepared fix in
  `~/workspace/ci-release-fixes/` (not in this repo) uses rust-toolchain.
- **Clippy run from the repo root** instead of `core/`.
- **Release-drafter config errors**: unsupported `tagPattern` and
  `$PREV_TAG`; the fixed config uses `tag-template: 'v$RESOLVED_VERSION'`
  and `$PREVIOUS_TAG...v$RESOLVED_VERSION`. (Fixed on the branch
  already: commit `adf90d07`, plus a `CHANGELOG.md` Unreleased entry,
  commit `5b0ed50a`.)
- **Repo-specific CI gaps** in the prepared files: Node 22, npm cache
  path, Python prep step, Windows-only SpeechBridge compile and electron
  build gating, and the release-draft collision (delete only a draft
  with the same tag before `gh release create`).
- **Workflow files are blocked, not forgotten.** Writing anything under
  `.github/workflows/` returns 403 until the owner grants the Muse
  GitHub App the `workflows` permission (last retry 2026-12-01 20:18
  CST). Do not retry the write; do not work around it. The prepared
  files stay in `~/workspace/ci-release-fixes/` until the permission
  lands. Release Drafter v6 pins to commit
  `6a93d829887aa2e0748befe2e808c66c0ec6e4c7` (v6.4.0).

## Same pattern, other repo — AnF #310 (merged 2026-12-02)

Branch `grok/kevo-weather-news-recs-20261201`. Kept here because the
defects are the same shape and Grok works in both repos:

- Test imported vitest, which is not in `windows/package.json` — rewrote
  it to the repo's `node:test` + `node:assert/strict` conventions.
- New weather/news/recommendation modules were never wired into the
  voice dispatcher — wired into `jarvis-voice-agent.ts` /
  `kevo-actions.ts`; a duplicate `kevo-weather.ts` was deleted because
  the dispatcher already had a full Open-Meteo implementation.
- BBC feed missing from the Tauri CSP (`connect-src`, `csp` and
  `devCsp`); fetch had no timeout (now the shared `onlineGet` 8-second
  timeout); RSS headlines were read from outside `<item>` and entities
  decoded twice.

## Rules that follow from the above

- One feature or fix per branch, one PR at a time, open as a draft until
  green; never merge your own PR.
- Run `node work/run-tests.cjs` (0 failed), get the Tests workflow green,
  and open the app and check the feature works — before opening the PR,
  and paste the result in it.
- Never rewrite a whole file from memory; change only the lines you mean
  to change. A failing integrity test means a file was damaged: fix the
  file, never the test.
- A review comment never triggers an automatic commit, and bots never
  answer bots.
