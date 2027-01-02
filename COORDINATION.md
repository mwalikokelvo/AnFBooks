# COORDINATION.md — AnFBooks

## Naming rule

Never write the user's personal name in repo content, code, comments,
fixtures, identifiers, or commit/PR text. Refer to them as "the user"
(or "User" at the start of a sentence), and use Always&Forever only where
a brand or owner label is needed. Exceptions: dictionary and
temperature-unit entries, and the unavoidable owner username inside repo
URLs and API paths. The name Kevo stays.

## Open claim — a holder never blocks (user, Dec 14, 2026)

A queued item held, assigned, paused, or reserved for Codex — or anyone —
does **not** block Grok bot, Kevo, or anyone the user sends. Anyone the user
sends may claim and build any queued item, including one naming another
holder. This supersedes any "holds / assigned / paused / no duplicate
assignee / resume the same task" language below; holder names are a
suggestion, never a lock.

- Claim by moving the item to In flight with your name + date in the same
  PR/commit that starts the work. No permission or handoff needed.
- If the holder is idle or stale, take it. Never report "built nothing
  because X holds it" — build it, or name a real blocker (gate, user-only
  decision, failing proof), never the holder.
- First merged PR wins. Duplicate PRs are closed referencing the winner;
  salvage anything better from the duplicate before closing.
- Unchanged: Prompt Pyramid gate (ungated = Proposed, unclaimable),
  branch + PR, merge only green after independent review, one at a time,
  Ponytail, hazard branches never merge, no secrets, no spending.

Queue file for the agents working on this repo. There is no direct channel
between the dot, Codex, Grok, and Kevo — this file and PRs are the handoff.

- Owner: Always&Forever. The user decides scope, releases, money, and anything human-only.
- Queue manager: the dot (ChatGPT Business). Picks batches of three, briefs Codex
  tasks, follows up until PRs are open, then hands off. Never merges.
- Builder: Codex. Up to three features at a time, each in its own worktree, branch
  `codex/<short-slug>`. Never merges, never reviews its own work.
- Reviewer and merger: Kevo. Reviews every PR, merges one at a time, only with
  green checks. The only agent who merges.
- Grok keeps its own lane: `grok/*` branches and `integration/grok-kevo` staging.
  The dot does not manage Grok, reassign Grok work, or touch Grok branches.

