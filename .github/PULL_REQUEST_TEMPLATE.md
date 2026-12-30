## Summary

<!-- What changes, in user words. -->

## Prompt Pyramid

- **Outcome** (finished thing, not steps):
- **Pass / fail** (observable acceptance + non-goals):
- **Research evidence** (repo/prior study/source cited; mark `UNVERIFIED`):
- **Interview** (what was asked, or `none — nothing material unclear`):
- **Examples / taste** (real example/anti-example, or `none — mechanical`):

## Proof pack (review reads this first, not only the diff)

<!-- Token-lean: cheap lint first, proof on the core journey only.
     Paste actual output, not a claim. A ticked checkbox is not proof:
     surface changes need a fresh proof-pack/manifest.json + artifact
     in this PR, or an explicit waiver reason in the manifest. -->

- **Test output** (command + result lines):
- **Core journey** (open/read/listen run end-to-end, or `none — no user surface, reason`):
- **Screenshot** (UI changes: before/after; else `none — no UI change`):
- **Proof-pack manifest** (fresh manifest + artifact path, or waiver reason):
- **UNVERIFIED** (anything not proven here, named plainly; ears/device verdicts stay UNVERIFIED until heard/seen on device):

## Checklist

- [ ] No telemetry/trackers/secrets; no new dependencies without naming why
- [ ] Proof pack above is filled with real output; corrections in this PR became a lint rule/type/test, not only prose
- [ ] Ban config / escape hatch / baseline changes (if any) have independent non-author review
- [ ] Changelog line under the existing `## Unreleased` section
