# Offline Library packs (ZIM)

Sidebar → **Offline Library packs**. Whole libraries (Project Gutenberg,
Wikipedia, WikiMed, Khan Academy) as `.zim` packs that download **inside the
app** and read with no internet — airplane-mode proof, gift-USB kits included.

## What actually works here

- **Catalogue** (`vendor/offline-library.js`, lazy-loaded): 18 packs with real
  sizes, article counts, licence, attribution, pack date and `checkedAt`
  (2026-12-28, verified against the Kiwix OPDS catalogue
  `library.kiwix.org/catalog/v2/entries` and each publisher `.sha256`
  sidecar). Sizes are never guessed; unknown would be labelled unknown.
  Gutenberg English all = 80,656 books, 221,251,590,584 bytes (~221 GB):
  a 256 GB+ exFAT USB drive, or use the subject packs.
- **One-click in-app download**: progress %, pause/resume (HTTP Range,
  re-hashes the partial file when resuming across sessions), cancel, retry,
  SHA-256 verified against the publisher hash before it counts as installed,
  free-space check (`navigator.storage.estimate`, honest "unknown" where the
  browser cannot say), Wi-Fi/size warning, and an explicit size confirmation
  for packs over 1 GB. The user is never sent to a browser/download site;
  the Kiwix CDN is only the pipe. Targets: in-app browser storage (OPFS)
  or a folder/USB drive picked via the File System Access API. Where the
  browser lacks those (labelled in the panel), use desktop Chrome/Edge for
  USB targets. IndexedDB is deliberately not used for multi-GB packs
  (browser quotas); that limit is labelled, not hidden.
- **ZIM import/read/search** (original reader from the open ZIM spec, no
  Kiwix code): header/dirents/metadata parsing, diacritic-insensitive title
  search, uncompressed-cluster articles rendered with scripts, event
  handlers and external loads stripped, inside a sandboxed iframe.
  **Manual bridge, labelled in the UI:** most current Kiwix packs use
  zstd/lzma-compressed clusters, which this reader cannot decode yet; the
  panel says so plainly and points to opening the same file in a Kiwix
  reader. It never fakes or half-renders an article.
- **Backup verify**: verify any copy against the publisher/recorded SHA-256
  with a receipt; honest 3-2-1 note. The separate library backup-verification
  tool is PR #236 — this panel verifies packs and does not duplicate it.
  One-tap download patterns follow PR #242's in-app download work; this panel
  has its own pack manager because packs need Range resume + streaming
  SHA-256 + USB targets, which the small-file reader there does not.
- **Gift USB kit**: tick packs → manifest JSON + README (sizes, total,
  exFAT/FAT32-4 GB warning, SHA list, per-platform read instructions) saved
  through the in-app manager shape (progress + SHA-256 receipt, generated
  locally), plus a persistent airplane-mode checklist whose verify step
  really hashes a picked file against the kit.
- **Airplane proof**: the panel lists only finished + SHA-verified packs as
  readable offline. Tests read/search a synthetic ZIM with `fetch` mocked to
  throw.

## Honest limits / UNVERIFIED

- Device UNVERIFIED (no phone/desktop-shell run); no real pack was downloaded
  in testing — synthetic small-file proof only (`work/tests/offline-library.cjs`).
- Compressed (zstd/lzma) article reading is a labelled manual bridge (above).
- Title search scans at most 200,000 entries in-app and says when truncated;
  a Kiwix reader searches the full index.
- Pack records (names/hashes only) live in the browser profile's local
  storage, not the sealed library vault; the panel says so.
- Khan Academy packs are 2023 snapshots and non-commercial (CC BY-NC-SA).
- WikiMed/LibreTexts are reference only, not medical advice.
- GitHub Actions was exhausted at build time (until 2027-01-01): local proof
  + auto-merge armed; CI green is **not** claimed.