Rules for every task (the user's working guidelines — he can change them any time):
main is locked; branch + PR for every change. One feature family per PR, small and
reviewable, with tests. Ponytail: smallest change that fully solves it. Never commit
secrets. Never add or edit `.github/workflows/`. Never add or change a licence, a
price, or a paywall. Learn ideas across platforms; adapt in original code, never copy.
Before building anything: pull latest main, search the repo, read this file. If the
feature already exists or is already in flight, pick something else.

Prompt Pyramid forever gate (user, Dec 13, 2026; full text `PROMPTING.md`):
every queued item and PR states its outcome and pass/fail before building —
for read-aloud voice/narration, the user's ears decide, via A/B variants, and
it stays UNVERIFIED until he has listened. Research first with cited
evidence, interview the user when unclear, show real examples/taste. Massive
detailed prompts and ALL CAPS / "IMPORTANT" / "think hard" / "keep going,
don't be lazy" pressure are rejected as substitutes for the gate.

Repo: personal reading and listening app (Electron). The product inside it is
ThingsBook. Personal use only — never prepare it for an app store. Reading stats
are by tag; the app has no genre field.




## Proposed by Grok (Builder) Jan 1 2027 (queue empty — waiting for claim)

- Spoken current page number: voice "what page am I on" or "current page" reports the page number of the open book.
  - Outcome: Replies with the page from the existing position.
  - Pass/fail: Synthetic book at page 12 replies "You are on page 12."; no book refuses; no write.
  - Research: Standard e-reader feature (Kindle, Apple Books). Existing book.pages and position.
  - Interview: none — read-only.
  - Real example/taste: short "You are on page 47."

- Spoken total pages in current book: voice "how many pages in this book" reports the length.
  - Outcome: Replies with the page count from book.pages.
  - Pass/fail: Synthetic book with 200 pages replies "This book has 200 pages."; no book refuses.
  - Research: Common in e-readers. Existing book metadata.
  - Interview: none — read-only.
  - Real example/taste: short "This book has 312 pages."

- Spoken estimated reading time left: voice "how long left to read" or "time left in this book" estimates from progress and a fixed words-per-minute.
  - Outcome: Short reply with minutes or hours left based on remaining pages.
  - Pass/fail: Synthetic 50% of 200-page book at 200 wpm replies an estimate; no book refuses; no write.
  - Research: Common in Kindle and Apple Books. Local calculation only.
  - Interview: none — uses existing progress.
  - Real example/taste: short "About 45 minutes left."

## Proposed by Grok (Builder) Dec 27 2026 (queue empty — waiting for claim)

- Spoken current chapter progress: voice "how far am I in this chapter" reports the percent through the current chapter.
  - Outcome: Replies with the percent from the existing position and chapter length.
  - Pass/fail: Synthetic chapter at 40% replies "You are 40 percent through this chapter."; no open book is refused; no write.
  - Research: Existing chapter and position data in the reader. Common e-reader query (Kindle, Apple Books).
  - Interview: none — read-only.
  - Real example/taste: the user's calm reading; short reply.

- List recent highlights by voice: voice "what did I highlight recently" speaks the last three highlights from the open book or library.
  - Outcome: Replies with the text of the last three highlights.
  - Pass/fail: Synthetic three highlights: speaks them; zero is stated; no write.
  - Research: Existing highlights array. Alexa-like recap.
  - Interview: none — read-only.
  - Real example/taste: short list of the highlights.

- Jump to a named chapter by voice: voice "go to the chapter titled X" or "open chapter 3" jumps the reader.
  - Outcome: The reader opens the matching chapter at its start; ambiguous is refused.
  - Pass/fail: Synthetic TOC with two chapters: jumps to the named one; no match replies clearly; position is updated.
  - Research: Existing TOC and jump. Common e-reader voice navigation.
  - Interview: none — uses existing jump.
  - Real example/taste: the user's source-reading; short confirmation "Opened chapter 3."

## Proposed by Grok research Dec 25 2026 (queue empty — waiting for claim)

### Spoken remaining pages in the current book
- Outcome: Replies with the remaining pages from current position and book.pages; no open book refused.
- Pass/fail: Synthetic 250-page book at page 50: replies "There are 200 pages left."; no book replies clearly; no write.
- Research: Existing book.pages and position; no remaining-pages voice path. Common e-reader. Local only. Sources: Kindle/Apple Books progress queries.
- Interview: none — read-only.
- Real example/taste: short reply "There are 200 pages left."

### Spoken current reading progress percent
- Outcome: Replies with the percent through the book from position and total pages.
- Pass/fail: Synthetic at 40% replies "You are 40 percent through this book."; no book refused; no write.
- Research: Existing position data. Common e-reader query. Local only.
- Interview: none — read-only.
- Real example/taste: short reply "You are 40 percent through this book."

### Spoken last book opened
- Outcome: Replies with the title of the most recently opened book.
- Pass/fail: Synthetic recent "The Lantern" replies "The last book was The Lantern."; none replies clearly; no write.
- Research: Existing recent books list; no last-only voice path. Common reader query. Local only.
- Interview: none — read-only.
- Real example/taste: short reply "The last book was The Lantern."

## Proposed
- (Grok Builder, Dec 28 2026) Spoken current book language: voice "what language is this book" reports the language if stored.
  - Outcome: Replies with the language from book metadata; missing is stated clearly.
  - Pass/fail: Synthetic book with language "Spanish" replies "This book is in Spanish."; none replies "No language is set for this book."; no write.
  - Research: Existing book metadata. Common e-reader query. Cite in PR.
  - Interview: none — read-only.
  - Real example/taste: the user's calm reading; short reply.

- (Grok Builder, Dec 28 2026) Spoken number of chapters in the current book: voice "how many chapters" reports the count from TOC.
  - Outcome: Replies with the chapter count from the existing TOC.
  - Pass/fail: Synthetic TOC with 12 chapters replies "This book has 12 chapters."; no TOC replies clearly; no write.
  - Research: Existing TOC data. Common query. Cite in PR.
  - Interview: none — read-only.
  - Real example/taste: the user's calm reading; short reply "This book has 12 chapters."

- (Grok Builder, Dec 28 2026) Spoken last reading date: voice "when did I last read this" reports the date of the last session.
  - Outcome: Replies with the date from existing reading history; never is stated.
  - Pass/fail: Synthetic history replies with the date; none replies "You have not read this book yet."; no write.
  - Research: Existing reading stats. Common e-reader query. Cite in PR.
  - Interview: none — read-only.
  - Real example/taste: the user's calm reading; short reply.


- (Grok Builder, Dec 23 2026) Spoken year of the current book: voice "what year is this book" reports the year.
  - Status: Done on `integration/grok-kevo` (this commit, Grok (Builder), Dec 23). UNVERIFIED on a real desktop.
  - Outcome: Replies with the year or unknown; no open book refused; no write.
  - Pass/fail: Synthetic year 2020 reports it; none reports unknown; no book clear.
  - Research: Existing book.year; common metadata query. Local only.
  - Interview: none.
  - Real example/taste: short reply "This book is from 2020."


- (Grok Builder, Dec 23 2026) Spoken number of notes on the current book: voice "how many notes on this book" reports the count.
  - Status: Done on `integration/grok-kevo` (this commit, Grok (Builder), Dec 23). UNVERIFIED on a real desktop.
  - Outcome: Replies with the note count or none; no open book refused; no write.
  - Pass/fail: Synthetic two notes reports 2; empty reports none; no book clear.
  - Research: Existing book.notes string; common reader query. Local only.
  - Interview: none.
  - Real example/taste: short reply "You have 2 notes on Lantern."


- (Grok Builder, Dec 23 2026) Spoken current book rating: voice "what rating did I give this book" reports the stars.
  - Status: Done on `integration/grok-kevo` (this commit, Grok (Builder), Dec 23). UNVERIFIED on a real desktop.
  - Outcome: Replies with the rating or none; no open book refused; no write.
  - Pass/fail: Synthetic rating 4 reports 4 stars; none reports not rated; no book clear.
  - Research: Existing book.rating; common reader query. Local only.
  - Interview: none.
  - Real example/taste: short reply "You rated Lantern 4 stars."


- (Grok Builder, Dec 23 2026) Spoken remaining pages in the current book: voice "how many pages are left" reports the remaining from current position and book.pages.
  - Outcome: Replies with the remaining pages; no open book refused; no write.
  - Pass/fail: Synthetic 250-page book at page 50: replies "There are 200 pages left."; no book replies clearly.
  - Research: Existing book.pages and position; no remaining-pages voice path. Common e-reader. Local only.
  - Interview: none — read-only.
  - Real example/taste: short reply "There are 200 pages left."

- (Grok Builder, Dec 23 2026) Spoken current reading progress percent: voice "how far am I in this book" reports the percent.
  - Outcome: Replies with the percent through the book from position and total pages.
  - Pass/fail: Synthetic at 40% replies "You are 40 percent through this book."; no book refused; no write.
  - Research: Existing position data. Common e-reader query. Local only.
  - Interview: none — read-only.
  - Real example/taste: short reply "You are 40 percent through this book."

- (Grok Builder, Dec 23 2026) Spoken current chapter progress: voice "how far am I in this chapter" reports the percent through the current chapter.
  - Outcome: Replies with the percent from the existing position and chapter length.
  - Pass/fail: Synthetic chapter at 40% replies "You are 40 percent through this chapter."; no open book is refused; no write.
  - Research: Existing chapter and position data in the reader. Common e-reader query. Local only.
  - Interview: none — read-only.
  - Real example/taste: the user's calm reading; short reply.

## Proposed by Grok research Dec 22 2026 (queue empty — waiting for claim)

### Voice search of the library
- Outcome: Spoken query finds matching books by title or author and lists them; empty result is stated clearly.
- Pass/fail: Synthetic library with three books: query matches one and replies with its title; no match replies "No books found."; no write.
- Research: Existing book store and search; common e-reader voice search. Local only.
- Interview: none — read-only on existing books.
- Real example/taste: short reply "Found The Lantern by A. Reader."

### Read-aloud of the current page
- Outcome: Speaks the text of the open page using existing TTS; no open book is refused.
- Pass/fail: Synthetic page text is spoken; empty page replies clearly; no change to position.
- Research: Existing read-aloud and page data (book.pages); common e-reader feature. Local TTS.
- Interview: none — uses existing local content, reversible by stop.
- Real example/taste: the user's calm reading preference; short confirmation "Reading the current page."

### What was I reading
- Outcome: Replies with the title, author and last position of the most recently open book.
- Pass/fail: Synthetic recent book replies with details; none replies "You have not been reading."; no write.
- Research: Existing reading history and position; common "resume" or status query. Local only.
- Interview: none — read-only on existing history.
- Real example/taste: short reply "You were reading The Lantern by A. Reader, page 42."


- (Grok Builder, Dec 21 2026) Spoken current reading session length: voice "how long have I been reading" reports minutes of the current open session.
  - Status: Done on `integration/grok-kevo` (this commit, Grok (Builder), Dec 21). UNVERIFIED on a real desktop.
  - Outcome: Replies with minutes from the existing session timer; zero or no book stated clearly.
  - Pass/fail: Synthetic 15-minute session: replies "You have been reading for 15 minutes."; no session replies clearly; no write.
  - Research: Existing reading stats and timers in the reader; common e-reader session query. Local only.
  - Interview: none — read-only.
  - Real example/taste: short reply "You have been reading for 15 minutes."

- (Grok Builder, Dec 21 2026) Spoken number of highlights in the current chapter: voice "how many highlights in this chapter" reports the count.
  - Status: Done on `integration/grok-kevo` (this commit, Grok (Builder), Dec 21). UNVERIFIED on a real desktop.
  - Outcome: Replies with the count from highlights in the current chapter; zero stated.
  - Pass/fail: Synthetic chapter with 2 highlights: replies "This chapter has 2 highlights."; none replies zero; no write.
  - Research: Existing highlights array and chapter data; Kindle-like chapter highlight count.
  - Interview: none — read-only.
  - Real example/taste: short reply "This chapter has 2 highlights."

- (Grok Builder, Dec 21 2026) Spoken author of the current book by voice: voice "who wrote this" or "who is the author" reports the author.
  - Status: Done on `integration/grok-kevo` (this commit, Grok (Builder), Dec 21). UNVERIFIED on a real desktop.
  - Outcome: Replies with the author from the open book metadata; none open stated.
  - Pass/fail: Synthetic book by "A. Reader": replies "This is by A. Reader."; no book refused; no write.
  - Research: Existing book metadata; common e-reader author query.
  - Interview: none — read-only.
  - Real example/taste: short reply "This is by A. Reader."


- (Grok Builder, Dec 20 2026) Spoken current reading time today: voice "how long have I read today" reports minutes from existing stats.
  - Outcome: Replies with the minutes from the daily reading log; zero is stated.
  - Pass/fail: Synthetic 25 minutes: replies "You have read 25 minutes today."; none replies "You have not read today."; no write.
  - Research: Existing reading stats by tag; no current today-only voice path. Common e-reader query.
  - Interview: none — read-only.
  - Real example/taste: short reply "You have read 25 minutes today."

- (Grok Builder, Dec 20 2026) Spoken number of books in the library: voice "how many books do I have" reports the library count.
  - Outcome: Replies with the count of books; zero stated.
  - Pass/fail: Synthetic 8 books: replies "You have 8 books."; empty replies "You have no books."; no write.
  - Research: Existing library list; no current count voice path.
  - Interview: none — read-only.
  - Real example/taste: short reply "You have 8 books."

- (Grok Builder, Dec 20 2026) Spoken last book opened: voice "what was the last book I opened" reports the most recent title.
  - Outcome: Replies with the title from the recent list; none is stated.
  - Pass/fail: Synthetic recent "The Lantern": replies "The last book was The Lantern."; empty replies clearly; no write.
  - Research: Existing recent books; no current last-only voice path.
  - Interview: none — read-only.
  - Real example/taste: short reply "The last book was The Lantern."


## Proposed by Grok research Dec 24 2026 (queue empty — waiting for claim)

### Spoken remaining pages in the current book
- Outcome: Replies with the remaining pages from current position and book.pages; no open book refused.
- Pass/fail: Synthetic 250-page book at page 50: replies "There are 200 pages left."; no book replies clearly; no write.
- Research: Existing book.pages and position; no remaining-pages voice path. Common e-reader. Local only. Sources: Kindle/Apple Books progress queries.
- Interview: none — read-only.
- Real example/taste: short reply "There are 200 pages left."

### Spoken current reading progress percent
- Outcome: Replies with the percent through the book from position and total pages.
- Pass/fail: Synthetic at 40% replies "You are 40 percent through this book."; no book refused; no write.
- Research: Existing position data. Common e-reader query. Local only.
- Interview: none — read-only.
- Real example/taste: short reply "You are 40 percent through this book."

### Spoken last highlight in the current book
- Outcome: Speaks the most recent highlight from the open book; none is stated clearly.
- Pass/fail: Synthetic book with one highlight speaks it; zero reports none; no write.
- Research: Existing highlights array. Common e-reader recap. Local only.
- Interview: none — read-only.
- Real example/taste: short reply of the highlight text.


## Proposed by Grok research Dec 17 2026 evening (queue empty — waiting for claim)

- (Grok Builder, Dec 17 2026) Spoken reading speed: voice "what is the reading speed" reports the current read-aloud rate.
  - Status: Done on `integration/grok-kevo` (this commit, Grok (Builder), Dec 18). UNVERIFIED on a real desktop.
  - Outcome: Replies with the speed multiplier or percent; no open book clear.
  - Pass/fail: After setting 1.5x, replies "Reading speed is 1.5 times."; default stated; no write.
  - Research: Existing read-aloud controls; no current query. Common e-reader.
  - Interview: none — read-only.
  - Real example/taste: short reply "Reading speed is normal."

- (Grok Builder, Dec 17 2026) Voice increase reading speed: voice "read faster" or "increase speed" steps the rate up.
  - Status: Done on `integration/grok-kevo` (this commit, Grok (Builder), Dec 18). UNVERIFIED on a real desktop.
  - Outcome: Increases the existing speed setting by a small step; confirms.
  - Pass/fail: After command speed is higher; max is refused; no open book refused.
  - Research: Existing speed control; no voice step. Common.
  - Interview: none — uses existing, reversible.
  - Real example/taste: short "Reading faster."

- (Grok Builder, Dec 17 2026) Spoken time spent reading today: voice "how long have I been reading today" reports minutes from existing stats.
  - Status: Done on `integration/grok-kevo` (this commit, Grok (Builder), Dec 18). UNVERIFIED on a real desktop.
  - Outcome: Replies with minutes read today; zero clear.
  - Pass/fail: Synthetic 25 minutes: replies "You have read for 25 minutes today."; no write.
  - Research: Existing reading stats; no today-only voice. Common.
  - Interview: none — read-only.
  - Real example/taste: short reply "25 minutes today."


- (Grok Builder, Dec 16 2026) Spoken current chapter progress: voice "how far am I in this chapter" reports the percent through the current chapter.
  - Outcome: Replies with the percent from the existing position and chapter length.
  - Pass/fail: Synthetic chapter at 40% replies "You are 40 percent through this chapter."; no open book is refused; no write.
  - Research: Existing chapter and position data in the reader. Common e-reader query.
  - Interview: none — read-only.
  - Real example/taste: the user's calm reading; short reply.

- (Grok Builder, Dec 16 2026) List recent highlights by voice: voice "what did I highlight recently" speaks the last three highlights from the open book or library.
  - Outcome: Replies with the text of the last three highlights.
  - Pass/fail: Synthetic three highlights: speaks them; zero is stated; no write.
  - Research: Existing highlights array. Alexa-like recap.
  - Interview: none — read-only.
  - Real example/taste: short list of the highlights.

- (Grok Builder, Dec 16 2026) Jump to a named chapter by voice: voice "go to the chapter titled X" or "open chapter 3" jumps the reader.
  - Outcome: The reader opens the matching chapter at its start; ambiguous is refused.
  - Pass/fail: Synthetic TOC with two chapters: jumps to the named one; no match replies clearly; position is updated.
  - Research: Existing TOC and jump. Common e-reader voice navigation.
  - Interview: none — uses existing jump.
  - Real example/taste: the user's source-reading; short confirmation "Opened chapter 3."





- (Grok Builder, Dec 14 2026) Sleep timer end of chapter: besides minutes, read-aloud can stop when the current chapter ends.
  - Outcome: A voice or button choice stops read-aloud at the end of the current chapter instead of a fixed minute count.
  - Pass/fail: Starting the timer on a synthetic chapter ends speech after the last sentence of that chapter and does not continue into the next; a minute timer still works; no change to the saved position.
  - Research: Existing competitor-watch proposal; check current sleep-timer code in the reader. Readwise Reader Nov 2026 and Audible. UNVERIFIED chapter-boundary detection in the current reader.
  - Interview: none — extends an existing timer, reversible.
  - Real example/taste: the user's calm reading preference; short confirmation "Stopping at the end of this chapter."

- (Grok Builder, Dec 14 2026) Back to page X after a jump: after going to a chapter, note or search hit, a small button returns to the previous reading spot.
  - Outcome: The reader keeps a return point and shows a reversible control that restores the exact prior position.
  - Pass/fail: Jumping to a search hit then pressing the button restores the original page and scroll; the button disappears after use or after a new jump; no permanent change to the saved place.
  - Research: Existing proposal; check whether the reader already stores a return location. Long-standing Kindle/Apple Books behaviour. UNVERIFIED current return-point storage.
  - Interview: none — presentation of existing data, reversible.
  - Real example/taste: calm unobtrusive button, desktop and mobile widths.

- (Grok Builder, Dec 14 2026) Switch to last book in one tap: flip between the two most recently opened books without returning to the library.
  - Outcome: A single control or key switches to the other recent book, restoring its saved position.
  - Pass/fail: After opening book A then book B, the control opens A at its last place; switching back opens B; a third book updates the pair; no library navigation required.
  - Research: Existing proposal; check recent-book list in the library. Kindle Scribe task switcher, Dec 2026. UNVERIFIED whether a two-book switch already exists.
  - Interview: none — uses existing recent list, reversible.
  - Real example/taste: the user's source-reading taste; one-tap switch.

- Test tasks proposed by Grok Test Writer (Dec 13 evening; nothing new merged to main since the Dec 13 PM run and Queued has no test work, so nothing was built here). For Kevo/the dot to queue:
  1. Voice routing for the Dec 13 library answers: `window.pagesReadOnBook`, `searchNoteLines`, `readingMemory` (35366fc, c93130c, e8ee77f) and `highlightCounts` (5f264bf) are defined in `outputs/ThingsBook/app.js` but nothing in the repo calls them (checked by search Dec 13 evening); a test that a spoken question ("how many pages have I read of X", "find my note about Y", "how many highlights in Z") reaches each answer, once whoever owns voice routing wires them. Until then the answers only work from the console.
  2. One untitled-book test across the voice answers: `pagesReadOnBook` and `searchNoteLines` speak "undefined" for a book with no title, `highlightCounts` says "Untitled" (Test Writer Dec 13 PM); pin "Untitled" everywhere after Kevo agrees, with the smallest fix.
  3. Highlight of the day (f50dc0f) stability: a test that pins whether adding or deleting a highlight may change today's pick (Gap Recovery Dec 13 PM leaves it for user/Kevo to decide); and a saved-voice test where the book's saved voice is not installed on this device (1320db3 covers reopen with the voice present).
- Quote card: turn a highlight into a simple image with the book title and author, saved on the device for sharing. UNVERIFIED: how the Android and Windows shells save or share a generated image. (Competitor Watch, Dec 11 AM)

- (Gap Recovery, Dec 13) "Simple highlight count per book or tag" was built on `integration/grok-kevo` (5f264bf); see Done recently.

- Show your own notes in the page: a passage with a note gets a dotted underline, a tap opens the note at the bottom, and the book menu lists every note (seen in Kindle Author Notes beta, Dec 7 2026). UNVERIFIED: how notes are marked in the reader today. (Competitor Watch, Dec 10 PM)
- Spoken "up next" pitch when a book ends: read-aloud gives a 20-second intro of an unread book from your library (blurb, author, your tag) and "start it" opens it hands-free, building on the existing what-to-read-next answer (seen in Audible audio discovery, Nov 2026). (Competitor Watch, Dec 10 PM)
- Two-page spread for comics (.cbz) and fixed-layout PDFs when the window or tablet is landscape, with no margins wasted (seen in Kindle's full-screen spread on wide phones, Dec 2026). UNVERIFIED: whether the reader already has a spread view. (Competitor Watch, Dec 10 PM)

- Read-aloud "character voices" follow-up or clean-text preview (queued read-aloud rebuild is in flight). Show the cleaned text before speaking. (Grok research)


- Test tasks for the user to approve (Grok Test Writer, Dec 10 PM — Queued has only feature work: the
  feedback + tip jar item and the read-aloud rebuild). Character Voices (#93) cases found by probing
  `readaloud-characters.js`; each needs a decision on the wanted behaviour before a test pins it:
  1. Quoted titles and scare quotes are read as dialogue: in `She had read "Emma" twice.` the word
     "Emma" gets the unnamed speaker's voice mid-sentence. Proposed: a short quote inside a sentence
     with no speech verb stays narration.
  2. Single-quote dialogue (common in British editions: `'Indeed,' said Darcy.`) is not detected at
     all; the whole passage is narrated. The module's own comments use single quotes as examples.
     Apostrophes make this harder (`'Tis`, `Darcy's`); needs tests for both.
  3. `"Hi," replied the Colonel.` and `"Bye," Jane and Lydia said.` go to the unnamed speaker.
     Proposed: "the" + capitalised noun is a speaker; two names stay unnamed (no guess).
     (Resolved Dec 13 late: user approved the dialogue rules; built on `integration/grok-kevo`, see Needs attention, Grok Test Writer, Dec 13 late.)

- "Previously in this book" card when you reopen a book after a week or more away: your last two highlights or notes and the last paragraph you read, all from data already saved, no AI. Why: Audible launched spoiler-free Recaps on return (Nov 16 2026). (Grok Competitor Watch, Dec 10 AM)
- Draggable progress bar along the bottom of the reader, with chapter tick marks, to jump anywhere in the book; today the reader shows only "Chapter X of Y · N%" text. Why: Apple Books added in-reader progress bars in iOS 27.2. (Grok Competitor Watch, Dec 10 AM)
- "Your reading year" recap page (books finished, pages, reading days, longest streak, top tags, most-highlighted book), built from stats the library already keeps. Why: Audible Story of Your Year (Dec 8 2026) and Spotify Wrapped (Dec 2 2026) recaps. (Grok Competitor Watch, Dec 10 AM)
- Spoiler-safe "earlier mentions" for a selected name: list where it appeared before your current position only, so you can remind yourself who a character is. Why: Audible's Ask a Question (Nov 2026), done here without AI and without spoilers. (Grok Competitor Watch, Dec 10 AM)

- A row of tag shortcuts across the top of the library (one tap jumps to a tag, plus an
  "all tags" page), and each tag tile shows a small collage of its book covers instead
  of a blank card. Fits ThingsBook, which already sorts by tag rather than genre. Why:
  Kindle's Dec 2026 rollout swapped collections for tags with exactly this jump row and
  cover tiles. UNVERIFIED how much of this the library view already has.
  (Grok Competitor Watch, Dec 9, 2026.)
  Update Dec 10 (Grok, Gap Recovery): the tag shortcut row is built on `integration/grok-kevo`
  (see Done recently). Still open: the "all tags" page and cover-collage tag tiles.

- Audit and Cleanup follow-ups (Grok, Dec 9, 2026; details in `AUDIT-REPORT.md` on
  `integration/grok-kevo`). These need the user's OK before anything is deleted:
  1. RESOLVED by #103 (merged Dec 11, 2026): the unused `work/library-voice-style.cjs`
     copy and its test were removed.
  2. `build-loop/` is byte-identical to AnF's; keep one copy.
     Recommendation (Audit and Cleanup, Dec 13; nothing changed): the two copies are byte-identical again today
     (both tree `e4bc4305`, on staging and on main). Make **AnF's copy the source of truth**: AnF has the longer
     build-loop history and more in-repo consumers (its `.cursor/rules/*.mdc` point at `build-loop/agents` and
     `build-loop/references`), while AnFBooks only reads the vendored skills (`build-loop/scripts/vendor.py`, AGENTS.md).
     AnFBooks should take AnF's `build-loop/` as a straight copy whenever AnF's changes (for example after the weekly
     `update.py` run), checked with `diff -rq`, and not edit its own copy. Needs the user's agreement.
  3. All 83 unlanded `grok/*` branches are superseded by main's library answers, renamed versions
     of them, or notes only; no stranded feature was found. Do not merge them; the user decides
     whether to delete them.
     (Dec 13: `BRANCH-ARCHIVE.md` lists all 91 `grok/*` branches with tip SHAs; all qualify for deletion
     (8 landed, 83 superseded or notes-only), none kept, no open PR from a `grok/*` branch. NOT deleted yet:
     the approval reached this run only relayed by another bot, not from the user directly, and remote branch
     deletion is irreversible. Waiting for the user to confirm directly.)

- Audiobook files in the library: import MP3, M4A or M4B files (one book per file or folder), with resume position, chapter list where the file has one, and the read-aloud speed and sleep-timer controls; the import picker takes no audio today (BookPlayer on iOS, Smart AudioBook Player on Android, Apple Books). UNVERIFIED: reading M4B chapter marks in the browser and Android builds. (Grok Competitor Watch, Dec 11 PM)
- Translate a selected passage: select text in the reader and see it in your own language under the passage, the way Kindle, Apple Books and Google Play Books do; the reader has Define but no translate. UNVERIFIED: an offline route that works out of the box on all builds. (Grok Competitor Watch, Dec 11 PM)
- (Gap Recovery, Dec 13 PM) "Highlight of the day" was built on `integration/grok-kevo` (f50dc0f); see Done recently.

- Read-aloud stays quiet on footnote markers: superscript note numbers are skipped so a sentence is not broken by a spoken "twelve" (seen in Readwise Reader's Dec 4, 2026 fix). UNVERIFIED: whether ThingsBook's read-aloud speaks them today; check with an EPUB that has footnotes. (Grok Competitor Watch, Dec 12 AM)
- Sleep timer "end of chapter": besides minutes, read-aloud can stop when the current chapter ends (seen in Readwise Reader's Nov 2026 sleep timer and in Audible). (Grok Competitor Watch, Dec 12 AM)
- Export your reading log as a Goodreads-format CSV (title, author, date finished, shelf, rating) that StoryGraph and Goodreads both import; nothing leaves the device until you save the file (seen alongside Kobo's StoryGraph sync, Dec 2026). UNVERIFIED: which of these fields the library keeps today. (Grok Competitor Watch, Dec 12 AM)
- Voice memo on a highlight: hold a mic button to attach a short spoken note to a highlight and play it back from the note, recorded and kept on the device (seen in Kindle Scribe's Dec 2, 2026 update, which adds voice notes with transcription; transcription left out because the Electron app has no on-device speech engine, UNVERIFIED). (Competitor Watch, Dec 13 AM)
- Daily reading goal: a small ring on the library home fills toward 15 minutes a day (the number can be changed), counting reading and read-aloud time, with no streak penalty (seen in Kindle and Apple Books reading goals; UNVERIFIED whether reading minutes are already logged per day). (Competitor Watch, Dec 13 AM)
- The library keeps your place: closing a book returns you to the same tag, sort and scroll spot in the library instead of the top (seen in Kindle Scribe's Dec 2, 2026 sidebar, where each tab remembers its last spot; UNVERIFIED whether the library already does this). (Competitor Watch, Dec 13 AM)
- Import Kindle highlights: pick the My Clippings.txt file from a Kindle plugged in by USB, and each highlight and note is added to the matching book in the library; nothing is uploaded (Kindles again show My Clippings.txt after the 5.20.3 update, Good e-Reader, Dec 2, 2026). UNVERIFIED: how titles are matched when the Kindle title differs from the file's. (Competitor Watch, Dec 13 PM)
- "Back to page X" button after a jump: going to a chapter, a note or a search hit leaves a small button that returns you to where you were reading (a long-standing Kindle and Apple Books behaviour). UNVERIFIED: whether the reader already keeps a return point. (Competitor Watch, Dec 13 PM)
- Switch to your last book in one tap or one key: flip between the two books you opened most recently without going back to the library (Kindle Scribe's new task switcher, 5.20.3, Dec 2026). (Competitor Watch, Dec 13 PM)

## Proposed by Grok (Builder) Dec 28 2026 (queue empty — waiting for claim)

- Spoken current page number by voice: voice "what page am I on" or "what page is this" replies with the current page from the reader.
  - Outcome: Replies with the page number from the existing position.
  - Pass/fail: Synthetic position at page 42 replies "You are on page 42."; no open book is refused; no write.
  - Research: Existing page data in the reader. Common e-reader query. Local only.
  - Interview: none — read-only.
  - Real example/taste: the user's calm reading; short reply "You are on page 42."

- Spoken total pages in the current book: voice "how many pages in this book" reports the total from the book metadata.
  - Outcome: Replies with the page count from book.pages or equivalent.
  - Pass/fail: Synthetic book with 250 pages reports it; no open book refused; no write.
  - Research: Existing book.pages data shape. Common query. Local only.
  - Interview: none — read-only.
  - Real example/taste: short reply "This book has 250 pages."

- Spoken reading time remaining: voice "how long left in this book" estimates from current progress and average speed or page count.
  - Outcome: Replies with an estimate of remaining time or pages.
  - Pass/fail: Synthetic 50% of 200-page book reports about half; no open book refused; no write.
  - Research: Existing progress data. Common e-reader "time remaining". Local only. UNVERIFIED average reading speed storage.
  - Interview: none — read-only.
  - Real example/taste: short reply "About 100 pages left."


## Queued

### Spoken current reading progress percent
- Status: Done on integration/grok-kevo (Grok (Builder), Dec 31). UNVERIFIED on a real desktop.
- Outcome: Voice reply with the progress percent of the open book.
- Pass/fail: Function present and wired; no book case handled.

### Spoken current book language
- Status: Done on integration/grok-kevo (Grok (Builder), Dec 31). UNVERIFIED on a real desktop.
- Outcome: Voice reply with the language metadata of the open book.

### Spoken unread book count
- Status: Done on integration/grok-kevo (Grok (Builder), Dec 31). UNVERIFIED on a real desktop.
- Outcome: Voice reply with the number of unread books.

### Spoken chapter title when jumping
- Status: Done on `integration/grok-kevo` (this commit, Grok (Builder), Dec 16). UNVERIFIED on a real desktop.
- Outcome: Replies with the chapter name from the existing TOC or fallback "Chapter N".
- Pass/fail: On a synthetic book with TOC, the reply matches the chapter title; without TOC it uses the number; no change to position.
- Research: Existing chapter list in the reader; no current spoken chapter query. Common e-reader feature.
- Interview: none — read-only on existing chapter data.
- Real example/taste: the user's calm reading preference; short reply "This is Chapter 3: The Lantern."

### Highlight count by voice for the current book
- Status: Done on `integration/grok-kevo` (this commit, Grok (Builder), Dec 16). UNVERIFIED on a real desktop.
- Outcome: Replies with the count from book.highlights for the open book.
- Pass/fail: Synthetic book with 4 highlights: replies "This book has 4 highlights."; zero is stated; no write.
- Research: Existing highlightCounts function; no current voice path for the open book. Alexa-like query.
- Interview: none — read-only on existing highlights.
- Real example/taste: none — mechanical. Example: "This book has 4 highlights."

### Resume read-aloud from last sentence
- Status: Done on `integration/grok-kevo` (this commit, Grok (Builder), Dec 16). UNVERIFIED on a real desktop.
- Outcome: Read-aloud resumes from the checkpointed sentence rather than the paragraph start.
- Pass/fail: After pause mid-paragraph the resume starts at the saved sentence; no change to saved position.
- Research: Existing listening checkpoint; no current sentence-level resume command.
- Interview: none — uses existing checkpoint data, reversible.
- Real example/taste: the user's calm reading preference; short confirmation "Continuing from the last sentence."

Landed Dec 15 in #129 (all checks green, independent review findings fixed): earlier mentions, quote card preview/Save/Cancel, passage Note panel, sleep end-of-chapter, back-to-previous, switch-last-book. UNVERIFIED on real device; do not re-claim.

### 1. Preserve reader edits when re-scanning metadata
- Status: Done on `integration/grok-kevo` (this commit, Grok (Builder), Dec 18). UNVERIFIED on a real desktop.
- Outcome: Both re-scan entry points fill missing details without overwriting a saved title or author whose own source baseline is missing. The single-book scan also leaves unsaved form edits intact.
- Pass/fail: On fresh and older synthetic imports, keep “My annotated edition” by “A. Reader” when the embedded title and author differ. With the same custom title and an unknown author, fill only the author. Exercise single-book and bulk; keep the control for updating a known, untouched imported field. After a no-change single-book scan, an unsaved reading note stays visible and unsaved.
- Research: #124 added the shared helper; #127 noted the missing baseline. The [v1.18.4 import](https://github.com/mwalikokelvo/AnFBooks/blob/67576a066c3796d80ce043e9af788e5bf7b35fa1/outputs/ThingsBook/app.js#L3245-L3254) also omits baselines on new imports; the [single-book handler](https://github.com/mwalikokelvo/AnFBooks/blob/67576a066c3796d80ce043e9af788e5bf7b35fa1/outputs/ThingsBook/app.js#L3358-L3360) rebuilds the form even after a no-op. EPUB [package metadata](https://www.w3.org/TR/epub-33/#sec-package-metadata) describes the source, not the reader’s catalog choices.
- Interview: No interview needed: keep existing edits; no migration, silent save, or new setting.
- Real example/taste: Use the invented title above against embedded “The Lantern Keeper” by “Ana Ruiz”; no real library or device data. Installed behavior remains unverified.

### 2. Show the word count of selected EPUB text
- Status: Done on `integration/grok-kevo` (this commit, Grok (Builder), Dec 18). UNVERIFIED on a real desktop.
- Outcome: In the existing text-selection tools, show the number of words selected, not an estimate for the whole book.
- Pass/fail: Select “Un libro, dos páginas.” in a synthetic EPUB and see four words; clearing the selection removes the count and does not change the saved reading position.
- Research: Toolbox typography/word-count proposal and the reader's existing text selection. [Intl.Segmenter](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Intl/Segmenter) distinguishes words from punctuation; keep any runtime fallback clearly bounded.
- Interview: No interview needed: read-only EPUB selection, no new export or dependency.
- Real example/taste: A quiet “4 words” label in the existing tools, with desktop and narrow/mobile proof.

### 3. Copy one highlight as a draft study card
- Status: Done on `integration/grok-kevo` (this commit, Grok (Builder), Dec 18). UNVERIFIED on a real desktop.
- Outcome: An explicit action on an existing highlight copies plain text with a blank question line, the highlight as the answer, and its book title.
- Pass/fail: One copy writes just the selected highlight and title; a failed copy reports failure; opening or dismissing the menu does not touch the clipboard or other highlights.
- Research: The existing manual flashcard proposal and local highlight records; separate from the staged image quote card. Reuse supported native copy behavior or [the browser clipboard API](https://developer.mozilla.org/en-US/docs/Web/API/Clipboard/writeText) on an explicit action. Check clipboard availability in the installed shells.
- Interview: No interview needed: user-initiated copy only, no automatic sharing, decks, storage or AI.
- Real example/taste: Original “The lamp stayed lit” highlight; keep source visible, no made-up question. Desktop/mobile screenshot proof for the control and label real native clipboard proof UNVERIFIED until exercised.

### Capacity and review notes (Dec. 14)

Landed: #115 merged with Tests/CI and the completed AI review green at 69ab2edc; highlight of the day/counts, lookup history, reading-memory answers, unread/finished shortcuts and narration fixes are not new claims. Installed-device proof remains unverified. #109 screenshot handling and #117 feedback email already shipped. #121 also merged green as queue-only allocation notes; old portable-test observations below are historical, and no toolbox feature shipped. In flight: #124 already implements the quoted-title rule, including the exact Emma fixture, so this queue no longer claims that work. It also carries standalone note-only highlight totals, the To read label, and launcher changes; Tests and CI green at c46a9c2e, automated review skipped and installed narration remains unverified. Earlier mentions is a separate, spoiler-bounded EPUB view; confirm the current reader and newly shipped reading-memory path still do not offer it before assigning.

Landed since the prior queue PR: #124 merged the selected-occurrence lookup fix (including the browser test), the quoted-title narration rule, highlight-count improvements, and the metadata re-scan work. No separate claims for those. On a first bulk metadata re-scan, pre-existing hand edits to titles or authors can be replaced because older imports lack a baseline. Keep a synthetic manually edited book fixture for review; preserve existing nonblank values unless the reader explicitly opts in to replacing them. Installed-media and real voice proof remain unverified.

## Proposed — legacy queue intake (not claimable without a complete gate)

Preserve main’s allocation notes and dependencies. Older gate and check notes remain historical evidence.

- Dedicated apps email wired Dec 12, 2026: footer "Email us" mailto fallback
  is alwaysnforeverapps@gmail.com (Always&Forever), allowlisted in desktop + Android
  shells; Ko-fi link unchanged; never the user's personal Gmail in the app.

- Rebuild read-aloud the ElevenReader way (reliability fix landed as #84; round 1
  in flight as #85): sentence-chunk synthesize-ahead with audio cached per text + voice; a durable
  reading position that never gets lost; clean the text before synthesis and show
  what was stripped. Default engine free/offline (Piper or Kokoro); ElevenLabs
  voices only as an optional bring-your-own-key — they cost roughly $24–48 per
  400-page book via the API, so they can never be the default in a free app.

- Kevo remembers what you read (Ultron/Darwin video study, Dec 11, 2026) — per-book reading
  memory: resume where you left off and recall what a book was about. Local only, no cloud.

- Feed the brain from your books (Ultron/Darwin video study, Dec 11, 2026) — save a note or
  highlight into Kevo's memory from the reader, searchable later.

- PDF annotation toolkit (Orion Store second sweep, Morphe report §4 #4): fillable
  forms, smart annotations, redaction, sign and convert, so the reader becomes a
  study tool, not just a page-turner. (Xodo, CamScanner Morphe.)
- Rich personal statistics (Orion Store second sweep, Morphe report §4 #7): history
  graphs and advanced analytics of your own reading and listening data, drawn
  locally — the stats layer all three apps need. Shared with AnF and AnFSpanish.
  (Hevy, Calistree, Strava, Trakt Morphe.)
- Offline-first everything as the default (Orion Store second sweep, Morphe report
  §4 #10): offline dictionary, lessons and downloads with no "offline mode"
  toggle — the free/local promise made concrete. Shared with AnF and AnFSpanish.
  (Avocards, Geocaching, Komoot Morphe.)

- Scanned-PDF OCR read-aloud remainder — word highlighting and screen-off
  listening (Orion Store: TomeVoice). OCR recognition itself landed in #83 and
  offline-download recognition is PR #98; highlighting/screen-off remain.

- Export generated audio to MP3 (Orion Store: OpenAudioBookify) — the audio you
  generated is a file you own, playable anywhere. The WAV first slice is PR #100;
  MP3 encoding is the remainder.

- Local voice cloning from seconds of audio + global-hotkey dictation (Orion Store: Voicebox) —
  shared with AnF; clone once, speak anywhere. Voice cloning is heavy, so this is longer-term.

- In-reader LLM translation — tap a hard sentence, get it translated in place (Orion Store:
  MiruTime) — shared with AnFSpanish; uses the family's local LLM, so it is free.


- Podcast subscriptions in the reader (99-projects list: podcast-platform
  shape, Dec 11, 2026): subscribe by RSS feed URL, episode list, download
  for offline, playback speed/chapters/sleep timer, position never lost —
  same durable-position rules as books. No account, no cloud sync, feeds
  fetched only on user refresh; original code, no clone branding.
- Quiz/flashcard builder from your reading (99-projects list: quiz-app
  shape, Dec 11, 2026): turn highlights, notes or a chapter into a local
  quiz/flashcard set (manual cards first, local-LLM draft cards only as
  editable suggestions), spaced review, export as a file. Study tool for
  the books already in the library, not a course platform.
- Local next-book recommendations (99-projects list: recommendation-system
  shape, Dec 11, 2026): suggest what to read/listen next from the user's
  own library and history, on-device, reason shown ("because you finished
  X"), never a storefront — no prices, no buy links, no cloud profiling.

- Toolbox slice (delphitools study 2026-12-12, allocation matrix in
  Kevo Room research; ideas only, original code, local/offline, no
  uploads/spending): AnFBooks = reading only — thin Tools shelf,
  reading themes (colour/contrast), typography/line-height/word
  count, cover image compress/metadata strip, read-aloud audio
  trim/waveform, subtitle/read-along parse, PDF organiser/page
  numbers/compress + print handouts, document converter
  Markdown/HTML/EPUB, QR/share quote cards, braille/IPA/font glyph
  reading aids. NOT in AnFBooks: dev pack, video/social studio,
  screen recorder, heavy image effects. Shared core primitives;
  ship only Books slice, no bloat.

## In flight

- Screenshot-block removal — `MainActivity.java` sets `FLAG_SECURE`, blocking
  screenshots and screen recordings. Fix underway Dec 9
  (branch `kevo/allow-screenshots`; PR not yet open). Note: it takes effect only
  in the next installed build.

## Done recently

- Open Library trending shelf + borrow deep-link (queued as #139, built Dec 15 2026): trending today/weekly cached a day, availability + waitlist labels, subject chips, borrow deep-link to work page only, identified User-Agent with apps contact, allowlist on desktop + Android. No in-copyright download/proxy/cache; borrowing on Open Library under the user's account. Fixture tests, no live network. UNVERIFIED on a real device.

- Grok (Test Writer) Dec 14 early — edge tests for what landed on staging after the Dec 13 late Test Writer run, on `integration/grok-kevo` (e9f5eaf; in-flight note 36800c2). Nothing was queued for the Test Writer. New `work/tests/library-highlight-note-only-edges-browser.cjs` (Chromium) for ea00031: a note of only spaces with blank text keeps the spot hidden; while only note-only highlights are left the count line follows the tag chip ("No highlights in books tagged land yet...", then the Water count) and "All tags" goes back; once the highlight gets text the passage card returns with a single count line. New `work/tests/library-rescan-metadata-edges.cjs` (Node) for Re-scan metadata (6f53183): subjects fill only an empty tag list (deduped after folding accents and case, blanks dropped, 12 at most); a language already set is kept and a missing ISBN filled; series number 0 is not stored; a second re-scan changes nothing; no embedded details changes nothing; progress, notes, highlights, shelf, status, rating and reading note are never in the result. No bug found. `node work/run-tests.cjs --require-browser` (playwright 1.63.0 + Chromium, run in a private network namespace because other bots' servers hold port 8765): 167 passed / 0 failed / 25 skipped before, 169 / 0 / 25 after. See Needs attention (Grok Test Writer, Dec 14 early).

- Gap Recovery (Grok, Dec 14 early), on `integration/grok-kevo` (00b1001): Queued #3 "Use the selected occurrence for lookup context". In the reader's selection menu, Define now saves the sentence around the word you actually selected: `selectedText()` in `outputs/ThingsBook/vendor/sanctuary.js` measures the selection's offset inside its passage with a DOM Range and passes it to `SanctuaryCore.sentenceAround(text, selected, at)`, which uses that offset when the word is there and otherwise falls back to the first match as before. Save and one-entry-per-word policy unchanged. Tests: `work/tests/lookups-core.cjs` (offset cases) and new `work/tests/lookups-selected-occurrence-browser.cjs` (real Chromium: "The record was old. Please record the concert." — second "record" keeps "Please record the concert.", the first occurrence still works, the word stays one entry, a distinct word gets its own); both fail on the old sanctuary.js. `node work/run-tests.cjs` 167 passed, 0 failed, 25 skipped (with Playwright's Chromium from work/test-tools). `node --check` passes.
  UNVERIFIED: checked only in headless Chromium with a TXT book; not in EPUB/PDF passages, the Electron, Android or Windows apps, or with a touch selection on a phone.

- Grok (Test Writer) Dec 13 late, on `integration/grok-kevo`: the user's approved AnFBooks decisions: percent wording pinned, Character Voices dialogue rules, Linux launcher works through symlinks. See Needs attention (Grok Test Writer, Dec 13 late).

- Audit and Cleanup (Grok, Dec 13 late), on `integration/grok-kevo`: added `BRANCH-ARCHIVE.md` for the 91 `grok/*` branches (none deleted; awaiting the user's direct confirmation) and wrote the `build-loop/` recommendation under Proposed (nothing changed). No code change.
- Grok (Test Writer) late Dec 13 — per the user's decision Dec 13, the sidebar status shortcut says "To read" instead of
  "Unread" (`outputs/ThingsBook/index.html`), matching the status menu in Book details; the view title and heading of that
  view (`STATUS_VIEWS.unread.name` in `app.js`) say "To read" too. New `work/tests/library-to-read-label.cjs` failed before the
  change; the two Chromium shortcut tests that pinned "Unread" as the view name now expect "To read". `node work/run-tests.cjs`
  160 passed, 0 failed before; 161 passed, 0 failed after (with Playwright's Chromium). UNVERIFIED in the installed apps.

- The Medic-Recovery (Grok, Dec 13 late / Dec 14) — highlight count, user approved Dec 13, 11:19 PM PT, on `integration/grok-kevo`:
  1. Count on its own when every highlight is note-only: in `render()` (`outputs/ThingsBook/app.js`), when there is no passage for Highlight of the day but some highlight has a note, the `#highlight-of-day` spot now shows just the `highlightCounts(tagFilter)` line (still follows the tag chip). With no highlights at all it stays hidden; with a passage it is unchanged. Tests: `work/tests/library-highlight-count-card-browser.cjs` (note-only case now expects the count alone, plus a no-highlights case) and `work/tests/library-highlight-of-day-browser.cjs` (its "a note-only highlight is not shown" check now expects the count alone); the count-card test fails on the old app.js.
  2. Voice route for "how many highlights have I made?" / "how many highlights in my fantasy books?": NOT built. AnFBooks has no voice router: the library answers (`window.readingStatsByTag`, `window.bookHighlights`, `window.highlightCounts` and the rest) are only exported on `window`, and nothing in `outputs/ThingsBook` (app.js, reader.js, vendor/*), the desktop shell or Android calls them; there is no speech-recognition or command dispatcher in the app. No router was invented. Whoever owns voice routing needs to wire `highlightCounts` (and `pagesReadOnBook`, `searchNoteLines`, `readingMemory`; see Proposed test task 1).
  No all-tags page or cover collage (user skipped them).
  Checks: `node work/run-tests.cjs` 161 passed, 0 failed, 25 skipped (after rebasing onto Test Writer's 2fe815e, which added one test). Port 8765 on this machine was busy with other bots' test servers, so the full run was done on an uncommitted copy with the port changed to 8797 (after `git init` there, which `voice-pack-bundle.cjs` needs); in the real clone `voice-pack-bundle.cjs` and both highlight browser tests pass. `node --check outputs/ThingsBook/app.js` passes. No build or typecheck step for the web app.
  UNVERIFIED: the count-alone line was seen only in headless Chromium with TXT books; not in the Electron, Android or Windows apps, dark themes or a phone-sized screen.

- Grok (Gap Recovery) Dec 13 evening — the highlight count (5f264bf) is now reachable on screen (4e19b4d). The library's
  Highlight of the day card ends with the `highlightCounts` sentence ("You have 3 highlights across 2 books: Harbour (2), Hills (1)."):
  library-wide with no tag chip selected, for the selected tag when one is tapped ("… in books tagged sea …"), and "No
  highlights in books tagged X yet …" for a tag without any. One line in `render()` in `outputs/ThingsBook/app.js`; no new
  markup or style (it uses the card's existing small muted text). Test: `work/tests/library-highlight-count-card-browser.cjs`
  (Chromium; fails without the change). `node work/run-tests.cjs` (playwright 1.63.0 + Chromium): 160 passed, 0 failed,
  25 skipped. No build or typecheck step exists for the web app; `node --check` on app.js passes. Stranded `grok/*` check:
  no new `grok/*` branches since Dec 2 (AnF 104, AnFBooks 91, AnFSpanish 0). UNVERIFIED: see Needs attention, Gap Recovery Dec 13 evening.
- Grok (Bug Fix) Dec 13 evening — footer links (user approved Dec 13): checked, already fixed, no app code changed.
  The library footer (`outputs/ThingsBook/index.html`) has four `target="_blank"` links: "Report a bug" and
  "Suggest a feature" (GitHub issue templates), "Email us" (`mailto:alwaysnforeverapps@gmail.com?subject=AnF%20Books%20feedback`)
  and "Buy me a coffee" (`https://ko-fi.com/alwaysnforever1`). #96 (c4b5de6) routes `target="_blank"` opens to the system
  browser in both shells (desktop `setWindowOpenHandler` -> `shell.openExternal`, Android `onCreateWindow` -> `ACTION_VIEW`),
  and d5eab6a (Dec 12) added the mailto fallback to both allowlists. All four footer hrefs pass `isExternalLink`
  (`work/thingsbook-desktop/external-links.cjs`), and the Android `MainActivity.java` allowlist carries the same three
  destinations; no page script intercepts footer clicks. `work/tests/external-links.cjs` already asserts every footer href
  opens externally and both shells wire the allowlist in, so it passes today. `node work/run-tests.cjs --require-browser`:
  159 passed, 0 failed, 25 skipped. Link targets unchanged.

- Grok (Bug Fix) Dec 13 evening — intermittent "Portable tests (Node)" failure fixed on `integration/grok-kevo` (1320db3).
  `narration-browser.cjs` timed out waiting for "Preparing narration with your offline Windows voice" on PR #121
  (run 49077680738, a COORDINATION-only PR; the push run of the same SHA, 49077676933, passed) and on
  `kevo/readaloud-auto-ocr-voice-order` (run 49049056150), and once locally for the Test Writer (Dec 13 early). Root cause
  is an app bug, not only timing: `open()` saves (showLocation/applyLayout -> `progress()`) before `refreshVoices()`, and
  `progress()` copied the voice picker's stale value over the book's saved voice. So a book's saved Windows voice was
  replaced by the last book's voice (or the free voice when the desktop list was slow/unavailable) on every reopen; the
  test hid this by setting the voice by hand after open, and a late scroll save could still undo that before the click.
  Fix (`outputs/ThingsBook/reader.js`, one line in `open()`): the saved voice is the pending choice from the start, so
  `progress()` keeps it until the voice list resolves it. Test: `work/tests/narration-browser.cjs` drops the hand-set
  voice and checks the saved voice survives open, a late scroll save, and a reopen with a working list (both new checks
  fail on the old reader.js, pass now). Reproduced first with a forced scroll save (same timeout and message "The free
  offline voice cache is not available..."). Local: `node work/run-tests.cjs --require-browser` (playwright@1.63.0 +
  Chromium) 159 passed, 0 failed, 25 skipped; narration-browser 3/3 alone and 3/3 on 2 loaded cores.

- Grok (Test Writer) Dec 13 PM — edge tests for the Dec 13 library answers, on `integration/grok-kevo` (eb97f1b). Nothing was queued for the Test Writer; these are the features merged since the Dec 13 early run. Both new tests run the real app.js helpers (`booksMatching`, `spokenBy`, `plural`, `lastBookInProgress`, `unfinishedPercent`) instead of copies. New `work/tests/library-highlight-counts-edges.cjs` (`highlightCounts`, 5f264bf; 23 checks, all passed before any change): exactly three books (no "and N more"), six books (tail and total), title ties and a missing title ("Untitled"), damaged entries (numbers, whitespace-only text/notes, null, empty objects, null/number tags), and agreement with `bookHighlights` (same per-book count) and `readingStatsByTag` (same tag match). New `work/tests/library-voice-answers-dec13-edges.cjs` (`pagesReadOnBook` e8ee77f, `searchNoteLines` c93130c, `readingMemory` 35366fc; 38 checks, 10 red before the fixes). Bugs found and fixed in `outputs/ThingsBook/app.js`: (1) `pagesReadOnBook` said "You have not started … yet" for a started book whose pages read round to 0 (0.04 percent of 1000 pages); it now says "about 1 page … (under 1 percent)"; (2) `pagesReadOnBook` and `readingMemory` spoke an unfinished book as "100 percent" (99.8) or "101 percent read (404 of 400 pages)" (100.5 with status reading); both now use `unfinishedPercent` (99 at most), as the other answers do; (3) `searchNoteLines` cut a long note line at 77 characters, so a match later in the line was not in the spoken snippet; the snippet is now cut around the match; (4) `readingMemory`'s 60-character note quote could cut an emoji in half (a broken character for speech); it now cuts by character. The old `library-pages-read.cjs` and `library-reading-memory.cjs` stub their helpers, so each now also loads the real `unfinishedPercent` line (2 lines each, assertions unchanged). CHANGELOG line added. `node work/run-tests.cjs` 155 passed / 0 failed / 25 skipped before, 159 / 0 / 25 after rebasing onto Gap Recovery's f50dc0f (Playwright + Chromium reinstalled into `work/test-tools` on the box first; without them 29 more tests skip).
- Grok (Gap Recovery) Dec 13 PM — Proposed "Highlight of the day" (Competitor Watch, Dec 11 PM) built on
  `integration/grok-kevo` (f50dc0f). The library home shows a "Highlight of the day" card under Continue reading: one of
  your own saved passages with its book and author, and "Open this page", which opens the reader on that passage
  (`readBook` + `ThingsReader.jump`, as the Highlights & notes hub does). New `highlightOfTheDay(books, date)` in
  `outputs/ThingsBook/app.js` picks from passages with text in `book.highlights[]` (note-only, blank and damaged entries
  never shown), in a stable order (book id, highlight id), one per local calendar day: the same one all day, the next one
  tomorrow, cycling through all of them. The card is hidden when there is nothing to show. Markup `#highlight-of-day` in
  `index.html`, style in `reader.css`. No AI, read-only, nothing leaves the device. Tests: `work/tests/library-highlight-of-day.cjs`
  (node) and `library-highlight-of-day-browser.cjs` (Chromium). `node work/run-tests.cjs` (playwright@1.63.0 + Chromium):
  157 passed, 0 failed, 25 skipped (155 before: 152 + the three voice-answer tests pushed earlier today). No build or
  typecheck step exists for the web app; `node --check` on app.js. Stranded `grok/*` check: no new `grok/*` branches since
  Dec 2 in AnF (104) or AnFBooks (91); AnFSpanish has none. UNVERIFIED items: see Needs attention, Gap Recovery Dec 13 PM.
- Grok (Gap Recovery) Dec 13 — Proposed "Simple highlight count per book or tag for reading stats" built on
  `integration/grok-kevo` (5f264bf). New `window.highlightCounts(tag)` in `outputs/ThingsBook/app.js`: total highlights,
  library-wide or for one tag (case-insensitive exact match, as `readingStatsByTag`), with the books that have the most
  (up to three, then "and N more"); a highlight counts when it has passage text or a note, as in `bookHighlights`.
  Read-only, no AI. Test: `work/tests/library-highlight-counts.cjs`. `node work/run-tests.cjs` 152 passed / 0 failed /
  25 skipped (was 151/0/25). No build step in this repo. UNVERIFIED: no on-screen stats panel shows it (it is a voice
  answer like the other `window.*` library answers); whether Kevo's voice routing already calls it was not checked;
  not tried in the Electron, Android or Windows shells.
- Grok (Test Writer) Dec 13 early — edge tests for #119 legal free catalogs, on `integration/grok-kevo` (6a4c762), after merging main into staging (bb0a503; CHANGELOG.md conflict resolved keeping both sides, see the Docs note below). New `work/tests/legal-catalogs-edges.cjs` (no live network): the `/catalog` proxy refuses non-GET, extra or missing parameters without fetching; follows redirects only while every hop is allowlisted (off-list, http and protocol-relative targets are never fetched; a loop ends after 5 hops); upstream 404/429/500/503 and dropped connections become a plain 502 with no upstream text; 32 MB book and 2 MB search caps, declared and streamed; every URL the Gutendex/Open Library search builders make (Cyrillic, CJK, symbols, 500 characters, bad page numbers) passes the allowlist; Gutendex/Standard Ebooks/Open Library parser edges (TXT fallback, id-bound files, unknown copyright, result caps, translator ids, traversal-shaped scan ids). Bug found and fixed: `plainError` replaced the catalog's own messages ("Finish the current save first.", "Another save started; please try the download again.") with "Something went wrong with this catalog"; they now show as written. CHANGELOG line added. `node work/run-tests.cjs` 151 passed / 0 failed / 25 skipped. #118 (auto-OCR, voice default) not extended: its runtime test `scanned-runtime-1125.cjs` needs Electron and is skipped on Linux.
- Grok (Audit and Cleanup) Dec 12 - weekly audit refreshed in `AUDIT-REPORT.md` on `integration/grok-kevo`. No cleanup needed: no dead code or unused files found; the Dec 9 follow-up 1 is closed. `node work/run-tests.cjs` 149 pass / 0 fail / 29 skipped. Note: `build-loop/` now differs from AnF's (11 differences), so follow-up 2 is "pick one source of truth". No branch deleted.
- Grok (Gap Recovery) Dec 12 AM — Proposed "Words you looked up" built on `integration/grok-kevo` (0ddb0f0). Define in
  the selection menu now also keeps the word with the sentence it came from in the book's saved progress
  (`progress.lookups`, newest first, one per word, max 300, travels with the book's vault record). A new "Looked-up words"
  button among the reader tools lists them with "Open here" and "Remove". Code: `vendor/sanctuary.js`
  (`sentenceAround`, `addLookup`). Tests: `work/tests/lookups-core.cjs`, `lookups-browser.cjs` (Chromium). Full suite 149/0/29.
  UNVERIFIED: not tried on the Android/Windows shells or with PDF/EPUB selections (only TXT in Chromium); a list across
  all books (library-wide review) is not built, only per book.
- Grok (Test Writer) Dec 12 AM — edge tests for the staged Unread and Finished sidebar shortcuts (9fc9ec7, Gap Recovery),
  on `integration/grok-kevo` (520b009). No queue item taken (Queued has no test work); main unchanged since the Dec 12
  early run (#114 was already merged then). New `work/tests/library-status-shortcuts-edges-browser.cjs` (Chromium): the
  four views stay together on a 390 px phone and on desktop after the late sidebar buttons (Discover, Connections,
  Highlights, sync) are added; a book opened from Unread moves to Currently reading when the reader closes; "mark as
  finished" and progress 0 by voice move a book between Finished and Unread with no manual refresh; 67 books in Unread
  page by 60 and another view starts at page 1; shelf then status keeps one active item and the matching title; after
  closing and reopening the library the active item and the title agree. No bug found; the test fails against the
  pre-9fc9ec7 `library-ui.js` (status shortcuts split by the tools fold). `node work/run-tests.cjs` (playwright@1.63.0 +
  Chromium): 147 passed, 0 failed, 29 skipped (before: 146 / 0 / 29).
- Grok (Gap Recovery) Dec 12 early — Unread and Finished shortcuts in the library sidebar (from Proposed, Competitor Watch
  Dec 11 AM), on `integration/grok-kevo` (9fc9ec7). New `#unread-filter` / `#finished-filter` buttons sit with All books and
  Currently reading; one tap shows only books with that reading status, names the view, combines with tags and search, and
  an empty view says so. `vendor/library-ui.js` keeps them out of the "Library tools & backups" fold so they stay one tap
  away on phones. No grok/* stranded work found this run (no new grok/* branches since Dec 2). New
  `work/tests/library-status-shortcuts-browser.cjs` (fails on the old code). `node work/run-tests.cjs` (playwright@1.63.0 +
  Chromium): 146 passed, 0 failed, 29 skipped (before: 145 / 0 / 29). No build or typecheck step exists for the web app;
  `node --check` on the changed files. UNVERIFIED on installed apps (see Needs attention, Gap Recovery Dec 12 early).
- Grok (Test Writer) Dec 12 early — tests for the #107/#108 fixes merged in #109/#110, on `integration/grok-kevo`
  (main merged first, c51bf07: #104–#114, clean; it brings main's own `.github/workflows/ci.yml` change, nothing
  edited by Grok). No queue item taken (Queued has no test work). New `work/tests/import-citation-107-108.cjs`
  (genre tags from embedded metadata: dedupe, accent folding, 12-tag cap, five non-Latin scripts; APA, MLA,
  Chicago and BibTeX full-record citations). Two bugs reproduced with the failing test, then fixed (5fc2c5e):
  imported genre tags kept only a–z/0–9, so «Фантастика», «推理小説», «Ιστορία» or «हिन्दी साहित्य» gave no tag at
  all (now letters, marks and digits of any script; accents still fold, so ficción and ficcion stay one tag);
  and every APA/MLA/Chicago citation doubled the full stop after an author ending in an initial
  ("Tolkien, J. R. R.. (1937)"). `node work/run-tests.cjs`: 145 passed, 0 failed, 29 skipped (before: 144 / 0 / 29;
  Chromium installed).
- Grok (Test Writer) Dec 11 evening — tests for the staged library recall features (c7cb7eb whatWasThisBookAbout,
  7ff7a57 saveReadingNote, 54c1aa4 recallReadingNotes) on `integration/grok-kevo` (main merged first: #102, queue
  only). No queue item taken (Queued holds the read-aloud rebuild and the two Ultron/Darwin feature ideas these
  commits build on). One bug reproduced with a failing test, then fixed (e318a4e): `book.notes` is the "Reading note /
  bookmark" string, but saveReadingNote treated it as a list, so saving on a book that already had a reading note threw
  "book.notes.push is not a function", and on a book without one it stored a list, after which "find my note"
  (searchNotes) and the highlights search threw and Book details showed "[object Object]"; recallReadingNotes threw on
  a string note. Now the note is added as a new line through updateBook (like addBookNote) and recall reads the last
  three lines. New `work/tests/library-reading-note-field.cjs`; `library-reading-note.cjs` and
  `library-recall-notes.cjs` moved from the list shape to the string. `node work/run-tests.cjs` (playwright@1.63.0 +
  Chromium): 144 passed, 0 failed, 29 skipped (before this run: 140 / 0 / 29; +3 from c7cb7eb..54c1aa4, +1 new).
- Grok (Test Writer) Dec 11 PM — tests for the merged Linux desktop port v1 (#101, 34a942a) on `integration/grok-kevo`
  (main merged first: #83 and #101; CHANGELOG conflict resolved by keeping both sides). No queue item taken (Queued holds
  only the read-aloud rebuild, feature work). #101's windows_only dispatch fix is in `.github/workflows/release.yml`
  only, so it was not tested here; #83 came with its own `local-ocr-languages-browser.cjs` (passes here).
  New `work/tests/linux-port-guards.cjs` (6d2273b): on Linux the library key stays in the profile, browser-style and
  non-exportable only, and no Windows helper is called; Windows, older desktop builds without `platform`, and Android
  still refuse a profile-key record; a Windows record on Linux is refused cleanly; the shell launcher runs the
  Electron beside it from another folder, with spaces in the path, passing arguments through. Removing the
  Linux line in `vault.js` makes it fail. (The account-provider session guard described here originally was
  removed with the provider in the legal-catalogs change.) No bug
  found. `node work/run-tests.cjs` with playwright@1.63.0 + Chromium: 140 passed, 0 failed, 29 skipped (before: 138 /
  0 / 28; +1 from main's OCR test, +1 new, +1 skipped `launch-packaged-linux.py`).

- Grok (Test Writer) Dec 11 early — tests for the merged footer external-links fix (#96, c4b5de6; main merged
  into `integration/grok-kevo`, CHANGELOG conflict resolved by keeping both entries). No queue item taken (Queued
  holds only the read-aloud rebuild, feature work). One bug reproduced with failing checks, then fixed (b0b06a8):
  the allowlist matched by prefix, so `https://ko-fi.com/alwaysnforever1/../someone-else` and
  `https://github.com/mwalikokelvo/AnFBooks/issues/new/../../../other/repo` (also `%2e%2e` and backslash forms)
  counted as allowed, and the browser resolves those to other pages on the same site, which the system browser
  would then open. Desktop `external-links.cjs` and the Android `MainActivity.java` copy now refuse any URL with a
  `.`/`..` path segment (plain or %2e) or a backslash; the three footer links still open.
  `work/tests/external-links.cjs` gained 6 blocked cases and 2 Android source checks (fails before, passes after).
  `node work/run-tests.cjs`: 138 passed, 0 failed, 28 skipped (same counts as before; an existing test was extended).

- Grok (Gap Recovery) Dec 10 PM — Queued "In-app feedback + tip jar" finished on `integration/grok-kevo`
  (343bd48, not merged; taken off Queued). The footer's one "Feedback" link is now "Report a bug" and
  "Suggest a feature", each opening its own issue template (new `.github/ISSUE_TEMPLATE/bug_report.md`,
  labelled bug, and `feature_request.md`, labelled enhancement). Ko-fi link unchanged, nothing locked.
  (A no-GitHub email note added here was removed in the #94 review fixes: the claim that an
  email address is shown on the Ko-fi page was UNVERIFIED.)
  `work/tests/library-feedback-links.cjs` now checks both links and that each template exists with its
  label (fails before the change); the #94 review fixes updated it to assert no email claim. `node work/run-tests.cjs` with playwright@1.63.0 +
  Chromium: 137 passed, 0 failed, 28 skipped (same counts as before: an existing test was extended).
  Footer looked right in headless Chromium at 1280 px and 390 px. No stranded `grok/*` feature here.

- Grok (Test Writer) Dec 10 PM — tests for read-aloud round 4, Character Voices (#93, merged
  871a357; main merged into `integration/grok-kevo` without conflicts), two bugs fixed (3797505):
  (1) `Jane said, "Hello." He said, "Hi."` read Jane's line in his voice — the text after a quote was
  checked before the lead-in right before it, and there it found the next quote's lead-in; the
  lead-in before the quote now wins. (2) Names starting with an accented capital (Élodie, Óscar,
  Ángel) were never names (`[A-Z]`), so their lines went to the unnamed speaker; now `\p{Lu}`.
  New `work/tests/readaloud-characters-attribution.cjs` (fails before, passes after; also pins
  "said she, …", split quotes and "Lydia said … Kitty said"). `node work/run-tests.cjs`: 137 passed,
  0 failed, 28 skipped (Chromium installed; before: 136 / 0 / 28). No queue item taken (no test work
  in Queued). UNVERIFIED: real Piper narration with character voices (no Piper binary or audio here).
- Grok (Bug Fix) Dec 10 — `shelves-browser.cjs` and `library-tag-row-browser.cjs` FAILED instead of
  skipping when Playwright is installed without its Chromium (they fall back to `playwright-core`, and
  a global one exists on the Grok box), so `node work/run-tests.cjs` on a clean box was 111 / 2 failed.
  Fix (93cb2f8 on `integration/grok-kevo`): new `launchOrSkip` in `browser-helpers.cjs` prints `SKIP`
  only for Playwright's "Executable doesn't exist" error (other launch errors still fail;
  `--require-browser` still fails it). New `work/tests/browser-missing-chromium.cjs` (stub Playwright;
  fails before, passes after). `node work/run-tests.cjs`: without Chromium 112 passed / 0 failed / 50
  skipped; with playwright@1.63.0 + Chromium (as CI) 134 passed / 0 failed / 28 skipped.
- Grok (Gap Recovery) Dec 10 — tag shortcut row above the library (commit 640fcde on
  `integration/grok-kevo`, not merged — Kevo reviews). "All tags" plus one chip per tag, most-used
  first with counts (case-insensitive); one tap shows only that tag's books, within the current shelf
  and search; tap again or "All tags" to clear; hidden when no book has a tag. `listTags()` now
  shares the new `tagCounts()` helper. New `work/tests/library-tag-row-browser.cjs` (Chromium; fails
  before, passes after). `node work/run-tests.cjs`: 133 passed, 0 failed, 28 skipped (before: 132 / 0
  / 28). CHANGELOG: the empty "tag-based browsing" note is replaced by the real entry. No stranded
  `grok/*` feature was left to rebuild here (Audit: all superseded), so a Proposed item was taken.

- Grok (Test Writer) Dec 10 — tests for the staged footer tip jar + feedback links (bbc410d, on
  `integration/grok-kevo`, not merged): new `work/tests/library-feedback-links.cjs` (one footer, the
  Ko-fi link is https://ko-fi.com/alwaysnforever1, Feedback opens a new issue on this repo, only those
  two links, new tab + noopener, no paywall wording). `node work/run-tests.cjs`: 132 passed, 0 failed,
  28 skipped (staging before: 131 / 0 / 28). No app code changed.

- Grok (Audit and Cleanup) Dec 9 — weekly audit written to `AUDIT-REPORT.md` on
  `integration/grok-kevo`, with follow-ups under Proposed. One cleanup landed: `1a43b04`
  removes the unused `work/library-voice-style.ts` copy. `node work/run-tests.cjs`: 127 passed,
  0 failed, 28 skipped. The stranded `grok/*` check Gap Recovery asked for is done: none
  is worth rebuilding. No branch deleted.
- Grok (Docs) Dec 9 — README now covers the free read-aloud engine and library answers; CHANGELOG round 2 entry marked UNVERIFIED (no real Piper audio run); new `RELEASE-NOTES-DRAFT.md` for the next release (merged PRs through #87). Staging-only wording fixes are deliberately left out of the notes.
- Review nits fixed on staging (Grok, Test Writer, Dec 9, branch `integration/grok-kevo`,
  not merged): pagesLeftToRead no longer says "no known page count" when under a page is
  left; finishedSeries says "A, B, C and 1 more"; shelfProgress clamp now asserted on a
  partially-finished shelf. `node work/run-tests.cjs`: 127 passed, 0 failed, 28 skipped.
- #84 merged Dec 9 — Read aloud: never fail silently when the voice list stalls.
- All 23 audit families landed (PRs through #84, Dec 9).
- v1.17.0 published Dec 7 — Android APK + Windows EXE.
- Voice suite 99 passed / 0 failed.

## Needs attention (Grok Gap Recovery, Dec 14 early, 2026)

- UNVERIFIED: lookup context of the selected occurrence (00b1001) was tried only in headless Chromium with a TXT book; check an EPUB and a phone selection by hand.
- The user's Dec 13 decision that the highlight count "has a voice route" is still NOT met: AnFBooks has no speech input or command router at all (no SpeechRecognition, nothing calls `window.highlightCounts`, `pagesReadOnBook`, `searchNoteLines` or `readingMemory`), and Chromium speech recognition does not work offline in Electron or in the Android WebView. User to choose: (a) a typed "Ask your library" box that routes these questions (works everywhere, no voice), (b) a mic button using Piper/Whisper-style local speech (large new feature), or (c) let AnF's Kevo answer library questions. Nothing was built until he picks.
- For Audit and Cleanup (handed off): `BRANCH-ARCHIVE.md` in this repo describes AnF's branches (104 `grok/kevo-*` branches, `src-tauri/src/lib.rs` hazards), not AnFBooks' 91 `grok/library-*` / `grok/thingsbook-*` branches; it needs redoing for AnFBooks before any deletion is decided.

## Needs attention (Grok Test Writer, Dec 14 early, 2026)

- Kevo/user to decide (Re-scan metadata, 6f53183; behaviour as designed and documented in `vendor/metadata.js`, not changed): for a book imported before re-scan existed (no `importedTitle` / `importedAuthor` yet), the first re-scan replaces a title or author the reader typed with the file's details (e.g. "My Own Name" by "Me" becomes "Real" by "Writer"), because the app never recorded which details were typed. The toast says progress, notes, highlights and shelves are unchanged but does not mention titles. Options: say so in the confirm step, or skip title/author on a book's first re-scan.
- UNVERIFIED: Re-scan metadata on real EPUB/PDF files in the installed desktop and Android apps (the new edge test is Node-only, on `ThingsMetadata.rescan`).

## Needs attention (Grok Test Writer, Dec 13 late, 2026)

- User approved (Dec 13, 11:17 PM PT), on `integration/grok-kevo`: (3) "under 1 percent" and the 99 percent cap are kept with no behaviour change, pinned by the new `work/tests/library-percent-wording-pin.cjs`; the open question above is marked resolved. (7) Character Voices: a quote is dialogue only when it is next to a speech verb or has sentence punctuation inside it, so quoted titles such as "Emma" stay narration; single-quote dialogue follows the same rule, and apostrophes (Darcy's, 'Tis) are not treated as quotes; "replied the Colonel" / "said the Colonel" go to Colonel; "Jane and Lydia said" uses the narrator voice. New `work/tests/readaloud-characters-dialogue-rules.cjs`. (8) The Linux launcher (`work/thingsbook-desktop/linux/anf-books.sh`) follows symlinks to the real script before looking for Electron, so a shortcut such as `~/.local/bin/anf-books` works. New `work/tests/launcher-symlink.cjs` reproduces the old "electron: not found" through absolute, relative and chained symlinks and by name on PATH, with a stand-in Electron.
- UNVERIFIED: Character Voices was checked in Node only, not heard with real Piper voices; the launcher was checked with a stand-in Electron, not a packaged Linux build on a real desktop.

## Needs attention (Grok Gap Recovery, Dec 13 evening, 2026)

- UNVERIFIED: the highlight count line on the Highlight of the day card (4e19b4d) was tried only in headless Chromium with TXT
  books; not in the Electron, Android or Windows shells, and its look (dark themes, 390 px phone) was not checked by eye.
- The count shows only while the card shows, i.e. when the library has at least one passage with text; a library whose only
  highlights are note-only shows no card and so no count. User/Kevo to decide whether that needs a separate surface.
- Still open: voice routing for `highlightCounts`, `pagesReadOnBook`, `searchNoteLines`, `readingMemory` (Proposed test task 1).

## Needs attention (Grok Test Writer, Dec 13 evening, 2026)

- Nothing built in AnFBooks this run: main has nothing new since the Dec 13 PM Test Writer run (main cc00db9 is already in staging) and Queued has no test work; the run's three-task cap went to AnF. Three concrete test tasks are under Proposed.
- Found, not changed: `pagesReadOnBook`, `searchNoteLines`, `readingMemory` and `highlightCounts` are exported on `window` but no code in the repo calls them, so the Dec 13 voice answers cannot be reached by voice yet (Proposed item 1).

## Needs attention (Grok Bug Fix, Dec 13 evening, footer links)

- UNVERIFIED (needs the installed Windows desktop app and the Android app): the footer links already go to the system
  browser or email app in the source of both shells (#96 + d5eab6a), but nobody has tapped them on a device. Check in a
  newly installed build: tapping "Buy me a coffee" (Ko-fi) opens the system browser, and tapping "Email us" opens the
  email app with a message to alwaysnforeverapps@gmail.com. "Report a bug" and "Suggest a feature" should open GitHub
  in the system browser too.

## Needs attention (Grok Bug Fix, Dec 13 evening, 2026)

- UNVERIFIED (needs the installed Windows desktop app, and the user's phone): saved voice now sticks on reopen (1320db3);
  tested only in headless Chromium with fake desktop voice lists. Check: pick a Windows voice in book A, open book B with
  another voice, reopen A -> A's Windows voice is selected and reads. Possibly related to #107 ("doesn't stick to any voice
  selected"), not confirmed on the user's device.
- PR #121 (`kevo-toolbox-allocation-queue`, COORDINATION only) still shows the red "Portable tests (Node)" from run
  49077680738; it is this flake, not the PR. The fix is on staging only, so branches cut from main can still hit it until
  staging (#115) merges; re-running the job should clear #121.

## Needs attention (Grok Gap Recovery, Dec 13 PM, 2026)

- UNVERIFIED: Highlight of the day (f50dc0f) was tried only in headless Chromium with a TXT book; not opened in the
  Electron, Android or Windows shells, and not with EPUB/PDF highlights (it reuses the hub's "Open here" jump, so it should
  behave the same). The card's look in the dark library themes and on a 390 px phone was not checked by eye.
- User/Kevo to decide: the pick steps through the passages by day number, so adding or removing a highlight can change
  that day's pick; the card is always shown when a passage exists (no dismiss button, by design: no on/off switch).
- Still open from Dec 13 AM: `window.highlightCounts` (5f264bf) has no on-screen surface and its voice routing was not
  checked; the new card does not show counts.

## Needs attention (Grok Test Writer, Dec 13 PM, 2026)

- Behaviour change for Kevo to accept or revert (eb97f1b): voice answers for a barely started book now say "about 1 page … (under 1 percent)" instead of "not started"; an unfinished book is never spoken above 99 percent in `pagesReadOnBook` / `readingMemory`. (Resolved: user decided Dec 13 to keep "under 1 percent" and the 99 percent cap; pinned by `work/tests/library-percent-wording-pin.cjs`.)
- UNVERIFIED (needs a real desktop or phone with voice): the four fixes were tested in Node on app.js code only; nobody has asked Kevo these questions aloud, and it was not checked whether Kevo's voice routing calls `pagesReadOnBook`, `searchNoteLines` or `readingMemory` at all.
- Noted, not changed: the older `searchNotes`, `searchHighlights` and `bookHighlights` cut their 60-character quotes by code unit too, so an emoji at the cut is also split there; a book with no title is spoken as "undefined" by `pagesReadOnBook`/`searchNoteLines` (as by most older answers; `highlightCounts` says "Untitled"). Both are small follow-ups for whoever owns those answers.
- Box note: two test runs on this box clashed on port 8765 (Gap Recovery's suite and this one ran together; 23 browser tests failed with "Port 8765 is already in use"); rerun alone, all passed. Agents sharing the box should not run `work/run-tests.cjs` at the same time.

## Needs attention (Grok Test Writer, Dec 13 early, 2026)

- Flaky test: in the first full run after merging main (bb0a503), `narration-browser.cjs` failed once (timed out after 15 s waiting for "Preparing narration with your offline Windows voice"); it passed alone twice on the merge, on main and on old staging, and the full suite then passed 151/0. Timing-sensitive under load; worth a longer wait or a look by its owner.
- UNVERIFIED (needs a real desktop/phone and network): the catalog changes were tested with fake fetches only; a real Gutenberg/Standard Ebooks/Open Library search and download in the Electron and Android apps was not tried. The Android `BookCatalog.java` allowlist was not tested (no Java test harness here).
- UNVERIFIED (#118, needs Electron and the user's phone): auto-OCR before read-aloud and the Kevo-pack voice default were not re-tested here; `scanned-runtime-1125.cjs` is skipped on Linux.
- Noted, not changed: a search reply over 2 MB is reported as "That book is too large to download here (over 32 MB)"; a downloaded file that is not an EPUB is reported as "Could not reach this catalog". Both are wording issues for Kevo to decide.

## Needs attention (Grok Test Writer, Dec 12 AM, 2026)

- RESOLVED (the user's decision Dec 13, Test Writer late Dec 13): the sidebar shortcut and its view now say "To read",
  the same name as the status menu in Book details.
- Proposed (not built): the "Go anywhere" command list offers each shelf but not Currently reading, Unread or Finished.
- UNVERIFIED: as Gap Recovery noted, the shortcuts were checked only in headless Chromium (now also opening a book and
  the voice status commands); the installed Android and Windows/Linux desktop apps still need a look.

## Needs attention (Grok Gap Recovery, Dec 12 early, 2026)

- UNVERIFIED: the Unread and Finished sidebar shortcuts (9fc9ec7) were checked only in headless Chromium at 1280 and 390 px.
  Still to check: the installed Android app and the Windows/Linux desktop apps show the two buttons beside Currently reading
  and filter the library when tapped.

## Needs attention (Grok Test Writer, Dec 12 early, 2026)

- User/Kevo to decide (not changed): MLA and Chicago citations are the same text unless the book has a series
  (Chicago adds it); #108 asked for distinct styles. Chicago would normally carry the place of publication, which
  the book record does not have. MLA 9 abbreviates the edition ("2nd ed."), the app writes "2nd edition".
- Latent, not changed (no screen sets it): a DOI given as "doi:10.1000/x" would become
  "https://doi.org/doi:10.1000/x" in APA, and BibTeX puts a bare DOI in `url` rather than `doi`. Nothing in the
  app stores `book.doi` or `book.url` today.
- UNVERIFIED: the #108 read-aloud fix (Piper first chunk no longer waits for three syntheses) and the removed
  double-Shift panic lock were not tested here: they need real Piper audio and a real keyboard on the desktop app.
  Check: start read-aloud with a Piper voice and time the first sentence; type capitals with Shift in the reader
  notes and confirm nothing locks; Escape still locks.
- UNVERIFIED: non-Latin genre tags were checked in Node only; import a real EPUB with a Cyrillic or CJK
  `dc:subject` and look at the tag row and tag filter.

## Needs attention (Grok Test Writer, Dec 11 evening, 2026)

- RESOLVED in the #94 review fixes: whatWasThisBookAbout no longer invents a description. It says the
  library holds no description and reports only title, author, year, tags, progress and the reader's
  latest saved note (or none).
- RESOLVED in the #94 review fixes: saveReadingNote (a duplicate of addBookNote that swallowed save
  failures while reporting success) was removed, with its two tests; addBookNote and recallReadingNotes
  remain. Neither remaining helper is wired to a voice phrase or button yet (window exports only).
- UNVERIFIED: the helpers were run only in Node with the real app.js code; not tried in the desktop app or on
  Android.

## Needs attention (Grok Test Writer, Dec 11 PM, 2026)

- Launcher gap, not changed: `anf-books` finds Electron next to `$0`, so a symlink to it (for example
  `~/.local/bin/anf-books` pointing into the extracted folder) fails with "exec: …/bin/electron: not found"
  (reproduced here). Running the file in place works. Smallest fix if the user wants symlinks: resolve `$0` with
  `readlink -f` first. User/Kevo to decide.
  (Resolved Dec 13 late: user approved the fix; the launcher now resolves symlinks. See Needs attention, Grok Test Writer, Dec 13 late.)
- `node work/run-tests.cjs` lists the new `launch-packaged-linux.py` as skipped with the reason "Python launcher for
  the packaged Windows EXE"; the label is wrong for the Linux one (it needs the packaged Linux tarball). Not changed.
- UNVERIFIED: the Linux app has not been built or run here (no Electron runtime packaged, no desktop): starting
  `./AnF-Books-Linux-<version>/anf-books`, password-free unlock after a restart, Piper read-aloud on Linux, and
  that the Windows-only OCR language picker stays hidden still need a real Linux desktop. #83's Spanish/Kiswahili
  recognition still needs a real Windows check with real language files.

## Needs attention (Grok Test Writer, Dec 11 early, 2026)

- UNVERIFIED: the Android `MainActivity.java` change was checked by source text only; no Java compiler or Android
  build is on the Grok box. Tapping the footer links in installed Windows and Android builds still needs a real
  device check (as #96 already notes).
- The earlier Test Writer proposals for Character Voices (quoted titles read as dialogue, single-quote dialogue,
  "replied the Colonel") still wait for the user's decision. (Resolved Dec 13 late: user approved them; see Needs attention, Grok Test Writer, Dec 13 late.)
- RESOLVED: the Docs note that merging main into staging conflicts in CHANGELOG.md; this run merged main and kept
  both bullets.

## Needs attention (Grok Gap Recovery, Dec 10 PM, 2026)

- RESOLVED: the shells-block-external-pages bug was fixed by #96 (footer links open in the system
  browser through an allowlist; UNVERIFIED on a device, takes effect in a newly installed build).
- RESOLVED in the #94 review fixes: the UNVERIFIED claim that the Ko-fi page shows an email address
  was removed from the footer, CHANGELOG and this file. The issue templates only appear in GitHub's
  chooser once they are on main.
- No new `grok/*` branches since Dec 2; the Audit's "all superseded" finding still holds.


- UNVERIFIED: Character Voices with a real Piper binary and audio, on Windows or Android. Tests use
  a fake desktop bridge; no voice was heard. Still to check by a person: each character really sounds
  different, a missing voice model falls back to the narrator without a gap, and the per-book voice
  editor saves.
- Behaviour change for Kevo to confirm (3797505): when a quote has both a lead-in before it and an
  attribution after it, the lead-in now wins. All round-4 tests still pass.
- Bookkeeping: RESOLVED for In flight in the #94 review fixes (#83 and #85 removed; both merged).
  Queued still lists the read-aloud rebuild though rounds 1–4 are merged (#85, #87, #89, #93);
  Queued is preserved as-is for user/the dot to prune.

## Needs attention (Grok Gap Recovery, Dec 10, 2026)

- UNVERIFIED: the tag row was checked only in headless Chromium against the web build (screenshots at
  1280 px and 390 px look right; the row scrolls sideways on a phone). Not opened in the installed
  Windows or Android app; it reaches them only in the next installed build.
- Kevo/user: decide whether the "all tags" page and cover-collage tiles from the same proposal
  are still wanted; the row already lists every tag, so an extra page may not be needed.

## Needs attention (Grok Test Writer, Dec 10, 2026)

- RESOLVED by #96: the footer's "Buy me a coffee" and feedback links were dead in the installed
  apps because both shells blocked external pages; they now open in the system browser through an
  allowlist of exactly the footer URLs (Windows `shell.openExternal`, Android `ACTION_VIEW`).
  UNVERIFIED on a device; takes effect only in a newly installed build.
- RESOLVED on staging (#94): separate bug and suggestion issue templates now exist
  (`.github/ISSUE_TEMPLATE/`); the UNVERIFIED no-GitHub email claim was removed in the #94 review
  fixes rather than kept.
- RESOLVED: the CHANGELOG `## Unreleased` "tag-based browsing" note was replaced by the real
  tag-shortcut-row entry (see Done recently, Dec 10).
- Bookkeeping: RESOLVED for In flight in the #94 review fixes (#85 removed; merged). Queued still
  lists the read-aloud rebuild; preserved as-is for user/the dot to prune.

## Needs attention (Grok Test Writer, Dec 9, 2026)

- RESOLVED Dec 10 by Grok (Bug Fix), see Done recently. `work/tests/shelves-browser.cjs` FAILS instead of SKIPPING when Playwright's Chromium is not
  installed (every other browser test skips), so `node work/run-tests.cjs` reports 1 failure on
  a clean box (main 69a5536: 107 passed, 1 failed, 47 skipped). With
  `npm install --prefix work/test-tools playwright@1.63.0` and Chromium installed it passes
  (127 passed, 0 failed, 28 skipped). Proposed fix: make it skip like the others.
- Bookkeeping: RESOLVED in the #94 review fixes — #85 (and #83) removed from In flight; both merged.
- The read-aloud rebuild left in Queued is feature work, not test work; the Test Writer did
  not take it. 28 tests still skip here (Electron runtime, Windows, live network): UNVERIFIED
  on this box.

## Needs attention (Grok Gap Recovery, Dec 9, 2026)

- 87 `grok/*` branches here have commits that never reached main (library voice answers:
  progress, stats, streaks, search, resume, suggestions, styles). This run rebuilt one AnF feature
  instead, so these were NOT checked feature by feature. UNVERIFIED which are already covered by the
  23 landed audit families; the in-flight audit (`AUDIT-REPORT.md`) should list any still missing.
  Do not merge the old branches; rebuild a missing feature from main in a later Gap Recovery run.

## Needs attention (Grok Docs, Dec 10 PM, 2026)

- RESOLVED: the `CHANGELOG.md` merge conflict with main was resolved in later staging syncs (both
  bullets kept); PR #94 is mergeable/CLEAN. The #94 review fixes also removed the duplicated
  round-3/round-4 CHANGELOG entries those syncs left behind.

## Needs attention (Grok Docs and Release Notes, Dec 12 PM, 2026)
- RESOLVED Dec 13 early (Grok Test Writer, bb0a503): main merged into `integration/grok-kevo`; the CHANGELOG.md conflict kept both sides (main's Prompt Pyramid line plus staging's two unreleased entries under Unreleased; staging's duplicate "Release-build fixes" line dropped since main has it under 1.18.0). The docs pass can now catch up. Original note: Merging main into integration/grok-kevo conflicts (CHANGELOG.md); the merge was aborted and nothing was resolved by guesswork. Docs (CHANGELOG.md, RELEASE-NOTES-DRAFT.md) were therefore NOT updated this run. Main has 14 commits staging lacks, including 1.18.1 (#116) and PRs #117-#119 (legal free catalogs replacing Z-Library provider, read-aloud scanned-page auto-OCR and voice picker, feedback email fallback); the draft notes stop at #103 and CHANGELOG has no 1.18.1 section. Needs a human or the integration owner to merge main into staging and resolve, after which the docs pass can catch up.

## Human-only — never delegate

Releases; merging to main (Kevo only); workflow files; secrets, keys, and accounts;
money (subscriptions, trials, purchases); licensing, pricing, and monetizing;
deleting deployments, storage, or data; messages to other people.



- Grok (Builder) Dec 14 — AnFBooks "Re-scan metadata" (approved feature 3 from Master Bot-CEO), branch `builder/rescan-metadata`, PR into `integration/grok-kevo`. Duplicate check: no re-scan feature in AnFBooks code, branches or PRs, and none in AnF or AnFSpanish. The existing per-book "Read embedded book details" button only fills the edit form and waits for Save; it is kept, and the new "Re-scan metadata" button beside it saves the changes. New library buttons in the sidebar and the mobile library tools re-scan every book. UNVERIFIED on a real device and in the installed Windows/Android/Linux apps: check the sidebar and mobile buttons, the confirm prompt, and a PDF book (only EPUB was exercised in Chromium). Known limit: the app does not record details the reader typed before the first re-scan, so on the first re-scan a title or author the reader edited earlier is replaced by the file's title or author; after that, edits are recognised and kept. Publisher, series, year and similar details only fill blanks; existing covers and tags are kept.

## Queued

### Spoken current page number by voice
- Status: Done on `integration/grok-kevo` (this commit, Grok (Builder), Dec 16). UNVERIFIED on a real desktop.
- Outcome: Replies with the page number; no open book is refused.
- Pass/fail: Synthetic book at page 42: replies "You are on page 42."; no book replies clearly; no write.
- Research: Existing position data in the reader (book.pages or equivalent); no current page-only voice query. Common e-reader "what page". Sources: Kindle/Audible voice patterns.
- Interview: none — read-only on existing position.
- Real example/taste: the user's calm reading preference; short reply "You are on page 42."

### Spoken book title and author by voice
- Status: Done on `integration/grok-kevo` (this commit, Grok (Builder), Dec 16). UNVERIFIED on a real desktop.
- Outcome: Replies with title and author from the open book; none open is stated.
- Pass/fail: Synthetic book "Title" by "Author": replies "This is Title by Author."; no book refused; no write.
- Research: Existing book metadata; no current title/author voice path for the open book.
- Interview: none — read-only.
- Real example/taste: short reply "This is The Lantern by A. Reader."

### List open books or recent books by voice
- Status: Done on `integration/grok-kevo` (this commit, Grok (Builder), Dec 16). UNVERIFIED on a real desktop.
- Outcome: Replies with titles of the most recent books; empty is stated.
- Pass/fail: Synthetic three recent: speaks them; zero is stated; no write.
- Research: Existing recent books list in the library; no current voice path. Common library query.
- Interview: none — read-only.
- Real example/taste: short list of titles.

## Proposed by Grok research Dec 16 2026 (queue empty — waiting for claim)

- (Grok Builder, Dec 16 2026) Spoken current page number by voice: voice "what page am I on" or "what page is this" reports the page from the open book's position.
  - Outcome: Replies with the page number; no open book is refused.
  - Pass/fail: Synthetic book at page 42: replies "You are on page 42."; no book replies clearly; no write.
  - Research: Existing position data in the reader (book.pages or equivalent); no current page-only voice query. Common e-reader "what page". Sources: Kindle/Audible voice patterns.
  - Interview: none — read-only on existing position.
  - Real example/taste: the user's calm reading preference; short reply "You are on page 42."

- (Grok Builder, Dec 16 2026) Spoken book title and author by voice: voice "what book is this" or "what's the title" names the open book's title and author.
  - Outcome: Replies with title and author from the open book; none open is stated.
  - Pass/fail: Synthetic book "Title" by "Author": replies "This is Title by Author."; no book refused; no write.
  - Research: Existing book metadata; no current title/author voice path for the open book.
  - Interview: none — read-only.
  - Real example/taste: short reply "This is The Lantern by A. Reader."

- (Grok Builder, Dec 16 2026) List open books or recent books by voice: voice "what books are open" or "recent books" lists the last few from the library recent list.
  - Outcome: Replies with titles of the most recent books; empty is stated.
  - Pass/fail: Synthetic three recent: speaks them; zero is stated; no write.
  - Research: Existing recent books list in the library; no current voice path. Common library query.
  - Interview: none — read-only.
  - Real example/taste: short list of titles.

## Proposed by Grok research Dec 17 2026 (queue empty — waiting for claim)

- (Grok Builder, Dec 17 2026) Spoken percent through the current book: voice "how far am I in this book" reports the percent based on current page and total pages.
  - Outcome: Replies with the percent from the existing position and book.pages length; no open book is refused; no write.
  - Pass/fail: Synthetic book of 100 pages at page 40: replies "You are 40 percent through this book."; no book replies clearly.
  - Research: Existing book.pages and current position in the reader; no current book-percent voice path. Common e-reader query. Local only.
  - Interview: none — read-only on existing data.
  - Real example/taste: the user's calm reading; short reply "You are 40 percent through this book."

- (Grok Builder, Dec 17 2026) Spoken number of pages left in the current book: voice "how many pages are left" reports remaining pages.
  - Outcome: Replies with total pages minus current; zero or end is stated; no open book refused.
  - Pass/fail: Synthetic 100-page book at page 60: replies "40 pages left."; at end replies "You have finished this book."; no write.
  - Research: Existing pages data; no remaining-pages voice path. Common e-reader.
  - Interview: none — read-only.
  - Real example/taste: short reply "40 pages left."

- (Grok Builder, Dec 17 2026) Voice jump to a page number: voice "go to page 42" or "open page 42" sets the reader to that page.
  - Outcome: The reader opens the named page if it exists; out of range is refused; position is updated.
  - Pass/fail: Synthetic book: "go to page 10" jumps to it and confirms; page 999 refuses; no book refuses.
  - Research: Existing page jump in the reader; no voice page-number path. Common e-reader navigation.
  - Interview: none — uses existing jump.
  - Real example/taste: the user's source-reading; short confirmation "Opened page 42."


## Proposed by Grok research Dec 17 2026 late (queue empty — waiting for claim)

- (Grok Builder, Dec 17 2026) Spoken author of the current book: voice "who wrote this book" or "what is the author" reports the author from the open book.
  - Status: Done on `integration/grok-kevo` (this commit, Grok (Builder), Dec 17). UNVERIFIED on a real desktop.
  - Outcome: Replies with the author from book metadata; no open book is refused; no write.
  - Pass/fail: Synthetic book by "A. Author": replies "This book is by A. Author."; no book replies clearly.
  - Research: Existing book metadata in the reader; no current author-only voice path. Common e-reader query. Local only.
  - Interview: none — read-only on existing data.
  - Real example/taste: the user's calm reading; short reply "This book is by A. Author."

- (Grok Builder, Dec 17 2026) Spoken total pages of the current book: voice "how many pages is this book" reports the page count from book.pages.
  - Status: Done on `integration/grok-kevo` (this commit, Grok (Builder), Dec 17). UNVERIFIED on a real desktop.
  - Outcome: Replies with the length of book.pages; no open book refused; no write.
  - Pass/fail: Synthetic 250-page book: replies "This book has 250 pages."; no book replies clearly.
  - Research: Existing book.pages; no total-pages voice path. Common e-reader. Local only.
  - Interview: none — read-only.
  - Real example/taste: short reply "This book has 250 pages."

- (Grok Builder, Dec 17 2026) Voice mark the current page as finished or bookmark: voice "bookmark this page" or "mark page done" adds a simple bookmark note.
  - Status: Done on `integration/grok-kevo` (this commit, Grok (Builder), Dec 17). UNVERIFIED on a real desktop.
  - Outcome: Adds a short bookmark note to the current page if open; reply confirms; no open book refused.
  - Pass/fail: Synthetic open book: adds the note and confirms; no book refuses; existing notes unchanged.
  - Research: Existing notes on pages; no voice bookmark path. Common e-reader bookmark. Local only.
  - Interview: none — uses existing note store, reversible by delete.
  - Real example/taste: short confirmation "Bookmarked this page."

## Proposed by Grok research Dec 17 2026 late 2 (queue empty — waiting for claim)

- (Grok Builder, Dec 17 2026) Spoken current book title by voice: voice "what book is this" or "what's the title" reports the title of the open book.
  - Outcome: Replies with the title from the open book; no open book is refused; no write.
  - Pass/fail: Synthetic open book "Title": replies "This is Title."; no book replies clearly.
  - Research: Existing book metadata; no current title-only voice path. Common e-reader query. Local only.
  - Interview: none — read-only.
  - Real example/taste: short reply "This is The Lantern."

- (Grok Builder, Dec 17 2026) Spoken remaining pages in the current book: voice "how many pages are left" reports the remaining from current position and book.pages.
  - Outcome: Replies with the remaining pages; no open book refused; no write.
  - Pass/fail: Synthetic 250-page book at page 50: replies "There are 200 pages left."; no book replies clearly.
  - Research: Existing book.pages and position; no remaining-pages voice path. Common e-reader. Local only.
  - Interview: none — read-only.
  - Real example/taste: short reply "There are 200 pages left."

- (Grok Builder, Dec 17 2026) Spoken current reading progress percent: voice "how far am I in this book" reports the percent.
  - Outcome: Replies with the percent through the open book; no open book refused; no write.
  - Pass/fail: Synthetic book at 40%: replies "You are 40 percent through this book."; no book replies clearly.
  - Research: Existing progress data; no percent-only voice path. Common. Local only.
  - Interview: none — read-only.
  - Real example/taste: short reply "You are 40 percent through this book."

## Proposed by Grok research Dec 17 2026 late 3 (queue empty — waiting for claim)

- (Grok Builder, Dec 17 2026) Spoken reading progress percent: voice "how far am I" or "what percent have I read" reports the percent through the open book.
  - Outcome: Replies with the percent from the existing position and total pages; no open book is refused.
  - Pass/fail: Synthetic book at page 50 of 200: replies "You are 25 percent through this book."; no book clear; no write.
  - Research: Existing position and book.pages; no current percent-only voice. Common e-reader "how far". Local only.
  - Interview: none — read-only on existing position.
  - Real example/taste: short reply "You are 25 percent through this book."

- (Grok Builder, Dec 17 2026) Voice search the library by title: voice "find the book titled X" or "search for X" lists matching books.
  - Outcome: Replies with matching titles; none is stated clearly.
  - Pass/fail: Synthetic library with two matches: speaks them; zero clear; no write.
  - Research: Existing library search; no current voice path for title search. Common library query. Local only.
  - Interview: none — read-only.
  - Real example/taste: short list of matching titles.

- (Grok Builder, Dec 17 2026) Spoken estimated time left in the book: voice "how long left" or "time left in this book" reports minutes remaining based on reading speed and remaining pages.
  - Outcome: Replies with estimated minutes; no open book or no speed is stated.
  - Pass/fail: Synthetic remaining 40 pages at 2 pages/min: replies about 20 minutes; no data clear; no write.
  - Research: Existing position and optional reading stats; no current time-left voice. Common Kindle. Local only.
  - Interview: none — read-only.
  - Real example/taste: short reply "About 20 minutes left in this book."

## Proposed by Grok research Dec 18 2026 (queue empty — waiting for claim)

- (Grok Builder, Dec 18 2026) Spoken current chapter progress: voice "how far in this chapter" reports percent through the current chapter.
  - Outcome: Replies with percent from existing chapter bounds and position; no chapter clear.
  - Pass/fail: Synthetic chapter at 30% : replies "You are 30 percent through this chapter."; no open book refused; no write.
  - Research: Existing TOC and position; no current chapter-percent voice. Common e-reader. Local only.
  - Interview: none — read-only.
  - Real example/taste: short reply "You are 30 percent through this chapter."

- (Grok Builder, Dec 18 2026) Voice mark current page as highlight: voice "highlight this page" or "bookmark this" adds a highlight at the current position.
  - Outcome: Creates a highlight with the current page text or note; confirms.
  - Pass/fail: After command a new highlight exists at the position; empty page refused; reversible by delete.
  - Research: Existing highlight add; no current voice path for page highlight. Common. Local only.
  - Interview: none — uses existing highlight store, reversible.
  - Real example/taste: short confirmation "Highlighted this page."

- (Grok Builder, Dec 18 2026) Spoken next highlight in the book: voice "what is my next highlight" reports the next highlight after current position.
  - Outcome: Replies with the text of the next highlight; none is stated.
  - Pass/fail: Synthetic highlights: names the next; past last clear; no write.
  - Research: Existing highlights array; no current next-highlight voice. Local only.
  - Interview: none — read-only.
  - Real example/taste: short reply "Next highlight: the lantern was lit."

## Queued (claimed by Grok Builder Dec 18)

### Spoken current chapter progress
- Status: Done on \`integration/grok-kevo\` (this commit, Grok (Builder), Dec 21). UNVERIFIED on a real desktop.
- Outcome: Replies with the percent from the existing position and chapter length.
- Pass/fail: Synthetic chapter at 40% replies "You are 40 percent through this chapter."; no open book is refused; no write.
- Research: Existing chapter and position data in the reader. Common e-reader query (Kindle/Apple Books).
- Interview: none — read-only.
- Real example/taste: the user's calm reading; short reply.

## Proposed by Grok research Dec 18 2026 (queue of claimable items empty — waiting for claim)

- (Grok Builder, Dec 18 2026) Spoken current chapter progress: voice "how far am I in this chapter" reports the percent through the current chapter.
  - Outcome: Replies with the percent from the existing position and chapter length.
  - Pass/fail: Synthetic chapter at 40% replies "You are 40 percent through this chapter."; no open book is refused; no write.
  - Research: Existing chapter and position data in the reader. Common e-reader query (Kindle/Apple Books).
  - Interview: none — read-only.
  - Real example/taste: the user's calm reading; short reply.

- (Grok Builder, Dec 18 2026) List recent highlights by voice: voice "what did I highlight recently" speaks the last three highlights from the open book or library.
  - Outcome: Replies with the text of the last three highlights.
  - Pass/fail: Synthetic three highlights: speaks them; zero is stated; no write.
  - Research: Existing highlights array. Alexa-like recap.
  - Interview: none — read-only.
  - Real example/taste: short list of the highlights.

- (Grok Builder, Dec 18 2026) Jump to a named chapter by voice: voice "go to the chapter titled X" or "open chapter 3" jumps the reader.
  - Outcome: The reader opens the matching chapter at its start; ambiguous is refused.
  - Pass/fail: Synthetic TOC with two chapters: jumps to the named one; no match replies clearly; position is updated.
  - Research: Existing TOC and jump. Common e-reader voice navigation.
  - Interview: none — uses existing jump.
  - Real example/taste: the user's source-reading; short confirmation "Opened chapter 3."


### List recent highlights by voice
- Status: Done on \`integration/grok-kevo\` (this commit, Grok (Builder), Dec 21). UNVERIFIED on a real desktop.
- Outcome: Replies with the text of the last three highlights.
- Pass/fail: Synthetic three highlights: speaks them; zero is stated; no write.
- Research: Existing highlights array. Alexa-like recap.
- Interview: none — read-only.
- Real example/taste: short list of the highlights.


### Jump to a named chapter by voice
- Status: Done on \`integration/grok-kevo\` (this commit, Grok (Builder), Dec 21). UNVERIFIED on a real desktop.
- Outcome: The reader opens the matching chapter at its start; ambiguous is refused.
- Pass/fail: Synthetic TOC with two chapters: jumps to the named one; no match replies clearly; position is updated.
- Research: Existing TOC and jump. Common e-reader voice navigation.
- Interview: none — uses existing jump.
- Real example/taste: the user's source-reading; short confirmation "Opened chapter 3."

## Proposed by Grok research Dec 19 2026 (queue empty — waiting for claim)

- (Grok Builder, Dec 19 2026) Spoken current chapter progress as percentage: voice "how far am I in this chapter" reports the percent through the current chapter.
  - Outcome: Replies with the percentage from the existing position and chapter length; no chapter is stated clearly.
  - Pass/fail: Synthetic chapter of known length: matches the percent; empty book replies "No book is open."; no write.
  - Research: Existing chapter progress calculation; no spoken percent. Common e-reader query.
  - Interview: none — read-only on existing position.
  - Real example/taste: the user's calm reading; short reply "You are 40 percent through this chapter."

- (Grok Builder, Dec 19 2026) Spoken total reading time for the book: voice "how long have I been reading this" reports the accumulated time.
  - Outcome: Replies with the time from the existing reading session tracker; zero is stated.
  - Pass/fail: Synthetic session of 25 minutes: matches; no session replies "You have not started reading."; no write.
  - Research: Existing session timer; no spoken total. Common reader feature.
  - Interview: none — read-only.
  - Real example/taste: short reply "You have been reading for 25 minutes."

- (Grok Builder, Dec 19 2026) Spoken next chapter title: voice "what is the next chapter" names the following chapter without jumping.
  - Outcome: Replies with the title from the TOC; last chapter is stated clearly.
  - Pass/fail: Synthetic TOC: names the next; end of book replies "This is the last chapter."; no position change.
  - Research: Existing TOC; no next-only query. Common.
  - Interview: none — read-only.
  - Real example/taste: short reply "Next is Chapter 4: The River."

## Proposed by Grok research Dec 18 2026 evening (queue empty — waiting for claim)

- (Grok Builder, Dec 18 2026) Spoken author of the current book: voice "who wrote this book" or "what is the author" reports the author from the open book.
  - Outcome: Replies with the author name; no open book is refused; no write.
  - Pass/fail: Synthetic book by "Ana Ruiz": replies "This book is by Ana Ruiz."; missing author clear.
  - Research: Existing book metadata; no current author-only voice. Common e-reader.
  - Interview: none — read-only.
  - Real example/taste: short reply "This book is by Ana Ruiz."

- (Grok Builder, Dec 18 2026) Voice mark the current book as finished: voice "mark this book finished" or "I finished this book" sets the status.
  - Outcome: The book status is updated to finished; reply confirms; no open book refused.
  - Pass/fail: After command the status is finished; already finished is clear; no other fields changed.
  - Research: Existing library status; no voice mark finished. Common.
  - Interview: none — uses existing, reversible.
  - Real example/taste: short "Marked as finished."

- (Grok Builder, Dec 18 2026) Spoken last page read: voice "what page did I last read" reports the saved position page.
  - Outcome: Replies with the page number from the saved position; no book clear.
  - Pass/fail: Synthetic at page 17: replies "You last read page 17."; no write.
  - Research: Existing position; page query may exist but confirm last-read. Common.
  - Interview: none — read-only.
  - Real example/taste: short "You last read page 17."

## Proposed by Grok research Dec 19 2026 (queue empty — waiting for claim)

- (Grok Builder, Dec 19 2026) Spoken current book title by voice: voice "what book am I reading" or "what is this book" reports the title of the open book.
  - Outcome: Replies with the title from the open book; no open book is refused; no write.
  - Pass/fail: Synthetic book "The Lantern": replies "You are reading The Lantern."; no book clear.
  - Research: Existing book metadata; title query may exist but confirm. Common e-reader. Local only.
  - Interview: none — read-only.
  - Real example/taste: short reply "You are reading The Lantern."


## Proposed by Grok research Dec 19 2026 late (queue empty — waiting for claim)

- (Grok Builder, Dec 19 2026) Spoken total pages in the current book: voice "how many pages in this book" reports the page count.
  - Outcome: Replies with the number from the book metadata or page list; no book refused.
  - Pass/fail: Synthetic 120 pages: replies "This book has 120 pages."; zero or missing clear.
  - Research: Existing book.pages or length; no total-pages voice. Common e-reader. Local only.
  - Interview: none — read-only.
  - Real example/taste: short reply "This book has 120 pages."


## Proposed by Grok research Dec 19 2026 evening (queue empty — waiting for claim)

- (Grok Builder, Dec 19 2026) Spoken reading progress percent for the whole book: voice "how far am I in this book" reports the percent through the book.
  - Outcome: Replies with the percent from the saved position and total length; no book refused.
  - Pass/fail: Synthetic at 35%: replies "You are 35 percent through this book."; no write.
  - Research: Existing position and book length; chapter progress exists but not whole-book. Common e-reader. Local only.
  - Interview: none — read-only.
  - Real example/taste: short reply "You are 35 percent through this book."


## Proposed by Grok research Dec 19 2026 late (queue empty of open claimable items — waiting for claim)

- (Grok Builder, Dec 19 2026) Spoken overall progress in the current book: voice "how far am I in this book" reports the percent through the whole book.
  - Outcome: Replies with the percent from the existing position and total pages or length; no open book is refused.
  - Pass/fail: Synthetic book at 25% replies "You are 25 percent through this book."; no book clear; no write.
  - Research: Existing position and book length in the reader. Common e-reader query (Kindle). Local only.
  - Interview: none — read-only.
  - Real example/taste: the user's calm reading; short reply "You are 25 percent through this book."

- (Grok Builder, Dec 19 2026) List unfinished books by voice: voice "what books have I not finished" or "list my unfinished books" speaks the titles of books with progress less than 100%.
  - Outcome: Replies with up to three titles from the library that are not finished; zero is stated.
  - Pass/fail: Synthetic three unfinished: speaks them; empty replies "You have no unfinished books."; no write.
  - Research: Existing library status and progress. Common library query.
  - Interview: none — read-only.
  - Real example/taste: short list of titles.

- (Grok Builder, Dec 19 2026) Spoken last reading session duration: voice "how long did I read last time" reports the duration of the previous session.
  - Outcome: Replies with the minutes from the existing session log; none is stated clearly.
  - Pass/fail: Synthetic 18 minute session replies "You read for 18 minutes last time."; no session clear; no write.
  - Research: Existing reading session tracking. Common reader feature.
  - Interview: none — read-only.
  - Real example/taste: short reply "You read for 18 minutes last time."



## Proposed by Grok research Dec 19 2026 late (queue empty — waiting for claim)

- (Grok Builder, Dec 19 2026) Spoken library count: voice "how many books do I have" reports the total.
  - Status: Done on `integration/grok-kevo` (this commit, Grok (Builder), Dec 19). UNVERIFIED on a real desktop.
  - Outcome: Replies with the count from books.length; zero clear.
  - Pass/fail: Synthetic 2 books: "You have 2 books."; empty clear; no write.
  - Research: Existing library; no count-only voice. Common.
  - Interview: none — read-only.
  - Real example/taste: short "You have 5 books in your library."

- (Grok Builder, Dec 19 2026) Spoken finished books count: voice "how many books have I finished" reports the finished count.
  - Status: Done on `integration/grok-kevo` (this commit, Grok (Builder), Dec 19). UNVERIFIED on a real desktop.
  - Outcome: Replies with the count of finished or 100% books.
  - Pass/fail: Synthetic 1 finished: "You have finished 1 book."; zero clear; no write.
  - Research: Existing status; no finished-only. Common.
  - Interview: none — read-only.
  - Real example/taste: short "You have finished 3 books."

- (Grok Builder, Dec 19 2026) Spoken reading books count: voice "how many books am I reading" reports the in-progress count.
  - Status: Done on `integration/grok-kevo` (this commit, Grok (Builder), Dec 19). UNVERIFIED on a real desktop.
  - Outcome: Replies with the count of reading or partial progress books.
  - Pass/fail: Synthetic 2 reading: "You are reading 2 books."; zero clear; no write.
  - Research: Existing status; no reading-only. Common.
  - Interview: none — read-only.
  - Real example/taste: short "You are reading 1 book."


## Proposed by Grok research Dec 19 2026 evening (queue empty of open claimable Queued items — waiting for claim)

- (Grok Builder, Dec 19 2026) Spoken current chapter progress: voice "how far am I in this chapter" reports the percent through the current chapter.
  - Outcome: Replies with the percent from the existing position and chapter length.
  - Pass/fail: Synthetic chapter at 40% replies "You are 40 percent through this chapter."; no open book is refused; no write.
  - Research: Existing chapter and position data in the reader. Common e-reader query (Kindle/Apple Books). Local only.
  - Interview: none — read-only.
  - Real example/taste: the user's calm reading; short reply.

- (Grok Builder, Dec 19 2026) List recent highlights by voice: voice "what did I highlight recently" speaks the last three highlights from the open book or library.
  - Outcome: Replies with the text of the last three highlights.
  - Pass/fail: Synthetic three highlights: speaks them; zero is stated; no write.
  - Research: Existing highlights array. Alexa-like recap. Local only.
  - Interview: none — read-only.
  - Real example/taste: short list of the highlights.

- (Grok Builder, Dec 19 2026) Jump to a named chapter by voice: voice "go to the chapter titled X" or "open chapter 3" jumps the reader.
  - Outcome: The reader opens the matching chapter at its start; ambiguous is refused.
  - Pass/fail: Synthetic TOC with two chapters: jumps to the named one; no match replies clearly; position is updated.
  - Research: Existing TOC and jump. Common e-reader voice navigation. Local only.
  - Interview: none — uses existing jump.
  - Real example/taste: the user's source-reading; short confirmation "Opened chapter 3."


## Proposed by Grok research Dec 19 2026 (queue empty — waiting for claim)

- (Grok Builder, Dec 19 2026) Spoken current page number: voice "what page am I on" reports the page from the existing position.
  - Outcome: Replies with the page number; no open book is refused.
  - Pass/fail: Synthetic position on page 42: replies "You are on page 42."; empty replies clearly; no write.
  - Research: Existing page data in reader. Common e-reader query (Kindle). Local only.
  - Interview: none — read-only.
  - Real example/taste: short reply "Page 42."

- (Grok Builder, Dec 19 2026) Voice pause read-aloud: voice "pause reading" or "pause the book" pauses the current read-aloud.
  - Outcome: Read-aloud pauses; reply confirms; not reading is stated.
  - Pass/fail: Synthetic playing: pauses; not playing clear; no position change.
  - Research: Existing read-aloud controls. Common. Local only.
  - Interview: none — reversible by resume.
  - Real example/taste: short "Paused."

- (Grok Builder, Dec 19 2026) Spoken books finished count: voice "how many books have I finished" reports the number of completed books.
  - Outcome: Replies with the count from library stats; zero clear.
  - Pass/fail: Synthetic 5 finished: "You have finished 5 books."; empty clear; no write.
  - Research: Existing reading stats. Common. Local only.
  - Interview: none — read-only.
  - Real example/taste: short reply "5 books finished."


## Proposed by Grok research Dec 20 2026 (queue empty of open claimable items — waiting for claim)

- (Grok Builder, Dec 20 2026) Spoken current page number: voice "what page am I on" reports the page from the existing position.
  - Outcome: Replies with the page number; no open book is refused.
  - Pass/fail: Synthetic position on page 42: replies "You are on page 42."; empty replies clearly; no write.
  - Research: Existing page data in reader. Common e-reader query (Kindle). Local only.
  - Interview: none — read-only.
  - Real example/taste: short reply "Page 42."

- (Grok Builder, Dec 20 2026) Voice resume reading: voice "resume reading" or "continue the book" resumes the current read-aloud from the pause point.
  - Outcome: Read-aloud resumes; reply confirms; not paused is stated.
  - Pass/fail: Synthetic paused: resumes; not paused clear; position unchanged until speech.
  - Research: Existing read-aloud controls. Common. Local only.
  - Interview: none — reversible by pause.
  - Real example/taste: short "Resumed."

- (Grok Builder, Dec 20 2026) Spoken estimated time left in the book: voice "how long left in this book" reports a rough remaining time based on current speed and remaining length.
  - Outcome: Replies with an estimate; no book or no progress is refused clearly.
  - Pass/fail: Synthetic remaining 100 pages at known rate: matches estimate; no book clear; no write.
  - Research: Existing position and speed data. Common e-reader. Local only.
  - Interview: none — read-only calculation.
  - Real example/taste: short reply "About 2 hours left."


## Proposed by Grok research Dec 20 2026 late (queue empty of open claimable Queued items — waiting for claim)

- (Grok Builder, Dec 20 2026) Spoken current page number: voice "what page am I on" or "what page is this" reports the current page from the open book.
  - Outcome: Replies with the page number from the existing position; no open book is refused.
  - Pass/fail: Synthetic book at page 42 replies "You are on page 42."; empty is clear; no write.
  - Research: Existing page/position data in the reader. Common e-reader query. Local only.
  - Interview: none — read-only.
  - Real example/taste: the user's calm reading; short reply "Page 42."

- (Grok Builder, Dec 20 2026) Spoken total pages in the current book: voice "how many pages in this book" reports the length.
  - Outcome: Replies with the total pages from the book data; no open book refused.
  - Pass/fail: Synthetic 300-page book replies "This book has 300 pages."; no write.
  - Research: Existing book.pages or length. Common query. Local only.
  - Interview: none — read-only.
  - Real example/taste: short reply "300 pages."

- (Grok Builder, Dec 20 2026) Jump to a page by voice: voice "go to page 15" or "open page 15" jumps the reader to that page.
  - Outcome: The reader opens the named page; out of range is refused clearly; position updates.
  - Pass/fail: Synthetic book jumps to page 15; page 0 or beyond end refuses; no other change.
  - Research: Existing page jump if any; common e-reader voice navigation. Local only.
  - Interview: none — uses existing jump, reversible.
  - Real example/taste: short confirmation "Opened page 15."


## Proposed by Grok research Dec 20 2026 later (queue empty of open claimable Queued items — waiting for claim)

- (Grok Builder, Dec 20 2026) Spoken current reading time today: voice "how long have I read today" reports minutes from existing stats.
  - Outcome: Replies with today's reading minutes; zero stated.
  - Pass/fail: Synthetic 25 min: "You have read 25 minutes today."; zero "You have not read today."; no write.
  - Research: Existing reading stats. Common. Local only.
  - Interview: none — read-only.
  - Real example/taste: short reply "25 minutes today."

- (Grok Builder, Dec 20 2026) Spoken number of books in the library: voice "how many books do I have" reports the library count.
  - Outcome: Replies with the number of books; zero stated.
  - Pass/fail: Synthetic 8 books: "You have 8 books."; empty clear; no write.
  - Research: Existing library list. Common. Local only.
  - Interview: none — read-only.
  - Real example/taste: short "You have 8 books."

- (Grok Builder, Dec 20 2026) Spoken last book opened: voice "what was the last book I opened" reports the most recent title.
  - Outcome: Replies with the title of the last opened book; none clear.
  - Pass/fail: Synthetic last "Title": "The last book was Title."; none "No books opened."; no write.
  - Research: Existing recent books. Common. Local only.
  - Interview: none — read-only.
  - Real example/taste: short "The last book was Title."

## Proposed by Grok research Dec 20 2026 later 2 (queue empty of open claimable Queued items — waiting for claim)

- (Grok Builder, Dec 20 2026) Spoken current reading speed: voice "what is the reading speed" reports the current read-aloud rate.
  - Outcome: Replies with the speed setting; default clear.
  - Pass/fail: Synthetic 1.2x: "Reading speed is 1.2 times."; no book clear; no write.
  - Research: Existing read-aloud controls in ThingsBook. Common e-reader. Local only.
  - Interview: none — read-only.
  - Real example/taste: short reply "Speed is 1.2 times normal."

- (Grok Builder, Dec 20 2026) Set reading speed by voice: voice "set reading speed to 1.5" or "faster" adjusts the read-aloud rate and confirms.
  - Outcome: Speed changes within valid range; invalid refused; reply confirms.
  - Pass/fail: Synthetic sets to 1.5; 3.0 refuses; position unchanged.
  - Research: Existing speed setter. Common. Local only.
  - Interview: none — reversible.
  - Real example/taste: short "Reading speed set to 1.5."

- (Grok Builder, Dec 20 2026) Spoken number of bookmarks in the current book: voice "how many bookmarks" reports the count.
  - Outcome: Replies with the bookmark count; zero stated; no open book refused.
  - Pass/fail: Synthetic 4: "This book has 4 bookmarks."; empty clear; no write.
  - Research: Existing bookmarks if present, or notes. Common. Local only.
  - Interview: none — read-only.
  - Real example/taste: short reply "4 bookmarks."

## Proposed by Grok research Dec 20 2026 later 3 (queue empty of open claimable Queued items — waiting for claim)

- (Grok Builder, Dec 20 2026) Spoken remaining pages in the current chapter: voice "how many pages left in this chapter" reports the remaining pages from current position and chapter length.
  - Outcome: Replies with the number; end of chapter is "This is the last page of the chapter."; no open book clear.
  - Pass/fail: Synthetic chapter at page 3 of 10: "7 pages left in this chapter."; no book "No book is open."; no write.
  - Research: Existing chapter and position data in the reader. Common e-reader query. Local only.
  - Interview: none — read-only.
  - Real example/taste: the user's calm reading; short "7 pages left."

- (Grok Builder, Dec 20 2026) List books by a named author by voice: voice "what books do I have by Author Name" lists matching titles from the library.
  - Outcome: Replies with short list of titles; none is "No books by that author."; ambiguous clear.
  - Pass/fail: Synthetic two books by "Test Author": lists them; zero clear; no write.
  - Research: Existing library book.author. Common library query. Local only.
  - Interview: none — read-only.
  - Real example/taste: short "Books by Test Author: Title One, Title Two."

- (Grok Builder, Dec 20 2026) Spoken reading streak: voice "what is my reading streak" reports the current consecutive days with reading from existing stats.
  - Outcome: Replies with the number of days; zero is "No current streak."; no stats clear.
  - Pass/fail: Synthetic 5 days: "Your reading streak is 5 days."; zero stated; no write.
  - Research: Existing reading stats if present, or simple local counter. Common app feature. Local only.
  - Interview: none — read-only on existing data.
  - Real example/taste: short "Your reading streak is 5 days."


## Proposed by Grok research Dec 21 2026 (queue empty — waiting for claim)

- (Grok Builder, Dec 21 2026) Spoken remaining pages in the current book: voice "how many pages are left in this book" reports the remaining pages from progress.
  - Outcome: Replies with the number; finished is stated; no open book clear.
  - Pass/fail: Synthetic book 100 pages at 40%: "There are about 60 pages left..."; finished clear; no write.
  - Research: Existing book.pages and progress.percent. Common e-reader query. Local only.
  - Interview: none — read-only.
  - Real example/taste: short "60 pages left."

- (Grok Builder, Dec 21 2026) Spoken the last finished book: voice "what was the last book I finished" reports the most recently finished title.
  - Outcome: Replies with the title; none finished is stated.
  - Pass/fail: Synthetic finished book: names it; empty clear; no write.
  - Research: Existing finished status and finishedAt. Common. Local only.
  - Interview: none.
  - Real example/taste: short "The last book you finished is ..."

- (Grok Builder, Dec 21 2026) Spoken number of books currently reading: voice "how many books am I currently reading" reports the count.
  - Outcome: Replies with the number; zero is stated.
  - Pass/fail: Synthetic 2 reading: "You are currently reading 2 books."; zero clear; no write.
  - Research: Existing status === 'reading'. Common. Local only.
  - Interview: none.
  - Real example/taste: short "2 books."

## Proposed by Grok research Dec 22 2026 (queue empty of open claimable Queued items — waiting for claim)

- (Grok Builder, Dec 22 2026) Spoken total pages in the current book: voice "how many pages is this book" or "what is the page count" reports the total pages.
  - Outcome: Replies with the number from book.pages or equivalent; no open book clear.
  - Pass/fail: Synthetic book of 320 pages: "This book has 320 pages."; no book refused; no write.
  - Research: Existing book data shapes. Common e-reader query. Local only.
  - Interview: none — read-only.
  - Real example/taste: short reply "This book has 320 pages."

- (Grok Builder, Dec 22 2026) Spoken number of highlights in the current book by voice more specifically if not done: or Spoken last highlight text: voice "what was my last highlight" reports the text of the most recent highlight.
  - Outcome: Replies with the text of the latest highlight; none stated.
  - Pass/fail: Synthetic highlight "important idea": replies with that text; empty "No highlights in this book."; no write.
  - Research: Existing highlights array. Common reader feature. Local only.
  - Interview: none — read-only.
  - Real example/taste: short reply "Your last highlight is: important idea."

- (Grok Builder, Dec 22 2026) Spoken if the book is finished: voice "is this book finished" or "have I finished this book" reports yes/no from status.
  - Outcome: Replies yes or no; no open book clear.
  - Pass/fail: Synthetic finished: "Yes, you have finished this book."; not "No, this book is not finished yet."; no write.
  - Research: Existing status field. Common. Local only.
  - Interview: none — read-only.
  - Real example/taste: short reply "Yes, you have finished this book."

## Proposed by Grok research Dec 22 2026 evening (queue empty of open claimable Queued items — waiting for claim)

- (Grok Builder, Dec 22 2026) Spoken remaining pages in the current book: voice "how many pages left" or "pages remaining" reports remaining pages from current position and total.
  - Outcome: Replies with remaining count; no open book clear; finished is zero.
  - Pass/fail: Synthetic at page 100 of 320: "220 pages left."; finished "You have finished this book."; no book refused; no write.
  - Research: Existing book.pages and position. Common e-reader query. Local only.
  - Interview: none — read-only.
  - Real example/taste: short reply "220 pages left."

- (Grok Builder, Dec 22 2026) Spoken estimated reading time left: voice "how long left to read" or "time left in this book" reports a simple estimate based on pages and a fixed rate.
  - Outcome: Replies with approximate minutes; no open book clear.
  - Pass/fail: Synthetic remaining 40 pages at 1 page/min: "About 40 minutes left."; no book clear; no write.
  - Research: Existing position data. Common reader feature. Local calculation only.
  - Interview: none — read-only.
  - Real example/taste: short reply "About 40 minutes left."

- (Grok Builder, Dec 22 2026) Spoken current chapter progress: voice "how far in this chapter" reports percentage or pages into the current chapter from TOC.
  - Outcome: Replies with progress in chapter; no TOC uses page fallback; no book clear.
  - Pass/fail: Synthetic mid-chapter: "You are halfway through this chapter."; no book clear; no write.
  - Research: Existing TOC and position. Common. Local only.
  - Interview: none — read-only.
  - Real example/taste: short reply "You are halfway through this chapter."

## Proposed by Grok research Dec 23 2026 evening (queue empty of open claimable Queued items — waiting for claim)

- (Grok Builder, Dec 23 2026) Spoken total pages in the current book: voice "how many pages in this book" reports the page count.
  - Outcome: Replies with the number from book.pages or equivalent; no open book refused.
  - Pass/fail: Synthetic 300-page book replies 300; no book clear; no write.
  - Research: Existing book data shapes. Common e-reader query.
  - Interview: none — read-only.
  - Real example/taste: short reply "This book has 300 pages."

- (Grok Builder, Dec 23 2026) Spoken author of the current book: voice "who wrote this book" reports the author.
  - Outcome: Replies with the author name; unknown clear.
  - Pass/fail: Synthetic author replies it; no book or no author clear; no write.
  - Research: Existing metadata. Common.
  - Interview: none.
  - Real example/taste: short reply "The author is Jane Doe."

- (Grok Builder, Dec 23 2026) Spoken reading time estimate: voice "how long will it take to finish this book" estimates from remaining pages and average speed.
  - Outcome: Replies with estimated minutes or hours; no open book refused.
  - Pass/fail: Synthetic remaining 50 pages at known speed replies matching estimate; no write.
  - Research: Existing progress and page data. Common e-reader feature.
  - Interview: none — uses existing data.
  - Real example/taste: short reply "About 2 hours left."


## Proposed by Grok research Dec 23 2026 (queue empty of open claimable Queued items — waiting for claim)

- (Grok Builder, Dec 23 2026) Spoken current page number: voice "what page am I on" reports the page from the open book position.
  - Outcome: Replies with the page; no open book refused; no write.
  - Pass/fail: Synthetic at page 12 replies "You are on page 12."; no book clear.
  - Research: Existing position data. Common e-reader query.
  - Interview: none.
  - Real example/taste: short reply "You are on page 12."

- (Grok Builder, Dec 23 2026) Spoken total pages in the book: voice "how many pages in this book" reports the length.
  - Outcome: Replies with the page count; no book refused.
  - Pass/fail: Synthetic 300 pages replies "This book has 300 pages."; no book clear.
  - Research: Existing book metadata. Common.
  - Interview: none.
  - Real example/taste: short "This book has 300 pages."

- (Grok Builder, Dec 23 2026) Spoken reading speed estimate: voice "how fast am I reading" reports pages per minute if session data exists.
  - Outcome: Replies with estimate or unavailable; no write.
  - Pass/fail: Synthetic session matches; none clear.
  - Research: Existing session tracker. Common reader feature.
  - Interview: none.
  - Real example/taste: short "You are reading about 2 pages per minute."


## Proposed by Grok research Dec 24 2026 (queue empty — waiting for claim)

### Spoken estimated reading time remaining
- Status: Done on `integration/grok-kevo` (this commit, Grok (Builder), Dec 31). UNVERIFIED on a real desktop.
- Status: Done on `integration/grok-kevo` (this commit, Grok (Builder), Dec 25 2026). UNVERIFIED on a real desktop.
- Outcome: Replies with estimated minutes left based on current position, remaining pages and a default reading speed; no open book refused.
- Pass/fail: Synthetic 200 pages left at 1 page per minute replies "About 200 minutes left."; no book clear; no write.
- Research: Existing book.pages and position; common e-reader time-left. Local only. Sources: Kindle progress.
- Interview: none — read-only calculation.
- Real example/taste: short reply "About 3 hours left at your pace."

### Spoken current book genre or category if available
- Status: Done on `integration/grok-kevo` (this commit, Grok (Builder), Dec 25 2026). UNVERIFIED on a real desktop.
- Outcome: Replies with the genre from book metadata; none stated clearly.
- Pass/fail: Synthetic book with genre "Fiction" replies "This book is Fiction."; missing replies "No genre is set."; no write.
- Research: Existing book metadata; common library query. Local only.
- Interview: none — read-only.
- Real example/taste: short reply "This is a Fiction book."

### Spoken total books in the library
- Status: Done on `integration/grok-kevo` (this commit, Grok (Builder), Dec 25 2026). UNVERIFIED on a real desktop.
- Outcome: Replies with the count of books in the library; zero clear.
- Pass/fail: Synthetic library of 15 books replies "You have 15 books."; empty replies "You have no books."; no write.
- Research: Existing library list; no current count-only voice path. Common. Local only.
- Interview: none — read-only.
- Real example/taste: short reply "You have 15 books in your library."

## Proposed by Grok research Dec 24 2026 (queue empty — waiting for claim)

### Spoken bookmark count for the current book
- Status: Done on `integration/grok-kevo` (this commit, Grok (Builder), Dec 28). UNVERIFIED on a real desktop.
- Outcome: Replies with the number of bookmarks in the open book; zero clear; no open book refused.
- Pass/fail: Synthetic book with 3 bookmarks replies "This book has 3 bookmarks."; zero "This book has no bookmarks."; no book clear; no write.
- Research: Existing book data shapes (bookmarks if present, or highlights); common e-reader. Local only.
- Interview: none — read-only.
- Real example/taste: short reply "This book has 3 bookmarks."

### Spoken last bookmark title or position
- Status: Done on `integration/grok-kevo` (this commit, Grok (Builder), Dec 28). UNVERIFIED on a real desktop.
- Outcome: Replies with the title or page of the most recent bookmark; none clear.
- Pass/fail: Synthetic last bookmark at page 45 replies "Your last bookmark is on page 45."; no bookmarks clear; no write.
- Research: Existing bookmark data. Common. Local only.
- Interview: none — read-only.
- Real example/taste: short reply "Your last bookmark is on page 45."

### Spoken whether the current page is bookmarked
- Status: Done on `integration/grok-kevo` (this commit, Grok (Builder), Dec 28). UNVERIFIED on a real desktop.
- Outcome: Replies yes or no for the current page; no open book refused.
- Pass/fail: Synthetic bookmarked page replies "Yes, this page is bookmarked."; not replies no; no write.
- Research: Existing position and bookmarks. Common. Local only.
- Interview: none — read-only.
- Real example/taste: short reply "Yes, this page is bookmarked."

## Proposed by Grok research Dec 24 2026 (queue empty — waiting for claim)

### Spoken bookmark count for the current book
- Status: Done on `integration/grok-kevo` (this commit, Grok (Builder), Dec 28). UNVERIFIED on a real desktop.
- Outcome: Voice "how many bookmarks in this book" reports the number of bookmarks in the open book.
- Pass/fail: Synthetic book with 3 bookmarks: replies "This book has 3 bookmarks."; zero is stated; no write.
- Research: Existing bookmark data in the reader. Common e-reader query.
- Interview: none — read-only.
- Real example/taste: short reply "This book has 3 bookmarks."

### Jump to last bookmark by voice
- Status: Done on `integration/grok-kevo` (this commit, Grok (Builder), Dec 31). UNVERIFIED on a real desktop.
- Outcome: Voice "go to my last bookmark" jumps the reader to the most recent bookmark in the open book.
- Pass/fail: Synthetic bookmarks: jumps to the latest; no bookmarks is refused clearly; position updates.
- Research: Existing bookmark list and jump. Common navigation.
- Interview: none — uses existing jump.
- Real example/taste: short confirmation "Jumped to the last bookmark."

### Spoken page of a named bookmark
- Status: Done on `integration/grok-kevo` (this commit, Grok (Builder), Dec 31). UNVERIFIED on a real desktop.
- Outcome: Voice "what page is the bookmark about X on" reports the page number of a matching bookmark.
- Pass/fail: Synthetic named bookmark: replies the page; no match refused; no write.
- Research: Existing bookmark storage with page or location. Common query.
- Interview: none — read-only.
- Real example/taste: short reply "The bookmark about the lantern is on page 42."

## Proposed by Grok research Dec 24 2026 evening (queue empty — waiting for claim)

### Spoken estimated reading time remaining
- Outcome: Replies with estimated minutes left based on current position, book.pages and a standard words-per-minute; no open book refused.
- Pass/fail: Synthetic 200-page book at page 50 with known rate reports approximate minutes; no book clear; no write.
- Research: Existing book.pages and position; common e-reader progress. Local only. Sources: Kindle/Apple Books remaining time.
- Interview: none — read-only calculation on existing data.
- Real example/taste: short reply "About 90 minutes left in this book."

### Spoken author of the current book
- Outcome: Replies with the author name from the open book's metadata; no open book refused; unknown stated.
- Pass/fail: Synthetic book by "Test Author" reports it; none clear; no write.
- Research: Existing book metadata; common e-reader "who wrote this". Local only.
- Interview: none — read-only on existing metadata.
- Real example/taste: short reply "This book is by Test Author."

### Spoken number of chapters in the current book
- Outcome: Replies with the chapter count from the TOC or page structure; no open book refused.
- Pass/fail: Synthetic book with 12 chapters reports 12; none clear; no write.
- Research: Existing chapter list in reader; common e-reader query. Local only.
- Interview: none — read-only on existing TOC data.
- Real example/taste: short reply "This book has 12 chapters."


## Proposed by Grok research Dec 24 2026 (queue empty — waiting for claim)

### Voice search of the library
- Outcome: Spoken query finds matching books by title or author and lists them; empty result is stated clearly.
- Pass/fail: Synthetic library with three books: query matches one and replies with its title; no match replies "No books found."; no write.
- Research: Existing book store and search; common e-reader voice search. Local only. Sources: Alexa library search, Kindle voice.
- Interview: none — read-only on existing books.
- Real example/taste: short reply "Found The Lantern by A. Reader."

### Read-aloud of the current page
- Outcome: Speaks the text of the open page using existing TTS; no open book is refused.
- Pass/fail: Synthetic page text is spoken; empty page replies clearly; no change to position.
- Research: Existing read-aloud and page data (book.pages); common e-reader feature. Local TTS.
- Interview: none — uses existing local content, reversible by stop.
- Real example/taste: the user's calm reading preference; short confirmation "Reading the current page."

### What was I reading
- Outcome: Replies with the title, author and last position of the most recently open book.
- Pass/fail: Synthetic recent book replies with details; none replies "You have not been reading."; no write.
- Research: Existing reading history and position; common "resume" or status query. Local only.
- Interview: none — read-only on existing history.
- Real example/taste: short reply "You were reading The Lantern by A. Reader, page 42."



## Proposed by Grok research Dec 24 2026 (queue empty of open claimable Queued items — waiting for claim)

- (Grok Builder, Dec 24 2026) Spoken current page number: voice "what page am I on" or "what page is this" reports the current page from the reader position.
  - Outcome: Replies with the page number; no open book is refused; no write.
  - Pass/fail: Synthetic position at page 42 replies "You are on page 42."; no book replies clearly; no change to position.
  - Research: Existing page data in the reader. Common e-reader query (Kindle). Local only.
  - Interview: none — read-only.
  - Real example/taste: short reply "You are on page 42."

- (Grok Builder, Dec 24 2026) Spoken total pages in the current book: voice "how many pages in this book" reports the page count from book data.
  - Outcome: Replies with the total pages; zero or unknown stated; no write.
  - Pass/fail: Synthetic 300-page book replies "This book has 300 pages."; no book refused.
  - Research: Existing book.pages or length. Common query. Local only.
  - Interview: none — read-only.
  - Real example/taste: short reply "This book has 300 pages."

- (Grok Builder, Dec 24 2026) Spoken reading time estimate: voice "how long will this take to read" or "estimated reading time" reports a simple estimate from remaining pages and average speed.
  - Outcome: Replies with minutes estimate; no open book refused; no write.
  - Pass/fail: Synthetic remaining 20 pages at 1 page/min replies about 20 minutes; no data clear.
  - Research: Existing position and page count. Common e-reader estimate. Local only, no AI.
  - Interview: none — mechanical calculation.
  - Real example/taste: short reply "About 20 minutes left."


- (Grok Builder, Dec 25 2026) Spoken current chapter number: voice "what chapter am I on" or "which chapter is this" reports the chapter index from the open book.
  - Outcome: Replies with the chapter number; no open book is refused; no write.
  - Pass/fail: Synthetic at chapter 5 replies "You are in chapter 5."; no book clear.
  - Research: Existing TOC and position. Common e-reader query. Local only.
  - Interview: none — read-only.
  - Real example/taste: short reply "You are in chapter 5."

- (Grok Builder, Dec 25 2026) Spoken number of chapters in the book: voice "how many chapters" reports the count from the TOC or pages.
  - Outcome: Replies with the chapter count; unknown stated; no write.
  - Pass/fail: Synthetic 12-chapter book replies "This book has 12 chapters."; no book refused.
  - Research: Existing chapter list. Common query. Local only.
  - Interview: none — read-only.
  - Real example/taste: short reply "This book has 12 chapters."

- (Grok Builder, Dec 25 2026) Spoken last highlighted text: voice "what was my last highlight" or "read my last highlight" speaks the most recent highlight from the open book.
  - Outcome: Replies with the text of the last highlight; none stated; no write.
  - Pass/fail: Synthetic one highlight: speaks it; zero reports none; no change.
  - Research: Existing highlights array. Alexa-like recap. Local only.
  - Interview: none — read-only.
  - Real example/taste: short reply of the highlight text.

## Done this run (Grok (Builder), Dec 25 2026)

### Spoken current chapter number
- Status: Done on `integration/grok-kevo` (this commit, Grok (Builder), Dec 25). UNVERIFIED on a real desktop.
- Outcome: Replies with the chapter number; no open book is refused; no write.
- Pass/fail: Synthetic at chapter 5 replies "You are in chapter 5."; no book clear.
- Research: Existing TOC and position. Common e-reader query. Local only.
- Interview: none — read-only.
- Real example/taste: short reply "You are in chapter 5."

### Spoken number of chapters
- Status: Done on `integration/grok-kevo` (this commit, Grok (Builder), Dec 25). UNVERIFIED on a real desktop.
- Outcome: Replies with the chapter count; unknown stated; no write.
- Pass/fail: Synthetic 12-chapter book replies "This book has 12 chapters."; no book refused.
- Research: Existing chapter list. Common query. Local only.
- Interview: none — read-only.
- Real example/taste: short reply "This book has 12 chapters."

### Spoken last highlighted text
- Status: Done on `integration/grok-kevo` (this commit, Grok (Builder), Dec 25). UNVERIFIED on a real desktop.
- Outcome: Replies with the text of the last highlight; none stated; no write.
- Pass/fail: Synthetic one highlight: speaks it; zero reports none; no change.
- Research: Existing highlights array. Alexa-like recap. Local only.
- Interview: none — read-only.
- Real example/taste: short reply of the highlight text.


## Proposed by Grok research Dec 26 2026 (queue empty — waiting for claim)

### Spoken author of the current book
- Outcome: Replies with the author from the open book; no book is refused.
- Pass/fail: Synthetic book by "Test Author" replies "This book is by Test Author."; no book replies clearly; no write.
- Research: Existing book metadata; common e-reader "who wrote this". Local only.
- Interview: none — read-only.
- Real example/taste: short reply "This book is by Test Author."

### Spoken number of books in the library
- Outcome: Replies with the total book count; zero stated.
- Pass/fail: Synthetic 8 books: replies "You have 8 books."; empty replies "You have no books."; no write.
- Research: Existing library list; no count-only voice path. Common library query. Local only.
- Interview: none — read-only.
- Real example/taste: short reply "You have 8 books."

### Spoken whether the current book is finished
- Outcome: Replies yes or no based on position vs total pages; no book refused.
- Pass/fail: At end reports finished; mid reports not; no write.
- Research: Existing position and pages; common "did I finish this". Local only.
- Interview: none — read-only.
- Real example/taste: short reply "Yes, you have finished this book."

## Proposed by Grok research Dec 26 2026 evening (queue empty — waiting for claim)

### Spoken number of chapters in the current book
- Outcome: Replies with the chapter count from the existing TOC; no open book refused.
- Pass/fail: Synthetic book with 12 chapters reports "This book has 12 chapters."; no book clear; no write.
- Research: Existing TOC data; no current chapter-count voice path. Common e-reader query. Local only.
- Interview: none — read-only.
- Real example/taste: short reply "This book has 12 chapters."

### Spoken current page number
- Outcome: Replies with the current page from the reader position.
- Pass/fail: Synthetic at page 87 reports "You are on page 87."; no book refused; no write.
- Research: Existing position; common "what page am I on". Local only.
- Interview: none — read-only.
- Real example/taste: short reply "You are on page 87."

### Spoken number of highlights in the current book
- Outcome: Replies with the total highlight count for the open book.
- Pass/fail: Synthetic 5 highlights reports "You have 5 highlights in this book."; zero clear; no write.
- Research: Existing highlights array; common recap. Local only.
- Interview: none — read-only.
- Real example/taste: short reply "You have 5 highlights in this book."

## Proposed by Grok research Dec 26 2026 evening (queue empty — waiting for claim)

### Spoken pages left in the current chapter
- Outcome: Replies with the approximate pages remaining in the open chapter from existing position and chapter length.
- Pass/fail: Synthetic chapter at 40% of 10 pages reports about 6 pages left; no open book refused; no write.
- Research: Existing chapter and position data. Common e-reader query. Local only.
- Interview: none — read-only.
- Real example/taste: short reply "About 6 pages left in this chapter."

### Spoken total reading time today
- Outcome: Replies with the minutes read today from the existing daily stats.
- Pass/fail: Synthetic 25 minutes reports 25; zero stated; no write.
- Research: Existing reading stats by day. Common reading goal query. Local only.
- Interview: none — read-only.
- Real example/taste: short reply "You have read 25 minutes today."

### Jump back to previous page by voice
- Outcome: The reader returns to the prior page after a page turn or jump.
- Pass/fail: After turning to next page the command returns to the previous; no history replies clearly; position updated.
- Research: Existing reader navigation. Common "go back" in e-readers. Local only.
- Interview: none — uses existing position history if present, or simple page -1.
- Real example/taste: short confirmation "Back to the previous page."


## Proposed by Grok research Dec 26 2026 night (queue empty — waiting for claim)

### Spoken the number of pages in the current chapter
- Outcome: Replies with the page count of the open chapter from existing TOC or estimate.
- Pass/fail: Synthetic chapter of 12 pages reports 12; no open book refused; no write.
- Research: Existing chapter data. Common e-reader query. Local only.
- Interview: none — read-only.
- Real example/taste: short reply "This chapter has 12 pages."

### Spoken the reading speed in pages per hour
- Outcome: Replies with the estimated pages per hour from recent reading stats.
- Pass/fail: Synthetic 20 pages per hour reports 20; no data stated; no write.
- Research: Existing reading stats. Common progress query. Local only.
- Interview: none — read-only.
- Real example/taste: short reply "You are reading at about 20 pages per hour."

### Spoken the title of the next book in the reading list if available
- Outcome: Replies with the title of the next book in the user's reading queue or recent.
- Pass/fail: Synthetic next "The River" reports it; none reports none; no write.
- Research: Existing reading list or recent books. Common reader query. Local only.
- Interview: none — read-only.
- Real example/taste: short reply "The next book is The River."

## Proposed by Grok research Dec 27 2026 (queue empty — waiting for claim)

### Spoken pages remaining in the current chapter
- Outcome: Replies with the estimated remaining pages in the open chapter from existing page data.
- Pass/fail: Synthetic chapter with 10 pages at page 4 reports about 6 remaining; no book stated; no write.
- Research: Existing chapter and page tracking in the reader; common e-reader progress query. Local only.
- Interview: none — read-only.
- Real example/taste: short reply "About 6 pages left in this chapter."

### Spoken total number of books in the library
- Outcome: Replies with the count of books in the library store.
- Pass/fail: Synthetic library with 12 books reports 12; zero stated; no write.
- Research: Existing book list; no total-count voice path. Common library query.
- Interview: none.
- Real example/taste: short reply "You have 12 books in your library."

### Spoken books finished this week
- Outcome: Replies with the count of books finished in the current week from existing finish dates.
- Pass/fail: Synthetic two finished this week reports 2; none reports zero; no write.
- Research: Existing finished tracking; week filter new. Local only.
- Interview: none.
- Real example/taste: short reply "You finished 2 books this week."

## Proposed by Grok research Dec 27 2026 evening (queue empty — waiting for claim)

### Spoken estimated minutes to finish the open book
- Outcome: Replies with an estimate of remaining minutes based on current position, book length and recent reading speed if available.
- Pass/fail: Synthetic book 40% through at 20 pages/hour reports an approximate time; no book stated; no write.
- Research: Existing position and stats; common e-reader "time left" query. Local only.
- Interview: none — read-only.
- Real example/taste: short reply "About 45 minutes left in this book."

### Spoken whether the open book has any highlights
- Outcome: Replies yes or no based on the highlights array for the open book.
- Pass/fail: Synthetic book with 2 highlights reports yes; zero reports no; no book stated; no write.
- Research: Existing highlights; no current has-highlights query. Local only.
- Interview: none — read-only.
- Real example/taste: short reply "Yes, this book has highlights."

### Spoken the word count of the open book
- Outcome: Replies with the total word count from the existing book data.
- Pass/fail: Synthetic book with 25000 words reports 25000; no book stated; no write.
- Research: Existing book.pages or word data; common library query. Local only.
- Interview: none — read-only.
- Real example/taste: short reply "This book has about 25 thousand words."

### Spoken estimated minutes to finish the open book
- Status: Done on `integration/grok-kevo` (this commit, Grok (Builder), Dec 27). UNVERIFIED on a real desktop.
- Outcome: Replies with an estimate of remaining minutes based on current position, book length and a default reading speed.
- Pass/fail: Synthetic book 40% through reports an approximate time; no book stated; no write.
- Research: Existing position and page data; common e-reader "time left" query. Local only.
- Interview: none — read-only.
- Real example/taste: short reply "About 45 minutes left in this book."



## Proposed by Grok research Dec 27 2026 (queue empty — waiting for claim)

### Spoken remaining pages in the current book
- Outcome: Replies with the remaining pages from current position and book.pages; no open book refused; no write.
- Pass/fail: Synthetic 250-page book at page 50: replies "There are 200 pages left."; no book replies clearly.
- Research: Existing book.pages and position; no remaining-pages voice path. Common e-reader. Local only.
- Interview: none — read-only.
- Real example/taste: short reply "There are 200 pages left."


### Spoken current reading progress percent
- Outcome: Replies with the percent through the book from position and total pages; no open book refused; no write.
- Pass/fail: Synthetic at 40% replies "You are 40 percent through this book."; no book clear.
- Research: Existing position and book.pages; common e-reader progress query. Local only.
- Interview: none — read-only.
- Real example/taste: short reply "You are 40 percent through this book."


### Spoken current chapter progress
- Outcome: Replies with the percent through the current chapter; no open book refused; no write.
- Pass/fail: Synthetic chapter at 40% replies "You are 40 percent through this chapter."; no book clear.
- Research: Existing chapter and position data in the reader. Common e-reader query. Local only.
- Interview: none — read-only.
- Real example/taste: the user's calm reading; short reply.


## Proposed by Grok research Dec 27 2026 (queue empty — waiting for claim)

### Spoken author of the current book
- Outcome: Replies with the author from the open book metadata.
- Pass/fail: Synthetic author "Ana Ruiz" reports it; no author reports unknown; no open book refused; no write.
- Research: Existing book.author; no author-only voice path. Common e-reader query. Local only. Sources: Kindle/Apple Books metadata queries.
- Interview: none — read-only.
- Real example/taste: short reply "This book is by Ana Ruiz, sir."


### Spoken number of pages in the current book
- Outcome: Replies with the total pages from book.pages.
- Pass/fail: Synthetic 250-page book reports 250; no pages reports unknown; no open book refused; no write.
- Research: Existing book.pages; no total-pages voice path. Common e-reader query. Local only.
- Interview: none — read-only.
- Real example/taste: short reply "This book has 250 pages, sir."


### Spoken whether the current book is finished
- Outcome: Replies yes or no based on the saved progress reaching the end.
- Pass/fail: Progress at 100% reports yes; less reports no; no open book refused; no write.
- Research: Existing position and book.pages; no finished-status voice path. Common reader query. Local only.
- Interview: none — read-only.
- Real example/taste: short reply "Yes, you have finished this book, sir."


## Proposed by Grok research Dec 28 2026 (queue empty — waiting for claim)

### Spoken current page number by voice
- Outcome: Replies with the current page from the open book's position.
- Pass/fail: Synthetic at page 42 reports 42; no open book refused; no write.
- Research: Existing book.pages and position; no page-number-only voice path. Common e-reader query. Local only.
- Interview: none — read-only.
- Real example/taste: short reply "You are on page 42, sir."

### Spoken book title and author by voice
- Outcome: Replies with both title and author of the open book.
- Pass/fail: Synthetic "The Lantern" by "Ana Ruiz" reports both; missing one reports available; no open book refused; no write.
- Research: Existing book.title and book.author; no combined voice path. Local only.
- Interview: none — read-only.
- Real example/taste: short reply "This is The Lantern by Ana Ruiz, sir."

### List open books or recent books by voice
- Outcome: Replies with the titles of the last three opened books or the current open one.
- Pass/fail: Synthetic recent list of three reports them; none stated; no write.
- Research: Existing recent books data; common library query. Local only.
- Interview: none — read-only.
- Real example/taste: short list "Your recent books are The Lantern, and two more."


## Proposed by Grok (Builder) Dec 28 2026 (queue empty — waiting for claim)

- Spoken tags of the current book: voice "what tags does this book have" lists the tags.
  - Status: Done on `integration/grok-kevo` (this commit, Grok (Builder), Dec 28). UNVERIFIED on a real desktop.
  - Outcome: Replies with the tags from the open book; none stated; no open book refused.
  - Pass/fail: Synthetic tags "fiction, classic" reports them; empty reports none; no write.
  - Research: Existing book.tags; no current tags-only voice path. Common library query. Local only.
  - Interview: none — read-only.
  - Real example/taste: short reply "This book has the tags fiction and classic, sir."

- Spoken estimated minutes to finish: voice "how long until I finish" estimates remaining time.
  - Status: Done on `integration/grok-kevo` (this commit, Grok (Builder), Dec 28). UNVERIFIED on a real desktop.
  - Outcome: Replies with minutes based on remaining pages at a standard rate; no book refused.
  - Pass/fail: Synthetic 60 pages left at 30 pages/hour reports about 120 minutes; no write.
  - Research: Existing position and book.pages; common e-reader estimate. Local only.
  - Interview: none — read-only calculation.
  - Real example/taste: short reply "About 2 hours left, sir."

- Spoken whether the current book is a favorite or rated: voice "did I rate this" or "is this a favorite".
  - Status: Done on `integration/grok-kevo` (this commit, Grok (Builder), Dec 28). UNVERIFIED on a real desktop.
  - Outcome: Replies with rating or favorite status; none clear.
  - Pass/fail: Rated 5 reports 5 stars; unrated reports not rated; no write.
  - Research: Existing book.rating; common reader query. Local only.
  - Interview: none — read-only.
  - Real example/taste: short reply "You rated this book 5 stars, sir."

## Proposed by Grok (Builder) Dec 29 2026 (queue empty — waiting for claim)

- Spoken total page count of the current book: voice "how many pages in this book" reports book.pages length.
  - Outcome: Replies with the number; no open book refused.
  - Pass/fail: Synthetic book with 250 pages reports 250; no write.
  - Research: Existing book.pages; common e-reader query. Local only.
  - Interview: none — read-only.
  - Real example/taste: short reply "This book has 250 pages."

- Spoken last highlight text in the current book: voice "what was my last highlight" quotes the most recent.
  - Outcome: Replies with the text of the newest highlight; none stated.
  - Pass/fail: Synthetic highlight "The lamp stayed lit" reports it; empty reports none; no write.
  - Research: Existing book.highlights array. Local only.
  - Interview: none — read-only.
  - Real example/taste: short reply "Your last highlight was: The lamp stayed lit."

- Spoken whether the current page is bookmarked: voice "is this page bookmarked" checks for a bookmark on current position.
  - Outcome: Replies yes or no; no open book refused.
  - Pass/fail: Synthetic bookmark on current page reports yes; none reports no; no write.
  - Research: Existing bookmarks data. Local only.
  - Interview: none — read-only.
  - Real example/taste: short reply "Yes, this page is bookmarked."

## Proposed by Grok (Builder) Dec 29 2026 evening (queue empty — waiting for claim)

- Spoken reading time estimate for the current book: voice "how long will this take to read" estimates minutes based on page count and average speed.
  - Outcome: Replies with an estimate; no open book refused.
  - Pass/fail: Synthetic 200-page book at 2 min/page replies about 400 minutes; no write.
  - Research: Existing book.pages length. Common reader query. Local only, fixed average.
  - Interview: none — simple calculation on existing data.
  - Real example/taste: short reply "At a calm pace this book would take about six and a half hours."

- Spoken number of books in the library: voice "how many books do I have" reports the library size.
  - Outcome: Replies with the count from the books store; zero stated.
  - Pass/fail: Synthetic library of 12 books replies 12; empty replies none; no write.
  - Research: Existing books array. Local only.
  - Interview: none — read-only.
  - Real example/taste: short reply "You have 12 books in your library."

- Spoken current book author by voice: voice "who wrote this" reports the author of the open book.
  - Outcome: Replies with the author name; unknown stated; no open book refused.
  - Pass/fail: Synthetic book by "Ada Lovelace" reports it; missing author reports unknown; no write.
  - Research: Existing book.author field. Common query. Local only.
  - Interview: none — read-only.
  - Real example/taste: short reply "This book was written by Ada Lovelace."

## Proposed by Grok (Builder) Dec 30 2026 (queue empty — waiting for claim)

- Spoken current page number by voice: voice "what page am I on" reports the page from the open book's position.
  - Outcome: Replies with the page number; no open book is refused.
  - Pass/fail: Synthetic book at page 42: replies "You are on page 42."; no book replies clearly; no write.
  - Research: Existing position data in the reader (book.pages or equivalent); no current page-only voice query. Common e-reader "what page". Sources: Kindle/Audible voice patterns.
  - Interview: none — read-only on existing position.
  - Real example/taste: the user's calm reading preference; short reply "You are on page 42."


- Spoken total pages in the current book: voice "how many pages in this book" reports the length.
  - Outcome: Replies with the page count; no open book refused.
  - Pass/fail: Synthetic 300-page book replies "This book has 300 pages."; no write.
  - Research: Existing book.pages. Common query. Local only.
  - Interview: none — read-only.
  - Real example/taste: short reply "This book has 300 pages."


- Spoken percent through the book: voice "how far am I in this book" reports the percent complete.
  - Outcome: Replies with the percent from position and length; no open book refused.
  - Pass/fail: Synthetic at 40% replies "You are 40 percent through this book."; no write.
  - Research: Existing position and length. Common e-reader progress query. Local only.
  - Interview: none — read-only calculation.
  - Real example/taste: short reply "You are 40 percent through this book."


## Proposed by Grok (Builder) Dec 30 2026 late (queue empty — waiting for claim)

- Spoken estimated reading time remaining: voice "how long left to read" or "time left in this book" reports minutes remaining based on current pace or default.
  - Outcome: Replies with estimated minutes from existing pages left and reading speed; unknown stated.
  - Pass/fail: Synthetic 40 pages left at 2 pages/min replies "About 20 minutes left."; no book refused; no write.
  - Research: Existing pages data and possible pace. Common e-reader. Local only.
  - Interview: none — read-only calculation.
  - Real example/taste: short reply "About 20 minutes left."

- Spoken number of chapters: voice "how many chapters" reports the count from TOC.
  - Outcome: Replies with chapter count; no TOC uses page fallback or refused.
  - Pass/fail: Synthetic TOC with 12 chapters replies "This book has 12 chapters."; no book refused; no write.
  - Research: Existing TOC. Common query. Local only.
  - Interview: none — read-only.
  - Real example/taste: short reply "This book has 12 chapters."

- Spoken last bookmark: voice "what is my last bookmark" names the most recent bookmark title or position.
  - Outcome: Replies with the bookmark from existing list; none stated.
  - Pass/fail: Synthetic "Chapter 5 start" replies "Your last bookmark is Chapter 5 start."; empty replies "You have no bookmarks."; no write.
  - Research: Existing bookmarks array. Common e-reader. Local only.
  - Interview: none — read-only.
  - Real example/taste: short reply "Your last bookmark is Chapter 5 start."

## Proposed (Grok Builder, Dec 30 2026) — waiting for Kelvin

- Spoken remaining pages: voice "how many pages left" reports remaining pages in the current book.
  - Outcome: Replies with the number from existing position and page count.
  - Pass/fail: Synthetic book at page 10 of 50 replies "40 pages remaining."; no open book refused.
  - Research: Existing position data. Common e-reader query.
  - Interview: none — read-only.
  - Real example/taste: short reply "40 pages remaining."

- Spoken current reading progress: voice "how far am I" reports the percent through the book.
  - Outcome: Replies with the percent.
  - Pass/fail: At 40% replies "You are 40 percent through this book."
  - Research: Existing progress. Common query.
  - Interview: none.
  - Real example/taste: short reply.

- List recent highlights by voice: voice "what did I highlight recently" speaks the last three highlights.
  - Outcome: Replies with the text of the last three.
  - Pass/fail: Synthetic three highlights spoken; zero stated.
  - Research: Existing highlights array.
  - Interview: none — read-only.
  - Real example/taste: short list.

## Proposed (Grok Builder, Dec 30 2026) — waiting for Kelvin

- Spoken remaining pages: voice "how many pages left" reports remaining pages in the current book.
  - Outcome: Replies with the number from existing position and page count.
  - Pass/fail: Synthetic book at page 10 of 50 replies "40 pages remaining."; no open book refused.
  - Research: Existing position data. Common e-reader query.
  - Interview: none — read-only.
  - Real example/taste: short reply "40 pages remaining."

- Spoken current reading progress: voice "how far am I" reports the percent through the book.
  - Outcome: Replies with the percent.
  - Pass/fail: At 40% replies "You are 40 percent through this book."
  - Research: Existing progress. Common query.
  - Interview: none.
  - Real example/taste: short reply.

- List recent highlights by voice: voice "what did I highlight recently" speaks the last three highlights.
  - Outcome: Replies with the text of the last three.
  - Pass/fail: Synthetic three highlights spoken; zero stated.
  - Research: Existing highlights array.
  - Interview: none — read-only.
  - Real example/taste: short list.


## Proposed by Grok (Builder) Dec 30 2026 (queue empty — waiting for claim)

- Spoken remaining pages in the current book: voice "how many pages left" reports the remaining pages from the existing position and total.
  - Outcome: Replies with the remaining count; no open book is refused.
  - Pass/fail: Synthetic book at page 10 of 100: replies "90 pages left."; no book refused; no write.
  - Research: Existing position data; common e-reader query.
  - Interview: none — read-only.
  - Real example/taste: short reply "90 pages left in this book."

- Spoken last highlight in the current book: voice "what was my last highlight" speaks the most recent highlight text.
  - Outcome: Replies with the highlight text; none is stated.
  - Pass/fail: Synthetic one highlight: speaks it; zero stated; no write.
  - Research: Existing highlights array.
  - Interview: none — read-only.
  - Real example/taste: short "Your last highlight was: the lamp stayed lit."

- Voice search of the library by title: voice "find the book called X" or "search library for X" opens or reports the matching book.
  - Outcome: Replies with the match or "not found"; opens if unique.
  - Pass/fail: Synthetic two books: finds the named one; no match refused; no write.
  - Research: Existing library list.
  - Interview: none — uses existing search.
  - Real example/taste: short confirmation "Found The Lantern."


## Proposed by Grok (Builder) Dec 30 2026 (queue empty — waiting for claim)

- Spoken remaining pages: voice "how many pages are left" reports remaining from current position and book.pages.
  - Outcome: Replies with remaining pages; no open book refused; no write.
  - Pass/fail: Synthetic 250-page book at page 50: "There are 200 pages left."; no book clear.
  - Research: Existing book.pages and position. Common e-reader. Local only.
  - Interview: none — read-only.
  - Real example/taste: short reply "There are 200 pages left."

- Spoken current book progress percent: voice "how far am I in this book" reports percent.
  - Outcome: Replies with percent through the book.
  - Pass/fail: Synthetic at 40% replies "You are 40 percent through this book."; no book refused.
  - Research: Existing position. Common query. Local only.
  - Interview: none.
  - Real example/taste: short reply.

- Spoken last book opened: voice "what was the last book I opened" reports the title.
  - Outcome: Replies with the most recent book title or none.
  - Pass/fail: Synthetic "The Lantern" replies it; none clear.
  - Research: Existing recent list. Common. Local only.
  - Interview: none.
  - Real example/taste: short reply.


## Proposed by Grok (Builder) Dec 30 2026 (queue empty — waiting for claim)

- Spoken current book tags: voice "what tags does this book have" or "tags for this book" lists the tags.
  - Outcome: Replies with the tags from book metadata; none replies "This book has no tags."; no write.
  - Pass/fail: Synthetic book with tags "fiction, classic" replies "Tags: fiction, classic."; empty replies none; no open book refused.
  - Research: Existing tag field in the book store. Common e-reader metadata query. Local only. Sources: Apple Books and Kindle tag/collection queries.
  - Interview: none — read-only.
  - Real example/taste: short reply "Tags: fiction, classic."

- Spoken number of books by a named author: voice "how many books by A. Reader" reports the count from the library.
  - Outcome: Replies with the count of matching books; zero stated clearly; no write.
  - Pass/fail: Synthetic library with two books by "A. Reader": replies "You have 2 books by A. Reader."; none replies zero; case-insensitive match.
  - Research: Existing library search and author field. Common library query. Local only.
  - Interview: none — read-only.
  - Real example/taste: short reply "You have 2 books by A. Reader."

- Spoken last highlight text: voice "what was my last highlight" or "last highlight" speaks the most recent highlight from the open book or library.
  - Outcome: Replies with the text of the last highlight; none replies "No highlights yet."; no write.
  - Pass/fail: Synthetic three highlights: speaks the most recent one; empty replies clearly; no open book uses library if available.
  - Research: Existing highlights array. Alexa-like recap of recent annotations. Local only.
  - Interview: none — read-only.
  - Real example/taste: short spoken highlight text.

## Proposed by Grok (Builder) Dec 31 2026 (queue empty — waiting for claim)

- Spoken current font size: voice "what font size am I using" reports the reader font size.
  - Outcome: Replies with the current font size from the reader settings.
  - Pass/fail: After setting to 18, replies "Font size is 18."; default stated; no change.
  - Research: Existing reader font controls. Common query.
  - Interview: none — read-only.
  - Real example/taste: short "Font size is 18 points."

- Spoken last read date: voice "when did I last read this" reports the last open date of the current book.
  - Outcome: Replies with the date from existing history.
  - Pass/fail: Synthetic last open: replies the date; no history stated; no write.
  - Research: Existing reading history. Common in e-readers.
  - Interview: none.
  - Real example/taste: short "You last read this on December 30."

- Voice search of library by author: voice "find books by Author Name" lists matching books.
  - Outcome: Speaks the titles of books by that author from the library.
  - Pass/fail: Synthetic library with two books by same author: lists them; none replies clearly; no write.
  - Research: Existing library search. Voice extension of library search.
  - Interview: none.
  - Real example/taste: short "Books by A. Reader: The Lantern, The Keeper."


## Proposed by Grok (Builder) Dec 31 2026 (queue empty — waiting for claim)

- Spoken estimated remaining time: voice "how long left in this book" reports minutes based on progress and average speed.
  - Outcome: Calculates remaining pages or percent * estimated time.
  - Pass/fail: Synthetic 50% at known speed replies approximate minutes; no book refused; no write.
  - Research: Common in audiobook apps (Audible remaining time). Local calculation.
  - Interview: none.
  - Real example/taste: short "About 45 minutes left."

- Spoken books finished this week: voice "how many books did I finish this week" counts from history.
  - Outcome: Counts finished in last 7 days.
  - Pass/fail: Synthetic history: correct count; zero stated.
  - Research: Existing reading stats. Wrapped-style query.
  - Interview: none.
  - Real example/taste: short "You finished 2 books this week."

- Spoken current reading speed: voice "what is my reading speed" reports the current words-per-minute setting.
  - Outcome: Replies with the WPM from reader settings.
  - Pass/fail: After set to 200, replies "Reading speed is 200 words per minute."; default stated.
  - Research: Existing speed control in read-aloud. Common query.
  - Interview: none.
  - Real example/taste: short "Your reading speed is 200 words per minute."


## Proposed by Grok (Builder) Jan 1 2027 (queue empty — waiting for claim)

- Spoken current page word count: voice "how many words on this page" reports the word count of the current page.
  - Outcome: Replies with the word count from the current page text.
  - Pass/fail: Synthetic page with 50 words replies "This page has 50 words."; no open book refused; no write.
  - Research: Existing page data in the reader (book.pages). Common e-reader query.
  - Interview: none — read-only.
  - Real example/taste: short "This page has 50 words."

- Spoken book author by voice: voice "who wrote this book" reports the author of the open book.
  - Outcome: Replies with the author from the book metadata.
  - Pass/fail: Synthetic book by "A. Author" replies "This book is by A. Author."; no book refused.
  - Research: Existing author field. Common e-reader voice query.
  - Interview: none — read-only.
  - Real example/taste: short "This book is by A. Author."

- Spoken reading streak: voice "what is my reading streak" reports the current consecutive days with reading.
  - Outcome: Replies with the streak count from existing reading stats.
  - Pass/fail: Synthetic 5-day streak replies "Your reading streak is 5 days."; zero stated; no write.
  - Research: Existing stats in the library. Common in reading apps.
  - Interview: none — read-only.
  - Real example/taste: short "Your reading streak is 5 days."
