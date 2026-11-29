# grok/library-voice-resume-styles

## What this branch adds and why

Three style/features for a private book library that fit voice and reading:

1. **Voice search of the library** (`library-voice-helpers.js` + integration): "Find books by Tolkien" or "search my library for progress" filters shelves/titles/authors locally (encrypted DB). Inspired by Siri "find my notes", Alexa skills for libraries, and Mycroft media skills. Uses existing search.

2. **"What was I reading?"**: Returns last opened book with progress percentage and time left estimate. Matches "resume" in e-readers and "what was I doing" in assistants. Builds on recent voice features (read-aloud, mark finished).

3. **Reading style toggles**: Bionic reading fixation (already in AnF reader, extend to Books), or "read slower/faster" for read-aloud, and "books on this shelf". Style features for comfortable long reading.

All local-first, no new network unless owner opts in. Tests for helpers. Differences: no cloud recommendations, privacy preserved.

Ponytail: reuse existing book objects and voice-pack. Minimal JS helpers.

Never pushed to main.
