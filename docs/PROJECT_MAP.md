# Project map — what exists, what is local-first N/A, what is still a gap

One index for a new contributor (human or agent), audited 2026-12-17 against a
generic "build an app" roadmap (steps 1–9 and 11; step 10 was not supplied).
It points at the real files instead of duplicating them under new names, and
fills only the pieces that were genuinely missing: user flows, acceptance
criteria, the private-release checklist, and the backup / local-error route.

Shape of this app, so the N/A calls make sense: a private, sideloaded,
local-first reading and listening app (Android, Windows, Linux). No public
store, no spending, no account server, no cloud database, no telemetry.
Books, notes and positions stay encrypted on the device. Legal catalogs
only. Releases happen only on the user's tap. A generic SaaS checklist item
that assumes a hosted multi-user product is usually N/A here, with the reason
stated — not silently skipped.

Status key: **Covered** = evidence in the repo · **Filled here** = was
missing, added in this file · **Gap** = real, not built in this docs change ·
**N/A** = does not apply to a local-first private app.

## 1. Plan documents

| Item | Status | Evidence / reason |
|---|---|---|
| Product requirements | Covered (split) | `README.md` (what it does, privacy), `PROMPTING.md` (outcome + pass/fail gate per task), `COORDINATION.md` (gated queue). No separate PRD: it would duplicate these three and go stale. |
| Design | Gap | No design-system document. UI truth is `outputs/ThingsBook/index.html`, `style.css`, `reader.css`; guidance in `build-loop/references/frontend-ui.md`. A short token/component note is worth writing only from the shipped CSS, not invented. |
| Tech stack | Filled here | See "Stack in one paragraph" below; sources `work/thingsbook-desktop/package.json`, `core/Cargo.toml`, `.github/workflows/`. |
| Tasks | Covered | `COORDINATION.md` (Proposed / Queued / In flight / Done, Prompt Pyramid gate), `HANDOFF.md`. |
| Architecture | Covered (split) | `README.md` "Where things are", `core/README.md` (native core contract — note: it is a checkpoint note and understates what has since shipped on Android; trust code and `CHANGELOG.md` over it), `AGENTS.md` engineering rules. |
| Database schema | Covered in code | `core/src/storage.rs`: in-memory SQLite (`books`, `reading_progress`, `annotations`, FTS5), persisted only as an AES-GCM snapshot; the shipped app's encrypted library and backup format are authoritative (`core/README.md`). No migration doc — see Gap in §4. |
| API documentation | Filled here | There is no server API to document. The real interfaces are listed in §5. |
| User flows | Filled here | §"Core user flows" below. |
| Acceptance criteria | Filled here | §"Acceptance criteria" below, plus per-task pass/fail in `PROMPTING.md`. |
| README | Covered | `README.md`, `Start-here.txt`, `CHANGELOG.md`. Known wart: the README releases link still uses the old repository name (relies on GitHub redirect). |
| `.env.example` | N/A | The app reads no `.env` and has no runtime config secrets. Desktop code reads only an OS path and test/smoke switches (`work/thingsbook-desktop/main.cjs`); signing material lives in CI secrets named in `.github/workflows/release.yml`, never in a file here. `.gitignore` already ignores `.env*`. An example file would invite putting secrets in the tree. |

### Stack in one paragraph

Shared web UI in `outputs/ThingsBook/` (`index.html`, `app.js`, `reader.js`,
vendored pdf.js and friends) shipped three ways: Android (Java under
`outputs/ThingsBook/android/`, WebView + native services for listening,
catalogs, KOReader sync and pack voices), Windows/Linux desktop (Electron,
`work/thingsbook-desktop/`, pinned in its `package.json`/`package-lock.json`),
and a loopback static server (`outputs/ThingsBook/server.py`, 127.0.0.1 only).
Pure-Rust `core/` (Argon2id/AES-256-GCM vault, in-memory SQLite + FTS5,
EPUB/TXT/OPDS parsing; no OpenSSL — `AGENTS.md`). Tests are Node scripts run
by `work/run-tests.cjs`, Playwright/Chromium for browser tests, `cargo test`
for the core. Builds/releases: `work/build-apps.py`, `work/release.py`,
`.github/workflows/release.yml`.

## 2. One primary workflow

Covered, and deliberately not "one coding tool": the user decides; agents
work on branches, open PRs, required CI checks must be green, and an
independent reviewer (not the author) reviews before merge. Rules:
`AGENTS.md` (landing checklist, staging branch, two-strikes), `PROMPTING.md`,
`COORDINATION.md`, `.github/pull_request_template.md`. `main` is protected
with required checks (portable Node tests, Rust core, Ubuntu and Windows
verify, release-drafter) and no force pushes.

