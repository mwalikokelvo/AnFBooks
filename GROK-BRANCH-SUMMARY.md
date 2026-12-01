# grok/books-voice-controls-2026

Adds three style features fitting a book library (voice-first):

1. **setReadAloudRate(rate)**: voice "read slower/faster" sets speechSynthesis rate (0.5-2).
2. **jumpToChapter(n)**: "go to chapter N" helper.
3. **readingStatsThisWeek()**: "how much did I read this week?" one-sentence summary.

Why: Complements existing window.whatWasIReading / progress / search helpers. Minimal, local, no network. Matches Alexa/Siri media controls for books. Tests basic. Never push to main.

Differences: stubs until fully wired to reader and library store; rate applies to future utterances.
