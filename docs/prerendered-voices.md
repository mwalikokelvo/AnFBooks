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

Live Pocket/Chatterbox pack voices and the labelled device fallback stay as
they were for reading anything *now*; pre-rendered is for a book worth
rendering properly.

## Truthful labelling (the 1.18.3 / 1.18.4 lesson)

Three different things, never blurred:

| What | Label the user sees |
|---|---|
| Pack sample preview | "Hear this voice" — the original curated recording, a preview, not narration |
| Live reader without a model | "…device voice matched to Burt (fallback — not the real pack voice…)" |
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

## Honest limits and deferred

- **Device UNVERIFIED.** Proven in Chromium and unit tests only; Android
  AAC/M4B playback, background/lock-screen playback, large-file decrypt
  memory on a cheap phone, and the user's ears on a full chapter are all
  still owed. No release without the user's tap.
- Whole-book render time is the real cost: at the Dec 20 clip rate a book is
  a long background job. Chapter-at-a-time rendering (render chapter 1,
  listen while the rest renders) is the natural next slice; the checkpoint
  design already allows it, the one-command flow does not yet offer it.
- Not yet: EPUB straight into the tool (export/prepare chapter text first),
  sleep timer and bookmarks in the audiobook player, media-session/lock
  screen controls for audiobooks, audiobooks in the encrypted backup,
  attaching a render to its library book, MP3 chapter marks, natural
  annunciation polish in the engine settings.
- Receipt verification proves the file is the one the tool rendered with
  those settings. It cannot prove a model sounded like Burt — only the
  user's ears do that, which is why the clip approval came first.