## 3. Frontend

| Item | Status | Evidence / reason |
|---|---|---|
| Responsive | Covered, device UNVERIFIED per change | One UI for phone and desktop (`style.css`, `reader.css`); browser tests in `work/tests/*browser*`. Real-device look is the user's verdict, not CI's. |
| Components | Gap (accepted for now) | The UI is large shared files (`app.js`, `index.html`), not a component tree. `work/tests/integrity.cjs` guards against truncation/duplicate ids. No rewrite for its own sake; extract only when a change needs it, in place (`AGENTS.md`: no `*_v2`). |
| State | Covered | Encrypted library is the state; reading position, shelves, highlights survive restarts (tests: `restore-browser`, `upgrade-browser`, `backup-stream`). No state library — none needed at this size. |
| UI/UX | Covered, judgement UNVERIFIED | Ad-free, no upsell, honest labels (e.g. a device-voice fallback is never labelled a pack voice). Screenshot/device proof before calling UI done. |

## 4. Backend and database

| Item | Status | Evidence / reason |
|---|---|---|
| Schema | Covered | `core/src/storage.rs` (above); shipped encrypted library/backup formats, older backups still restore (`README.md`, upgrade tests). |
| CRUD | Covered | Import / organise / annotate / delete in the app; duplicate detection on import; regression tests per feature in `work/tests/`. |
| Auth | Covered, local | Device password locks the encrypted library (Argon2id + AES-256-GCM, `core/src/vault.rs`); backup recovery-code confirmation must never be removed (`AGENTS.md`). |
| Authorization | N/A | Single user, single device library. There are no roles to authorize. |
| Row-level security | N/A | No hosted database and no other tenants; encryption at rest is the equivalent control. |
| Migrations doc | Gap | Backup/upgrade compatibility is tested, but the format-version history is not written down in one place. Write it from the restore code and tests before the next format change. |

## 5. APIs and integrations

No first-party REST API, no webhooks, no OAuth: nothing is hosted. The real
interfaces, all user-initiated:

- **Legal catalogs** — Project Gutenberg, OPDS catalogues, Open Library
  (metadata/availability and a borrow deep-link; in-copyright text is never
  downloaded, proxied or cached here): `outputs/ThingsBook/vendor/legal-catalogs.js`,
  `work/thingsbook-desktop/catalog.cjs`, `core/src/opds.rs`, `core/src/catalog.rs`;
  tests `legal-catalogs`, `legal-catalogs-edges`, `catalog-*`.
- **Reading sources** — user-added https feeds / OPML / feed-file import, no
  credentials, private/local hosts refused, paid posts preview-only:
  `outputs/ThingsBook/vendor/reading-sources.js`, test `reading-sources`.
  Live-feed behaviour UNVERIFIED (a site may block direct requests; file
  import is the fallback).
- **KOReader sync** — only to a server the user enters, off by default, only
  book ID/page/percentage sent, password not stored:
  `work/thingsbook-desktop/kosync.cjs`, Android `KoreaderSync.java`; tests
  `kosync`, `kosync-browser`.
- **AI, ask about a book** — local extractive answer by default (cited,
  spoiler-safe, honest no-match); optional cloud only per question, with the
  user's own key, only to allowed providers or the user's loopback gateway,
  providers that train on prompts refused for book text, key never stored:
  `outputs/ThingsBook/vendor/ask-book.js`, test `ask-book` (cloud mocked).
