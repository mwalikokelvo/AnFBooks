'use strict';
/* Add-by-link player: classification, consent gate, re-validation,
   parts, player math, voice gate, media route, wiring.
   No live network; synthetic fixtures only. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const L = require('../../outputs/ThingsBook/vendor/link-player.js');
const catalog = require('../thingsbook-desktop/catalog.cjs');

// YouTube: saved for the source player only, never downloadable/re-voiced.
for (const url of [
  'https://www.youtube.com/watch?v=abcDEF123_-',
  'https://youtu.be/abcDEF123_-?t=42',
  'https://www.youtube.com/shorts/abcDEF123_-',
  'https://music.youtube.com/watch?v=abcDEF123_-'
]) {
  const c = L.classifyLink(url);
  assert.equal(c.kind, 'youtube', url);
  assert.equal(c.playHere, false, 'YouTube never plays/downloads here: ' + url);
  assert.equal(c.officialOnly, true);
  assert.equal(c.url, 'https://www.youtube.com/watch?v=abcDEF123_-');
}
const ytEntry = L.validateEntry({ url: 'https://youtu.be/abcDEF123_-', title: 'A talk' });
assert.equal(ytEntry.ok, true, 'YouTube entry needs no rights tick: nothing is taken');
assert.equal(ytEntry.entry.playHere, false);
assert.equal(ytEntry.entry.rights, 'at-source');
assert.equal(L.mediaRoute(ytEntry.entry), '', 'no media route for source-only entries');

// Direct audio plays here only after rights + exact-origin consent.
const direct = L.classifyLink('https://example.org/books/the-yellow-wallpaper.mp3');
assert.equal(direct.kind, 'direct-audio');
assert.equal(direct.playHere, true);
assert.equal(direct.origin, 'https://example.org');
assert.equal(direct.title, 'The Yellow Wallpaper');
assert.equal(L.validateEntry({ url: direct.url, title: 'x' }).ok, false,
  'no consent, no playback entry');
assert.equal(L.validateEntry({ url: direct.url, title: 'x', rightsConfirmed: true }).ok, false,
  'rights tick without the named origin is not consent');
assert.equal(L.validateEntry({ url: direct.url, title: 'x', rightsConfirmed: true,
  approvedOrigin: 'https://other.example' }).ok, false,
  'consent for a different origin does not transfer');
const okEntry = L.validateEntry({ url: direct.url, title: 'The Yellow Wallpaper',
  author: 'Charlotte Perkins Gilman', rightsConfirmed: true, approvedOrigin: direct.origin });
assert.equal(okEntry.ok, true);
assert.equal(okEntry.entry.rights, 'confirmed-by-user');
assert.equal(okEntry.entry.approvedOrigin, 'https://example.org');
assert.equal(L.canPlayHere(okEntry.entry), true);
assert.equal(L.mediaRoute(okEntry.entry),
  '/link-media?url=' + encodeURIComponent(direct.url),
  'playback loads only the same-origin route, never the origin directly');

const lvPage = L.classifyLink('https://librivox.org/the-yellow-wallpaper-by-charlotte-perkins-gilman/');
assert.equal(lvPage.kind, 'librivox');
assert.equal(lvPage.officialOnly, true, 'catalogue page opens at LibriVox');
const lvFile = L.classifyLink('https://www.archive.org/download/yellow_wallpaper/yellow_wallpaper_01_gilman_64kb.mp3');
assert.equal(lvFile.kind, 'archive');
assert.equal(lvFile.playHere, true);
assert.equal(L.classifyLink('https://www.gutenberg.org/files/1952/1952-h/1952-h.htm').kind, 'gutenberg');
assert.equal(L.classifyLink('https://example.org/some/page').kind, 'web');
assert.equal(L.validateEntry({ url: 'https://youtu.be/abcDEF123_-' }).ok, false,
  'title required when the link carries none');

// Refused shapes: http, credentials, ports, private/local hosts, scripts.
for (const url of [
  'http://example.org/book.mp3',
  'https://user:pass@example.org/book.mp3',
  'https://example.org:8443/book.mp3',
  'https://localhost/book.mp3',
  'https://192.168.1.10/book.mp3',
  'https://10.0.0.5/book.mp3',
  'https://172.16.0.9/book.mp3',
  'https://169.254.1.1/book.mp3',
  'https://100.64.0.1/book.mp3',
  'https://nas.local/book.mp3',
  'https://intranet/book.mp3',
  'javascript:alert(1)',
  'data:audio/mpeg;base64,AAAA',
  'not a link'
]) {
  assert.equal(L.classifyLink(url).ok, false, 'refused: ' + url);
  assert.equal(catalog.allowedMedia(url), false, 'route also refuses: ' + url);
}
assert.equal(L.classifyLink('example.org/book.mp3').ok, true, 'bare host is read as https');
assert.equal(L.isPublicHost('ia801405.us.archive.org'), true);
assert.equal(L.isPublicHost('127.0.0.1'), false);

// Stored entries are re-classified; stored claims are never trusted.
const restored = L.sanitizeEntries([
  { url: 'https://www.youtube.com/watch?v=abcDEF123_-', kind: 'direct-audio', title: 'T',
    playHere: true, officialOnly: false, rights: 'confirmed-by-user',
    approvedOrigin: 'https://www.youtube.com' },
  { url: 'https://example.org/a.mp3', kind: 'youtube', title: 'A', playHere: false,
    rights: 'confirmed-by-user', approvedOrigin: 'https://example.org', speed: 9,
    clips: [{ atSec: -5, note: 'n' }] },
  { url: 'https://example.org/b.mp3', title: 'B', playHere: true,
    rights: 'confirmed-by-user', approvedOrigin: 'https://evil.example' },
  { url: 'https://example.org/c.mp3', title: 'C', playHere: true },
  { url: 'http://example.org/d.mp3', title: 'D', playHere: true,
    rights: 'confirmed-by-user', approvedOrigin: 'http://example.org' },
  { url: '::::', title: 'junk' }, null, 'junk'
]);
assert.equal(restored.length, 4, 'http and junk entries are dropped, the rest kept');
assert.equal(restored[0].kind, 'youtube');
assert.equal(restored[0].playHere, false, 'tampered YouTube entry can never play here');
assert.equal(restored[0].officialOnly, true);
assert.equal(L.mediaRoute(restored[0]), '');
assert.equal(restored[1].kind, 'direct-audio', 'stored kind ignored, link re-classified');
assert.equal(L.canPlayHere(restored[1]), true, 'matching stored consent still plays');
assert.equal(restored[1].speed, 1, 'unknown speed resets');
assert.equal(restored[1].clips[0].atSec, 0);
assert.equal(restored[2].rights, 'needs-consent', 'origin mismatch revokes playback consent');
assert.equal(L.canPlayHere(restored[2]), false);
assert.equal(L.mediaRoute(restored[2]), '', 'no route until re-confirmed');
assert.equal(restored[3].rights, 'needs-consent', 'missing consent is not assumed');

// Read & Listen parts: headings kept, long text chunked, empty is empty.
const headed = L.splitParts('Chapter 1\nIt began quietly.\n\nChapter 2\nThen it did not.');
assert.equal(headed.length, 2);
assert.equal(headed[0].label, 'Chapter 1');
assert.equal(headed[1].label, 'Chapter 2');
const long = L.splitParts(('A sentence worth hearing. '.repeat(200)).trim());
assert.ok(long.length > 2 && long.every(p => p.body.length <= 1700),
  'long text chunks for one utterance at a time');
assert.deepEqual(L.splitParts('   '), []);

// Player math: clock, time left at speed, speed cycle, clips, states.
assert.equal(L.formatClock(3661), '1:01:01');
assert.equal(L.formatClock(65), '1:05');
assert.equal(L.timeLeftLabel(3600, 0, 1), '1h 0m left');
assert.equal(L.timeLeftLabel(3600, 1800, 1.5), '20m left');
assert.equal(L.timeLeftLabel(100, 100, 1), 'Finished');
assert.equal(L.nextSpeed(1), 1.25);
assert.equal(L.nextSpeed(2), 0.75);
assert.equal(L.makeClip({ title: 'T' }, 83.4, 2, '  good bit ').note, 'good bit');
assert.match(L.fetchStateLabel('ready', { officialOnly: false }), /Nothing has been contacted/);
assert.match(L.fetchStateLabel('needs-consent'), /Confirm the rights/);
assert.match(L.fetchStateLabel('probe-failed'), /did not answer/);

// Voice gate: only a localService voice is ever picked for supplied text.
const voices = [
  { name: 'Cloud Voice', lang: 'en-US', localService: false, default: true },
  { name: 'Local Spanish', lang: 'es-ES', localService: true },
  { name: 'Local English', lang: 'en-GB', localService: true }
];
assert.equal(L.pickLocalVoice(voices, 'en-US').name, 'Local English');
assert.equal(L.pickLocalVoice(voices, 'fr-FR').name, 'Local Spanish',
  'any local voice beats a network voice');
assert.equal(L.pickLocalVoice([voices[0]], 'en-US'), null,
  'network-only voices mean no re-voicing, plainly');
assert.equal(L.pickLocalVoice([], 'en-US'), null);
assert.equal(L.pickLocalVoice(null, 'en-US'), null);

// Desktop /link-media route with a synthetic fetcher: shape checks,
// Range pass-through, redirect revalidation, content-type gate.
(async () => {
  const publicLookup = async () => [{ address: '93.184.216.34' }];
  const req = (u, headers) => new Request(
    'https://app.local/link-media?url=' + encodeURIComponent(u), { headers });
  let calls = 0;
  let r = await catalog.handleMedia(req('https://example.org/page.html'),
    () => { calls++; }, publicLookup);
  assert.equal(r.status, 403, 'non-audio path refused before any fetch');
  assert.equal(calls, 0);
  r = await catalog.handleMedia(req('https://example.org/book.mp3', { range: 'bytes=100-199' }),
    async (u, o) => {
      calls++;
      assert.equal(o.credentials, 'omit');
      assert.equal(o.redirect, 'manual');
      assert.equal(o.headers.Range, 'bytes=100-199', 'seek range reaches the approved origin');
      assert(!o.headers.Cookie && !o.headers.Authorization);
      return new Response(new Uint8Array(100), { status: 206, headers: {
        'content-type': 'audio/mpeg', 'content-length': '100',
        'content-range': 'bytes 100-199/1000' } });
    }, publicLookup);
  assert.equal(r.status, 206);
  assert.equal(r.headers.get('content-type'), 'audio/mpeg');
  assert.equal(r.headers.get('content-range'), 'bytes 100-199/1000');
  assert.equal(r.headers.get('accept-ranges'), 'bytes');
  assert.equal((await r.arrayBuffer()).byteLength, 100);
  // Redirect to a private host is refused at the second hop.
  calls = 0;
  r = await catalog.handleMedia(req('https://example.org/book.mp3'),
    async () => {
      calls++;
      return new Response(null, { status: 302,
        headers: { location: 'https://127.0.0.1/private.mp3' } });
    }, publicLookup);
  assert.equal(r.status, 502);
  assert.equal(calls, 1, 'private redirect target never fetched');
  // Redirect to the host's public file server is followed and revalidated.
  const seen = [];
  r = await catalog.handleMedia(req('https://archive.org/download/x/x_01.mp3'),
    async u => {
      seen.push(u);
      if (seen.length === 1) return new Response(null, { status: 302,
        headers: { location: 'https://ia801405.us.archive.org/1/items/x/x_01.mp3' } });
      return new Response(new Uint8Array(4), { headers: { 'content-type': 'audio/mpeg' } });
    }, publicLookup);
  assert.equal(r.status, 200);
  assert.equal(seen.length, 2);
  // A host resolving to a private address is refused (rebinding guard).
  calls = 0;
  r = await catalog.handleMedia(req('https://example.org/book.mp3'),
    () => { calls++; }, async () => [{ address: '192.168.1.5' }]);
  assert.equal(r.status, 502);
  assert.equal(calls, 0);
  // Non-audio content type never reaches the player.
  r = await catalog.handleMedia(req('https://example.org/book.mp3'),
    async () => new Response('<html></html>', { headers: { 'content-type': 'text/html' } }),
    publicLookup);
  assert.equal(r.status, 502);
  assert.equal(catalog.allowedMedia('https://example.org/book.m4b?token=abc'), true,
    'signed audio links keep their query');
  assert.equal(catalog.allowedMedia('https://example.org/book.mp3.exe'), false);

  // Wiring: lazy load, sealed owner-fenced store, lock reset, CSP intact,
  // DOM construction only, no paste probe, no video-site extraction.
  const root = path.resolve(__dirname, '..', '..');
  const read = p => fs.readFileSync(path.join(root, p), 'utf8');
  const index = read('outputs/ThingsBook/index.html');
  const app = read('outputs/ThingsBook/app.js');
  const mod = read('outputs/ThingsBook/vendor/link-player.js');
  const desktop = read('work/thingsbook-desktop/main.cjs');
  const androidMain = read('outputs/ThingsBook/android/java/com/thingsbook/library/MainActivity.java');
  const androidCatalog = read('outputs/ThingsBook/android/java/com/thingsbook/library/BookCatalog.java');
  assert.doesNotMatch(index, /link-player\.js/, 'player loads on first use, not eagerly');
  assert.match(index, /media-src 'self' blob:;/,
    'CSP unchanged: streaming is same-origin, no media widening');
  assert.doesNotMatch(index, /media-src[^"]*https:/, 'no blanket https media');
  assert.match(app, /vendor\/link-player\.js/, 'app lazy-loads the player');
  assert.match(app, /ThingsLinkAudioStore/, 'sealed store bridge wired in app.js');
  assert.match(app, /linkAudioSealed/, 'entries sealed with the library key');
  assert.match(app, /ThingsOfflineShare\?\.reset\?\.\(\);pauseImport\(\);window\.ThingsLinkAudio\?\.reset\?\.\(\);/,
    'lock stops and blanks the player, pinned order kept');
  assert.doesNotMatch(mod, /\.innerHTML\s*=/, 'DOM construction only, no markup assignment');
  assert.doesNotMatch(mod, /outerHTML|insertAdjacentHTML|document\.write/,
    'no other markup sinks');
  assert.match(mod, /localService/, 'Read & Listen voice gate present');
  assert.match(mod, /\/link-media\?url=/, 'player streams through the app route');
  assert.doesNotMatch(mod, /audio\.src\s*=\s*(entry|current|classified)\.url/,
    'player never loads the origin directly');
  assert.doesNotMatch(mod, /yt-dlp|youtube-dl|get_video|videoplayback/i,
    'no video-site extraction');
  assert.match(desktop, /relative==='link-media'/, 'desktop shell serves the route');
  assert.match(androidMain, /"\/link-media"\.equals\(path\)/, 'Android shell serves the route');
  assert.match(androidCatalog, /allowedMedia/, 'Android route validates the same shape');
  assert.match(androidCatalog, /fetchMedia/, 'Android route streams with Range');
  console.log('link-player: all assertions passed');
})().catch(e => { console.error(e); process.exit(1); });
