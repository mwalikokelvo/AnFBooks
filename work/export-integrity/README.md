# Export-integrity verifier

Compare a current export with an incoming one before import overwrites
anything. Reports per-collection counts, content hashes, and
added/removed/changed ids. Exits non-zero when records would be lost,
unless `--allow-loss` is given explicitly. Read-only; never writes.

```sh
node work/export-integrity/verify-export.cjs current.json incoming.json
node work/export-integrity/verify-export.test.cjs
```

Collections are arrays found anywhere in the export JSON. Object records
are keyed by `id`, then `title`, then `name`; duplicate ids are suffixed
(`a#dup2`) so counts stay truthful. Primitive arrays are counted by value,
including duplicate primitives. Nested-array loss surfaces as the parent
record showing changed. Device behaviour
UNVERIFIED — this is a desktop/CI tool, not an in-app surface yet.

Shape fixtures: `fixtures/current.json` and `fixtures/incoming.json`
(synthetic, labelled — not a real device export; real export shape
UNVERIFIED until captured from a device).
