# Pre-rendered voices — Burt reads the book, the phone plays a file

## Outcome and pass/fail

The user picks a pack voice and hears a whole book in that voice, offline,
without a huge model on the phone and without ever being told a substitute
is the real voice.

Pass/fail, in order:

1. **Ears first.** A voice is only "the voice" when the user has heard a clip
   and said so. Dec 20, 2026: the dry, original-reference VoxCPM2 Burt clip
   was approved — "This is very close. We can go with it. It could use some
   natural anunciations but we can do without them too." Natural
   annunciation/enunciation polish is a later improvement, not a blocker.
2. A rendered book imports with its chapters, resumes where listening
   stopped, and plays offline.
3. The narrator line is always true: named only on a verified receipt,
   "Unknown narrator" otherwise.
4. No model, pack sample or book is committed, bundled or uploaded.

## Why pre-render, plainly

VoxCPM2 is about 3.57 GB and slow on CPU — measured Dec 20, 2026 at roughly
7.5 minutes for a 5.44-second clip on the VM (a paragraph-length rate was
being measured separately; treat any whole-book estimate as hours to days of
computer time, not minutes). That rules it out as a phone engine forever,
and rules out live reading anywhere. It does not rule out Burt: render ahead
on a computer that can sit and work, carry the finished audio to the phone.

This is the honest shape of the feature, not a trimmed one:

- **Computer (laptop/VM), ahead of time:** `work/prerender/prerender.py`
  splits chapters into sentence-sized chunks, calls the user's own local
  engine command per chunk, checkpoints each chunk, and assembles a
  chaptered `.m4b` plus a receipt.
- **Phone/app, offline:** Audiobooks in the sidebar (or 🎧 Pre-rendered in
  the narrator bar) imports the `.m4b`, encrypts it with the library key,
  and plays it with chapters, resume, speed and skip. No engine runs.

