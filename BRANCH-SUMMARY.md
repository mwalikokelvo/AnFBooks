# Branch: grok/library-voice-stats-similar-progress

## What this branch adds and why

Three new style features for AnF Books (formerly ThingsBook) that fit a private book library, building on existing read-aloud, "what was I reading", and library answer helpers.

1. **Reading statistics** (`library-voice-helpers.js` — `computeReadingStats` / `formatReadingStats`)  
   "How many books have I finished this week/month?" and average progress. Why: libraries and reading apps (and voice assistants) surface progress and habit stats; keeps everything local and encrypted.

2. **Similar books** (`findSimilarBooks` / `formatSimilar`)  
   "Books similar to [title]" based on shared author, tags, and shelf. Why: reverse-engineered the usefulness of "more like this" from Spotify and book apps, implemented with simple local scoring (no external service, no proprietary models).

3. **Voice-settable progress** (`setProgress` / `formatProgressUpdate`)  
   "I'm on page 50 of [book]" or "set progress to 40 percent". Why: natural voice control for updating reading position, complementing existing "what was I reading" and read-aloud.

Tests in `work/tests/library-voice-helpers.test.js`.  
These pure helpers can be imported into `app.js` or the existing voice/library answer layer.  
All data stays on-device.

Never push to main — this is a feature branch for review.
