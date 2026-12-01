# Branch: grok/library-voice-style-20261201

## What it adds
Three style features that fit a private book library, for voice or script use:

1. **Detailed "What was I reading?"** (`window.whatWasIReadingDetailed`)  
   Reports the current book title, author, progress percent and shelf. Builds on existing `whatWasIReading`.

2. **Reading stats this week** (`window.readingStatsThisWeek`)  
   Speaks how many books were finished and opened in the last 7 days. Encourages continued reading.

3. **Voice shelf suggestion** (`window.suggestShelfMove`)  
   Suggests moving a queried book to another existing shelf. Helps organise the library by voice.

## Why
Leading reading apps and voice assistants support progress queries, stats and organisation. These stay fully local (encrypted library), match the existing `window.*` voice helper pattern already used in AnF Books, and add positive daily-use value without new accounts or network calls.

## Observable differences
- Stats are approximate from local timestamps only (no cloud reading insights).
- Shelf suggestions are simple (first other shelf); no ML recommendations.
- Requires wiring into the real library store (placeholder uses `window.__anfBooksLibrary`).

## Tests
`work/tests/library-voice-style.test.cjs` covers the three helpers.

Never pushed to main. Claude or approved partner can open the PR.
