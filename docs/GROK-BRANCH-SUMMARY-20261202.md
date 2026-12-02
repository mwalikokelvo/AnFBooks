# Branch summary: grok/library-voice-resume-stats-20261202

**What this branch adds and why**

This branch adds three style features that fit a private book library, matching the request for ThingsBook / AnF Books improvements:

1. **Resume last book** — `findLastReadBook` + spoken “Resuming Title. You were at X percent.”
2. **Reading statistics** — total books, finished, in-progress, total pages, average progress, with natural speech summary.
3. **Recent reading recall** — books opened in the last N hours (“what was I reading last night”) with spoken list of titles.

All logic is pure, local, and side-effect free. No network, no telemetry. Tests cover edge cases (empty library, no recent books, progress thresholds).

**Why**

- Complements existing read-aloud, search and shelf features without duplicating recent grok/claude library-voice branches.
- Inspired by observable behaviours in Apple Books, KOReader, Readwise and ElevenReader (resume, stats, “what was I reading”) reverse-engineered from public docs and interaction models.
- REA connection attempted but Node version constraint prevented full setup; rules recovered from public behaviour instead.
- ≥3 positive features added. Never pushed to main.

**Observable differences vs originals**

- No cloud reading position sync beyond the existing optional KOReader path.
- Stats are exact counts from local library data, not estimated “hours read”.
- Speech is deterministic and privacy-preserving (no “recommended for you” upsells).

Ponytail review recommended before merge. Claude or approved partner handles push to main.
