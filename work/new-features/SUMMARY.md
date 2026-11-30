# AnF Books / ThingsBook Library Voice Styles (grok/library-voice-styles)

## What this branch adds and why

Three positive style features that fit a private book library, building on the existing voice answers (startReadAloud, progressOnBook, searchLibrary, estimatedTimeLeft, librarySummary, whatWasIReading, etc.). Inspired by research into voice assistants and book apps (read-aloud, "what was I reading", recommendations). No proprietary code copied.

1. **recommendNextBook**: Suggests an unread book, preferring authors of books you already finished. Helps with "what should I read next" without leaving the device.

2. **booksFinishedThisMonth**: Counts and names books finished in the current calendar month. Gives a sense of reading progress and habit.

3. **shelvesWithBooks**: Spoken overview of every shelf and how many books are on it. Complements existing shelf sorting and "books on shelf" helpers.

### Observable differences vs. commercial assistants / Spotify-style features
- Recommendations are local and author-based only (no collaborative filtering or external catalogs beyond what the app already supports).
- No continuous background read-aloud improvements beyond existing narration.
- No Spotify-like playlist generation for audiobooks (Music Hub already covers local audio).

Tests: `library-voice-styles.test.js`.

Ready for review; do not merge to main until the owner or approved partner pushes.
