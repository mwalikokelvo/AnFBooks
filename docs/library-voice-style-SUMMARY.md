# ThingsBook / AnF Books Feature Branch: grok/library-voice-style

## What this branch adds

Three style features that fit a private book library:

1. **Richer "What was I reading"** — spoken summary of the most recently opened in-progress book with percentage.
2. **Voice library search** — search titles, authors, tags and notes by spoken query; returns a spoken shortlist.
3. **Reading streak** — calculates consecutive days with reading activity and speaks encouragement.

Bonus: spoken progress with a rough time-left estimate.

## Why

The app already has read-aloud, shelves, progress, what-to-read-next and some library answer helpers. These make the library feel more conversational while staying fully local and private.

## How to integrate

Wire the three functions into the existing voice command handler. The helpers are pure and take the books array.

Never pushed to main.