Truth gate (user's ears, Dec 23, 2026: live pack voices were "nothing
close to the originals"): pack voices no longer narrate live at all —
no Pocket clone, no pitch/rate device voice under a pack name. Reading
anything *now* uses a device voice under its own name; a pack voice is
heard only as its original sample preview or as pre-rendered audio.

## Truthful labelling (the 1.18.3 / 1.18.4 lesson)

Three different things, never blurred:

| What | Label the user sees |
|---|---|
| Pack sample preview | "Hear this voice" — the original curated recording, a preview, not narration |
| Live reader, pack voice selected | Refusal: "…cannot read live on this device — no substitute will speak under that name… queue a chapter with Narrate with…, or choose a device voice below under its own name" |
| Pre-rendered file, receipt verified | "Burt (pre-rendered · VoxCPM2)" |
| Pre-rendered file, no/mismatched receipt | "Unknown narrator (imported audio)" |

The receipt (`anf-prerender-receipt/1`) names narrator and engine and pins
the audio by byte size and SHA-256. The app hashes the exact bytes imported;
only a match earns the name, in the shelf, in "Now playing", and in the
voice signal (`ThingsPrerendered.signal()` / the `anf:voice-signal` event,
which reports what truly played: kind, narrator line, verified or not,
engine only when verified, chapter, position). A pre-rendered voice is
deliberately **not** an entry in the live voice picker: selecting it there
could not read the open book, and a picker entry that cannot speak is how
substitutes get labelled as the real thing. The narrator bar carries a
🎧 Pre-rendered button to the files instead.

The 18 curated pack samples stay byte-identical, are never rewritten, never
go to a cloud, and are not in this repo's render path at all: the tool takes
a local reference path, hashes it for job identity, and never copies it.

## Render tool mechanisms

Original implementation; mechanisms studied in calibre-voicebox (Dec 2026),
no code taken:

- **Chaptered M4B** — ffmpeg concat + ffmetadata chapters (the Nero `chpl`
  marks the app reads back; parser verified against real ffmpeg output).
- **Resume without re-TTS** — chunk audio + receipt are checked by hash; a
  closed laptop costs at most one chunk. Rerunning the same command resumes,
  and assembly-only retries never re-render.
- **Narrator change refuses** — narrator, engine, engine command, reference
  hash and chunk size are the job identity. Changing any of them against an
  existing job folder is refused rather than mixing two voices in one book.
- **Receipts/checkpoints** — per chunk (hash, WAV hash, seconds, render
  time) and one final receipt. The pace of finished chunks gives a plain
  hours estimate for the rest; `--dry-run` counts the work first.

Input today: a `.txt`/`.md` book with `#` chapter headings, or a folder of
chapter files. The engine command is the user's template with `{text}`,
`{out}`, `{reference}`, run without a shell.

## In-app

- Import `.m4b`/`.m4a` (chapter marks read by box-walking slices, so a large
  book is never read whole for its chapters) or plain `.mp3`, judged by magic
  bytes, capped at 500 MB. Receipt verification hashes the file once.
- Sealed with the library key in the same chunked form as books
  (`ThingsChunks`), in its own IndexedDB stores (DB version 5, additive).
  Locking saves the position and clears playback; the idle lock does not
  fire mid-audiobook; restoring a backup clears audiobooks, because they
  are not in the backup and were sealed with the old key — the dialog says
  to keep the rendered file itself.
- Playback: resume per book (a place at the end starts over), chapter list
  and jump, current chapter follows playback, speed remembered per book,
  back 15s / forward 30s, position saved from playback events (no polling).
  Closing the dialog keeps it playing.

## Pick a voice for your own book (narration jobs)

"Narrate with…" in a library book's details lists every voice in the pack
the app already knows (all 18, each with its language and the original
sample to hear; an honest empty state when no pack is in the install) and
makes a job for that book and voice. Chapter text comes from the stored
book itself with the reader's parsers — EPUB spine chapters through the
sanitizer, PDF pages ten at a time (recognized text where a page has no
text layer), plain text by its headings or in parts; a comic or an
unrecognized scan is refused plainly. The pace shown is the measured VM
rate, 11.15 seconds a word for VoxCPM2 on CPU, with a laptop's pace
labelled unverified — a novel is days of computer time, and the dialog
says so before anything is queued.

The journey, with no cloud and no guessed progress:

1. **Export the job package** (`.anf-job.json`): chapter text and SHA-256
   checksums, the picked voice, and the render command. It warns first
   that the file holds the book's full text unencrypted; the user carries
   it themselves. It contains no voice sample and no model.
2. **Render chapter-first** on the user's computer:
   `prerender.py --job-package … --engine-name VoxCPM2 --reference <local
   sample> --engine-cmd … --out-dir … --max-chapters 1`. Chapters render
   in order into one `.m4b` plus receipt each, checkpoints and the
   narrator-change refusal reused, a status file beside them saying what
   is queued, rendering and rendered. A tampered package fails its
   checksums before any rendering.
3. **Bring chapters back** through Narration jobs. A chapter attaches to
   the right job only by job id and chapter checksum, with the receipt
   verified against the exact audio and the voice the job picked; a
   mismatched receipt attaches nothing and names nobody, and receiptless
   audio cannot join a job (Audiobooks still takes it as Unknown
   narrator). Chapter one plays while the rest renders.

States are only ever what is known: queued here, package exported,
rendering/rendered from the tool's own status file, ready when the
verified file is in the app. Another voice is a new job beside the first,
never an overwrite; deleting a job leaves finished chapters in
Audiobooks. Job records (titles, hashes, states — never text) are sealed
with the library key, cleared on lock and on backup restore, and are not
in the encrypted backup. Transport is manual by design for now: the user
moves the package and the chapters (cable, drive, whatever they trust).

## Honest limits and deferred

- **Device UNVERIFIED.** Proven in Chromium and unit tests only; Android
  AAC/M4B playback, background/lock-screen playback, large-file decrypt
  memory on a cheap phone, and the user's ears on a full chapter are all
  still owed. No release without the user's tap.
- Whole-book render time is the real cost: at the measured VM pace (11.15s
  a word) a novel is days of computer time. Chapter-first jobs make that
  livable — chapter one in hours, the rest behind it — but they do not
  make the model fast, and a laptop's real pace is UNVERIFIED.
- Not yet: automatic transport between phone and computer (the package
  and chapters move by hand), sleep timer and bookmarks in the audiobook
  player, media-session/lock screen controls for audiobooks, audiobooks
  and jobs in the encrypted backup, MP3 chapter marks, natural
  annunciation polish in the engine settings. A protected PDF cannot be
  extracted here, and PDF chapter boundaries are pages, not the book's
  own chapters.
- Receipt verification proves the file is the one the tool rendered with
  those settings. It cannot prove a model sounded like Burt — only the
  user's ears do that, which is why the clip approval came first.

## Scoring a render: chunk scorecard, never one average

A whole-chapter average hides the tail: most chunks can be word-perfect
while one chunk fluently repeats or drops a sentence in a voice that
still sounds exactly like the narrator — ears alone miss it, per-chunk
scoring catches it. Before assembling (or before trusting a chapter),
score every chunk against its source text with
`work/prerender/scorecard.py`: bands drawn before listening (clean
under 5% word error, touch 5–15%, rebuild over 15%), median and worst
chunk named, a rebuild queue listing only the chunks to re-render, and
a coverage check that flags a chunk which silently stopped early even
when the words it did say were perfect. Exit code 1 while any chunk is
over the rebuild line, so a render script stops instead of assembling
a known-bad chapter. Transcripts come from any local speech-to-text
run; nothing is uploaded. The scorecard judges words, never voice
identity — that verdict stays with the user's ears.
