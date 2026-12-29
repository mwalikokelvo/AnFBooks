#!/usr/bin/env python3
"""Render a chaptered M4B audiobook on your own computer, slowly and honestly.

The heavy voice model (for example VoxCPM2, about 3.57 GB and minutes of CPU
per sentence) never ships in AnF Books and never runs on the phone. This tool
runs where the model already lives: it splits chapters into small chunks,
calls *your* engine command once per chunk, checkpoints every finished chunk
with a receipt, and assembles a chaptered .m4b plus an .anf-receipt.json
that the app verifies before it will name the narrator.

What it deliberately does not contain: any model, any voice-pack sample, any
book. You supply the reference recording and the engine command locally; the
reference is hashed for the job identity and never copied anywhere.

Mechanisms (original implementation; the ideas were studied in
calibre-voicebox, Dec 2026, no code taken):
  * resume without re-rendering -- a chunk whose audio and receipt still
    match its hash is skipped, so a closed laptop costs one chunk, not a book;
  * narrator change refuses -- narrator, engine, engine command, reference
    hash and chunk size are the job identity; change any of them and the old
    job folder is refused instead of quietly mixing two voices in one book;
  * receipts/checkpoints -- per chunk while rendering, and one final receipt
    pinning the finished .m4b by size and SHA-256.

Engine command: a template with {text} (a UTF-8 file holding one chunk),
{out} (where to write a WAV) and {reference} (your reference recording).
It is split with shlex and run without a shell. Every chunk must come back
as a WAV with the same sample rate and channels.

Example:
  python3 work/prerender/prerender.py --input chapters/ --title "My Book" \
      --narrator Burt --narrator-id burt-deep-smooth --engine-name VoxCPM2 \
      --reference ~/voices/burt-reference.wav \
      --engine-cmd 'python3 ~/voxcpm/render.py --text {text} --out {out} --reference {reference}' \
      --job ~/renders/my-book-burt --out ~/renders/My-Book.m4b

Rerun the same command to resume. --dry-run only counts the work.

A book already in the app is easier: "Narrate with…" in its details picks
any pack voice and exports an .anf-job.json (chapter text and checksums,
no sample, no model). Then, chapter-first:

  python3 work/prerender/prerender.py --job-package My-Book-Burt.anf-job.json \
      --engine-name VoxCPM2 --reference ~/voices/burt-reference.wav \
      --engine-cmd 'python3 ~/voxcpm/render.py --text {text} --out {out} --reference {reference}' \
      --out-dir ~/renders/my-book-burt --max-chapters 1

Each chapter lands as its own .m4b plus receipt, with a status file beside
them; bring chapter one back to the app and listen while the rest renders.
"""
import argparse
import hashlib
import json
import os
import re
import shlex
import shutil
import subprocess
import sys
import time
import wave
from datetime import datetime, timezone
from pathlib import Path

SCHEMA = "anf-prerender-receipt/1"


def sha256_bytes(data):
    return hashlib.sha256(data).hexdigest()


def sha256_file(path):
    digest = hashlib.sha256()
    with open(path, "rb") as handle:
        for block in iter(lambda: handle.read(1024 * 1024), b""):
            digest.update(block)
    return digest.hexdigest()


def chapters_from_text(text, fallback):
    chapters, title, lines = [], None, []
    for line in text.splitlines():
        heading = re.match(r"^#{1,2}\s+(.*\S)\s*$", line)
        if heading:
            if title is not None or any(part.strip() for part in lines):
                chapters.append((title or fallback, "\n".join(lines).strip()))
            title, lines = heading.group(1), []
        else:
            lines.append(line)
    if title is not None or any(part.strip() for part in lines):
        chapters.append((title or fallback, "\n".join(lines).strip()))
    return [(name, body) for name, body in chapters if body]


def read_chapters(source):
    source = Path(source)
    if source.is_dir():
        files = sorted(p for p in source.iterdir() if p.suffix.lower() in (".txt", ".md") and p.is_file())
        if not files:
            raise SystemExit(f"No .txt or .md chapters in {source}")
        chapters = []
        for path in files:
            chapters.extend(chapters_from_text(path.read_text(encoding="utf-8"), path.stem.replace("-", " ").replace("_", " ")))
        return chapters
    return chapters_from_text(source.read_text(encoding="utf-8"), source.stem.replace("-", " ").replace("_", " "))


