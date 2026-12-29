'use strict';
// Add by link — re-voice shelf. Pure core + wiring pins. Synthetic only;
// no network, no real books, no ripped anything.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const C = require(path.resolve(__dirname, '../../outputs/ThingsBook/vendor/link-audiobook.js'));

// The video's core move — paste a YouTube book link — gets a plain no
// plus legal routes, never a rip plan.
const yt = C.classify('https://www.youtube.com/watch?v=abc123');
assert.equal(yt.kind, 'youtube');
assert.equal(yt.fetchable, false);
assert.match(yt.verdict, /does not rip/);
const ytPlan = C.plan(yt, 'not-sure', 'device').map(s => s.id);
assert.ok(ytPlan.includes('find-pd') && ytPlan.includes('own-copy') && !ytPlan.includes('download'));
assert.equal(C.classify('https://youtu.be/abc123').kind, 'youtube');
assert.equal(C.classify('https://www.audible.com/pd/Some-Book/B0123').kind, 'store');

// Public-domain catalog links are the fetchable route, with the exact
// URL shapes the /catalog proxy allowlists.
const gut = C.classify('https://www.gutenberg.org/ebooks/84');
assert.equal(gut.fetchable, true);
assert.equal(gut.downloadUrl, 'https://www.gutenberg.org/ebooks/84.epub.images');
assert.equal(C.classify('https://www.gutenberg.org/ebooks/84.epub.images').fetchable, true);
assert.equal(C.classify('https://www.gutenberg.org/browse/scores/top').fetchable, false);
const se = C.classify('https://standardebooks.org/ebooks/mary-shelley/frankenstein/downloads/mary-shelley_frankenstein.epub?source=download');
assert.equal(se.fetchable, true);
assert.equal(C.classify('https://standardebooks.org/ebooks/mary-shelley/frankenstein').fetchable, false);
const arc = C.classify('https://archive.org/details/frankenstein1818');
assert.equal(arc.downloadUrl, 'https://archive.org/download/frankenstein1818/frankenstein1818_djvu.txt');
// Archive download is rights-gated in the plan.
assert.ok(!C.plan(arc, 'not-sure', 'device').some(s => s.id === 'download'));
assert.ok(C.plan(arc, 'not-sure', 'device').some(s => s.id === 'rights-first'));
assert.ok(C.plan(arc, 'public-domain', 'device').some(s => s.id === 'download'));

// LibriVox: human PD narration, open-page route, never fetched here.
const lv = C.classify('https://librivox.org/the-yellow-wallpaper-by-charlotte-perkins-gilman/');
assert.equal(lv.kind, 'librivox');
assert.equal(lv.fetchable, false);
assert.match(lv.title, /Yellow Wallpaper/);

// Direct files and unknown hosts are never fetched from the app.
assert.equal(C.classify('https://example.com/book.mp3').fetchable, false);
assert.equal(C.classify('https://example.com/book.epub').kind, 'direct-text');
assert.equal(C.classify('https://example.com/whatever').kind, 'unknown');
// Refusals are plain: empty, non-https, credentialed, garbage, overlong.
assert.equal(C.classify('').kind, 'empty');
assert.equal(C.classify('http://www.gutenberg.org/ebooks/84').kind, 'invalid');
assert.equal(C.classify('https://user:pass@example.com/x').kind, 'invalid');
assert.equal(C.classify('not a link').kind, 'invalid');
assert.equal(C.classify('https://example.com/' + 'a'.repeat(1700)).kind, 'invalid');

// Voice truth: pack is preview-only, clone is labelled, device is device.
assert.match(C.VOICE_TRUTH['pack-preview'], /preview only/);
assert.match(C.VOICE_TRUTH['clone-labelled'], /labelled a clone/);
assert.match(C.plan(gut, 'public-domain', 'pack-preview').find(s => s.id === 'voice').detail, /never a substitute/);

// Jobs: dedupe, cap, honest status steps, clip notes, sealed-shape sanitize.
const made = C.makeJob({ url: 'https://www.gutenberg.org/ebooks/84#frag', rights: 'public-domain', voice: 'device' }, 1000);
assert.ok(made.job && made.job.status === 'planned' && !made.job.url.includes('#'));
let shelf = C.addJob([], made.job);
assert.equal(shelf.jobs.length, 1);
assert.match(C.addJob(shelf.jobs, made.job).error, /already on your re-voice shelf/);
assert.ok(C.makeJob({ url: 'nonsense' }).error);
assert.equal(C.advance(made.job, 'ready').error !== undefined, true); // no planned->ready jump
assert.equal(C.advance(made.job, 'fetching').job.status, 'fetching');
assert.equal(C.advance({ ...made.job, status: 'downloading' }, 'ready').job.status, 'ready');
assert.equal(C.advance({ ...made.job, status: 'ready' }, 'planned').error !== undefined, true);
const clipped = C.addClip(made.job, 'Part 1 · 12:30', 'the nervous passage');
assert.equal(clipped.job.clips.length, 1);
assert.ok(C.addClip(made.job, '', '   ').error);
const dirty = C.sanitizeJobs([made.job, made.job, { url: 'https://youtu.be/x', status: 'hacked', rights: 'mine', voice: 'nope', clips: [{ note: 'ok' }, { note: '' }] }, null, { url: 'junk' }]);
assert.equal(dirty.length, 2);
assert.equal(dirty[1].status, 'planned');
assert.equal(dirty[1].voice, 'device');
assert.equal(dirty[1].clips.length, 1);

