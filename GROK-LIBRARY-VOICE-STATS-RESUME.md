# grok/library-voice-stats-resume

## What this branch adds

Three style features that fit a private book library (AnF Books / ThingsBook):

1. **Voice search of the library** (`voice-library.js`): Uses Web Speech API to search books by spoken title or author.
2. **“What was I reading?”** resume: Surfaces the last opened book and progress percentage from local data.
3. **Reading stats**: Total books, finished count, average progress — spoken or displayed summary.

## Why

Matches the request for book-library features (voice search, read-aloud style helpers, “what was I reading”). All local-first, no new telemetry. Adds ≥3 positive capabilities on the branch.

## Notes

- Wire into app.js event handlers and the existing read-aloud pipeline in a follow-up.
- REA could not be fully installed here (Node 20 vs required 22+); research used public docs of Siri/Alexa/Google/Copilot/OVOS and Spotify Web API.
- No proprietary code copied; behavior reverse-engineered from open documentation and open APIs.

Never push to main. Claude or approved partner does the merge after tests and review.
