# grok/library-voice-stats-themes

Adds three positive style/capability features for the book library:

1. **Voice search of the library** (`library-voice-search.js`) — ranked search across title, author, shelf, notes. Spoken result formatting.
2. **"What was I reading" + stats** (`library-reading-stats.js`) — last unfinished book with progress/pages left; overall library counts and average progress.
3. **Shelf themes + read-aloud style presets** (`library-shelf-themes.js`) — calm/night/classic/forest color themes; normal/slow/expressive/bedtime reading voices.

Why: Directly matches requested library improvements (voice search, read-aloud enhancements, "what was I reading"). Pure client-side, no new deps, fits private local-first design. Ready to wire into existing app.js voice and UI paths.

Observable differences from full voice assistants: no continuous listening yet, no cloud TTS beyond system voices, themes are CSS-variable based.
