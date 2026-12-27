# Changelog

## Unreleased

- Add by link — re-voice shelf: paste a book link and get a plain verdict plus the honest route. Public-domain Gutenberg / Standard Ebooks editions (and Archive text only when the user confirms public-domain or openly-licensed rights) download through the existing narrow catalog proxy, with per-visit consent, straight into the encrypted library, where the reader's narrator is the Read & Listen player (speed, sleep timer, follow-text). YouTube and store links are never ripped or transcribed — the panel offers the legal routes instead (public-domain edition, a copy the user owns, LibriVox human narration, transcribing the user's own recording on their own computer). Jobs carry rights, a voice choice with its truth label (device voice named as such, pack samples preview-only, clones labelled, pre-rendered chapters by receipt), Fetching/Downloading/Making/Ready status, clip notes and a car-size mode, and export a job package for the user's computer pipeline; jobs are sealed with the library key, never plain storage. Adopted Dec 27, 2026 from studying a free-Audible-clone video (patterns only; no code, content or books copied, nothing ripped). Lazy-loaded; desktop keep-awake now also loads on first reader open instead of every start, so eager JS is smaller than before this change. Covered by `work/tests/link-audiobook.cjs`. Device/ears UNVERIFIED; no release in this change. Download-to-library now requires the import's own saved/duplicate receipt before a job may be marked ready; a declined, busy, or failed import, or a shelf save failure, is reported plainly and never claimed as in-library.

- Update prompt can now finish the job: when a newer stable release exists, the launch notice and the manual check both carry a "Get the update" link to that exact version's GitHub release page (the only new page the shells may open in the system browser; asset and other-repo links stay blocked), and the copy says plainly to install over this app and never uninstall first, because uninstalling deletes the on-device library. A long-running app also rechecks when it regains focus (desktop) or resumes (Android), at most every 6 hours, so a release published while the app sat open still prompts; still one metadata-only request, no polling, nothing downloaded or installed by the app. A draft or prerelease never prompts. Covered by `work/tests/update-check.cjs`, `update-check-browser.cjs` and `external-links.cjs`. Device UNVERIFIED; no release in this change.

- Offline survival library (sidebar → "Offline survival library"): guides-first planner/browser for manuals, books, videos, encyclopedias and maps the user owns or may legally keep — pack tiers (Pocket ~2 GB, Small ~7.7 GB, Medium ~67.5 GB, All ~387.9 GB) sized to free space after a user-picked region map pack (replace, never merge; location never detected), add-on packs, a headroom reserve, and a 4B-class local-AI catalogue (Gemma 4B default, Qwen3 1.7B small, or search-only; a 26B/~17 GB model does not fit an 8 GB laptop or phone and is not offered). Catalogue entries carry kind/topic/size/pages/source/licence/SHA-256 and saved video moments; gaps are named per topic; answers are extractive with title/page/timestamp citations and refuse plainly when no source covers the question; manifest export/import and a verify-then-swap checklist included. Adopted Dec 26, 2026 from studying Lastbook (patterns only; no code, content or packs copied, nothing downloaded from it) — this app downloads nothing and bundles no survival content. Lazy-loaded; covered by `work/tests/survival-library.cjs`. Device UNVERIFIED; no release in this change.
- Reader: "Next highlight" / "Previous highlight" in Bookmarks, highlights & notes walk this book's highlights in reading order (chapter/page, then paragraph), wrapping at the ends and announcing "Highlight N of M". Jumps reuse the saved-place jump (return point kept, narration stopped). Covered by `work/tests/next-highlight.cjs`. Device UNVERIFIED; no release in this change.


- Offline-ready check ("Am I ready offline?"): the app now verifies every book's local record on this device and gives one plain verdict — how many books are ready offline, how much space they take here, and the gaps to fix while internet still works (no local file size, page count or read-aloud excerpt recorded), ending with a Wi-Fi-off test reminder. Adopted from a Dec 26, 2026 Lastbook video study (download and verify before you need it; name gaps, never hide them), built originally for this library; nothing downloaded, no account, no network. The checker lazy-loads on first use and app.js shrank by 332 bytes net, so the eager-JS budget improves. Covered by `work/tests/offline-ready.cjs`. Device UNVERIFIED; no release in this change.
- Library inbox keeps the current unlocked owner and exact confirmed record, preserves edits to the follow-up draft during refresh, and recognizes unopened imported books without a progress record. Installed-device verification remains outstanding.
- Dictionary: delayed word and sentence definitions stay bound to the current unlocked reader, and close, chapter changes or locking clear stale result UI. Covered by `work/tests/dictionary-owner-browser.cjs`. Installed-device behavior UNVERIFIED; no release in this change.

- Free book catalogs: optional LibriVox audiobook-title metadata search (20 results) opens supported official recording pages, never downloads or plays audio here. Search requires visit consent; the catalog parser loads on demand. Device UNVERIFIED.





- Listen-first board in Narration jobs: each job now says plainly whether listening can start, how many chapters are ready in an unbroken row (with estimated listening minutes at 150 words a minute), which chapters to render next and in what order, and whether rendering will keep up — at the measured pace it usually will not, so the board says to expect a wait or render ahead instead of implying live catch-up. A ready chapter beyond a gap does not extend the buffer, estimates are labelled estimates, and the exported job package carries the same render order. Board also shows progress (ready/total chapters, % of words, receipt-verified only) and the stall chapter/minute estimate; comment/string trims keep eager JS inside the 1,080,000-byte budget (1,079,993). Covered by `work/tests/listen-first-board.cjs` + performance-budget. Device/ears UNVERIFIED; no release in this change.
- Pack voice notices now show the complete preview-only Read/Resume guidance in narrow and desktop readers. When a saved live pack voice is retired, the reader names the selected fallback or says no offline narrator is available; sample previews and narration engines are unchanged.

- Optional reading due date in Book details. Continue reading and Book details show the date and, when the existing reading estimate is available, about how many minutes per day remain through the due day. The date calculation loads only for a dated book from the local package; delayed results cannot cross lock or book changes. No reminders, renewal actions or external network calls. Covered by `work/tests/library-reading-due-browser.cjs`. Device UNVERIFIED; no release in this change.
- Note & source integrity now clears receipts and drafts on changes, book close and library lock; checks and copy require the current unlocked reader. Source details use the actual open book, and quote/page flags use only relevant source cues with neutral reference-format wording. Both existing reader-note tools remain lazy.

- Pre-rendered audiobook player gains the listening extras the reader already had: bookmarks with their chapter title (jump/delete, kept in the sealed audiobook record), a sleep timer by chapters or minutes that fades the last 15 seconds, pauses, keeps your place and offers one-tap resume, a per-audiobook volume and keep-pitch-natural preset remembered with its speed (labelled honestly — this player cannot shift pitch on its own), a persistent chapter queue that plays queued chapters next and survives closing, and a waveform seek decoded locally from the file on this device (refused past a conservative decoded-memory budget or when the length is unknown, however small the file is on disk; chapter/bookmark jumps stay exact either way). The extras load on first play, not at startup. Receipt/narrator truth unchanged; nothing is uploaded. Covered by `work/tests/prerendered-player.cjs`. Device/ears UNVERIFIED; no release in this change.
- EPUB recall: optionally review up to three cited excerpts strictly before the current passage, without inferring what was actually read or heard. Reveals are local and cleared when the reader changes place or closes; no saved draft or network use. Device UNVERIFIED.

- Narration chunk scorecard (`work/prerender/scorecard.py`): score a
  pre-render chunk by chunk against its source text instead of trusting
  one chapter average, which hides fluent tail failures (a repeated or
  dropped sentence in a voice that still sounds right). Bands drawn
  before listening — clean under 5% word error, touch 5–15%, rebuild
  over 15% — with median, worst chunk, a rebuild-only-these queue, and
  a coverage check for chunks that silently stopped early. Exit 1 while
  any chunk is over the line. Covered by
  `work/tests/narration-scorecard.cjs`. Words only; voice identity
  remains the user's ears (#107/#108 open). No release in this change.
- Syllabus planner: locking clears the display and prevents stale requests from restoring old reading plans or writing into a reopened library. Explicit approval and sealed backup behavior stay unchanged. Synthetic lifecycle tests; device UNVERIFIED.

- Find a book for now: privately combine remaining page/time estimates and actual included/excluded tags, with up to three unfinished matches. No automatic reading status or metadata change; unknown estimates remain unknown. Optional explicit open is bound to the unlocked record. Local tests and desktop/mobile Chromium screenshots; device UNVERIFIED.





## 1.20.0 — 2026-12-25

- Offline share queue privacy fix (corrective, ships in 1.20.0): the store-and-forward queue no longer sits in plaintext local storage (title in the clear, author/progress/note in reversible Base64, readable while the library was locked). It is now sealed with the library key in the vault settings record, like the syllabus plan, and only readable while unlocked; an earlier plaintext queue is migrated into sealed storage once and the plain copy removed. Queue save failures (for example full storage) are now reported instead of claimed as success, saved queue entries can be reopened/copied (including numbered chunks), and Confirm receipt logs only the exact packet that was checked — editing the text after checking invalidates the preview. Covered by `work/tests/offline-share.cjs`. Device UNVERIFIED.

- Offline share packet & store-and-forward queue: make a tiny checksummed packet for one book (title, author, progress, optional short note — never the book, notes or library), copy it or split it into numbered chunks that reassemble in any order with missing parts named, and keep packets in a queue on this device until you send them yourself and mark them sent. Receiving checks the checksum, previews a receipt, and only logs it after confirm — no book is added and no progress changes. The app sends nothing; the panel blanks on lock. Covered by `work/tests/offline-share.cjs`. Device UNVERIFIED; no release in this change.

- Follow-up digest in the library inbox: a book whose reading due date (set in Book details) is within three days or overdue now lands in Needs you as "Due back… / Overdue — renew it, return it, or finish it" (the app renews nothing and sends nothing), a never-opened book added 30+ days ago is named "Forgotten on the shelf" instead of generic To read, and a "Draft a progress note" button writes an editable, copy-only progress draft — draft-and-approve, never auto-sent. The snapshot bridge gains only the dueDate field, still unlocked-only, and the panel still blanks on lock. Covered by `work/tests/library-triage.cjs`. Device UNVERIFIED; no release in this change.

- Library & notes inbox: the unlocked library sorted on this device into Needs you (notes due for recall, reading stalled two weeks or more) / Worth a look (in progress, freshly added, marked before starting) / Low priority (finished), each item with a one-line summary and why it landed there. Nothing is deleted, archived or moved, opening a book's details asks for an explicit confirm first, the panel loads lazily and blanks on lock, and the snapshot bridge exposes only the fields it sorts by, only while unlocked. Covered by `work/tests/library-triage.cjs`. Device UNVERIFIED; no release in this change.

- Note & source integrity in "Bookmarks, highlights & notes": paste a note or quote you plan to use (or load this book's saved notes/highlights in), record source and page, and get sentence-level evidence — long quotes with no source named, quotes with a source but no page, factual claims with nothing recorded, and DOI/arXiv/year reference-format checks (shape only; existence is never claimed). Every flag shows its sentence, a plain reason and a low/medium confidence word; the "not proof" limits banner (local only, English cues only, no authorship judgement — detectors are not proof) shows before any result and leads the copyable receipt. Covered by `work/tests/note-integrity.cjs` and `note-integrity-browser.cjs`. Device UNVERIFIED; no release in this change.

- Passage timeline replay in "Bookmarks, highlights & notes": scrub one axis and the text, your latest highlight at that point, audio segment and reader state stay aligned (latest-at per track). Layout presets (Study / Listening / Compact / All) are stored separately from book data and never edit the book. Voice truth preserved: a pack voice stays a sample preview only — replay refuses under a pack name instead of substituting another voice, device voices are named as device voices, and replay resumes narration at the scrubbed words through the reader's own voice path. Highlights that cannot be placed are counted and left off, not guessed; audio times are labelled estimated unless real audio supplies a duration. Covered by `work/tests/passage-timeline.cjs` and `passage-timeline-browser.cjs`. Device/ears UNVERIFIED; no release in this change.

- Syllabus reading planner: paste syllabus lines with dates and preview the dated readings split into day-by-day sessions (pages a day you choose, last session the day before each due date when there is room). Nothing is saved or scheduled until you untick anything wrong, check each year, and press "Approve & save selected"; undated lines are shown as undated and never guessed, overdue readings say so, and the approved plan is stored sealed with the library key on this device only (never plaintext storage), with a next-session line, done ticks, and removal. Covered by `work/tests/syllabus-planner.cjs`. Device UNVERIFIED; no release in this change.

- Listening: sleep timer can stop after 2 or 3 chapters (fade in the last one, place saved, press play to resume), a per-book pitch preset for device voices joins the remembered speed/volume, bookmarks carry their chapter title, a persistent chapter queue plays queued chapters next and survives closing the book, and a passage waveform in the narrator bar seeks within generated audio by tap (peaks decoded locally from the passage audio; flat progress where no local audio). Pack preview/refusal truth unchanged. Covered by `work/tests/audio-bookmarks-sleep-presets.cjs`. Device/ears UNVERIFIED; no release in this change.

- Highlight of the day is now recall-first: "Hide & recall" hides the passage behind an own-words prompt, "Reveal passage" brings it back with two honest grades — "Still fuzzy — tomorrow" or "I remembered", which rests the passage 3, then 7, 16, 35, then 75 days. Due passages come before the daily rotation, oldest due first, and a resting passage is not reshown early; the schedule lives on the highlight itself, so it travels with the book record and its encrypted backup. No streak, no score, nothing leaves the device. Covered by `work/tests/library-highlight-of-day.cjs` and `library-highlight-of-day-browser.cjs`. UNVERIFIED on a real device; no release in this change.

- Voice truth gate: pack voices no longer narrate live. The user's ears (Dec 23, 2026) found the live pack voices "nothing close to the originals" — what actually spoke under a pack name was a Pocket clone when the private model was installed, else a pitch/rate-tweaked device voice. Both routes are retired from the reader: pack entries are sample previews only ("Hear this voice" plays the original recording; all 18 shipped samples hash-match the curated originals), Read aloud under a pack name (including a saved `custom:pack-…` choice) refuses plainly and names the next step, the pack-engine selector is gone, and the default voice is never a pack sample. Pack narration is only pre-rendered audio (Narrate with…, VoxCPM2 on the user's computer) imported with a verified receipt; device voices remain available under their own names. Covered by `work/tests/pack-voice-engine.cjs`, `kevo-voice-pack.cjs`, `real-pack-voices.cjs` and `espanol-pack-voices.cjs`. UNVERIFIED on a real device and by the user's ears (#107/#108 stay open); no release in this change.

