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

Coverage is checked too: a chunk that silently stops early (heard
words far fewer than expected, tail missing) is flagged even when
the words it did say were perfect.

Usage: python3 work/prerender/scorecard.py scores.json [--json]
Exit code 1 when any chunk needs rebuilding, so a render script can
stop instead of assembling a chapter with a known-bad chunk inside.
"""
import json
import re
import statistics
import sys

CLEAN_MAX = 0.05
TOUCH_MAX = 0.15
COVERAGE_MIN = 0.8


def words(text):
    return re.findall(r"[a-z0-9']+", str(text or "").lower())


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


def score(entries):
    chunks = []
    for entry in entries:
        if "wer" in entry:
            wer = float(entry["wer"])
            coverage = entry.get("coverage")
        else:
            wer = word_error_rate(entry.get("expected"), entry.get("heard"))
            exp, got = words(entry.get("expected")), words(entry.get("heard"))
            coverage = (len(got) / len(exp)) if exp else 1.0
        b = band(wer)
        silent_drop = coverage is not None and coverage < COVERAGE_MIN
        if silent_drop:
            b = "rebuild"
        chunks.append({"chunk": entry.get("chunk"), "wer": round(wer, 4),
                       "coverage": None if coverage is None else round(coverage, 3),
                       "band": b, "silentDrop": bool(silent_drop)})
    wers = [c["wer"] for c in chunks]
    worst = max(chunks, key=lambda c: c["wer"]) if chunks else None
    return {
        "schema": "anf-narration-scorecard/1",
        "chunks": len(chunks),
        "medianWer": round(statistics.median(wers), 4) if wers else None,
        "meanWer": round(statistics.fmean(wers), 4) if wers else None,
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


def main(argv):
    if len(argv) < 2:
        print(__doc__)
        return 2
    with open(argv[1], encoding="utf-8") as handle:
        entries = json.load(handle)
    result = score(entries)
    if "--json" in argv:
        print(json.dumps(result, indent=2))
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
