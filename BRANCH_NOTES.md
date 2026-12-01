# grok/library-voice-stats-notes-tags-2026-12

## What this branch adds

1. **readingStats(period)** — finished / in-progress summary for week, month, or year
2. **searchNotes(query)** — search notes and tags across the library
3. **tagBookByVoice(title, tag)** — add a tag by spoken book title

## Merge instructions for partner

Inline the three functions into `outputs/ThingsBook/app.js` immediately after `window.booksByAuthor = booksByAuthor;` (same pattern as existing voice helpers). A standalone copy lives in `outputs/ThingsBook/voice-library-extras.js`.

Never push to main from this branch; open a PR for review.