- Docs: current-state pages no longer claim the old state. `Start-here.txt` described 1.16.0 and 13 pack voices; it now describes 1.19.0. The README pointed at the old ThingsBook releases page, listed only Gutenberg/OPDS, and said the app only contacts servers you set up and that no voice pack is in the repository - it now names the catalogues, the unreleased GitHub release check (1.19.0 predates it; held out of releases until native transport and packaged tap-only tests pass, per the #164 post-merge hold), and the 18 directed-to-ship hash-pinned samples versus the private Pocket model pack that is never bundled. `docs/PROJECT_MAP.md` still described the removed Chatterbox download as the voice route; it now describes Pocket, pre-rendered audiobooks and the labelled device fallback. No app behaviour changed.

- Release info: on launch, Android, Windows, and Linux make one metadata-only request to GitHub's latest-stable-release endpoint (no book or account data, no polling) and pop a notice only when a newer version exists, with Later (24 hours) and Skip this version; “Check GitHub for a newer release” in the library still checks on tap. Nothing is downloaded or installed by the app. Synthetic transport and browser tests cover the check; packaged-device behaviour remains UNVERIFIED and the #164 release hold remains in place.

- Reader: in Tools → Notes, EPUB chapter recall lets you try one sentence and optionally compare it with a short excerpt from that chapter. Nothing is saved or graded, and reading and narration never wait for an answer. Packaged-device behavior is UNVERIFIED.

- Voice chapter jumps prefer an exact title in the open book, keep unique partial matches, and ask for clarification instead of jumping on an ambiguous title.
- Reader: after two weeks away, eligible EPUBs offer one-tap return to the saved place, an optional unsaved recall prompt, and a verified earlier highlight when available.

## 1.19.0 — 2026-12-22

- Catalogs: OpenStax free textbooks shelf (#155, merged 2026-12-20; this line was missing from the release notes and is restored here). Official OpenStax titles only, narrow allowlists, size cap and consent gate before download. Covered by `work/tests/legal-catalogs.cjs`. UNVERIFIED on a real device.

- Read aloud: the downloadable Chatterbox engine is removed (owner's call). It retained every token step (memory grew through a chapter) and its ONNX Runtime libraries were arm64-only, which broke the APK on other phones; the APK is about 36 MB smaller and installs on non-arm64 phones again. The 18 pack samples are unchanged byte for byte. Pack voices now read through Pocket when the private pack is installed, through pre-rendered audiobooks (Narrate with…), or through the clearly labelled device-voice fallback — never a silent substitute, and a saved engine choice naming the removed engine reads as Auto. A model already downloaded by an older version is simply no longer used. Covered by `work/tests/pack-voice-engine.cjs`. UNVERIFIED on a real device and by the user's ears (#107/#108 stay open).
- Listening moments: while narration plays, its place is kept every 30 seconds on this device only (never in the book record, so never synced or backed up; newest 240 per book, older than 30 days removed, each deletable). The narrator bar's Moments panel lists them by session — tap the last one remembered and listening resumes in that chunk, through the same saved-place jump bookmarks use, for every voice. Covered by `work/tests/listening-moments.cjs`. UNVERIFIED on a real device and in the user's ears.
- Narrate with…: pick any pack voice for a book already in your library. A book's details list all 18 pack voices (language noted, original sample to hear, honest empty state with no pack), say plainly that the 3.57 GB model cannot read live on the phone and what the render will cost (11.15s a word measured on the VM; a laptop's pace unverified), and queue a job from the stored book's own text (EPUB chapters, PDF pages, plain-text headings or parts; comics and unrecognized scans refused). Export one job package (warned: it holds the book's full text unencrypted, no sample, no model, no cloud — you carry it), render chapter-first on your computer with `prerender.py --job-package` (in order, checkpoints, narrator-change refusal, one .m4b + receipt a chapter, a status file), and bring chapters back: each attaches to the right job by id and checksum only on a verified receipt for the picked voice, a mismatched one attaches nothing and names nobody, and chapter one plays while the rest renders. States are never guessed (queued, exported, rendering/rendered from the status file, ready when the verified file is here); another voice is a new job, never an overwrite. Covered by `work/tests/narration-jobs.cjs` and `work/tests/narration-jobs-browser.cjs` (the whole journey in Chromium with a fake engine). UNVERIFIED: a real device, a laptop's VoxCPM2 pace, manual transport in daily use, and the user's ears on a full chapter.
- Pre-rendered audiobooks: a heavy local voice model (VoxCPM2, about 3.57 GB and minutes of CPU per sentence — never a phone engine, never shipped) renders a book ahead of time on the user's own computer, and the app plays the finished file offline. `work/prerender/prerender.py` takes chapter text plus the user's local engine command and reference (hashed, never copied; no model, sample or book in the repo), checkpoints every chunk so resume re-renders nothing, refuses a job folder whose narrator/engine/reference changed instead of mixing voices, and assembles a chaptered .m4b with a receipt pinning it by size and SHA-256. In the app, Audiobooks imports .m4b/.m4a/.mp3 by magic bytes, seals it with the library key (DB version 5, additive; not in the encrypted backup yet, and the dialog says so), and plays chapters with resume, speed and skip. Truth rule from 1.18.3/1.18.4: a narrator is named ("Burt (pre-rendered · VoxCPM2)") only when the receipt matches the exact bytes imported — no receipt or a mismatched one stays "Unknown narrator" in the shelf, in Now playing, and in the voice signal; pre-rendered is deliberately not a live voice-picker entry, and pack sample previews and the labelled device fallback are unchanged. Architecture and limits in `docs/prerendered-voices.md`. Covered by `work/tests/prerendered-audiobooks.cjs` (real ffmpeg assembly, resume, refusal) and `work/tests/prerendered-browser.cjs` (import, play, chapter jump, reload, resume in Chromium, desktop and mobile screenshots). UNVERIFIED on a real device: Android playback, background/lock-screen, large-file memory, and a full chapter in the user's ears.

- Security: upload/import caps on every archive door. The EPUB reader and OpenDocument already capped unpacked size; comics (.cbz) unpacked with no caps at all, Word (.docx) let mammoth unzip unchecked, and a zipped FictionBook decompressed every .fb2 before counting them — a 100 MB file of zeroes could unpack to gigabytes on the phone. One shared zip guard now judges entries / one entry / unpacked total before decompression (reader numbers for comics, OpenDocument numbers for Word, listed first for FictionBook), judging the larger of each entry's declared and stored size so overlapping stored entries claiming ten bytes over one large blob cannot walk through, refuses duplicates and prototype keys, and re-checks the bytes that actually came out; Word is unpacked through that guard and re-zipped honest before mammoth sees it, because mammoth's own unzip inflates a lying deflate stream to whatever it really holds, and a skipped ENTITY chapter is now said in the reader instead of silent; format listing is entry-capped, and no converted book is stored larger than this reader will unpack. ENTITY declarations and DOCTYPE internal subsets are refused in the EPUB reader and FictionBook, while the bare DOCTYPE ordinary EPUB 2/3 chapters carry still opens. Chapters, saved pages and converted bodies nested past 1,000 levels (or 500,000 pieces) are refused plainly instead of overflowing the stack; comic pages and covers must be real raster images by magic bytes, not by name; a legacy version 1 backup past the browser string cap, or claiming over 100,000 books, is refused before it is read whole; and Android shared files are capped at 500 MB before and while they stream, natively and in the page. Voice untouched. Covered by `work/tests/upload-import-security.cjs` and `work/tests/upload-import-security-browser.cjs`. UNVERIFIED on a real device (Android shared-file stream especially); Kindle decompression, RTF pictures, plain-text node counts and PDF page counts remain as they were.

- Speed, measured: the PDF engine (pdf.js, 463,581 bytes) no longer loads on every start — it loads on first PDF open or import, like the Word, Markdown and OCR engines already did, so eager scripts fall from 60 files / 1,463,480 bytes to 59 / 1,002,501 (-31.5%) and a library of EPUBs never parses it. Scrolling no longer recounts the words left in the chapter on every scroll event (counted once per passage); dictionary letters (up to 3.3 MB of JSON) are fetched and parsed once and the last four are kept, instead of once per lookup; Gutenberg and free-catalog searches time out after 30 seconds with a plain message instead of hanging until Cancel (downloads keep five minutes); EPUB images decode off the main thread; and the loopback server lets the browser revalidate unchanged app files (304) instead of re-reading them in full. A CI performance budget (`work/tests/performance-budget.cjs`) caps eager JS, the largest eager script and CSS, and keeps the lazy engines lazy. No voice, book or library behaviour changed. UNVERIFIED on a real device: first-PDF-open timing on a cheap phone and the packaged Android/Windows builds still need a device check.

- Security: untrusted-content (XSS) audit of every book, feed, catalog and backup surface (`docs/untrusted-content-audit.md`). The reader, catalogs and feeds were already text-only or allowlisted; the book converters were the weak seam, each with a short private denylist a hostile Kindle, FB2 or Word file could walk through (meta refresh, base, forms, raw Kindle CSS with @import and remote images, SVG/MathML, tab-in-scheme and data:text/html links, script-bearing SVG images). One shared sanitizer in the EPUB writer now cleans every converted book — active elements and handlers out, addresses allowlisted after control characters are stripped, book CSS held to in-book files — while headings, emphasis, lists, tables, classes and safe images and links stay. PDF XFA is off on every open, a restored book colour must be a colour before it reaches CSS, and the page CSP frames and embeds nothing. An original EPUB/PDF/TXT is still stored and exported as given; only its rendering here is sanitized. Covered by `work/tests/untrusted-content-xss.cjs` and `work/tests/untrusted-content-browser.cjs`. UNVERIFIED on a real device and against live catalogs/feeds.

- Docs: `docs/PROJECT_MAP.md` maps the whole project in one place — stack, real interfaces, core user flows, acceptance criteria, the private-release checklist and the backup/local-error route — and records honestly what is covered, what is local-first N/A and what is still a gap (untrusted-document rendering audit, local error log, format history, device and ears verdicts). No app behaviour changed.

- Library: a "What was I reading?" button in the sidebar toasts the one-sentence answer from the existing whatWasIReading function (the most recently opened unfinished book). Covered by source check. UNVERIFIED on a real device.

- Reader: each highlight now has a "Copy quote" button that copies the plain highlight text to the clipboard. Nothing is saved. Covered by source check. UNVERIFIED on a real device.

- Reader: word count of selected text now uses Intl.Segmenter when available so punctuation is not counted as words (e.g. “Un libro, dos páginas.” is four words). Falls back to whitespace split. Covered by source check. UNVERIFIED on a real device.

- Read aloud: voice "continue from here" resumes from the last spoken sentence checkpoint rather than the paragraph start. No change to saved position. Covered by `work/tests/resume-from-last-sentence.cjs`. UNVERIFIED on a real desktop.

- Reader: voice "how many highlights in this book" reports the count from the open book's highlights. Zero is stated clearly. No write. Covered by `work/tests/current-book-highlight-count.cjs`. UNVERIFIED on a real desktop.

- Reader: voice or button "what chapter is this" reports the current chapter title from the TOC or "Chapter N". No change to position. Covered by `work/tests/current-chapter-title.cjs`. UNVERIFIED on a real desktop.

- Metadata: re-scanning a book now fills missing details without overwriting a reader-edited title or author even when the import baseline is missing; a stale title still derived from the file name is re-read from the file. A single-book re-scan that changes nothing leaves unsaved form edits (such as a reading note) intact. Covered by source check. UNVERIFIED on a real device.
- Reader: selecting text in an EPUB or text book shows the exact word count of the selection in the status message. Clearing the selection removes the count and does not move the reading position. Covered by source check. UNVERIFIED on a real device.
- Reader: each highlight now has a "Copy as study card" button that copies a neutral plain-text draft — a blank question, the highlight as the answer, and the book title. The saved private note is never copied and no language is implied; a denied clipboard write reports failure, and "Copy quote" still copies only the quote. Nothing is saved until the user pastes it elsewhere. Covered by `work/tests/study-card-browser.cjs` in Chromium. UNVERIFIED on a real device (native clipboard).

- Security: the local static server (`server.py`) now decodes and normalizes each route before its allowlist check and serves only the exact approved file, so traversal routes such as `/vendor/../.env` and their percent-encoded forms are refused instead of handing out private files from the app folder, dotfiles and symlink escapes are refused, and directory listing is disabled. Normal app assets serve unchanged. Covered by `work/tests/server-traversal.cjs`. UNVERIFIED on a real Windows desktop.
- Reading sources: a new Reading sources panel catalogues Aeon, Substack, Project Gutenberg and Instapaper (what each is, free/paid, feed pattern, terms; no bundled content). Add your own https feed (a publication address derives its public /feed; Aeon derives its public feed), import an OPML, feed XML or Instapaper CSV file you own, export feeds as OPML, and save article links to a local queue with folders, archive and full-text search. Feeds are fetched through the app transport with no credentials and private/local hosts refused, paid posts stay preview-only with a read-at-source link, and the queue is sealed with the library key and cleared from memory on lock. Covered by `work/tests/reading-sources.cjs`. UNVERIFIED on a real device and against live Aeon/Substack feeds (a site may block direct app requests; feed-file import is the fallback).
- Read aloud, pack voice engine selectable: the narrator bar gains a Pack engine selector (Auto/Pocket, remembered). Auto reads pack voices through Pocket (private pack/model) when installed, else the warned device fallback; choosing Pocket explicitly is honoured on Android and desktop (warm and synthesize carry the choice) and the voice picker labels each pack voice with the engine that will speak (· Pocket / · device fallback). Choosing Pocket when it is not installed warns honestly and uses the labelled device fallback, never a substitute silently. Covered by `work/tests/pack-voice-engine.cjs`. UNVERIFIED on a real device and by the user's ears (#107/#108 stay open).
- Catalogs: Open Library gains a trending shelf (today/this week, cached for a day), availability labels (borrow available / checked out / waitlist count, marked best guess), subject chips that re-run search, and a "Borrow on Open Library" deep-link to the work page for borrowable titles. In-copyright text is still never downloaded, proxied or cached here; borrowing happens on Open Library under the user's own account. Requests identify the app with the apps contact. Covered by fixture tests in `work/tests/legal-catalogs.cjs` and `work/tests/external-links.cjs`. UNVERIFIED on a real device.

- Reader: "Ask about this book" answers locally by default from passages up to the current place (spoiler-safe, cited by chapter, honest no-match). Optional cloud only on per-question opt-in and confirmation, with the user's own key, only to Tier A providers (Groq, Cerebras, OpenRouter with training opt-out) or a loopback gateway; providers that train on prompts are refused for book text and the key is never stored. Covered by `work/tests/ask-book.cjs` with mocked cloud. UNVERIFIED on a real device.
- Read aloud: sleep timer now offers "End of chapter" in addition to minute counts. Choosing it stops narration after the current chapter and does not continue into the next. Minute timers are unchanged. Confirmation is spoken. Covered by source check. UNVERIFIED on a real desktop.
- Reader: after a jump (search, note, chapter), a "Back to previous spot" button appears. Pressing it restores the exact prior location, paragraph and scroll, then disappears. A new jump updates the return point. No permanent change to the saved place. Covered by source check. UNVERIFIED on a real desktop.
- Library: a "Switch book" button in the reader flips between the two most recently opened books, restoring each one's saved position, without returning to the library. A third book updates the pair. Covered by source check. UNVERIFIED on a real desktop.



- Reader: A small Note control appears on EPUB or text passages that already have a note attached; tapping it shows the note text without moving the reading position or changing the note. Covered by `work/tests/passage-note-control.cjs`. UNVERIFIED on a real device. (Grok, Builder)

- Reader: Quote card from a highlight previews and saves a local PNG with the quote, title and author (deep green with gold accent). Covered by `work/tests/quote-card.cjs`. UNVERIFIED on a real device. (Grok, Builder)

- Reader: Earlier mentions for a selected name in an EPUB or text book shows up to three matching passages before the current location only; tap a result to jump there. Covered by `work/tests/earlier-mentions.cjs`. UNVERIFIED on a real device. (Grok, Builder)

- Reader: the per-passage Note button now sits in its own layout space instead of a zero-height wrap, so on a narrow (phone-width) reader it no longer spills over and clips the first line of the following passage, and its open note panel stays readable in the dark theme (paper background, ink text, instead of white behind light text). Covered by `work/tests/passage-note-layout-browser.cjs` in Chromium at 390px and desktop (red before: 53×46px overlap; green after). UNVERIFIED on a real device.
## 1.18.5 — 2026-12-15

- Read aloud, real Kevo pack voices on Android: the narrator bar now offers "Download real pack voices (496 MB)" — the Chatterbox Nano voice model (MIT, ungated, every file SHA-256-pinned to one revision, resumable, cancellable) clones each shipped pack sample on the phone, so Cart/Grandpa/Dav/Burt and the rest read in their real voices through ONNX Runtime (pinned 1.32.0, arm64). The download starts only after an honest warning (size, Wi-Fi, preparation pauses, nothing uploaded); without the model a pack voice keeps the clearly labelled device-voice fallback, warned before narration and never presented as the pack voice. Desktop still uses the VoicePack folder route. Covered by `work/tests/chatterbox-pack-voices.cjs` plus a CI tokenizer-id check against the reference tokenizer. UNVERIFIED on a real phone: synthesis speed, pauses between passages, and the user's ears (#107/#108 stay open).
## 1.18.4 — 2026-12-14

- Read aloud: real Kevo pack voices. Selecting a pack voice (Cart, Grandpa, Dav, Burt and the rest) now synthesizes in that voice itself, derived from its shipped sample through the cloning engine, instead of a matched/pitch-shifted device voice. Requires the voice model already installed; without it, narration uses the device voice as a clearly labelled fallback. UNVERIFIED by user ears on device.
- Read aloud: Kevo pack voices now read in their real voices when the local voice model is installed (private voice pack on Android, VoicePack folder on desktop) — each voice is derived from its shipped sample on first use, with no model download. Without the model, a pack voice uses a clearly labelled device-voice fallback ("install the voice model to hear the real pack voice") instead of presenting a pitch/rate-shifted device voice as the pack. Covered by `work/tests/real-pack-voices.cjs`. UNVERIFIED by user ears on device.

## 1.18.3 — 2026-12-14

- Read aloud: switching Kevo pack voices now changes the sound. Pack voices read with a matched device voice, and same-accent profiles all resolved to the one best device voice with identical delivery, so Cart/Grandpa/Dav/Burt sounded the same; equally-scored device voices are now dealt out per profile and each profile carries distinct pitch/rate (Android and browser pitch, rate everywhere). The status line names the matched profile honestly. Covered by `work/tests/kevo-voice-pack.cjs`. UNVERIFIED by user ears on device; robotic quality is the device engine — the free offline/personal voices remain the natural-sounding route.
- Naming: personal-name references are replaced with "the user" or Always&Forever across docs, comments, tests and identifiers (the Kevo pack's first voice id is now `pack:owner`; a previously saved choice for it falls back to the default, which is the same voice), and the naming rule is recorded in `AGENTS.md` and `COORDINATION.md`. Dictionary/temperature-unit entries and the owner username in repo URLs are unchanged.

- Library: a new "Re-scan metadata" button (sidebar, the mobile library tools, and Book details for EPUB and PDF books) reads the embedded details of books already imported again with the current import code, so later fixes to how titles, authors and other details are read reach books imported earlier without importing them again. Reading progress, notes, highlights, shelves, status and rating are kept; publisher, series, year, ISBN, language, page count, cover and tags are only filled in when blank; a title or author changed after an earlier re-scan is kept. Covered by `work/tests/library-rescan-metadata.cjs` and `work/tests/library-rescan-metadata-browser.cjs`. UNVERIFIED on a real device or in the installed apps. (Grok, Builder)

- Read aloud, Character Voices (user approved Dec 13): a quote is read as dialogue only when it is next to a speech verb or has sentence punctuation inside it, so quoted titles such as "Emma" stay in the narrator voice; single-quote dialogue follows the same rule; "replied the Colonel" goes to the Colonel; "Jane and Lydia said" uses the narrator voice. Covered by `work/tests/readaloud-characters-dialogue-rules.cjs`.

- Linux: starting `anf-books` through a shortcut or symlink (for example `~/.local/bin/anf-books`) no longer fails with "electron: not found"; the launcher finds Electron next to the real script. Covered by `work/tests/launcher-symlink.cjs`. UNVERIFIED with a packaged Linux build on a real desktop.

- Library voice answers: the "under 1 percent" wording for a barely started book and the 99 percent cap for an unfinished book are kept, as the user decided on Dec 13, and pinned by `work/tests/library-percent-wording-pin.cjs`. No behaviour change.

- Library sidebar: the status shortcut for books not started yet now says "To read" instead of "Unread", the same name as the status menu in Book details (the user's decision, Dec 13); its view title says "To read" too. Covered by `work/tests/library-to-read-label.cjs`. (Grok, Test Writer)

- Read aloud: a book's saved voice (for example a Windows voice) now stays selected when you open the book again, instead of being replaced by whatever voice the picker showed for the last book; it also survives the voice list being slow or unavailable while the reader opens. This was also the cause of the intermittent `narration-browser.cjs` CI failure ("Preparing narration with your offline Windows voice" timeout). Covered by `work/tests/narration-browser.cjs`. UNVERIFIED in the installed Windows/Android apps. (Grok, Bug Fix)

- Library voice answers: "how many pages have I read in …" no longer says "not started" for a book you have started (a few pages into a long book), and never says 100 percent for an unfinished one; "remind me what I was reading" no longer says 100 percent (or more) for a book still in progress, and its latest-note quote never cuts an emoji in half; "search my notes for …" cuts a long note line around the match, so the matched words are still spoken. Covered by `work/tests/library-voice-answers-dec13-edges.cjs` and `work/tests/library-highlight-counts-edges.cjs`. (Grok, Test Writer)

- `window.readingMemory()` answers "remind me what I was reading": fuller recall of the last in-progress book (progress, pages if known, latest note). Read-only. Covered by `work/tests/library-reading-memory.cjs`.


- `window.searchNoteLines(query)` answers "search my notes for spice": up to three matching note lines from reading notes across the library. Read-only. Covered by `work/tests/library-search-notes.cjs`.

- `window.pagesReadOnBook(query)` answers "how many pages have I read in Dune?": pages read from the real `book.pages` and `progress.percent`, or that the page count is missing. Read-only. Covered by `work/tests/library-pages-read.cjs`.

- `window.highlightCounts(tag)` answers "how many highlights have I made?" and "how many highlights in my fantasy books?": the total number of highlights, library-wide or for one tag, and the books with the most (up to three, then "and N more"), from the real `book.highlights[]` store. A highlight counts when it has passage text or a note, as in `bookHighlights`; the tag matches as in `readingStatsByTag`. Read-only, no AI.

- Free book catalogs: when a download is refused because a book is still being saved, the message now says "Finish the current save first." (or "Another save started; please try the download again.") instead of a generic "Something went wrong with this catalog". Covered by `work/tests/legal-catalogs-edges.cjs`, which also pins the catalog proxy's redirect, error and size rules with no live network. (Grok, Test Writer)

- Prompt Pyramid forever gate (`PROMPTING.md`, wired into `AGENTS.md`, `COORDINATION.md`, and the PR template): every task/PR states outcome and pass/fail first — the user's ears decide read-aloud voice via A/B variants — with research evidence, interview when unclear, and real examples; massive/ALL-CAPS briefs are not substitutes.

- Unread and Finished shortcuts in the library sidebar, beside All books and Currently reading: one tap shows only the books with that reading status (combines with tags and search), and on phones they stay in the top bar with the other views rather than in Library tools. Covered by `work/tests/library-status-shortcuts-browser.cjs`. UNVERIFIED on the installed Android and Windows/Linux desktop apps (checked in headless Chromium at 1280 and 390 px wide). (Grok, Gap Recovery)

- Imported genre tags keep non-Latin scripts: a book whose embedded genre is «Фантастика», «推理小説» or «हिन्दी साहित्य» now gets that tag instead of none (only a–z and 0–9 survived before); accents still fold (ficción → ficcion). Citations no longer double the full stop after an author ending in an initial ("Tolkien, J. R. R.. (1937)" → "Tolkien, J. R. R. (1937)") in APA, MLA and Chicago. Covered by `work/tests/import-citation-107-108.cjs`. (Grok, Test Writer)

## 1.18.2 — 2026-12-12

- Read aloud on a scanned PDF page now recognizes the page first (with progress), then narrates — no separate Recognize step or checkbox needed (#107, #108). Voice picker is grouped and searchable: Kevo voice pack first, then personal/offline voices, book-language device voices, then the rest; the default voice is the Kevo pack instead of the first system voice (Assamese on the user's phone). Covered by `work/tests/kevo-voice-pack.cjs` and `work/tests/scanned-runtime-1125.cjs`. UNVERIFIED on the user's device until he retests.

## 1.18.1 — 2026-12-12

- Bug fixes from the in-app "Report a bug" reports (#107, #108): read-aloud now starts reliably — preparation waits are bounded, show progress, and time out in about a minute with a plain message instead of hanging; the voice you select sticks (a saved voice is kept until the voice list catches up, and Piper's first chunk no longer waits for three syntheses). Importing an EPUB/PDF now keeps the book's genre, publisher and ISBN from its embedded metadata, and citations use the full record (distinct MLA/Chicago forms, cited page as a note). Typing capital letters no longer crashes/locks the app — the hidden double-Shift panic-lock was removed (panic lock is Esc or Ctrl+Shift+L). Android no longer blocks screenshots and screen recording.

## 1.18.0 — 2026-12-11

- Release-build fixes (1.18.0 first dispatch failed cleanly, nothing published): Android external-link allowlist used `allowed.length` instead of `allowed.length()` so the APK did not compile; the Windows and Linux packagers hand-listed desktop `.cjs` modules and silently dropped `piper-engine.cjs`, `external-links.cjs` and `readaloud-file-store.cjs`, which `main.cjs` requires, so both packaged apps crashed on startup — packagers now ship every desktop `.cjs` module and assert every module `main.cjs` requires is in the package; the Linux launcher now falls back to `--no-sandbox` when Chromium's SUID sandbox helper is not root-owned mode 4755 (a tarball extracted by a normal user never is), instead of aborting before opening. CI now smoke-tests the packaged Windows and Linux apps and compiles the Android Java sources on every PR, so these are caught before a release run.

- "What was this book about?" (`window.whatWasThisBookAbout`): an honest recall of the last in-progress book. The library holds no description of the book, so it says so and reports only the title, author, year, tags and progress it actually knows, plus your latest saved note on the book (or that you have none). Covered by `work/tests/library-book-about.cjs`.

- Recall personal notes on the last in-progress book (window.recallReadingNotes): lists up to three most recent notes. Covered by work/tests/library-recall-notes.cjs.

- External-link allowlist fix (#96 follow-up): a footer-link URL with a `..` step (for example `https://ko-fi.com/alwaysnforever1/../someone-else`, which the browser resolves to another Ko-fi page) is no longer treated as an allowed external link, in the Windows desktop and Android shells. The three footer links still open. Covered by `work/tests/external-links.cjs`. UNVERIFIED: Android source not compiled here; not tried on a device.
- Character Voices fixes: a quote is spoken by the speaker named right before it (`Jane said, "Hello." He said, "Hi."` no longer reads Jane's line in his voice), and names that start with an accented capital (Élodie, Óscar, Ángel) are recognised as speakers. Covered by `work/tests/readaloud-characters-attribution.cjs`. UNVERIFIED with real Piper audio.
- Library footer feedback is now two links, "Report a bug" and "Suggest a feature", each opening its own pre-filled GitHub issue template (`.github/ISSUE_TEMPLATE/bug_report.md`, `feature_request.md`). Covered by `work/tests/library-feedback-links.cjs`. UNVERIFIED: that the templates appear in the issue chooser (GitHub reads them from the default branch only, so not before merge).
- Linux desktop app (v1): the same Electron reader now builds and runs on Linux — `python work/build-apps.py linux` packages the official Linux Electron runtime, the reader and the native search core into `AnF-Books-Linux-<version>.tar.gz` with a `./AnF-Books-Linux-<version>/anf-books` shell launcher (extract anywhere and run it, no install step), and the release workflow builds Android, Windows and Linux in parallel with a matrix check that blocks publishing if any expected artifact is missing. The native core is `thingsbook-core` (no `.exe`) on Linux, system voices are unavailable there (the free Piper voice is the way to read aloud), and device protection falls back to the profile key instead of the Windows-only OS helper, so the provider stays signed out on Linux. UNVERIFIED on a real Linux desktop: the package builds and the smoke test runs in CI, but no one has installed the tarball and read a book on a Linux machine yet.
- PDF page recognition now bundles English, Spanish and Kiswahili (`eng`/`spa`/`swa` tessdata_fast, Apache-2.0) on every platform — Windows, Linux, Android and web — so Spanish and Kiswahili work out of the box with no language file to pick and no download. English remains selected by default. Covered by `work/tests/local-ocr-languages-browser.cjs`, which now recognises real Spanish and Kiswahili text from the bundled models.
- Offline narration downloads now cover scanned PDF pages: while downloading, a page with no text layer is recognised on the device (rendered off screen at the reader's scale, blank pages left alone) and its recognised text is saved with the book, so its audio is cached like any other page and the page reads aloud and searches afterwards too. The download reports how many scanned pages were recognised and how many could not be read, and a page the engine cannot read is skipped, never failing the book. Live narration is unchanged — it still recognises the page on screen when the reader turns to it, and look-ahead synthesis still never runs OCR ahead. Covered by `work/tests/readaloud-download-ocr-browser.cjs`. UNVERIFIED with the real Tesseract engine and audio (the test stubs recognition and the Piper bridge); the download of a long scanned book takes as long as recognising each page, one page at a time.
- Vendor the UI UX Pro Max skill (`nextlevelbuilder/ui-ux-pro-max-skill`, MIT, commit `95b29e8`) into `build-loop/` as `vendor/ui-ux-pro-max.md`: a searchable design-intelligence database (UI styles, color palettes, font pairings, chart types, UX guidelines) with a prompt → reasoning → design-search → code → checklist workflow and a design-system generator, for use when designing, building, reviewing, or fixing interfaces. Bundle now 81 skills from twelve sources, 86/200 files, ~17 MB / 30 MB, description 1005/1024. Only the main `ui-ux-pro-max` skill is vendored, not the repo's other six sub-skills.
- Export the cached narration audio as one file (Orion Store idea #2, OpenAudioBookify): an "Export narration audio (.wav)" button beside the offline-download button joins the book's cached Piper WAV chunks — in book order, character voices included — into a single WAV file you can keep and play anywhere, named for the book. Only what is already cached is exported, nothing is synthesised; a passage with no cached audio is skipped and counted, and with nothing cached the reader says so instead of saving an empty file. MP3 encoding is not offered yet — this is a WAV file, and a later round can encode it. Covered by `work/tests/readaloud-export.cjs` and `work/tests/readaloud-export-browser.cjs`.
- Free read-aloud engine, round 4 (Character Voices): quoted speech is read in its character's own free offline Piper voice while narration keeps the narrator voice — dialogue is detected with its speaker attribution ("said X", "X said", curly or straight quotes, a speaker carrying on across unattributed lines), each character is cast to a distinct Piper voice model from rhasspy/piper-voices (Amy, Ryan, Joe, Kristin, Bryce, Kathleen, HFC female, HFC male, cycling when a book has more characters than voices), and a small per-book editor in the reader lists the characters of the chapter with a voice picker each, saved with the book. The per-chunk audio cache stays keyed by voice + text fingerprint, so a line is cached under the voice that read it, and the offline download caches the same voices live narration plays. A character voice whose model files are not in the Piper folder falls back to the narrator voice instead of stopping the book — the reader says which voice is not installed, and the fallback audio is cached under the narrator voice, never under the missing one. Attribution is a heuristic, not a reading of the book: an unattributed line follows the last attributed speaker, and a line after "Darcy frowned." is given to Darcy; the editor is the fix when it guesses wrong. UNVERIFIED: end-to-end narration with a real Piper binary and audio has not been run (tests use a fake desktop bridge); it also takes effect only in a newly installed build, and no Piper voice files ship with the app — the narrator voice and any character voices must be installed into the Piper folder first.

- Free read-aloud engine, round 3 (pronunciation, smart imports, offline downloads): a pronunciation dictionary — one “word = say it” line per entry, stored profile-wide, editable in the reader, applied when the free offline voice synthesises and for device voices where the platform allows it, with the spoken-to-displayed offset map keeping the highlight and the saved place exact; smart imports — page numbers, running headers, web addresses and citations are stripped when a plain-text book is opened, and the import says what it skipped (other formats keep their stored file unchanged and are cleaned at read time, as before — Markdown is not rewritten at import, because the prose cleaner would mangle its structure: it trims the indentation YAML front matter needs and eats the closing parenthesis of Markdown links); offline downloads — the free voice’s narration for a whole book can be downloaded ahead of time into the round-1 audio cache, so the book plays offline with no synthesis at listen time, never re-making what is already cached, cancellable, and reporting per-book state. Also the six round-2 review nits: a highlighted word now covers its full displayed span even when cleaning cut characters out of it, a bookmark’s chunk is a reader chunk for every voice (the free voice converts to and from its pipeline chunks on the way), the highlight box is fixed to the viewport instead of mutating the passage’s positioning context and re-positions on scroll and resize, stopping narration always hides the highlight box, and the cleaner’s offset map is in the displayed passage’s raw coordinates so Windows line endings no longer shift later words. Blank lines between kept lines are paragraph breaks, not noise, so a cleaned text keeps the paragraph structure of the original.
- Added voluntary tip jar (Ko-fi) and feedback links (GitHub issues) in the library footer. Nothing locked; apps stay free and ad-free. Covered by `work/tests/library-feedback-links.cjs`. Fixed: in the Windows desktop app the links now open in the system browser (`shell.openExternal` for exactly the Ko-fi and GitHub issue URLs; everything else stays blocked), and in the Android app they open with an `ACTION_VIEW` intent (multiple-windows support on, so `target=_blank` taps reach the handler). The allowlist is a prefix match, so the separate bug/suggestion template links from staging PR #94 open too. Covered by `work/tests/external-links.cjs`. UNVERIFIED on a device: tapping the links in an installed build still needs a real Windows/Android check, and it takes effect only in a newly installed build.
- Tag shortcut row above the library: one chip per tag, most-used first with its book count (tags differing only by case are one tag). One tap shows only the books with that tag, within the current shelf and search; tapping it again or "All tags" shows every book. Hidden while no book has a tag. Covered by `work/tests/library-tag-row-browser.cjs`. Not built: an "all tags" page and cover-collage tag tiles.

- Library answer wording fixes: `pagesLeftToRead()` no longer claims no book has a known page count when the pages left round to zero (it says "less than a page left"), and `finishedSeries()` with more than three finished series lists "A, B, C and N more" instead of "B and C and N more". `shelfProgress()`'s clamp of progress above 100 percent is now tested on a shelf that is only partly finished, where the average is spoken.

- Free read-aloud engine, round 2 (listening experience): word highlighting with auto-scroll for the free offline voice (the spoken word is estimated from playback time, since Piper gives no word timestamps, and follows the text; the highlight offset is mapped back from the cleaned text to the displayed passage, so the wrong word is never highlighted), playback speed 0.25×–4×, sleep-timer choices up to 120 minutes, and bookmarks that keep the narration chunk they were made at, so jumping back resumes from the bookmarked words. UNVERIFIED: end-to-end narration with a real Piper binary and audio has not been run (tests use a fake desktop bridge); it also takes effect only in a newly installed build. (Free read-aloud engine, round 3: pronunciation, smart imports, offline downloads)

- Free read-aloud engine, round 1 (pipeline core): sentence chunking (`vendor/readaloud-chunker.js`, groups the sentences ReaderCore already splits), text cleaning (`vendor/readaloud-cleaner.js`, strips page numbers, running headers, web addresses, bracketed citations and image notes before synthesis and reports exactly what was stripped), per-chunk audio caching (`vendor/readaloud-cache.js` plus a file store in `work/thingsbook-desktop/readaloud-file-store.cjs`, keyed by voice + text fingerprint so a passage is generated once and replayed from disk), a durable reading position (`vendor/readaloud-position.js`, a thin store around the existing ListeningCore checkpoint, so the place survives crashes and restarts), a synthesise-ahead scheduler (`vendor/readaloud-scheduler.js`, plays one chunk while the next two generate, with a timeout and a plain message instead of a silent stall), and a Piper voice adapter (`work/thingsbook-desktop/piper-engine.cjs` plus `vendor/readaloud-piper.js`). Piper (rhasspy/piper 2023.11.14-2, MIT engine, ~21 MB Windows binary, en_US-lessac-medium voice) is the default because it is a small standalone CPU binary the main process can spawn like the existing SpeechBridge helper; Kokoro-82M was rejected because it needs a ~3 GB PyTorch install and has no standalone binary. Piper is not bundled — the adapter looks for it in the app profile and fails visibly with install instructions when it is absent. ElevenLabs voices are never the default and no key is involved anywhere. Now wired into the reader: the six modules load in index.html, the Piper voice is offered on the desktop bridge (preload plus main-process IPC, with the narration audio cache in its own profile folder), and the reader plays through the pipeline with a durable position; the bridge fails visibly with install instructions when Piper is not installed.

- Read aloud no longer fails silently when the desktop voice list stalls or fails: the click waits at most 3 seconds for the voice lists (starting at once with the voices already known when there are any, so a slow list never fails a fast click with a false "no voice" error), and a device voice that never starts now says so instead of sitting silent.
- `window.booksAddedLastYear()` answers "how many books did I add last year?": the count and titles of books added in the previous local calendar year, most recently added first, from the real `book.added` date — the year companion to `booksAddedThisYear`, on the previous year's window (January 1 of last year up to, not including, January 1 of this year, the same local-year arithmetic `booksFinishedLastYear` uses). A book with no added date cannot be placed in a year, so it is not counted, but it is named honestly in a trailing note, in the pages-read functions' idiom. Written fresh — `booksAddedThisYear` answers only for the current year, `booksAddedLastMonth` only for a month, and `recentlyAddedBooks` lists the newest additions with no year window; nothing landed counts the books added last year.

- `window.shortestUnreadBook()` answers "what's my shortest unread book?": the unread book (not finished — status finished or 100 percent, the same convention `booksFinishedThisYear` uses, so a book halfway through still counts) with the fewest real `book.pages`, with an honest note of how many unread books were left out for having no known page count. Ties break by most recently added, so the pick is deterministic. Written fresh — the direct sibling of `longestUnreadBook` (#77), which names the longest book still to read; `recommendShortestUnread` picks the shortest never-started book and `longestAndShortestBook` gives the library's extremes regardless of whether they were started; nothing landed names the shortest book still to read, in-progress books included.

- `window.averagePagesPerBook()` answers "how long are my books on average?": the average page count across books with a known page count, rounded to the nearest whole page, plus how many books have a known page count — from the real `book.pages`, only books with a known page count are averaged (Number.isFinite and > 0, the same idiom `longestUnreadBook` uses), and books with no known page count are left out and named honestly in a trailing note, in the pages-read functions' idiom, never guessed. Written fresh — `longestAndShortestBook` gives the library's page-count extremes and `averageRating` averages ratings, not pages; nothing landed averages the page counts.

- `window.longestUnreadBook()` answers "what's my longest unread book?": the unread book (not finished — status finished or 100 percent, the same convention `booksFinishedThisYear` uses, so a book halfway through still counts) with the most real `book.pages`, with an honest note of how many unread books were left out for having no known page count. Ties break by most recently added, so the pick is deterministic. Written fresh — `longestAndShortestBook` gives the library's extremes regardless of whether they were started, and `recommendShortestUnread` picks the shortest never-started book; nothing landed names the longest book still to read.

- `window.booksAddedThisYear()` answers "how many books did I add this year?": the count and titles of books added in the current local calendar year, most recently added first, from the real `book.added` date — the year companion to `booksAddedThisMonth`, on the same local-year boundary (January 1, local midnight, via `getFullYear()`). A book with no added date cannot be placed in a year, so it is not counted, but it is named honestly in a trailing note, in the pages-read functions' idiom. Written fresh — `booksAddedThisMonth` / `booksAddedLastMonth` answer only for a month and `recentlyAddedBooks` lists the newest additions with no year window; nothing landed counts the books added this year.

- `window.booksFinishedByYear()` answers "how many books did I finish each year?": the yearly spread of finishes across the whole library — each year that had a finish, in calendar order, with its count, plus the total and the best year when finishes span more than one year — from the same finish-date proxy `booksFinishedThisYear` uses (`finishedAt` when stamped, else `lastRead`). A finished book with neither date cannot be placed in a year, so it is not counted in the breakdown, but it is named honestly in a trailing note, so the total and the breakdown never silently disagree. Written fresh — `booksFinishedByMonth` shows the monthly spread inside one year, `booksFinishedThisYear` / `booksFinishedLastYear` list titles for one year, and `countBooksFinishedInYear` counts without naming years; nothing landed shows how finishes were spread across years.

- `window.readingTimeThisYear(nowMs)` answers "how long have I read this year?": the banked session time for every day of the current local calendar year (Jan 1, local midnight, the same year idiom `pagesReadThisYear` uses), plus the live session's unbanked time so the answer is right mid-session. Written fresh — `readingTimeToday` / `readingTimeThisWeek` / `readingTimeThisMonth` answer only for the day, the week and the month, and `pagesReadThisYear` totals pages, not time; nothing landed totals the reading time this year.

- `window.readingTimeThisMonth(nowMs)` answers "how long have I read this month?": the banked session time for every day of the current local calendar month (the 1st, local midnight, the same month idiom `pagesReadThisMonth` uses), plus the live session's unbanked time so the answer is right mid-session. Written fresh — `readingTimeToday` / `readingTimeThisWeek` answer only for the day and the week, and `pagesReadThisMonth` totals pages, not time; nothing landed totals the reading time this month.
- `window.pagesReadThisWeek(nowMs)` answers "how many pages did I read this week?": total pages read in the current local calendar week (Monday–Sunday, the same week math `booksFinishedThisWeek` and `readingTimeThisWeek` use) — a book finished this week contributes its full real `book.pages`, a book still in progress and touched this week contributes its progress percent of its pages, rounded (capped at 99 percent for an unfinished book) — with an honest note of how many books were left out for having no known page count. A finished book with neither a `finishedAt` nor a `lastRead` date cannot be placed in a week, so it is not counted. Written fresh — `pagesReadToday` / `pagesReadThisMonth` / `pagesReadThisYear` answer for the day, month and year, and `booksFinishedThisWeek` counts finished books without pages while `readingTimeThisWeek` measures time, not pages; nothing landed totals the pages read this week.
- `window.pagesReadToday(nowMs)` answers "how many pages did I read today?": total pages read in the current local calendar day — a book finished today contributes its full real `book.pages`, a book still in progress and touched today contributes its progress percent of its pages, rounded (capped at 99 percent for an unfinished book) — with an honest note of how many books were left out for having no known page count. A finished book with neither a `finishedAt` nor a `lastRead` date cannot be placed in a day, so it is not counted. Written fresh — `pagesReadThisMonth` answers only for the current month and `pagesReadThisYear` only for the current year, and `readingTimeToday` measures time, not pages; nothing landed totals the pages read today.
- `window.pagesReadThisYear(nowMs)` answers "how many pages did I read this year?": total pages read in the current local calendar year — a book finished this year contributes its full real `book.pages`, a book still in progress and touched this year contributes its progress percent of its pages, rounded (capped at 99 percent for an unfinished book) — with an honest note of how many books were left out for having no known page count. A finished book with neither a `finishedAt` nor a `lastRead` date cannot be placed in a year, so it is not counted. Written fresh — `pagesReadThisMonth` answers only for the current month and `booksFinishedThisYear` counts finished books without pages; nothing landed totals the pages read across the whole year.
- `window.booksFinishedByAuthor(author)` answers "how many books by Frank Herbert have I finished?": the finished count for one named author, the finished titles most recently finished first (up to three, with "and N more"), and what is still open (in progress, not started), from the real `book.author`, `status`, `progress.percent` and finish-date fields — the author matches the same way `booksByAuthor` does (case-insensitive substring), finished means status finished or 100 percent, and books by 'Unknown author' never count. Written fresh — `booksByAuthor` lists up to three titles for a named author with no finished count and no progress split, and `mostReadAuthor` only names the top author; nothing landed answers how many of one named author's books are finished.
- `window.booksFinishedByTag(tag)` answers "how many fantasy books have I finished?": the finished count for one named tag, plus the most recently finished title, from the real `book.tags[]`, `status`, `progress.percent` and finish-date fields — the tag matches the same way `listBooksByTag` does (case-insensitive exact match) and finished means status finished or 100 percent, the same convention `booksFinishedThisYear` uses. Written fresh — `listBooksByTag` lists up to three titles for a named tag with no finished count, `readingStatsByTag` gives counts and pages for a tag but never a finished count, and `highestRatedTag` only names the top-rated tag; nothing landed answers how many of one named tag's books are finished.
- `window.largestSeries()` answers "which series do I have the most books of?": the series with the most books in the library, plus how many of them are finished and the runner-up series when a second series qualifies, from the real `book.series` field — series differing only by case count as one, and a series needs at least two books, so a lone book carrying a series name does not count. Written fresh — `booksBySeries` and `seriesProgress` both need a series name and answer about that one series, and `finishedSeries` answers which series are complete, not which is biggest (the largest series is usually unfinished); ties break by more finished books, then alphabetically.
- `window.duplicateBooks()` answers "do I have any duplicate books?": groups of books sharing the same title and author, most copies first (up to three groups, with "and N more"), from the real `book.title` and `book.author` fields — titles and authors match case-insensitively with surrounding space ignored, so "Dune" and "dune" by the same author are one group, while the same title by a different author is not a duplicate, a book with no title cannot group, and "Unknown author" is never spoken aloud. Written fresh — the import path skips a re-imported file by content fingerprint (and the import-duplicates checkbox deliberately allows copies), but no voice function lists the duplicates already in the library; `searchLibrary` finds books by a query, `booksByAuthor` lists one author's books, and `similarBooks` finds similar books but never flags exact copies.
- `window.highestRatedTag()` answers "which kind of book do I rate highest?": the tag with the highest average rating, plus the runner-up tag when a second tag qualifies, from the real `book.tags[]` and `book.rating` (1–5 stars) — tags differing only by case count as one, a book carrying the same tag twice counts once, and a tag needs at least two rated books to qualify so one lone 5-star book cannot win. Written fresh — `averageRating` is library-wide with no tag split, `readingStatsByTag` needs a tag name and gives counts and pages, never a rating, and `listTags` counts books per tag without ratings; nothing landed answers which tag the reader rates highest.
- `window.booksFinishedByMonth(year)` answers "how many books did I finish each month this year?": the monthly spread of finishes for one local calendar year (default this year) — each month that had a finish, in calendar order, with its count, plus the year's total and the best month when finishes span more than one month — from the same finish-date proxy `booksFinishedThisYear` uses (`finishedAt` when stamped, else `lastRead`). Written fresh — `booksFinishedThisYear` / `booksFinishedLastYear` list titles for one year, `countBooksFinishedInYear` counts without naming months or titles, and `readingStats` only gives this week / this month totals; nothing landed shows how finishes were spread across the months of a year.
- `window.booksFinishedLastYear()` answers "what did I finish last year?": the count and titles of books finished in the previous local calendar year, most recently finished first, from the same finish-date proxy `booksFinishedThisMonth` uses (`finishedAt` when stamped, else `lastRead`) — the January case needs no special handling, last year is simply the year before this one — with an honest "none finished last year" when empty. Written fresh — `booksFinishedThisYear` answers only for the current year, and `countBooksFinishedInYear` counts without naming titles and is not exposed to voice; nothing landed lists last year's finishes.
- `window.listTags()` answers "what tags do I use?": every distinct tag across the library with its book count, most-used first (up to five, with "and N more"), from the real `book.tags[]` field — tags differing only by case count as one tag, and a book carrying the same tag twice counts once. Written fresh — `listBooksByTag` and `readingStatsByTag` both need a tag name, and `recommendByMood` only matches a mood word against tags; nothing landed lists the tags themselves, so a reader could not discover their tags by voice.
- `window.shelfProgress(shelf)` answers "how far along am I on my Sci-fi shelf?": finished count, percent complete, and average progress for one named shelf, from the real `book.shelfId` / `book.progress.percent` fields (same shelf matching as `booksOnShelf`; finished means status finished or 100 percent, the same convention `libraryCompletion` uses). Written fresh — `shelvesSummary` only lists shelves with their book counts, `libraryCompletion` answers for the whole library, and `nextUnreadOnShelf` names one book; nothing landed answers per-shelf completion.
- `window.finishedSeries()` answers "which series have I finished?": up to three completed series, most recently finished first, with "and N more" when there are more — a series is finished when every book in it is finished (status finished or 100 percent, the same convention `seriesProgress` uses), and a series needs at least two books, so a lone book carrying a series name does not count as a series completed. Written fresh — `seriesProgress` and `booksBySeries` both need a series name and answer about that one series, and `shelvesSummary` lists shelves, not series; nothing landed lists series-level completion across the library.
- `window.pagesLeftToRead()` answers "how much do I still have to read?": the total pages left across all unfinished books, from the real `book.pages` and progress, plus the time at the library's 1.5 minutes a page, with an honest note of how many books were left out for having no known page count. Written fresh — `readingPaceEstimate` / `estimatedTimeLeft` answer for one book only, and `pagesReadThisMonth` counts pages already read; nothing landed totals what is still left across the library.
- `window.bookHighlights(query)` answers "what did I highlight in Dune?": the named book's own highlights from the real highlights store (`book.highlights[]`, the reader-saved passages), most recent first, up to three, with each highlight's passage and any note attached to it, plus a count and "and N more". Written fresh — `searchHighlights` only finds highlights by a keyword across the whole library and cannot list one book's highlights, and `searchNotes` reads the book's reading note (`book.notes`), not its highlights. A highlight with neither passage text nor a note cannot be spoken, so it is left out; a highlight with a note but no passage is read back as the note.
- `window.readingTimeToday()` / `window.readingTimeThisWeek()` answer "how long have I read today / this week?": session time is banked into a per-day log (local calendar days, the same dayKey `readingStreak` uses) when a session segment ends — pause, end, or switching to another book — and persists in the vault settings record (restored on unlock), so ending a session no longer throws its time away. The live session's unbanked time counts toward the answers, so they are right mid-session, and `bankedMs` on the session stops time being counted twice across pause/resume and reload. This week sums Monday–Sunday, the same week math `booksFinishedThisWeek` uses. Written fresh — the session timer only answers how long the current session has run, and nothing anywhere kept a per-day total; the time is real measured session time (sessions start when a book is opened and pause when the reader closes), never a pages-per-minute estimate.
- `window.closestToFinishing()` answers "what book am I closest to finishing?": the unfinished book with the highest real progress percent, with about how many pages are left when the page count is known. Written fresh — nothing landed ranks by progress (`whatToReadNext` names the most recently read book and only falls back to the furthest-read one when no book has a read date; `listUnfinished` and `inProgressBooks` sort by recency).
- `window.rateBook(query, stars)` answers "rate Dune 4 stars": sets the book's real `book.rating` (1–5 stars; 0 clears it, the editor's "Not rated") through the real `updateBook` path, with an honest "already rated" when nothing changes. From Grok (canonical pick: `grok/library-style-rating-genre-streak`, `rateBook` — reworked: the pick mutated `book.rating` in place, never persisted, and defaulted a missing number to 3 stars).
- `window.addBookNote(query, note)` answers "note on Dune: the spice must flow": appends the note to the book's real `book.notes` field (the field `searchNotes` reads) through the real `updateBook` path, so an earlier note is never lost. Reworked from Grok (`grok/library-voice-style-2026`, `voiceBookmark` — in-memory only, never persisted; renamed because the landed `bookmarkBook` already saves a position bookmark, while this writes a note).
- `window.jumpToChapter(query, chapter)` answers "jump to chapter 5" / "jump to the chapter called The Prophet": moves the reader through the real `ThingsReader.jump` path (chapter index for EPUBs and text books, page index for PDFs; a single argument is the chapter, so `jumpToChapter(5)` jumps in the open book). With no book named it jumps in the open book, or the book in progress when nothing is open; naming another book opens it first and jumps once it opens. From Grok (`grok/books-voice-controls-2026`, `voice-controls.js` — a stub that returned a string without calling anything).
- `window.setReadingGoal(target)` / `window.readingGoalProgress()` answer "set my reading goal to 24 books" / "how close am I to my reading goal?": the goal persists in the vault settings record (restored on unlock) and progress counts books finished in the goal's local calendar year on the same finish-date proxy `booksFinishedThisYear` uses (`finishedAt` when stamped, else `lastRead`). Written fresh — no goal feature exists anywhere in the repo or the audit.
- `window.assignBookToShelf(book, shelf)` answers "put Dune on the Sci-fi shelf": moves the named book to the named shelf through the real `updateBook` path as a `{shelfId}` patch, with an honest no-match when the book or shelf is not found (the app never invents a shelf — shelves are created only from its shelf form). From Grok (canonical pick: `grok/library-voice-progress-shelf-recommend`, `assignBookToShelf` — reworked: the pick mutated `book.shelfId` in place and never persisted).
- `window.setReadingTheme(name)` answers "switch to night theme": calm/night/classic/forest (plus paper, sepia, dark, light, OLED) map onto the reader's real themes — the open reader's theme control is switched so the appearance changes now, the theme persists on the book's `progress.theme` through `updateBook`, and it is saved as the default for the next book opened. Forest is a real new reader theme (option + CSS). `window.setReadAloudStyle(name)` answers "switch to the bedtime style": normal/slow/expressive/bedtime really set the rate and pitch the read-aloud utterance speaks at, restarting the current excerpt when speaking. Both choices persist in the vault settings record and are restored on unlock. From Grok (canonical pick: `grok/library-voice-stats-themes`, `SHELF_THEMES`/`applyShelfTheme` + `READ_ALOUD_STYLES` — reworked: the pick was a standalone module that only returned a cssVars string and never touched the app; the other copies only returned strings).
- `window.startReadingSession(query)` / `window.getReadingTime()` / `window.endReadingSession()` answer "how long have I been reading?": the session starts when a book is opened, pauses when the reader closes, and persists in the vault settings record (restored on unlock), so a reload keeps counting from the original start instead of losing the session. From Grok (canonical pick: `grok/library-voice-enhancements`, `work/library-reading-stats.ts` — reworked: the pick's state was module-local and lost on reload; no such module is landed).
- `window.lastBookmarkSnippet(query)` answers "what was my last bookmark?": the most recent bookmark's book, position (page for a PDF, chapter otherwise) and stored excerpt, from the real `book.bookmarks[]` store. Written fresh — both audit picks fail on the real data: `grok/library-pace-and-activity` (`lastBookmarkSnippet`) reads an invented `book.excerpt` field and never touches `book.bookmarks[]`, and `grok/library-stats-short-recs-bookmarks` names `makeProgressBookmark` in its test but never defines it.
- `window.mostReadAuthor()` answers "who do I read most?": the author with the most finished books (ties: most books total, then most recently finished), on the real `book.author` field. From Grok (canonical pick: `grok/library-voice-style-2026`, `mostReadAuthor` — reworked: the pick scored summed progress fractions, so a half-read shelf could outrank the author with the most finished books).
- `window.seriesProgress(query)` answers "how far am I in the Dune series?": finished/total books in the named series plus the book currently being read in it and its progress, on the real `book.series` field. From Grok (canonical pick: `grok/library-voice-style-2026`, `seriesProgress` — reworked to add the current book; the audit's named pick `grok/library-voice-controls-series-bookmark-20261201` has no series function in its `app.js`).
- `window.setReadAloudSleepTimer(minutes)` / `window.cancelReadAloudSleepTimer()` answer "stop after 20 minutes": when the timer fires it really cancels the read-aloud utterance (including while paused), and `window.readAloudStatus()` reports the time left. From Grok (`grok/library-voice-stats-timer-recommend`, `sleep-timer-voice.js`), whose `onEnd` callback did nothing on its own.
- `window.pauseReadAloud()` / `window.resumeReadAloud()` pause and resume read-aloud through the real `speechSynthesis.pause()` / `resume()`, and `window.readAloudStatus()` reports the real state (speaking, paused, or idle, with rate, title, and sleep-timer time left). Reworked from `grok/thingsbook-voice-library-controls`, whose `pauseReading`/`resumeReading` only returned strings; the names are `pauseReadAloud`/`resumeReadAloud` because `resumeReading` already opens the Continue reading book.
- `window.setReadAloudRate(rate)` answers "set reading speed to 1.5x": the rate (0.5–2) is stored and really set on the utterance `window.startReadAloud()` speaks, restarting the current excerpt at the new rate while it is speaking. Reworked from `grok/books-voice-controls-2026` (`voice-controls.js`), whose version stored a global nothing read; `window.stopReadAloud()` cancels the utterance. Chapter jump from that branch is now landed — see the `window.jumpToChapter` entry above.
- `window.tagBookByVoice(title, tag)` answers "tag Dune sci-fi": adds the tag to the book's real `book.tags[]` field through the real `updateBook` path. From Grok (`grok/library-voice-stats-notes-tags-2026-12`), reworked so the tag list is passed in the patch only instead of mutating the book in place.
- `window.bookmarkBook(query)` answers "bookmark this page": saves a bookmark at the book's current reading position onto the real `book.bookmarks[]` field (the reader's exact shape) through the real `updateBook` path. `window.markFavorite(query)` / `window.unmarkFavorite(query)` answer "mark Dune as favorite": there is no favorite field on a book, so a favorite persists honestly as the `favorite` tag on `book.tags[]`. Both reworked, not cherry-picked — the audit's copies were in-memory-only or a spoken string with no write.
- `window.searchNotes(query)` answers "find my note about X": searches the reading note (`book.notes`) and tags, case-insensitive. `window.searchHighlights(query)` answers "read my highlights": searches the real highlights store (`book.highlights[]`, the reader-saved passages) plus the reading note, case-insensitive, and says which kind each match is. From Grok (`grok/library-voice-stats-notes-tags-2026-12` for `searchNotes`; `grok/library-voice-stats-highlights` for `searchHighlights`, reworked — the pick only searched `book.notes`, case-sensitively).
- `window.resumeReading()` opens the Continue reading book via the real `readBook` path, instead of only naming it like `window.whatWasIReading()` does. From Grok (canonical pick: `grok/library-voice-more`, the only copy that calls `readBook`).
- `window.setProgress(query, page)` answers "I'm on page 42": converts the page to a percent from the book's real `book.pages`, and persists it through the real `updateBook` path as a `{percent}` progress patch (with `window.formatProgressUpdate` for the spoken reply). Reworked from `grok/library-voice-stats-similar-progress`, whose version treated progress as a bare number, wrote a `lastOpened` field books do not have, and never persisted.
- `window.listFinished()` lists finished books (most recently finished first), and `window.booksRatedAtLeast(minRating)` lists books rated at least N stars (best rated first). From Grok (`grok/library-voice-resume-stats` for `listFinished`); `booksRatedAtLeast` was named in that branch's test but never defined in its `app.js`, so it was written fresh on the real `book.rating` field.
- `window.readingStreak()` answers "What is my reading streak?" in one sentence: consecutive days with reading activity, from each book's last-read date (canonical pick from the seven competing streak copies; see PR).
- `window.longestReadingStreak()` answers "what is my longest reading streak?": the longest run of consecutive days with reading activity anywhere in the library's history, not just the current streak — a reading day is a calendar day on which at least one book has a `lastRead` date (the same day-counting convention `readingStreak` uses), plus a day on which a book was finished where `finishedAt` is stamped. Honest when there is no reading activity at all, and a lower bound like `readingStreak` because `lastRead` keeps only the latest read per book.
- Library voice stats: `window.readingStats()` (books finished this week and this month, average progress, total pages) and `window.readingStatsByTag(tag)` (finished / in-progress counts by tag, since books have tags, not genres). From Grok.
- Build: `Build-Android.ps1` default version code now tracks the release via `set-version.py` (1.17.0 → 11700); a manual build can no longer stamp a stale code.
- `window.similarBooks(query)` answers "what books are similar to Dune?": up to 3 books from the real library — same series first, then same author, then most shared tags — never the book itself, and an honest "nothing similar" when no other book shares its series, author, or tags. Written fresh on the real `book.series` / `book.author` / `book.tags[]` fields (audit family #6; the audit's picks were never verified against the real data shapes).
- `window.listBooksByTag(tag)` answers "list my sci-fi books": up to 3 books carrying that tag in the real `book.tags[]`, best rated first, with an honest no-match. Written fresh (audit family #5; the audit's picks were never verified against the real data, and on `grok/library-books-by-genre` the code exists only as a snippet inside GROK-NOTE.md, never applied). Books have tags, not genres — tags ARE the genre mechanism, so no `book.genre` field is invented.
- `window.staleBooks(days)` answers "what haven't I opened in a while?": up to 3 unfinished books untouched for at least N days (default 30), longest untouched first, from the real `book.lastRead` / `book.added` timestamps. My pick — not in the audit and not a duplicate of anything landed (`listUnfinished` names the most recently read; nothing answers for books going stale). Honest limit: a book with neither a `lastRead` nor an `added` date cannot be shown stale.
- `window.booksFinishedThisMonth()` answers "what did I finish this month?": the count and titles of books finished in the current calendar month (the user's local calendar month), most recently finished first, from the real finish date (`finishedAt` when stamped, else `lastRead` — the same proxy `readingStats` uses), with an honest "none finished this month yet" when empty. Distinct from `readingStats`, which only counts them.
- `window.libraryCompletion()` answers "how much of my library have I finished?": total books, finished and unfinished counts, and the finished percentage (finished means status finished or 100 percent, as in `readingStats`). Distinct from `librarySummary`, which gives counts by status and average progress but no finished percentage.
- `window.recommendFromTopAuthor()` answers "what should I read next by my favourite author?": the next unread book by the user's most-read author — best rated, then most recently added, never started — calling the shared `topAuthor()` ranking `mostReadAuthor` answers from (most finished books; ties: most books total, then most recently finished), so the ranking is defined once, not copied; honest when there is no unread book by that author, or no finished books at all.
- `window.booksFinishedThisYear()` answers "what did I finish this year?": the count and titles of books finished in the current calendar year (the user's local calendar year), most recently finished first, from the same finish-date proxy `booksFinishedThisMonth` uses (`finishedAt` when stamped, else `lastRead`), with an honest "none finished this year yet" when empty.
- `window.longestAndShortestBook()` answers "what is my longest and shortest book?": the longest and shortest books in the library by the real `book.pages`, with an honest note of how many books were left out for having no known page count. Written fresh — nothing landed answers for page-count extremes (`recommendShortBook` picks the shortest unfinished book under a limit, not the library's longest and shortest).
- `window.topRatedBooks()` answers "what are my best books?": up to 3 highest-rated books, best rated first, ties by most recently read, from the real `book.rating` field (1–5 stars; 0 or absent means unrated and never ranks). Distinct from `booksRatedAtLeast`, which lists books at or above a caller-chosen minimum, and from `unratedBooks`, which lists the opposite end.
- `window.inProgressBooks()` answers "what am I in the middle of?": up to 3 books started (real progress above 0 percent) but not finished, most recently read first, with their progress percent. Substitute for the planned `unfinishedBooks` — `listUnfinished` already answers "which books haven't I finished?" with the same shape, so a second function under that name would be a duplicate; this isolates the started-but-unfinished middle, which nothing landed answers. A book with status "reading" but 100 percent progress counts as finished, as in `readingStats`.
- `window.booksAddedThisMonth(nowMs)` answers "what books did I add this month?": the count and titles of books added in the current calendar month (the user's local calendar month), most recently added first, from the real `book.added` date — the same local-calendar rule and "and N more" pattern as `booksFinishedThisMonth`, but on the added date, so the finished-with-no-date limits do not apply; a book with no `added` date cannot be placed in a month, so it is not counted.
- `window.booksAddedLastMonth(nowMs)` answers "what books did I add last month?": the count and titles of books added in the previous local calendar month, most recently added first, from the real `book.added` date — the same month math as `booksFinishedLastMonth` (the January case correctly reaches back into the previous December) and the same "and N more" pattern as `booksAddedThisMonth`; a book with no `added` date cannot be placed in a month, so it is not counted.
- `window.unratedBooks()` answers "which books haven't I rated yet?": up to 3 books with no rating at all on the real `book.rating` field, most recently read first, with an honest "every book is rated" when none match. Substitute for the planned `listBooksByAuthor` — `booksByAuthor` already answers "what books do I have by X" on the real `book.author` field, so a second function with the same purpose would be a duplicate.
- `window.booksFinishedLastMonth(nowMs)` answers "what did I finish last month?": the count and titles of books finished in the previous local calendar month, most recently finished first, from the same finish-date proxy `booksFinishedThisMonth` uses (`finishedAt` when stamped, else `lastRead`) — the January case correctly reaches back into the previous December — with an honest "none finished last month" when empty. A finished book with neither date cannot be placed in a month, so it is not counted.
- `window.booksFinishedLastWeek(nowMs)` answers "what did I finish last week?": the count and titles of books finished in the previous local calendar week (Monday–Sunday in the user's local calendar — the app has no calendar-week helper; `readingStats` counts a rolling 7 days instead, so the week is defined here), most recently finished first, from the same finish-date proxy `booksFinishedThisMonth` uses (`finishedAt` when stamped, else `lastRead`), with an honest "none finished last week" when empty. A finished book with neither date cannot be placed in a week, so it is not counted.
- `window.booksFinishedThisWeek(nowMs)` answers "what did I finish this week?": the count and titles of books finished in the current local calendar week (Monday–Sunday in the user's local calendar), most recently finished first, reusing `booksFinishedLastWeek`'s `mondayOf()` week math exactly and the same finish-date proxy `booksFinishedThisMonth` uses (`finishedAt` when stamped, else `lastRead`), with an honest "none finished this week yet" when empty. A finished book with neither date cannot be placed in a week, so it is not counted.
- `window.pagesReadThisMonth(nowMs)` answers "how many pages did I read this month?": total pages read in the current local calendar month — a book finished this month contributes its full real `book.pages`, a book still in progress and touched this month contributes its progress percent of its pages, rounded (capped at 99 percent for an unfinished book) — with an honest note of how many books were left out for having no known page count. A finished book with neither a `finishedAt` nor a `lastRead` date cannot be placed in a month, so it is not counted.
- `window.recommendShortestUnread()` answers "what is the shortest book I have not started?": the shortest never-started book (not finished and 0 percent progress) by the real `book.pages`, with no page cap and an honest note of how many unread books were left out for having no known page count. Distinct from `recommendShortBook`, which picks the shortest unfinished book under a 150-page limit and includes books already in progress, and from `longestAndShortestBook`, which gives the library's extremes regardless of whether they were started.
- `window.recentlyAddedBooks()` answers "what books did I add recently?": up to 3 most recently added books from the real `book.added` date, most recently added first, with the same "and N more" pattern. A book with no `added` date cannot be ranked, so it is not listed (the same exclusion `booksAddedThisMonth` applies).
- `window.booksByRating(rating)` answers "which books did I rate exactly 4 stars?": up to 3 books rated exactly N stars on the real `book.rating` field, most recently read first (0 or absent means "Not rated" and never matches), with an honest "no books rated N stars" when none match and a "ratings run 1 to 5" answer for a rating outside 1–5 instead of a crash. Distinct from `booksRatedAtLeast` (at or above a minimum) and `topRatedBooks` (the top of the library).

- Vendor 14 agent skills from agenticskills.io into `build-loop/` (superpowers, Sentry, Vercel, Google rust-skills) with a per-partner install sheet; fix the updater's repo-basename clone collision (anthropics/skills vs getsentry/skills).
- `window.recentReadingRecap(limit)` answers "what have I read recently?": the last few books with a read date, most recently read first, each with its progress and a relative day label (today, yesterday, N days ago). From Grok (canonical pick: `grok/recent-reading-assistant`, `recentReadingSummary` — a standalone module, never wired in; reworked onto the real `books` array and the file's voice-answer style).
- `window.randomUnfinishedBook()` answers "surprise me": a genuinely random unfinished book, a different pick on different calls — finished books are never picked. From Grok (canonical pick: `grok/random-unfinished-book`, landed as written).
- `window.recommendShortBook(maxPages)` answers "something quick to read": the shortest unfinished book with a real page count, under `maxPages` (default 150), shortest first, best rated breaking ties, with its page count and the time it takes at the library's 1.5 minutes a page. From Grok (canonical pick: `grok/library-stats-short-recs-bookmarks`, `recommendShortBook` — reworked: the pick also matched books with no page count and read an invented `book.pageCount` field; books store only `book.pages`, and a book with no page count is unknown, not short).
- `window.nextUnreadOnShelf(shelfName)` answers "what should I read next on my sci-fi shelf?": the next unread book on the named shelf (best rated, then most recently added), using the same shelf matching as `window.booksOnShelf`. From Grok (canonical pick: `grok/library-style-features`, `nextUnreadOnShelf` — reworked: the pick's implementation never made it into that branch's `app.js`, only its test did, so it was written fresh on the real books/shelves shapes).
- `window.recommendByMood(mood)` answers "recommend something uplifting / something light": the best rated unfinished book whose tags match the mood or style asked for, saying which tag matched. From Grok (canonical pick: `grok/library-style-voice-features`, `recommendByStyle` — reworked: the pick read the mood from the DOM (`.book-card` `data-tags`) instead of the books array, so this is written fresh on the real `book.tags[]` field; books store tags, not moods, so the answer matches the mood word plus a few plain synonyms against the tags the books actually carry, and says so when nothing matches).
- `window.readingPaceEstimate(query)` answers "how long to finish Dune?" (or, with no book named, the book on the Continue reading card): the time left from the book's real page count and progress, at the library's established 1.5 minutes a page, saying so. From Grok (canonical pick: `grok/library-pace-and-activity`, `readingPaceEstimate` — reworked: the pick took a words-per-minute argument and assumed 250 words a page, neither of which the library stores; there is no reading-speed figure in the app, so this uses the tooltips' 1.5 minutes a page and names it).
- `window.booksBySeries(series)` answers "what books are in the Dune series?": up to 3 books in the named series, in series order from the real `book.seriesNumber` (books without a number sort last, most recently added first; a series with no numbers at all lists most recently added first), with "and N more" when there are more. Series matching mirrors `seriesProgress` (case-insensitive substring on the real `book.series`; an exact-name match wins, else the series with the most books). Distinct from `seriesProgress`, which answers how far along the series you are, not which books it holds.
- `window.mostRecentlyFinishedBook()` answers "what was the last book I finished?": the single most recently finished book and the date it was finished, from the same finish-date proxy `booksFinishedThisMonth` uses (`finishedAt` when stamped, else `lastRead`) and the same finished convention (status finished or 100 percent). A finished book with neither date is never the answer; when finished books exist but none has a date, the answer says so instead of guessing. Distinct from `listFinished`, which lists finished books regardless of when, and from `booksFinishedThisMonth`, which only counts this month's finishes.
- `window.averageRating()` answers "what is my average rating?": the average rating across rated books only, to one decimal, plus how many books are rated and how many are unrated, on the real `book.rating` field (1–5 stars; 0 or absent means "Not rated" and is excluded from the average, never counted as a zero). Distinct from `topRatedBooks`, which lists the highest-rated books, and from `booksRatedAtLeast` / `booksByRating`, which list books at a rating.

## 1.17.0 — 2026-12-07

- CI: cross-platform verification (Ubuntu + Windows) for the Electron app and Rust core, plus a rolling draft release via Release Drafter.
- Library voice features from Grok: `window.startReadAloud(query)` (local Web Speech read-aloud of current or queried book),
  `window.markAsFinished(query)` (marks a book finished by voice), `window.booksOnShelf(shelfName)` (lists books on a named shelf),
  and `window.booksByAuthor(query)` (lists books by a specified author).
- `window.recommendBookFromLibrary()` suggests an unfinished book in one sentence: the best rated one (4 stars or more),
  or else one you tagged. For a voice assistant or a script. From Grok.
- More one-sentence library answers for a voice assistant or a script, from Grok: `window.progressOnBook(query)`
  ("How far am I in Dune?"), `window.searchLibrary(query)` (up to three books by title, author or series),
  `window.estimatedTimeLeft()` (time left in the book on the Continue reading card, at the tooltips' 1.5 minutes a page)
  and `window.librarySummary()` (books reading, unread and finished, and the average progress).
- Three more one-sentence library answers for a voice assistant or a script: `window.listUnfinished()` (up to three
  unfinished books with their progress), `window.whatToReadNext()` (the Continue reading book, or else the best rated
  book you have not opened) and `window.shelvesSummary()` (your shelves and how many books are on each). From Grok.
- Those answers never call an unfinished book "100 percent read", and "what to read next" suggests a book read part
  way with no read date (restored or synced) instead of saying every book is finished.
- Assistants: added Google Chrome's modern-web-guidance skill in `.agents/skills/` (offline web best-practice guides), with its usage tracking removed. See `PRIVACY-PATCH.md` in that folder.
- Free AI review on every pull request (`.github/workflows/ai-review.yml`), using OpenRouter's free models, so reviews
  keep coming when Cursor Bugbot's quota runs out.
- Library voice style helpers: `whatWasIReading`, `timeLeftEstimate` and `nightModeHint` voice helpers.

## 1.16.0 — 2026-11-18

### Name
- ThingsBook is now **AnF Books**: the window and app titles, the Android app name and share-sheet entry,
  messages, the KOReader device name for new sync setups, backup and notes file names, and the release
  files (`AnF-Books-Independent-<version>.exe`, `AnF-Books-Android-<version>.apk`). It installs over
  ThingsBook as before: the Android app ID, signing key, storage, settings and the `.thingsbook` backup
  format are unchanged, so the library, backups and voice pack carry over.

### New
- **Kevo voice pack:** the 13 voices from AnF (Kevo, Nath, Burt, Dav, Cart, Bria, Jean, Aust, Bra, Lil,
  Seraf, Husky and Grandpa) now come with AnF Books on Windows, Android and in the browser. Pick one
  in Voice ("Kevo pack: …"): it reads with the installed device voice that best matches its accent and
  gender, and "Hear this voice" plays its recording. Your private personal voices are unchanged.
- `window.whatWasIReading()` answers "What was I reading?" in one sentence (the book on the Continue reading card),
  for a voice assistant or a script. From Grok.
- KOReader sync: share EPUB and PDF reading positions with KOReader through a Progress sync server
  (library menu › Library tools & backups › KOReader sync). Off until you enter a server; when another device is further along,
  the reader offers to jump there. Only the book's KOReader ID, page or chapter and percentage are sent;
  the password is not stored. The Windows and Android apps make the request (not the browser version).

### Development
- `core/tests/latency.rs` checks the latency budgets on a release build in CI: opening a 300-chapter
  EPUB 2 or 3 and loading its first chapter under 150 ms, parsing a 200-entry OPDS feed under 100 ms.

### Library
- A book's tooltip shows its series, shelf, the date it was added and when it was last read.
- New sorts: "Has file name first" and "No file name first".

### Repairs
- `app.js` was cut short by a direct push to `main` (commits 06a8249 and 36fbb7a, 17 November); restored in full with only the intended tooltip line kept.

### For builders
- **One rulebook for every assistant:** `AGENTS.md` now holds the engineering rules (pure Rust core,
  no telemetry, no polling, replace in place, speed budgets) and who works where. `CLAUDE.md`,
  `GEMINI.md` and Copilot point to it. A `verifier` agent runs the checks before a pull request, and CI
  now fails on Rust lint warnings.

## 1.15.1 — 2026-11-13

Two finished improvements from the 1 November overnight work that were left on a side branch and
never reached `main`:

### Fixes
- **One clear message instead of silent failures:** an unexpected error anywhere in the app now shows
  a short "Something went wrong" notice (at most one at a time); harmless browser notices such as a
  cancelled page drawing are ignored.
- **Personal voices:** "1/2" is read "one half" (also 2 1/2, 1/3, 2/3, 1/4, 3/4); phone numbers are
  read digit by digit; "Dr.", "Mr.", "Mrs." and "Ms." are expanded before "and", "or" and quotes too.
  Ranges such as "200-2000" or "pages 300-1500" stay ranges.
- **Citations:** the Cite dialog includes the PDF page (BibTeX `pages = {n}`, "(p. n)" in APA/MLA), and
  every BibTeX entry gets a usable key even when the book id has no letters or digits.
- **Screen readers:** the Focus and Full screen buttons say whether they are on, and the book text
  area has a name.

### Development
- New `app-reader-core.cjs` (app and reader helpers, error filter, accessibility markup); more cases
  in `small-fixes.cjs`; `check-1125.py` reads the version from `package.json`.

## 1.15.0 — 2026-11-13

### New
- **Rename and delete shelves.** "Edit" beside Your shelves (and "Shelves" in the phone tools) opens
  a shelf manager. Deleting a shelf moves its books to another shelf; no book is ever deleted.
- **Many more ways to sort the library**, grouped in the sort menu: oldest added, least recently
  opened, random; title, author, series and file name A–Z or Z–A; most or least progress, shortest
  time left, status, rating; pages, file size, year published, publisher, language and format; number
  of tags, length of notes, and books with or without a cover. Books missing a value (no year, no
  series…) go last.
- Book tooltips, book details and Continue reading show how much is read and about how long is left.
- Esc clears the library search.

### Repaired before release
- Automated edits made by other assistants between 1.14.3 and this release had cut `index.html`,
  `app.js` and this changelog short and rebuilt them from memory. That removed the backup summary,
  the recovery code download and the "I have saved my recovery code" confirmation before a backup,
  stopped restore from accepting older `.json` backups, damaged the protected-PDF dialog, and put
  duplicate reader controls on the page, which made the automated tests fail. None of that was ever
  released. The damaged files were restored from the last good version and the useful changes
  (sorting, progress details, shelf manager, selection fixes) were added back on top.

### Fixes
- Selecting text on touch screens is detected more reliably, so a swipe no longer turns the page
  while you are selecting, and highlighting works even when the selection reports no text.
- **Citations:** MLA and Chicago drafts no longer end "n.d.." when the year is missing, and BibTeX
  escapes `& % # _ $` in titles, authors and publishers so the entry compiles in LaTeX.
- **Personal voices read cents correctly:** "$1,234.5" is "... dollars fifty cents" (it was read
  "dollars.five") and "$0.01" is "one cent".
- **Dialogs have names for screen readers:** the upload, shelf, protected-PDF, book-details and reader
  dialogs now announce a title when they open.

### Documentation
- `README.md` project status and `Start-here.txt` described 1.12.5; both now describe 1.14.3.

### Development
- New `integrity.cjs` fails if `index.html` is cut short, has duplicate ids or loses an element the
  app uses, if a listed script is missing or does not parse, if the backup confirmation or the
  protected-PDF dialog disappears, or if the changelog loses a release.
- New `small-fixes.cjs` covers the three fixes above and checks that `index.html` has no duplicate ids
  and that every dialog has an accessible name.

## 1.14.3 — 2026-10-27

### Long listening with the screen off
- **A PDF page that was being drawn when the screen turned off now opens.** Drawing for the screen
  waits for the display, which never comes while it is off, so whole-book reading could stall at that
  page until the screen was turned on again. The page is now drawn again in one go.
- **Windows:** while reading aloud, the PC no longer suspends ThingsBook when the screen turns off or
  the computer is idle (the quiet moments while the next words are prepared do not count as playing
  audio), and a minimised window keeps full speed. Both end when reading stops or pauses.

### Development
- New `endurance-browser.cjs`: with the page hidden and no screen refreshes, whole-book reading goes
  through all 40 chapters of an EPUB and all 60 pages of a PDF to the end, with memory, page size and
  event listeners staying flat; and a page caught mid-drawing by the screen turning off still opens.

## 1.14.2 — 2026-10-27

### Reading aloud with the screen off (Android)
- **PDFs keep reading past the end of a page with the screen off.** Drawing a PDF page waited for the
  screen to refresh, which never happens while it is off, so whole-book reading of a PDF stopped at
  the first page turn. Pages are now drawn in one go when the app is not visible.
- **"Keep reading in background" is on by default** and remembered, so reading aloud continues when the
  screen turns off or you switch apps (the notification shows no book title). Turn it off in Voice to
  close the library whenever you leave the app. Paused in the background for 15 minutes, ThingsBook
  stops and closes the library as before.
- While reading in the background the page keeps a high priority, so Android is less likely to end it
  to free memory; if it still does, ThingsBook reopens locked instead of crashing.
- The sleep timer is also checked at every passage, so it ends on time even when Android delays timers.

### Reading
- **Details** in the reader heading edits the book's title, author and other details without leaving
  the book; the heading updates. Details you edit are never changed by the automatic tidy-up.
- Chapter names come from the book's table of contents (EPUB 3 or EPUB 2) where it names the chapter;
  reading order stays the book's own (its spine).
- Places saved by 1.14.0 and earlier reopen at the same paragraph (1.14.1 counted long paragraphs
  differently). Older whole-passage highlights inside a long paragraph mark only their own text.
- A scanned PDF page also offers **Always recognize scanned pages**.

## 1.14.1 — 2026-10-27

Fixes from reviewing a screen recording of 1.14.0 on Windows and two outside reports.

### Read aloud
- **Turning the page no longer stops reading.** The arrows, Next/Previous chapter, the page list, the
  keyboard and swipes carry on reading from the first words of the new screen or page.
- **Personal voices start in a second or two after the first time** (Windows): stopping, pausing or
  turning a page used to restart the voice engine and reload its model, which took 10-20 seconds and
  caused most of the long "Buffering" pauses. The engine now stops the passage it is reading and keeps
  the model loaded. It also uses up to four processor threads instead of two.
- **Read aloud starts at the screen you are looking at** when your saved place is somewhere else, and
  no longer jumps back to the start of a long paragraph that began on the previous screen.
- **Follow text moves only when the words being read leave the screen,** and only forward, instead of
  jumping back and forth while a long paragraph is read.
- **Status line is accurate:** it says "Narration stopped" when reading stops, instead of still saying
  "Reading in your personal voice. Preparing the next segment locally."
- **Personal voices say dates, years and numbers as words** ("August 22, 2022" is read "August
  twenty-second, twenty twenty-two"), titles ("Dr." as "Doctor") and initials ("R.A." as "R. A.").
  The page text is unchanged.
- Blank PDF pages are skipped when reading the whole book instead of counting as unreadable scans.

### Reading
- **Paragraphs are no longer cut in the middle of a sentence.** Long book paragraphs stay whole with
  their italics and links; long plain-text paragraphs are split only at the end of a sentence.
  Existing highlights and bookmarks are found again by their text.
- **Cleaner PDF page text:** no stray spaces inside words ("five thou sand", "fatig ue") or before
  punctuation, hyphenated line ends joined, and paragraphs found from indents and spacing.
- A blank PDF page says "This page appears to be blank" instead of asking for text recognition; a
  scanned page offers **Recognize this page** right beside the message.
- The PDF ready message matches the layout (no "text shown below" when no text is shown).
- The chapter, percent and "saved" line is no longer hidden behind the floating controls bar.

### Reader tools
- On wide screens Tools opens as a panel beside the page, and the page narrows to stay readable,
  instead of a sheet covering the bottom half.
- New **Study** tab for Reflections, Dictionary, Cite, Compare and Flashcard (they were mixed into
  Appearance). Typeface and spacing settings are hidden for PDF page images, where they do nothing.
- Every control has a visible name: passage buttons, the chapter position slider, ambient sound and
  its volume; sliders show their value; the font picker uses an app button.
- The selected tab is clearly marked; dropdown lists are readable in every theme; buttons follow the
  dark themes. The reader heading shows the author (and "PDF") instead of "ONE MORE CHAPTER".

### Library
- **Clean titles and authors:** names like "One Nation Under Blackmail, Volume 2 (Whitney Webb)Trine
  Day 2022" become the title "One Nation Under Blackmail, Volume 2" by Whitney Webb, and catalogue
  authors like "DeBona, Guerric, 1955-" become "Guerric DeBona". Applied to new imports and once to
  books already in the library; details you edit yourself are kept.
- Books with a real cover show the cover alone, without the generated title painted over it.
- Shelves no longer show their own scrollbars; "Connections" and "Daily recall" no longer look
  selected; the sort menu is no longer cut off; spines leave out "Unknown author".

### Development
- New tests: `narration-browser.cjs` (reading through page turns, starting on screen, forward-only
  follow, stop status, blank pages), `voice-worker-cancel.cjs` (cancelling inside the voice worker
  keeps the model loaded) and `speech-text.cjs` (spoken numbers, PDF text, sentence splitting).

## 1.14.0 — 2026-10-27

### New
- **No more accidental duplicates.** A book that is already in your library (same content, whatever its
  file name) is not imported again; the import names the book it matches. Converted books (Kindle, Word,
  ...) are matched by their original file. Tick "Also import books already in my library" to keep a
  second copy. The check covers every byte but reads large PDFs 4 MiB at a time, never whole. Books
  saved earlier get their fingerprint in the background while the app is idle (except converted ones).
  Fingerprints are kept inside each book's encrypted details.
- **RTF documents (.rtf)** from WordPad, TextEdit, Word or pandoc import as EPUB: chapters at headings,
  bold/italic/underline and super/subscript, lists, tables, links, pictures (PNG and JPEG) and
  footnotes (gathered into a linked Notes chapter), with the title and author the document records.
  Text in other alphabets is decoded with the document's or font's code page. Page headers and
  footers, comments and other hidden parts are left out.
- **Open with ThingsBook (Android).** ThingsBook appears in "Open with" and the share sheet for the book
  formats it imports, so a book downloaded in the browser or received in a chat goes straight in. The
  import dialog opens with the files chosen (after you unlock, if the library is locked), and nothing is
  saved until you confirm. Each shared file is readable once, only by ThingsBook, for 30 minutes.

## 1.13.0 — 2026-10-26

Many more book formats (Kindle, Word, OpenDocument, FictionBook, comics, Markdown, web pages), PDFs up
to 500 MB opened by byte range, saved OCR text, library search inside PDFs, and much faster, lighter
storage and backups. Install over 1.12.5; your library is converted in the background.

### New
- **Kindle books (MOBI, AZW3, combined MOBI)** import by being converted to EPUB once, at import.
  Uses foliate-js's parser (MIT, vendored by `work/vendor-foliate.py`). DRM-protected books are
  refused with an explanation, never decrypted.
- **Word documents (.docx)** import as EPUB, split into chapters at headings, with images, tables,
  lists and links. Uses mammoth.js 1.13.0 (BSD-2-Clause), loaded only when a .docx is imported.
  Legacy .doc and password-protected files explain how to save a usable copy.
- **FictionBook (.fb2, .fb2.zip, .fbz)** import as EPUB, including footnotes, poems and
  non-UTF-8 encodings such as windows-1251.
- **OpenDocument text (.odt)** from LibreOffice, OpenOffice or Google Docs imports as EPUB: chapters at
  top-level headings, bold/italic/underline and super/subscript from the document's styles, numbered
  and bulleted lists, tables, links and embedded images. Footnotes are gathered into a linked Notes
  chapter; generated tables of contents, comments and tracked deletions are left out.
  Password-protected documents explain how to save a usable copy.
- **Markdown (.md) and saved web pages (.html, .htm)** import as EPUB, with chapters at top-level
  headings, tables, code, links and embedded images. Title and author come from Markdown front matter
  or the page's meta tags; a page's article is kept without its site menus. Nothing in the file runs
  or is fetched: scripts, styles, frames and forms are removed, and images that are not embedded in
  the file show their description instead. Markdown uses marked 18.0.14 (MIT), loaded only when a
  Markdown file is imported.
- **Precise highlights.** Highlighting a few words marks only those words instead of the whole
  passage; highlights from earlier versions still mark their whole passage.
- **Comic archives (.cbz)** import as EPUB, one page per image in natural order, with title and
  writer from ComicInfo.xml.
- **PDFs up to 500 MB.** Other formats keep the 100 MB limit.
- Converted books offer "Download EPUB" instead of "Download original".
- **Library-wide search covers PDF text.** PDFs with a text layer are indexed page by page (read by
  byte range); a match opens the book on its page. Scanned PDFs are still searched inside each book.
- **Compare PDFs side by side.** The comparison pane now accepts PDFs (including two different PDF
  books): pages are listed and each page's text is shown when chosen; the PDF is read by byte range.
- **Recognized text is kept.** Text recognized on a scanned PDF page is saved, encrypted, with the book
  (per page; the book and page are sealed inside and checked), so the page shows it again after
  closing or restarting and library search includes it. Removing a book removes it. It travels in
  version 2 backups; on restore, records that do not verify for their book and page are dropped.

- **Built-in private voices (Android, private builds).** `work/release.py --voice-pack <file>` bundles
  your private voice pack into the APK; on first launch with no personal voices installed, the app
  installs it through the usual checks. The pack never goes into the repository or GitHub builds.

### Faster and lighter
- New books are stored as 4 MiB encrypted pieces (IndexedDB "chunks" store; each piece is bound
  to its book, position and count). Saving reading progress or notes now rewrites a few hundred
  bytes instead of the whole book.
- Books from 1.12.5 and earlier are converted to pieces in the background while the app is idle.
- PDFs import and open by byte range: a 300 MiB PDF imported within about 100 MiB and opened within
  about 180 MiB of extra memory in Chromium (previously about four whole copies when opening).
- Downloads, search and backups read books one piece at a time.

### Backups and restore
- **Fixed:** libraries over about 384 MB could not be backed up (one JSON string hit the browser's
  string limit) and showed a misleading "more free memory" error.
- Backups use version 2, a streaming format, whenever a library holds chunked books or is too big
  for version 1. Version 1 is still written byte-for-byte for small whole-file libraries.
- Restore reads a backup one piece at a time into a staging store and replaces the library in one
  transaction. Nothing changes until every piece is verified; a damaged backup says so and leaves
  the library intact. Restoring 150 MiB peaked about 92 MiB above baseline in Chromium.
- Restore reports incomplete backups and backups from newer versions clearly.
- **Fixed (Android):** version 2 backups were refused by the export bridge; `application/octet-stream`
  is now allowed (needs the rebuilt APK).

### Reliability
- Opening a PDF with a damaged piece now shows "This book file is damaged or incomplete" instead of
  waiting forever.
- An open PDF stops decrypting as soon as the library locks.
- Stray pieces left by an interrupted import are removed at the next unlock.
- **Fixed:** turning PDF pages quickly (or jumping from a search result) could leave an uncaught
  "rendering cancelled" error; a cancelled page render now just stops.

### Compatibility
- Database version 4 only adds the "chunks", "staging" and "ocr" stores; libraries upgrade in place (tested
  in Chromium against a 1.12.5 profile).
- **Going back to 1.12.5 after updating:** the library still unlocks, but books stored as pieces
  (all new imports and, after background conversion, older books too) do not open there. Nothing is
  lost; the new version reads them.
- 1.12.5 cannot restore version 2 backups. Update every device before moving a library.

### Development
- `node work/run-tests.cjs` runs the portable tests on any OS (19 pass; Electron, Windows and
  live-network tests are listed as skipped). Chromium tests cover upgrade, Kindle/Word/FB2/comic
  import, PDF range loading and restore.
- `.github/workflows/tests.yml` runs those tests and the Rust core tests; the template workflows that
  could not pass in this repository were removed. GitHub Actions jobs are currently not starting
  because of an account billing/spending-limit issue.

### Before releasing
- Windows: run the Electron/runtime checks (`work/tests/check-1125.py`) and the release verifier.
- Android: rebuild the APK, install over 1.12.5 without uninstalling, then import a book, back up and
  restore. Android saves at most 1 GB per export (`MAX_TRANSFER`), which also caps backup size there.