def chunk_text(text, limit):
    """Sentence-sized chunks no longer than limit; nothing is dropped."""
    pieces = []
    for paragraph in re.split(r"\n\s*\n", text):
        paragraph = " ".join(paragraph.split())
        if not paragraph:
            continue
        for sentence in re.split(r"(?<=[.!?…])\s+(?=[\"'“(\[]?[A-Z0-9])", paragraph):
            while len(sentence) > limit:
                cut = sentence.rfind(" ", 0, limit)
                if cut < limit // 3:
                    cut = limit
                pieces.append(sentence[:cut].strip())
                sentence = sentence[cut:].strip()
            if sentence:
                pieces.append(sentence)
    chunks, current = [], ""
    for piece in pieces:
        if current and len(current) + 1 + len(piece) > limit:
            chunks.append(current)
            current = piece
        else:
            current = f"{current} {piece}".strip()
    if current:
        chunks.append(current)
    return chunks


def wav_info(path):
    with wave.open(str(path), "rb") as audio:
        frames, rate = audio.getnframes(), audio.getframerate()
        return {"seconds": frames / rate if rate else 0, "rate": rate,
                "channels": audio.getnchannels(), "width": audio.getsampwidth()}


def write_json(path, value):
    path.parent.mkdir(parents=True, exist_ok=True)
    temporary = path.with_suffix(path.suffix + ".partial")
    temporary.write_text(json.dumps(value, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    temporary.replace(path)


def job_identity(args, reference_hash):
    identity = {
        "narrator": args.narrator, "narratorId": args.narrator_id,
        "engine": args.engine_name, "engineDetail": args.engine_detail,
        "engineCmd": args.engine_cmd, "referenceSha256": reference_hash,
        "chunkChars": args.chunk_chars,
    }
    identity["hash"] = sha256_bytes(json.dumps(identity, sort_keys=True).encode())
    return identity


def open_job(job, identity):
    record = job / "job.json"
    if record.exists():
        old = json.loads(record.read_text(encoding="utf-8"))
        if old.get("hash") != identity["hash"]:
            changed = [key for key in identity if key != "hash" and old.get(key) != identity[key]]
            raise SystemExit(
                "Refusing to reuse this job folder: " + ", ".join(changed or ["identity"]) +
                " changed, and mixing two renders in one book would lie about who is reading. "
                "Use a new --job folder (the finished chunks here stay untouched).")
    else:
        write_json(record, identity)


def chunk_done(audio_path, receipt_path, chunk_hash):
    if not audio_path.exists() or not receipt_path.exists():
        return None
    try:
        receipt = json.loads(receipt_path.read_text(encoding="utf-8"))
        if receipt.get("chunk") != chunk_hash or receipt.get("wavSha256") != sha256_file(audio_path):
            return None
        return receipt
    except (OSError, ValueError):
        return None


def render_chunk(args, text, chunk_hash, audio_path, receipt_path):
    audio_path.parent.mkdir(parents=True, exist_ok=True)
    text_path = audio_path.with_suffix(".txt")
    partial = audio_path.with_suffix(".partial.wav")
    text_path.write_text(text, encoding="utf-8")
    # posix shlex eats Windows backslashes; on Windows keep them and drop
    # only the quotes a person typed around a path with spaces.
    parts = shlex.split(args.engine_cmd, posix=os.name != "nt")
    if os.name == "nt":
        parts = [part[1:-1] if len(part) > 1 and part[0] == part[-1] and part[0] in "\"'" else part for part in parts]
    command = [part.replace("{text}", str(text_path)).replace("{out}", str(partial))
                   .replace("{reference}", str(args.reference or ""))
               for part in parts]
    started = time.time()
    result = subprocess.run(command)
    if result.returncode != 0 or not partial.exists():
        partial.unlink(missing_ok=True)
        raise SystemExit(f"The engine failed on a chunk (exit {result.returncode}). "
                         "Finished chunks are checkpointed; fix the engine and rerun the same command to resume.")
    try:
        info = wav_info(partial)
    except (wave.Error, EOFError, OSError):
        partial.unlink(missing_ok=True)
        raise SystemExit("The engine did not write a readable WAV. Finished chunks are checkpointed; rerun to resume.")
    if info["seconds"] <= 0:
        partial.unlink(missing_ok=True)
        raise SystemExit("The engine wrote an empty WAV. Finished chunks are checkpointed; rerun to resume.")
    text_path.unlink(missing_ok=True)
    partial.replace(audio_path)
    receipt = {"chunk": chunk_hash, "wavSha256": sha256_file(audio_path), **info,
               "renderSeconds": round(time.time() - started, 2),
               "renderedAt": datetime.now(timezone.utc).isoformat()}
    write_json(receipt_path, receipt)
    return receipt


def ffmetadata(title, narrator, chapters):
    escape = lambda value: re.sub(r"([=;#\\])", r"\\\1", str(value).replace("\n", " "))
    lines = [";FFMETADATA1", f"title={escape(title)}", f"artist={escape(narrator)} (pre-rendered)", ""]
    for chapter in chapters:
        lines += ["[CHAPTER]", "TIMEBASE=1/1000", f"START={round(chapter['start'] * 1000)}",
                  f"END={round(chapter['end'] * 1000)}", f"title={escape(chapter['title'])}", ""]
    return "\n".join(lines)


def assemble(args, job, plan, receipts):
    ffmpeg = shutil.which("ffmpeg")
    if not ffmpeg:
        raise SystemExit("Every chunk is rendered and checkpointed, but ffmpeg is not installed, "
                         "so the .m4b cannot be assembled here. Install ffmpeg and rerun; nothing re-renders.")
    formats = {(r["rate"], r["channels"], r["width"]) for r in receipts.values()}
    if len(formats) != 1:
        raise SystemExit(f"Chunks came back in different WAV formats {sorted(formats)}; refusing to assemble a book that may play wrong.")
    chapters, at = [], 0.0
    for name, chunks in plan:
        seconds = sum(receipts[h]["seconds"] for _, h in chunks)
        chapters.append({"title": name, "start": round(at, 3), "end": round(at + seconds, 3)})
        at += seconds
    listing = job / "concat.txt"
    quote = lambda path: Path(path).as_posix().replace("'", "'\\''")
    listing.write_text("".join(f"file '{quote((job / 'chunks' / (h + '.wav')).resolve())}'\n"
                               for _, chunks in plan for _, h in chunks), encoding="utf-8")
    metadata = job / "chapters.ffmetadata"
    metadata.write_text(ffmetadata(args.title, args.narrator, chapters), encoding="utf-8")
    out = Path(args.out)
    out.parent.mkdir(parents=True, exist_ok=True)
    partial = out.with_suffix(".partial.m4b")
    result = subprocess.run([ffmpeg, "-y", "-v", "error", "-f", "concat", "-safe", "0", "-i", str(listing),
                             "-i", str(metadata), "-map_metadata", "1", "-map_chapters", "1",
                             "-c:a", "aac", "-b:a", args.bitrate, "-movflags", "+faststart", str(partial)])
    if result.returncode != 0 or not partial.exists():
        partial.unlink(missing_ok=True)
        raise SystemExit("ffmpeg could not assemble the .m4b. Every chunk stays checkpointed; rerun to retry assembly only.")
    partial.replace(out)
    receipt = {
        "schema": SCHEMA, "title": args.title,
        "narrator": {"label": args.narrator, "id": args.narrator_id},
        "engine": {"name": args.engine_name, "detail": args.engine_detail},
        "renderedAt": datetime.now(timezone.utc).isoformat(),
        "audio": {"file": out.name, "bytes": out.stat().st_size, "sha256": sha256_file(out)},
        "chapters": [{"title": c["title"], "start": c["start"]} for c in chapters],
        "chunks": len(receipts), "seconds": round(at, 3),
    }
    receipt_path = out.with_name(out.stem + ".anf-receipt.json")
    write_json(receipt_path, receipt)
    return out, receipt_path, receipt


JOB_SCHEMA = "anf-narration-job/1"
STATUS_SCHEMA = "anf-narration-status/1"


def slug(value, fallback="chapter"):
    cleaned = re.sub(r"[^\w]+", "-", str(value), flags=re.UNICODE).strip("-_")
    return cleaned[:60] or fallback


def chapter_rendered(out, package, chapter):
    """A chapter counts as rendered only when its receipt still pins the
    exact audio bytes and this job's exact chapter text."""
    receipt_path = out.with_name(out.stem + ".anf-receipt.json")
    if not out.exists() or not receipt_path.exists():
        return False
    try:
        receipt = json.loads(receipt_path.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return False
    job = receipt.get("job") or {}
    return (receipt.get("schema") == SCHEMA and job.get("id") == package["jobId"]
            and job.get("chapterIndex") == chapter["index"]
            and job.get("chapterSha256") == chapter["sha256"]
            and receipt.get("audio", {}).get("bytes") == out.stat().st_size
            and receipt.get("audio", {}).get("sha256") == sha256_file(out))


def package_order(package, chapters, all_chapters=False):
    """Choose validated app priority; old packages retain chapter order."""
    plan = package.get("listenFirst")
    if "listenFirst" not in package:
        return list(range(len(chapters)))
    order = plan.get("renderOrder") if isinstance(plan, dict) else None
    if (not isinstance(order, list) or
            any(type(index) is not int or not 0 <= index < len(chapters) for index in order) or
            len(set(order)) != len(order)):
        raise SystemExit("Invalid listen-first render order; re-export the job.")
    return list(range(len(chapters))) if all_chapters else order


def render_package(args):
    """Render an app narration job, chapter-first.

    The package (exported by AnF Books, "Narrate with…") carries the book's
    chapter text, the picked pack voice and checksums — never a voice
    sample or a model. You supply your local reference recording and engine
    command here. Chapters render in the app priority (or old package order), each into its own .m4b with a
    receipt naming this job and chapter, so chapter one can go back to the
    phone while the rest still renders. A status file says plainly what is
    queued, rendering and rendered; the app never has to guess. Rerun the
    same command to resume: finished chunks and chapters are not re-done,
    and a changed narrator/engine/reference against the same checkpoint
    folder is refused, exactly as in the one-book flow.
    """
    try:
        package = json.loads(Path(args.job_package).read_text(encoding="utf-8"))
    except (OSError, ValueError) as error:
        raise SystemExit(f"That job package cannot be read: {error}")
    if package.get("schema") != JOB_SCHEMA or not re.fullmatch(r"[A-Za-z0-9-]{8,80}", str(package.get("jobId") or "")):
        raise SystemExit("That file is not an AnF Books narration job package (anf-narration-job/1).")
    chapters = package.get("chapters") or []
    if not chapters or [c.get("index") for c in chapters] != list(range(len(chapters))):
        raise SystemExit("The job package's chapters are missing or out of order; export it again from the app.")
    for chapter in chapters:
        if not isinstance(chapter.get("title"), str) or not isinstance(chapter.get("text"), str) or sha256_bytes(chapter["text"].encode()) != chapter.get("sha256"):
            raise SystemExit(f"Chapter {chapter.get('index', '?')} does not match its checksum; the package was changed or damaged. Export it again.")
    order = package_order(package, chapters, args.all_chapters)
    narrator = package.get("narrator") or {}
    if not narrator.get("label") or not narrator.get("id"):
        raise SystemExit("The job package names no narrator; export it again from the app.")
    if not args.engine_name:
        raise SystemExit("--engine-name is needed (the engine you are really running, e.g. VoxCPM2), so the receipt never guesses.")
    if not args.reference or not Path(args.reference).is_file():
        raise SystemExit("--reference must be your local copy of the picked voice's sample "
                         f"({narrator.get('referenceFile') or 'named in the package'}). It is hashed, never copied.")
    if not args.dry_run and not args.engine_cmd:
        raise SystemExit("--engine-cmd is needed to render (your local model command). --dry-run works without it.")
    book_title = (package.get("book") or {}).get("title") or "Audiobook"
    args.narrator, args.narrator_id = narrator["label"], narrator["id"]
    identity = job_identity(args, sha256_file(args.reference))
    identity.update({"narrationJob": package["jobId"],
                     "chaptersSha256": sha256_bytes("\n".join(c["sha256"] for c in chapters).encode())})
    identity["hash"] = sha256_bytes(json.dumps(
        {k: v for k, v in identity.items() if k != "hash"}, sort_keys=True).encode())
    out_dir = Path(args.out_dir or ".")
    job = Path(args.job) if args.job else out_dir / f"checkpoints-{package['jobId'][:8]}"
    names = {c["index"]: out_dir / f"{c['index'] + 1:03d}-{slug(c['title'])}.m4b" for c in chapters}
    states = {c["index"]: "rendered" if chapter_rendered(names[c["index"]], package, c) else "queued"
              for c in chapters}
    for index in order:
        if states[index] == "rendered":
            print(f"Chapter {index + 1} already rendered: {names[index].name}")
    outstanding = [chapters[index] for index in order if states[index] != "rendered"]
    wanted = outstanding[:args.max_chapters] if args.max_chapters > 0 else outstanding
    numbers = ", ".join(str(c["index"] + 1) for c in wanted) or "none"
    print(f"{book_title} — {args.narrator}: planned new rendering this run: chapters {numbers}. "
          "At the measured VM pace (11.15s a word), this computer's actual pace is unverified.")
    if args.dry_run:
        if (job / "job.json").exists():
            open_job(job, identity)
        return 0
    open_job(job, identity)
    out_dir.mkdir(parents=True, exist_ok=True)
    status_path = out_dir / f"{slug(book_title, 'book')}-{slug(args.narrator, 'voice')}.anf-status.json"

    def write_status():
        write_json(status_path, {
            "schema": STATUS_SCHEMA, "jobId": package["jobId"], "title": book_title,
            "narrator": {"label": args.narrator, "id": args.narrator_id}, "engine": args.engine_name,
            "updatedAt": datetime.now(timezone.utc).isoformat(),
            "chapters": [{"index": c["index"], "title": c["title"], "state": states[c["index"]],
                          "audio": names[c["index"]].name if states[c["index"]] == "rendered" else None}
                         for c in chapters]})

    write_status()
    for chapter in wanted:
        out = names[chapter["index"]]
        states[chapter["index"]] = "rendering"
        write_status()
        chunks = [(text, sha256_bytes((identity["hash"] + "\n" + text).encode()))
                  for text in chunk_text(chapter["text"], args.chunk_chars)]
        receipts = {}
        for text, chunk_hash in chunks:
            done = chunk_done(job / "chunks" / f"{chunk_hash}.wav", job / "chunks" / f"{chunk_hash}.json", chunk_hash)
            if done:
                receipts[chunk_hash] = done
        missing = [(t, h) for t, h in chunks if h not in receipts]
        print(f"Chapter {chapter['index'] + 1}/{len(chapters)}: {chapter['title']} "
              f"({len(chunks)} chunks, {len(missing)} to render)…", flush=True)
        for number, (text, chunk_hash) in enumerate(missing, 1):
            print(f"  Rendering chunk {number}/{len(missing)} ({len(text)} characters)…", flush=True)
            receipts[chunk_hash] = render_chunk(args, text, chunk_hash,
                                                job / "chunks" / f"{chunk_hash}.wav",
                                                job / "chunks" / f"{chunk_hash}.json")
        args.title, args.out = f"{book_title} — {chapter['title']}", str(out)
        _, receipt_path, receipt = assemble(args, job, [(chapter["title"], chunks)], receipts)
        receipt["job"] = {"id": package["jobId"], "bookId": (package.get("book") or {}).get("id"),
                          "chapterIndex": chapter["index"], "chapterTitle": chapter["title"],
                          "chapterSha256": chapter["sha256"]}
        write_json(receipt_path, receipt)
        states[chapter["index"]] = "rendered"
        write_status()
        print(f"  Done: {out.name} + {receipt_path.name} — bring both back to AnF Books and listen "
              "while the rest renders.")
    print(f"Status: {status_path} ({sum(1 for s in states.values() if s == 'rendered')} of "
          f"{len(chapters)} chapters rendered). Rerun the same command to continue; "
          "the app attaches chapters by job and checksum, and names the narrator only on a verified receipt.")
    return 0


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--input", default="", help="a .txt/.md book with # chapter headings, or a folder of chapter files")
    parser.add_argument("--title", default="")
    parser.add_argument("--narrator", default="", help="who the receipt will name, e.g. Burt")
    parser.add_argument("--narrator-id", default="")
    parser.add_argument("--engine-name", default="", help="e.g. VoxCPM2")
    parser.add_argument("--engine-detail", default="", help="e.g. 'dry, original reference, no echo'")
    parser.add_argument("--engine-cmd", default="", help="template with {text} {out} {reference}")
    parser.add_argument("--reference", default="", help="your local reference recording; hashed, never copied")
    parser.add_argument("--job", default="", help="checkpoint folder for this one render")
    parser.add_argument("--out", default="", help="the finished .m4b")
    parser.add_argument("--chunk-chars", type=int, default=350)
    parser.add_argument("--bitrate", default="64k")
    parser.add_argument("--dry-run", action="store_true", help="count chapters/chunks and what is already done; render nothing")
    parser.add_argument("--job-package", default="", help="an .anf-job.json exported by AnF Books (Narrate with…): renders its chapters in order, one .m4b + receipt each")
    parser.add_argument("--out-dir", default="", help="where job-package chapters and the status file go")
    parser.add_argument("--max-chapters", type=int, default=0, help="job-package only: at most N not-yet-rendered chapters in exported order (0 = all planned)")
    parser.add_argument("--all-chapters", action="store_true", help="job-package only: explicitly plan every missing chapter to recover lost local files; verified files are skipped")
    args = parser.parse_args(argv)
    if args.chunk_chars < 40:
        raise SystemExit("--chunk-chars is too small to read naturally.")
    if args.max_chapters < 0:
        raise SystemExit("--max-chapters must be zero or positive.")
    if args.job_package:
        return render_package(args)
    missing_args = [name for name, value in [("--input", args.input), ("--title", args.title),
                    ("--narrator", args.narrator), ("--engine-name", args.engine_name),
                    ("--job", args.job), ("--out", args.out)] if not value]
    if missing_args:
        raise SystemExit("Needed without --job-package: " + ", ".join(missing_args))
    if not args.dry_run and not args.engine_cmd:
        raise SystemExit("--engine-cmd is needed to render (your local model command). --dry-run works without it.")
    reference_hash = sha256_file(args.reference) if args.reference else ""
    identity = job_identity(args, reference_hash)
    job = Path(args.job)
    chapters = read_chapters(args.input)
    if not chapters:
        raise SystemExit("No chapter text found.")
    plan = []
    for name, body in chapters:
        chunks = [(text, sha256_bytes((identity["hash"] + "\n" + text).encode())) for text in chunk_text(body, args.chunk_chars)]
        if chunks:
            plan.append((name, chunks))
    total = sum(len(chunks) for _, chunks in plan)
    words = sum(len(text.split()) for _, chunks in plan for text, _ in chunks)
    if args.dry_run:
        if (job / "job.json").exists():
            open_job(job, identity)  # refuses a changed narrator/engine; writes nothing
    else:
        open_job(job, identity)
    receipts, missing = {}, []
    for _, chunks in plan:
        for text, chunk_hash in chunks:
            done = chunk_done(job / "chunks" / f"{chunk_hash}.wav", job / "chunks" / f"{chunk_hash}.json", chunk_hash)
            if done:
                receipts[chunk_hash] = done
            elif chunk_hash not in {h for _, h in missing}:
                missing.append((text, chunk_hash))
    print(f"{args.title}: {len(plan)} chapters, {total} chunks, about {words} words; "
          f"{len(receipts)} chunks already rendered, {len(missing)} to go.")
    spent = [r["renderSeconds"] for r in receipts.values() if r.get("renderSeconds")]
    if spent and missing:
        print(f"At the pace of the finished chunks ({sum(spent) / len(spent):.0f}s each), "
              f"the rest is about {sum(spent) / len(spent) * len(missing) / 3600:.1f} hours of rendering. "
              "It can stop and resume at any chunk.")
    if args.dry_run:
        return 0
    for number, (text, chunk_hash) in enumerate(missing, 1):
        print(f"Rendering chunk {number}/{len(missing)} ({len(text)} characters)…", flush=True)
        receipts[chunk_hash] = render_chunk(args, text, chunk_hash,
                                            job / "chunks" / f"{chunk_hash}.wav",
                                            job / "chunks" / f"{chunk_hash}.json")
    out, receipt_path, receipt = assemble(args, job, plan, receipts)
    print(f"Done: {out} ({receipt['seconds'] / 60:.1f} minutes, {len(receipt['chapters'])} chapters)")
    print(f"Receipt: {receipt_path} — bring both files to AnF Books; the app verifies the receipt before naming {args.narrator}.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
