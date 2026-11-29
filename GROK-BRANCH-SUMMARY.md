# grok/library-voice-stats-recommend

## What this branch adds

Three style features that fit a private book library, researched from voice assistants (Siri, Alexa) and reading apps, implemented as pure helpers for voice or script use:

1. **Voice search of the library** — Search books by title, author, or genre from a spoken query. Returns matching books and a spoken-friendly reply. Matches "find my book about X" behaviors.

2. **Reading statistics** — Total books, finished, in progress, approximate pages read. Supports "how much have I read" style queries.

3. **What to read next / continue** — Recommends the most progressed unfinished book, or a new one. Builds on existing "what was I reading" and recommend features.

## Why

Enhances the library experience with voice-friendly helpers that stay fully local and private (operate on in-memory book list). No network, no proprietary data. Tests cover search matching, stats calculation, empty/edge cases, and recommendation logic derived from expected reading assistant behaviors.

## Observable differences

- Search is simple string include, not full-text or fuzzy like some commercial library apps.
- Stats are approximate from progress percentages, no detailed session tracking yet.
- Recommendation is progress-based, not ML similarity or external catalogs.

REA not fully usable due to environment Node version. Public docs and open practices used. Partner to review and merge to main if approved.
