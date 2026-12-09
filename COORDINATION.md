# COORDINATION.md — AnFBooks

Queue file for the agents working on this repo. There is no direct channel
between the dot, Codex, Grok, and Kevo — this file and PRs are the handoff.

- Owner: Kelvin Mwaliko. He decides scope, releases, money, and anything human-only.
- Queue manager: the dot (ChatGPT Business). Picks batches of three, briefs Codex
  tasks, follows up until PRs are open, then hands off. Never merges.
- Builder: Codex. Up to three features at a time, each in its own worktree, branch
  `codex/<short-slug>`. Never merges, never reviews its own work.
- Reviewer and merger: Kevo. Reviews every PR, merges one at a time, only with
  green checks. The only agent who merges.
- Grok keeps its own lane: `grok/*` branches and `integration/grok-kevo` staging.
  The dot does not manage Grok, reassign Grok work, or touch Grok branches.

Rules for every task (Kelvin's working guidelines — he can change them any time):
main is locked; branch + PR for every change. One feature family per PR, small and
reviewable, with tests. Ponytail: smallest change that fully solves it. Never commit
secrets. Never add or edit `.github/workflows/`. Never add or change a licence, a
price, or a paywall. Learn ideas across platforms; adapt in original code, never copy.
Before building anything: pull latest main, search the repo, read this file. If the
feature already exists or is already in flight, pick something else.

Repo: personal reading and listening app (Electron). The product inside it is
ThingsBook. Personal use only — never prepare it for an app store. Reading stats
are by tag; the app has no genre field.

## Proposed — awaiting Kelvin's approval (not queued yet)

- (Dot's first batch, proposed Dec 9, 2026) Let ThingsBook use locally supplied
  Spanish and Kiswahili OCR language packs, starting on Windows. No automatic
  downloads or bundled models. (OCRmyPDF language-pack approach.)

## Queued

- Rebuild read-aloud the ElevenReader way (after the reliability fix below lands):
  sentence-chunk synthesize-ahead with audio cached per text + voice; a durable
  reading position that never gets lost; clean the text before synthesis and show
  what was stripped. Default engine free/offline (Piper or Kokoro); ElevenLabs
  voices only as an optional bring-your-own-key — they cost roughly $24–48 per
  400-page book via the API, so they can never be the default in a free app.
- Review nits to fold into a future round: pagesLeftToRead rounded-total-0 wording
  edge case; finishedSeries double-"and" phrasing with more than 3 finished series;
  shelfProgress clamp assertion on a partially-finished shelf.

## In flight

- Read-aloud reliability fix — diagnosed Dec 9: clicking read aloud dies inside
  `refreshVoices()` (voice enumeration can stall up to 90 seconds; no try/catch,
  so a failure means total silence, no message), and the first word waits on full
  preparation. Fix scoped to `reader.js` + tests
  (branch `kevo/read-aloud-fast-reliable`). Status: diagnosed; awaiting Kelvin's
  go-ahead to build, test, and open the PR.
- Screenshot-block removal — `MainActivity.java` sets `FLAG_SECURE`, blocking
  screenshots and screen recordings. Fix underway Dec 9
  (branch `kevo/allow-screenshots`; PR not yet open). Note: it takes effect only
  in the next installed build.

## Done recently

- All 23 audit families landed (PRs through #81, Dec 9).
- v1.17.0 published Dec 7 — Android APK + Windows EXE.
- Voice suite 99 passed / 0 failed.

## Human-only — never delegate

Releases; merging to main (Kevo only); workflow files; secrets, keys, and accounts;
money (subscriptions, trials, purchases); licensing, pricing, and monetizing;
deleting deployments, storage, or data; messages to other people.
