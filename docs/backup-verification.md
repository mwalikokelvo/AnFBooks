# Backup verification — functioning honesty

Original local slices in `outputs/ThingsBook/tools.html` (Backup verification
section) + `vendor/backup-verify.js`. No network, account or server; nothing
is uploaded, synced or deleted.

Functions (each does the work, with a receipt in the UI):

- Manifest: SHA-256 fingerprint per chosen file (streamed in slices for
  blobs) or per photo-library entry, sorted file list, total bytes and a
  manifest root hash over the list; downloaded as JSON to keep with a copy.
- Verify: re-fingerprints chosen files against a manifest and names matched,
  missing, changed and extra files. A manifest whose root does not match its
  own file list is reported as tampered/damaged, not silently trusted.
  Hostile manifests (traversal names, duplicate names, bad fingerprints,
  wrong totals, newer version, oversized lists) fail closed.
- Duplicate report: exact-fingerprint groups only, extra-copy bytes counted
  keeping one copy. Similar-looking files are never guessed to be duplicates.
- Restore drill: synthetic files only — manifest, bundle, verify, restore
  byte-exact, plus proof a flipped byte and a forged root are caught. It
  touches no library, photo or real backup and says so.
- Books backup check: structural read (lazy, no restore) of a real encrypted
  backup file plus its whole-file SHA-256.
- 3-2-1 status: counts only copies the user declares in the UI whose recorded
  manifest root matches the latest manifest and whose verification is fresh
  (90 days). Stale, unverified, wrong-root, future-dated and medium-less
  declarations are listed as not counted, with the reason.

Manual / not built, labelled in the UI with why: this app cannot see external
drives or cloud copies, so it never claims a copy exists; there is no cloud
sync/backup or server (move files and manifests yourself). Checking a backup
file does not prove the passphrase or decryption — sealed contents are only
authenticated during a real restore. Photo-library manifest names carry a
short fingerprint prefix because photo names can repeat.

Tests: `work/tests/backup-verify.cjs` (node; SHA-256 vectors and padding
edges against node's crypto, hostile manifests/names, tamper/forgery,
dedupe, 3-2-1 counting rules, drill, backup-check receipt).
Device/Android WebView behaviour is UNVERIFIED until tried on a device.
