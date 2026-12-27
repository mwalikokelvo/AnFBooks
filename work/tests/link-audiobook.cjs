'use strict';
/* Add-by-link audiobooks: classification, rights gate, parts, player math.
   No live network; fixtures only. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const L = require('../../outputs/ThingsBook/vendor/link-audiobook.js');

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

// Direct audio + public-domain hosts play here only after the rights tick.
const direct = L.classifyLink('https://example.org/books/the-yellow-wallpaper.mp3');
assert.equal(direct.kind, 'direct-audio');
assert.equal(direct.playHere, true);
assert.equal(direct.title, 'The Yellow Wallpaper');
assert.equal(L.validateEntry({ url: direct.url, title: 'x' }).ok, false, 'rights gate blocks unconfirmed audio');
const okEntry = L.validateEntry({ url: direct.url, title: 'The Yellow Wallpaper', author: 'Charlotte Perkins Gilman', rightsConfirmed: true });
assert.equal(okEntry.ok, true);
assert.equal(okEntry.entry.rights, 'confirmed-by-user');

const lvPage = L.classifyLink('https://librivox.org/the-yellow-wallpaper-by-charlotte-perkins-gilman/');
assert.equal(lvPage.kind, 'librivox');
assert.equal(lvPage.officialOnly, true, 'catalogue page opens at LibriVox');
const lvFile = L.classifyLink('https://www.archive.org/download/yellow_wallpaper/yellow_wallpaper_01_gilman_64kb.mp3');
assert.equal(lvFile.kind, 'archive');
assert.equal(lvFile.playHere, true);
assert.equal(L.classifyLink('https://www.gutenberg.org/files/1952/1952-h/1952-h.htm').kind, 'gutenberg');
assert.equal(L.classifyLink('https://example.org/some/page').kind, 'web');
assert.equal(L.classifyLink('not a link').ok, false);
assert.equal(L.classifyLink('javascript:alert(1)').ok, false, 'script URLs refused');
assert.equal(L.validateEntry({ url: 'https://youtu.be/abcDEF123_-' }).ok, false, 'title required when the link carries none');

// Stored entries are sanitized; a tampered YouTube entry can never play here.
const restored = L.sanitizeEntries([
  { url: 'https://www.youtube.com/watch?v=abcDEF123_-', kind: 'youtube', title: 'T', playHere: true, officialOnly: false },
  { url: 'https://example.org/a.mp3', kind: 'direct-audio', title: 'A', playHere: true, speed: 9, clips: [{ atSec: -5, note: 'n' }] },
  { url: '::::', title: 'junk' }, null, 'junk'
]);
assert.equal(restored.length, 2);
assert.equal(restored[0].playHere, false);
assert.equal(restored[0].officialOnly, true);
assert.equal(restored[1].speed, 1, 'unknown speed resets');
assert.equal(restored[1].clips[0].atSec, 0);

// Read & Listen parts: headings kept, long text chunked, empty is empty.
const headed = L.splitParts('Chapter 1\nIt began quietly.\n\nChapter 2\nThen it did not.');
assert.equal(headed.length, 2);
assert.equal(headed[0].label, 'Chapter 1');
assert.equal(headed[1].label, 'Chapter 2');
const long = L.splitParts(('A sentence worth hearing. '.repeat(200)).trim());
assert.ok(long.length > 2 && long.every(p => p.body.length <= 1700), 'long text chunks for one utterance at a time');
assert.deepEqual(L.splitParts('   '), []);

// Player math: clock, time left at speed, speed cycle, clips, fetch states.
assert.equal(L.formatClock(3661), '1:01:01');
assert.equal(L.formatClock(65), '1:05');
assert.equal(L.timeLeftLabel(3600, 0, 1), '1h 0m left');
assert.equal(L.timeLeftLabel(3600, 1800, 1.5), '20m left');
assert.equal(L.timeLeftLabel(100, 100, 1), 'Finished');
assert.equal(L.nextSpeed(1), 1.25);
assert.equal(L.nextSpeed(2), 0.75);
assert.equal(L.makeClip({ title: 'T' }, 83.4, 2, '  good bit ').note, 'good bit');
assert.match(L.fetchStateLabel('checking'), /Fetching/);
assert.match(L.fetchStateLabel('probe-failed'), /did not answer/);
assert.match(L.fetchStateLabel('ready', { officialOnly: true }), /at the source/);

// Wiring: shipped app loads the module, the sealed store bridge exists,
// and no code path downloads or transcribes from a video site.
const root = path.resolve(__dirname, '..', '..');
const index = fs.readFileSync(path.join(root, 'outputs/ThingsBook/index.html'), 'utf8');
const app = fs.readFileSync(path.join(root, 'outputs/ThingsBook/app.js'), 'utf8');
const mod = fs.readFileSync(path.join(root, 'outputs/ThingsBook/vendor/link-audiobook.js'), 'utf8');
assert.match(index, /vendor\/link-audiobook\.js/, 'index.html loads link-audiobook');
assert.match(index, /media-src 'self' blob: https:/, 'CSP lets user-pasted https audio stream (media only, scripts stay self)');
assert.match(app, /ThingsLinkAudioStore/, 'sealed store bridge wired in app.js');
assert.match(app, /linkAudioSealed/, 'entries sealed with the library key');
assert.doesNotMatch(mod, /yt-dlp|youtube-dl|get_video|videoplayback/i, 'no video-site extraction');
console.log('link-audiobook: all assertions passed');
