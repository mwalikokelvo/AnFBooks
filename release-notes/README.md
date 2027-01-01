# Release notes rule

The release body is for the reader, not the checker: Download first, at
most 8 plain bullets, limits at most 2 lines, full detail in the linked
FULL-CHANGELOG asset, signed AnF. No verifier jargon, no personal name
variants.

This is enforced, not remembered. Before any release can publish:

1. Copy `TEMPLATE.md` to `release-notes/v<version>.md` and fill it in.
2. `node work/release-notes/check-release-notes.cjs release-notes/v<version>.md`
   fails the release (prepare job, then again on the final body in the
   publish job) if the body is over 2500 chars, Download is not first,
   What's new has over 8 bullets, Limits has over 2 lines, the
   FULL-CHANGELOG asset is not linked, the Android install-over warning
   is missing, or banned jargon appears — each failure names its plain
   replacement.
3. The publish job writes the full CHANGELOG section to
   `FULL-CHANGELOG-v<version>.md` and uploads it as a release asset, so
   nothing is lost by keeping the body short.

`v1.21.0.md` here is the worked example.
