# Export-integrity verifier

Compare a current export with an incoming one before import overwrites
anything. Reports per-collection counts, content hashes, and
added/removed/changed ids. Exits non-zero when records would be lost,
unless `--allow-loss` is given explicitly. Read-only; never writes.

```sh
node work/export-integrity/verify-export.cjs current.json incoming.json
node work/export-integrity/verify-export.test.cjs
```

Collections are arrays of objects found anywhere in the export JSON;
records are keyed by `id`, then `title`, then `name`. Device behaviour
UNVERIFIED — this is a desktop/CI tool, not an in-app surface yet.
