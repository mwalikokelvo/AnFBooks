# Branch Summary: grok/library-stats-voice-shelf-20261201

This branch adds three style features that fit a book library (AnF Books / ThingsBook):

1. **whatWasIReading**: Returns the most recently read unfinished book with progress. Voice-friendly reply.

2. **booksOnShelf**: Lists books on a named shelf sorted by last read. Helps "show me my Fiction shelf".

3. **readingStats**: Finished books this month + average progress across library. Useful for "how am I doing on reading".

**Why**: Extends existing library voice answers (progress, search, what to read next) with practical, local-only helpers for voice search, resume, and personal reading insights. No network, pure data.

**Integration**: Import into the library voice or assistant module (see existing thingsbook-voice.ts patterns in AnF or library helpers in this repo). Add the tests to work/tests/.

Never pushed to main. Ready for Claude or approved partner to review and merge.
