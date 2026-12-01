## grok/library-voice-style-features

Three style features that fit a private book library, designed for voice or script use:

1. voiceSearchLibrary(query) — spoken search of the library by title or author.
2. timeLeftInCurrentBook() — estimates remaining reading time from progress.
3. booksOnShelf(shelfName) — lists books on a named shelf as a spoken sentence.

These complement the existing whatWasIReading and startReadAloud helpers. Pure logic, no external calls, tests included. Checked against latest main; the three helpers were not present.