- **Voice models** — the downloadable Chatterbox engine was removed in
  1.19.0 (owner's call; see `CHANGELOG.md`). Pack voices read through Pocket
  when the user's private model pack is installed, through pre-rendered
  audiobooks (`docs/prerendered-voices.md`), or through the clearly labelled
  device-voice fallback. The 18 directed-to-ship pack samples are in the
  repo, hash-pinned; the private Pocket model pack is never bundled in a
  public build.
- **Email / storage services** — N/A. No mail backend, no cloud storage;
  feedback and backups are things the user sends or copies themselves.
- **API keys** — bring-your-own only, entered in the app, never committed,
  never bundled. **Webhooks / OAuth** — N/A, no server to call back.

## 6. Testing

Covered, and heavier than the roadmap assumes: 213 test files at the top of
`work/tests/` at audit time, run by `node work/run-tests.cjs` (skips are
listed, never silent), with `--require-browser` in CI so Chromium tests
cannot quietly vanish (`.github/workflows/tests.yml`).

- Unit / logic: Node tests per feature (catalogs, ask-book, library answers,
  chunks, integrity). Rust: `cargo test`, clippy warnings as errors, latency
  budgets (`core/tests/latency.rs`: EPUB, OPDS, sync).
- Integration / E2E: real Playwright/Chromium browser tests (import formats,
  highlights, restore, upgrade from an old version, endurance) and Electron
  tests; packaged-app launch smoke tests on Linux and Windows in
  `.github/workflows/ci.yml`; Android Java compile + tokenizer-id check.
- API / edge: catalog and feed edge cases, server traversal
  (`server-traversal`), endpoint spoofing refusal (`ask-book`), DRM refused.
- Auth: vault/lock/restore and older-backup restore tests; no account auth
  exists to test.
- Vitest/Jest: N/A — the installed runner is `work/run-tests.cjs`; adding a
  second framework is against the landing checklist.
- AI review: `.github/workflows/ai-review.yml` plus independent human/agent
  review; a review comment never auto-commits (`AGENTS.md`).
- DevTools / real device: **Gap that CI cannot close.** Phone speed, screen-off
  narration, real feeds, and above all the pack voices are UNVERIFIED until
  the user hears them (#107/#108 stay open). Say UNVERIFIED; never upgrade a
  green check into a device claim.

## 7. Security

| Item | Status | Evidence / reason |
|---|---|---|
| Input validation | Covered in tested places | `server.py` decodes/normalizes before its allowlist, refuses dotfiles, symlink escapes and listing (`server-traversal`); bounded parsers in `core/`; feed/catalog host refusal. |
| Auth | Covered, local | §4. Passwords/keys for sync and AI are not stored. |
| RLS | N/A | §4. |
| SQL injection | Low surface, not separately audited | SQLite is in-memory, single-user, fed the user's own library (`core/src/storage.rs`). No claim beyond that. |
| XSS | Gap | Books and feeds are untrusted documents rendered in a WebView/Electron UI, and there is no single written sanitization audit. This is the most worthwhile security follow-up: audit every place book/feed text reaches the DOM, with tests, before adding new render paths. |
| CSRF | N/A as designed | The only server is loopback, static, read-only, allowlisted (`server.py`); no cookies, no sessions, no state-changing routes. Revisit instantly if a write route is ever added. |
| Rate limiting | N/A locally | No public endpoint to limit. Outbound courtesy instead: identified requests and caching for catalogs (`CHANGELOG.md`). |
| Secrets | Covered | `.gitignore` (keys, keystores, `.env*`, books, voice packs, weights); signing only via CI secrets; this repository is public, so private material never lands here (`AGENTS.md`). |
| Privacy | Covered | No telemetry or analytics SDKs; network only to user-configured or user-tapped destinations; every install starts empty. |
| Backups | Covered | Encrypted export/restore, older backups accepted; route in §"Backup, export and errors". |
| Error monitoring | Gap (local only, by design) | No Sentry/LogRocket or any cloud crash reporting, and none should be added by default. What is missing is a local, user-readable error log the user can choose to share — see below. |

## 8. Git

Covered: branch per change, PR, required green checks, independent review,
staging branch for small agent additions, protected `main`, no force push
(`AGENTS.md`, `.github/workflows/staging-auto-pr.yml`). Secrets: §7.
Rollback: revert the merge commit on a branch through the same PR gate; for a
bad release, the previous release's artifacts and checksums remain the
installable fallback — on Android only if it is signed with the original key
and the user accepts that downgrading over a newer install may be refused by
Android itself, so the safe rollback is usually a fixed newer release, never
"uninstall first" (that deletes the phone library). `BRANCH-ARCHIVE.md`
records dead branches; never merge a branch that deletes large parts of the
app to "simplify" it.

## 9. Deploy

Private releases, not a deployment: no domain, no hosting, no production
environment variables, no store. Production build and live test are replaced
by the checklist below. Error monitoring: §7 (local only).

### Private-release checklist (only on the user's tap)

1. The user has asked for this release. A finished feature is not a release.
2. `main` green: required checks pass, `node work/run-tests.cjs` 0 failed
   with browser tests actually running, and the changed journeys checked in
   the app. UNVERIFIED items are listed in the notes, not hidden.
3. Version set once, everywhere (`work/set-version.py` / `work/release.py`);
   `CHANGELOG.md` Unreleased becomes the version section; `Start-here.txt`
   updated. No empty or draft release is published.
4. Artifacts complete or the release stops: Android APK signed with the
   original key, Windows build, Linux build, checksums
   (`.github/workflows/release.yml` matrix check). No personal voice pack,
   book, backup or key in any artifact.
5. Upgrade path stated plainly: **install the APK over the existing app,
   never uninstall first** (uninstall deletes the private library); update
   every device before moving a library with a backup; large voice-model
   downloads are on-tap, size-warned, Wi-Fi advised.
6. After publishing: verify the release page assets and checksums exist,
   then stop. The verdict is the user's device and, for voices, the user's
   ears — until then the release is UNVERIFIED on a real device.

## Core user flows

1. **First run / unlock** — set or enter the device password; empty library
   on a fresh install; nothing of anyone else's is ever bundled.
2. **Add a book** — import a file the user owns (PDF, EPUB, TXT, Kindle,
   Word, ODT, RTF, FB2, CBZ, Markdown, saved page; DRM refused, never
   unlocked), or fetch from a legal catalog / OPDS / reading source.
   Duplicates are detected; metadata can be edited and is not overwritten by
   a re-scan.
3. **Read** — open, resume at the exact place, chapters, search (PDF text
   included), bookmarks, highlights, notes, citations, flashcards, OCR for
   scans. Position survives restart and upgrade.
4. **Listen** — read aloud with device, Piper or pack voices (Auto / Pocket
   where installed, pre-rendered audiobooks), spoken-word highlight, speed, sleep timer,
   screen-off continuation. A missing engine warns and labels the fallback;
   it never silently substitutes another voice as the pack voice.
5. **Ask** — about the open book (local, cited, spoiler-safe) or about the
   library (streaks, shelves, what next), worked out on the device.
6. **Sync / move** — optional KOReader position sync to the user's server;
   encrypted backup out, restore in, older backups accepted.
7. **Update** — new release on the user's tap; install over the existing
   app; library, backups and voice pack carry over.

## Acceptance criteria

A change is done only when all that apply are true:

- Outcome and pass/fail were written before building (`PROMPTING.md`), and
  the feature is wired into the shipped app, not only its own test.
- `node work/run-tests.cjs` 0 failed (browser tests included), required CI
  checks green, independent review done, one changelog line under Unreleased.
- The core journeys above still work, including the fallback state: missing
  voice model, offline, blocked feed, old backup, protected PDF. No silent
  substitute is ever shipped or labelled as the requested thing.
- Library safety is untouched: encryption, recovery-code confirmation,
  restore of older backups, install-over-existing upgrade.
- Nothing private or copyrighted is added: no books, recordings, packs,
  keys, personal data, copied code or copied look; legal catalogs only.
- Honest labels: device, speed, live-feed and voice claims stay UNVERIFIED
  until proven on a real device. **For pack voices the pass/fail is the
  user's ears** — currently UNVERIFIED, #107/#108 open; a green tokenizer or
  routing test is not the voices sounding right.

## Backup, export and errors

- **Backup** — encrypted backup from inside the app (recovery-code
  confirmation included); keep copies in at least two places the user
  controls (for example laptop and external drive), and test a restore
  before relying on one. The backup is only as safe as its password; there
  is no server copy and no reset.
- **Export** — excerpts, citations, OPML for feeds and the encrypted library
  backup are user-initiated files. Nothing exports itself.
- **Errors, local route** — today an error is a message in the app plus
  whatever the user can describe; there is no cloud reporting and none should
  be added by default. The gated follow-up, if built: an on-device,
  size-capped error log (time, app version, journey, error text — never book
  text, titles by default, keys or paths beyond the app folder), viewable and
  clearable in the app, shared only when the user taps share. Tests must
  prove the redaction before it ships.

## 11. Portfolio

N/A as a building programme, and deliberately so. A resume SaaS, a support
chatbot, an ecommerce demo and a finance tracker would be four throwaway
hosted products with accounts, payments and upkeep — the opposite of this
project's rules (private, no spending, no stores, no cloud by default), and
weaker evidence than what already exists. The portfolio is the real apps:
this reading/listening app with encrypted local storage, legal catalogs,
on-device voices and a heavy regression suite, alongside its sibling apps.
If a public showcase is ever wanted, it is screenshots, this map and the
changelog — never the user's library, and only on the user's word.

## Open gaps from this audit (gated, not built here)

1. XSS / untrusted-document rendering audit with tests (§7) — highest value.
2. Local redacted error log (§"Backup, export and errors").
3. Backup/library format-version history, written from restore code (§4).
4. Short design note derived from the shipped CSS (§1); refresh the stale
   checkpoint wording in `core/README.md` and the README releases link.
5. Real-device verdicts CI cannot give: pack voices by ear (#107/#108),
   phone speed and screen-off narration, live feeds, Linux on real hardware.
