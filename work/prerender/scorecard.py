#!/usr/bin/env python3
"""Score pre-rendered narration chunk by chunk, never by one average.

A whole-chapter average hides the tail: most chunks can be word-perfect
while two chunks fluently repeat or drop a sentence in a voice that
still sounds exactly like the narrator. Ears alone miss that; scoring
each chunk against its source text catches it. Bands are drawn before
listening, so the verdict cannot drift after the fact:

  clean    word error rate < 5%    use as rendered
  touch    5% to 15%               listen to this chunk, fix if needed
  rebuild  over 15%                re-render this chunk only

Input is a JSON list, one entry per chunk, either with a measured
error rate or with the source text and a transcript of what was
actually heard (from any local speech-to-text run; nothing is
uploaded anywhere by this tool):

  [{"chunk": "ch01-003", "expected": "The train crossed the river.",
    "heard": "The train crossed the river."},
   {"chunk": "ch01-004", "wer": 0.24}]

Coverage is the heard / expected token-count ratio (optional on a
measured WER entry); repetitions can make either ratio exceed one.
A chunk that silently stops early is flagged even when the words it
did say were perfect. Text is Unicode-normalized, but word boundaries
are approximate, particularly in scripts without spaces.

Usage: python3 work/prerender/scorecard.py scores.json [--json]
Exit code 1 when any chunk needs rebuilding, so a render script can
stop instead of assembling a chapter with a known-bad chunk inside.
Exit code 2 for absent or invalid scoring evidence; no report is
emitted. A blank heard transcript is valid missing narration, but
expected text must contain at least one token.
"""
import json
import math
import statistics
import sys
import unicodedata

CLEAN_MAX = 0.05
TOUCH_MAX = 0.15
COVERAGE_MIN = 0.8


def words(text):
    # Keep letters/numbers in every script and marks attached to a word.
    # Apostrophes inside a word are meaningful; typography is not.
    text = unicodedata.normalize("NFC", text)
    text = unicodedata.normalize("NFC", text.casefold())
    text = text.replace("’", "'").replace("‘", "'")
    tokens, word = [], []
    for i, char in enumerate(text):
        category = unicodedata.category(char)[0]
        if category in ("L", "N") or (category == "M" and word):
            word.append(char)
        elif (char == "'" and word and i + 1 < len(text)
              and unicodedata.category(text[i + 1])[0] in ("L", "N")):
            word.append(char)
        elif word:
            tokens.append("".join(word))
            word = []
    if word:
        tokens.append("".join(word))
    return tokens


def word_error_rate(expected, heard):
    """Levenshtein distance over words, divided by expected length."""
    exp, got = words(expected), words(heard)
    if not exp:
        return 0.0 if not got else 1.0
    prev = list(range(len(got) + 1))
    for i, e in enumerate(exp, 1):
        cur = [i]
        for j, g in enumerate(got, 1):
            cur.append(min(prev[j] + 1, cur[j - 1] + 1,
                           prev[j - 1] + (0 if e == g else 1)))
        prev = cur
    return prev[-1] / len(exp)


def band(wer):
    if wer < CLEAN_MAX:
        return "clean"
    if wer <= TOUCH_MAX:
        return "touch"
    return "rebuild"


def nonnegative_number(value, field):
    if type(value) not in (int, float):
        raise ValueError(f"{field} must be a finite nonnegative number")
    try:
        number = float(value)
    except OverflowError:
        raise ValueError(f"{field} must be a finite nonnegative number") from None
    if not math.isfinite(number) or number < 0:
        raise ValueError(f"{field} must be a finite nonnegative number")
    return number


def score(entries):
    if not isinstance(entries, list) or not entries:
        raise ValueError("score input must be a nonempty list of chunks")
    chunks = []
    for index, entry in enumerate(entries, 1):
        label = f"chunk entry {index}"
        if (not isinstance(entry, dict) or not isinstance(entry.get("chunk"), str)
                or not entry["chunk"].strip()):
            raise ValueError(f"{label} must have a nonempty chunk identifier")
        if "wer" in entry:
            wer = nonnegative_number(entry["wer"], f"{label} wer")
            coverage = entry.get("coverage")
            if coverage is not None:
                coverage = nonnegative_number(coverage, f"{label} coverage")
        else:
            expected, heard = entry.get("expected"), entry.get("heard")
            if not isinstance(expected, str) or not isinstance(heard, str):
                raise ValueError(f"{label} requires expected and heard text or a measured wer")
            exp, got = words(expected), words(heard)
            if not exp:
                raise ValueError(f"{label} expected text must contain a token")
            wer = word_error_rate(expected, heard)
            coverage = len(got) / len(exp)
        b = band(wer)
        silent_drop = coverage is not None and coverage < COVERAGE_MIN
        if silent_drop:
            b = "rebuild"
        chunks.append({"chunk": entry.get("chunk"), "wer": round(wer, 4),
                       "coverage": None if coverage is None else round(coverage, 3),
                       "band": b, "silentDrop": bool(silent_drop)})
    wers = sorted(c["wer"] for c in chunks)
    lo, hi = wers[(len(wers) - 1) // 2], wers[len(wers) // 2]
    # Avoid overflowing while averaging valid finite measurements.
    median = lo + (hi - lo) / 2
    worst = max(chunks, key=lambda c: c["wer"])
    return {
        "schema": "anf-narration-scorecard/1",
        "chunks": len(chunks),
        "medianWer": round(median, 4),
        "meanWer": round(statistics.mean(wers), 4),
        "worst": worst,
        "bands": {b: sum(1 for c in chunks if c["band"] == b)
                  for b in ("clean", "touch", "rebuild")},
        "rebuild": [c["chunk"] for c in chunks if c["band"] == "rebuild"],
        "touch": [c["chunk"] for c in chunks if c["band"] == "touch"],
        "perChunk": chunks,
        "verdict": ("rebuild " + ", ".join(str(c) for c in
                    [x["chunk"] for x in chunks if x["band"] == "rebuild"])
                    if any(c["band"] == "rebuild" for c in chunks)
                    else "no chunk over the rebuild line"),
    }


def reject_constant(_value):
    raise ValueError("invalid JSON number")


def main(argv):
    if len(argv) < 2:
        print(__doc__)
        return 2
    try:
        with open(argv[1], encoding="utf-8") as handle:
            entries = json.load(handle, parse_constant=reject_constant)
        result = score(entries)
    except (OSError, ValueError) as error:
        print(f"Input error: {error}", file=sys.stderr)
        return 2
    if "--json" in argv:
        print(json.dumps(result, indent=2, allow_nan=False))
    else:
        print(f"{result['chunks']} chunks · median WER {result['medianWer']} · "
              f"mean {result['meanWer']} (mean alone hides the tail)")
        print(f"clean {result['bands']['clean']} · touch {result['bands']['touch']} · "
              f"rebuild {result['bands']['rebuild']}")
        if result["worst"]:
            print(f"worst: {result['worst']['chunk']} at {result['worst']['wer']:.1%}")
        print(result["verdict"])
    return 1 if result["rebuild"] else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
