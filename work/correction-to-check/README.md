# CORRECTION->CHECK (AnFBooks)

Permanent rule (Dec 29, 2026): every correction becomes a lint rule, type, or
test instead of another prose line. Prose repeats; checks fail loudly.

## The three rules

1. **Ban misused patterns in lint/CI, each naming its replacement.**
   `bans.json` is the list; `check.cjs` enforces it on added lines in every PR
   (ratchet: banned patterns cannot return in new code). Every ban carries
   id, pattern, why, replacement, escape hatch, and the real correction that
   spawned it. Current bans:
   - `C2C-001` external-download-reroute — one-click in-app download, never
     reroute to Hugging Face or any other site for a model/voice/pack/update
     file (download-shaped external URL, not only Hugging Face; official/
     source page links are not banned) (Dec 28, 2026 order).
   - `C2C-002` pack-voice-live-narration — pack/clone voices are preview-only;
     narration is pre-rendered with a receipt, live speech is labelled system
     voice (ears FAILED Dec 23, 2026; truth gate PR #170).
   - `C2C-003` show-only-feature — no "coming soon"/placeholder surfaces;
     functioning path with receipt, or honest manual/planner label in the UI
     (Dec 27, 2026 functioning-honesty order).
   - `C2C-004` explaining-away-comment — no workaround-justifying comments;
     fix the root cause or convert the correction into a check and reference
     it. Licence/why-comments carrying real constraints are not banned
     (Dec 29, 2026 order).
2. **Review the proof pack, not only the diff.** Every PR leads with its proof
   pack under the template's existing "Pass/fail evidence" section, in this
   order, token-lean (core journey only, no video-everything):
   - the exact check/test command and its output (pass AND the deliberate-
     violation failure where a check is added/changed),
   - screenshot or run output of the core journey when UI changed,
   - UNVERIFIED list, plainly.
   Reviewer reads proof first; diff second. A PR whose proof pack is missing
   is not ready, however green CI is.
3. **Every correction becomes a check.** When a correction lands, the same PR
   (or the next one, named in the PR) adds/extends a ban, type, or test with a
   failing-old/passing-new fixture in `check.cjs` self-test. A correction
   recorded only as prose is unfinished work.

## Escape hatch and gate honesty

- Line-level: `c2c-allow: <RULE-ID> <reason>` on the line **and** independent
  (non-author) reviewer sign-off naming the rule in the PR.
- Ban-config/checker/workflow changes: CI fails until an independent reviewer
  adds the `c2c-independent-review` label. A check the violating agent can
  edit in the same PR is not a check. The workflow triggers on
  `labeled`/`unlabeled` too, so adding the label re-runs CI with a fresh
  event payload (re-running a failed job alone replays the original labels).
  Residual, stated plainly: the label is **not bound to the reviewed SHA** —
  it persists across later pushes. A post-review push therefore needs the
  label removed and a fresh independent review of the new head before the
  label is re-added; the reviewer should name the head SHA they reviewed.
- `.github/CODEOWNERS` lists these paths for the repo owner as a signal.
  Honest limit: most PRs here are authored under the same account, so
  CODEOWNERS alone does not enforce independent review; the label gate plus
  the standing merge rule (green + independent non-author review, one at a
  time, protection never relaxed) is the enforcement. If a second reviewer
  account joins, enable "require review from Code Owners" in branch
  protection to make it mechanical end to end.
- Scope limits, stated plainly: C2C-001 sees download-shaped external URLs
  written on the line; a URL assembled in a variable or fetched at runtime is
  not visible to a line check and stays a reviewer responsibility. The
  ratchet checks added lines only.
  Pre-existing lines are not declared correct; they get fixed when their
  file is next honestly touched, or in a dedicated cleanup PR. Rollback =
  revert the PR that added this folder/workflow; prose rules remain.

## Run it

```sh
node work/correction-to-check/check.cjs --self-test
node work/correction-to-check/check.cjs --diff <base-ref>
node work/correction-to-check/check.cjs --files <file...>
```