// Job package carries link + choices only, with the rights rule inside.
const pkg = JSON.parse(C.jobPackage(clipped.job));
assert.equal(pkg.schema, 'anf-link-audiobook-job/1');
assert.match(pkg.steps.join(' '), /never rip/);
assert.ok(!JSON.stringify(pkg).includes('password'));

// Wiring pins: sealed bridge, lazy load, section, no plain storage,
// download only through the catalog proxy with consent.
const root = path.resolve(__dirname, '../..');
const app = fs.readFileSync(path.join(root, 'outputs/ThingsBook/app.js'), 'utf8');
const index = fs.readFileSync(path.join(root, 'outputs/ThingsBook/index.html'), 'utf8');
const ui = fs.readFileSync(path.join(root, 'outputs/ThingsBook/vendor/link-audiobook.js'), 'utf8');
assert.match(app, /ThingsLinkJobsStore/);
assert.match(app, /ThingsVault\.sealJSON\(j,k\)/, 'jobs sealed under the captured library key');
assert.match(app, /key!==k/, 'a lock/owner switch fences the sealed write');
assert.match(app, /ThingsOfflineShare\?\.reset\?\.\(\);cancelImport\(\);window\.ThingsLinkAudiobook\?\.reset\?\.\(\);window\.ThingsLinkAudio\?\.reset\?\.\(\);/, 'both link panels invalidated at lock initiation, offline-share order kept');
assert.match(app, /vendor\/link-audiobook\.js/);
assert.match(app, /vendor\/link-player\.js/, 'combined slice lazy-loads the player beside the shelf');
assert.match(app, /vendor\/link\.css/, 'link styles lazy-load with the modules, not at startup');
assert.ok(!/link\.css/.test(index), 'link.css is not eager in index.html');
const linkCss = fs.readFileSync(path.join(root, 'outputs/ThingsBook/vendor/link.css'), 'utf8');
assert.match(linkCss, /\.link-audiobook\{/, 'shelf styles kept whole in lazy link.css');
assert.match(linkCss, /\.la-card\{/, 'player styles kept whole in lazy link.css');
const backup = fs.readFileSync(path.join(root, 'outputs/ThingsBook/vendor/backup.js'), 'utf8');
assert.match(backup, /'linkAudioSealed', 'linkJobsSealed'\]/, 'encrypted backup carries both sealed link stores');
assert.match(index, /id="link-audiobook"/);
assert.ok(!/localStorage/.test(ui), 'jobs must never sit in plain storage');
assert.match(ui, /\/catalog\?url=/);
assert.match(ui, /Allow catalog connections for this visit/);
assert.match(ui, /Car mode/);
assert.ok(!/yt-dlp|googlevideo|youtubei/i.test(ui), 'no ripper machinery');
assert.ok(!/fetch\([^)]*youtube/i.test(ui), 'never fetches YouTube');
console.log('link-audiobook: all assertions passed');

// Rights + honesty pins: no download on 'not sure', manual ready is labelled,
// and a lock during a download fences the late result.
assert.match(ui, /Confirm your rights in this book first/);
assert.match(ui, /Mark ready \(manual status only\)/);
assert.match(ui, /gen !== generation/);
console.log('link-audiobook fences: rights-first download, manual-ready label, lock generation');

// Import-receipt honesty (reviewer P2): upload() returns committed /
// duplicate counts on every path, and the shelf marks ready only on
// that receipt — never on a blank #upload-error — and only claims
// library presence after the shelf save itself succeeds.
assert.match(app, /return \{saved,skipped:skipped\.length,failed:failed\.length,remaining:remaining\.length,started,error:threw\}/, 'upload returns an authoritative receipt');
assert.match(app, /confirmStorage\(files\.reduce\(\(n,file\)=>n\+file\.size,0\),'import'\)\)return none/, 'storage-confirmation decline receipts zero saves');
assert.match(app, /if\(busy\)return none/, 'busy return receipts zero saves');
assert.match(ui, /const receipt = await upload/, 'shelf reads the import receipt');
assert.match(ui, /receipt\.saved < 1 && receipt\.skipped < 1/, 'ready requires a committed or duplicate count');
assert.match(ui, /was not saved to your library/, 'no-save import is reported plainly');
assert.match(ui, /This job was not marked ready/, 'no-save import never marks ready');
assert.match(ui, /if \(!await persist\(jobs\.map\(j => j\.id === job\.id \? readyJob : j\)\)\)/, 'persist failure is honoured before any ready claim');
assert.match(ui, /shelf could not save the ready status/, 'persist failure is named, not claimed ready');
assert.ok(!ui.includes('the import needs attention'), 'blank-error success inference is gone');
assert.equal(C.advance({ ...made.job, status: 'making' }, 'ready').job.status, 'ready');
assert.equal(C.advance({ ...made.job, status: 'blocked' }, 'ready').job, undefined);
console.log('link-audiobook receipt: ready only on committed/duplicate receipt, persist honoured');
