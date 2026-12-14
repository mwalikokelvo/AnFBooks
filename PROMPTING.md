# Prompt Pyramid — forever gate (user, Dec 13, 2026)

Every task, study, build, and PR in this repo passes through this gate before
work starts and again before it is called done. No exceptions for small tasks:
a small task gets a small pass through the gate, not a skip.

## The gate

1. **Outcome first.** State the finished thing the user gets, in his terms —
   not the steps, files, or tools. If you cannot state the outcome in one or
   two plain sentences, you do not understand the task yet.
2. **Pass/fail before building.** Write how success and failure will be told
   apart, before building: the test, check, or observation that proves it,
   and what result means "not done". For anything the user hears — read-aloud
   voices, narration quality, pronunciation, pacing — **the user's ears are the
   pass/fail**: ship A/B variants for him to listen to, and do not call a
   voice done on measurements, spectrograms, or another agent's opinion.
   Until he has listened, it is UNVERIFIED.
3. **Research first, with evidence.** Before building, look: search this repo
   (does it already exist? is it in flight in `COORDINATION.md`?), then real
   sources outside it. Cite what you found — file, PR, study, or source —
   in the task/PR. "I think" is not research evidence. Reuse what earlier
   studies and queues already found instead of starting over.
4. **Interview when unclear.** If the outcome, pass/fail, or taste is unclear,
   ask the user before building — one clear question with a recommendation,
   not a list of maybe-items. Guessing and building the wrong thing is the
   expensive option. If he cannot answer now, say what is blocked and do the
   parts that are clear.
5. **Real examples and taste.** Show, don't describe: a real example of the
   finished thing (sample text read aloud, a screenshot, a worked example
   from a real book in the library shape) beats adjectives. Match the user's
   stated taste from past rounds; when taste decides it (voice, wording,
   layout), the example goes to the user, per rule 2.

## Not substitutes

A massive, detailed prompt is not a substitute for this gate. Neither is
pressure formatting: ALL CAPS, repeated "IMPORTANT", "think hard", or
"keep going, don't be lazy". If a brief needs those to work, the outcome,
pass/fail, research, interview, or example is missing — fix that instead.
Reject briefs (including your own) that try to replace the gate with length
or shouting, and send them back through steps 1–5.

## Where it is checked

- `AGENTS.md` points here; the landing checklist there includes this gate.
- `COORDINATION.md` queue items carry outcome + pass/fail before they are
  picked up.
- The PR template (`.github/pull_request_template.md`) asks for outcome,
  pass/fail evidence, research, and UNVERIFIED items. A PR that cannot fill
  those in is not ready to merge, however green CI is.
