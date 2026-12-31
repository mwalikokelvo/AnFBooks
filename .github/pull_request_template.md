<!-- Prompt Pyramid forever gate: see PROMPTING.md. Fill every section;
     a PR that cannot is not ready to merge, however green CI is. -->

## Outcome
<!-- The finished thing the user gets, in his terms. One or two plain sentences. -->

## Pass/fail evidence
<!-- How success vs failure was told apart, decided before building, and the
     actual result (test run, check, observation). For read-aloud voice or
     narration: the user's ears are the pass/fail — link the A/B variants for
     him to hear and mark UNVERIFIED until he has listened. -->

## Research
<!-- What was checked first, with evidence cited: existing code/PRs/queue
     items in this repo, earlier studies reused, outside sources. -->

## Interview / examples / taste
<!-- What was unclear and what the user decided, or "nothing unclear".
     Real example of the finished thing where taste decides it. -->

## UNVERIFIED
<!-- Everything not proven, plainly. "None" only if truly none. -->

## Checklist
- [ ] Branch + PR (main is locked); full scope, no excess code/writing where less does the same job, never limiting scope/contribution
- [ ] `node work/run-tests.cjs` 0 failed; Tests workflow green
- [ ] App opened and checked (or say why not, under UNVERIFIED)
- [ ] One line under the existing `## Unreleased` in `CHANGELOG.md`
- [ ] No massive/ALL-CAPS/"think hard" brief used as a substitute for the gate
