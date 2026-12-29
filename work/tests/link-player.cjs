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
// Seek/clip contact copy is truthful: contact starts at play, seek or clip jump.
for (const url of ['https://librivox.org/book/chapter-01.mp3',
  'https://archive.org/download/x/x_01.mp3', 'https://example.org/book.mp3',
  'https://www.gutenberg.org/files/1952/1952-mp3.mp3']) {
  assert.match(L.classifyLink(url).note, /press play, seek, or jump to a clip/, url);
  assert.doesNotMatch(L.classifyLink(url).note, /until you save and press play\./, url);
}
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

  // Mounted UI journey on a synthetic DOM + store (no network, no device):
  // load failure fails closed, consent never transfers across origins,
  // Stop persists the place, lock blanks player/mini DOM.
  {
    class FakeEl {
      constructor(tag) {
        this.tag = tag; this.children = []; this.parent = null; this.id = '';
        this.className = ''; this.textContent = ''; this.value = '';
        this.checked = false; this.hidden = false; this.open = false;
        this.dataset = {}; this.attrs = {}; this.listeners = {}; this.onclick = null;
        const classes = new Set();
        this.classList = {
          toggle: (c, force) => { const on = force === undefined ? !classes.has(c) : !!force;
            if (on) classes.add(c); else classes.delete(c); return on; },
          remove: c => classes.delete(c), contains: c => classes.has(c) };
      }
      append(...nodes) { for (const n of nodes) { n.parent = this; this.children.push(n); } }
      after(node) { const i = this.parent.children.indexOf(this);
        node.parent = this.parent; this.parent.children.splice(i + 1, 0, node); }
      before(node) { const i = this.parent.children.indexOf(this);
        node.parent = this.parent; this.parent.children.splice(i, 0, node); }
      replaceChildren(...nodes) { this.children = []; this.append(...nodes); }
      setAttribute(k, v) { this.attrs[k] = String(v); }
      getAttribute(k) { return k in this.attrs ? this.attrs[k] : null; }
      removeAttribute(k) { delete this.attrs[k]; if (k === 'href') this.href = undefined; }
      addEventListener(k, fn) { (this.listeners[k] ||= []).push(fn); }
      dispatch(k) { for (const fn of this.listeners[k] || []) fn({ target: this, currentTarget: this }); }
      querySelector(sel) { return walk(this).find(n => sel.startsWith('.')
        ? (n.className || '').split(' ').includes(sel.slice(1)) : n.id === sel.slice(1)) || null; }
      showModal() { this.open = true; }
      close() { if (this.open) { this.open = false; this.dispatch('close'); } }
      focus() {}
      scrollIntoView() {}
      reset() { for (const n of walk(this)) { if ('value' in n) n.value = ''; n.checked = false; } }
    }
    const walk = root => [root, ...root.children.flatMap(c => walk(c))];
    const body = new FakeEl('body');
    const toolbar = new FakeEl('div'); toolbar.className = 'library-toolbar';
    const addBook = new FakeEl('button'); addBook.id = 'add-book';
    body.append(addBook, toolbar);
    const audios = [];
    class FakeAudio {
      constructor() { this.paused = true; this.currentTime = 0; this.duration = 0;
        this.readyState = 0; this.listeners = {}; this.attrs = {}; audios.push(this); }
      addEventListener(k, fn) { (this.listeners[k] ||= []).push(fn); }
      dispatch(k) { for (const fn of this.listeners[k] || []) fn({ target: this }); }
      pause() { this.paused = true; } // pause event is async in browsers: not fired here
      play() { this.paused = false; return Promise.resolve(); }
      load() {}
      removeAttribute(k) { delete this.attrs[k]; if (k === 'src') this.src = undefined; }
      getAttribute(k) { return k === 'src' ? (this.src || null) : null; }
    }
    const owner = {};
    const saves = [];
    let loadImpl = async () => { throw new Error('corrupt sealed shelf'); };
    globalThis.window = { ThingsLinkAudioStore: {
      owner: () => owner,
      load: who => loadImpl(who),
      save: async entries => { saves.push(JSON.parse(JSON.stringify(entries))); } } };
    globalThis.document = {
      body, readyState: 'complete',
      createElement: tag => new FakeEl(tag),
      createTextNode: text => { const n = new FakeEl('#text'); n.textContent = text; return n; },
      getElementById: id => walk(body).find(n => n.id === id) || null,
      querySelector: sel => body.querySelector(sel),
      addEventListener() {} };
    globalThis.Audio = FakeAudio;
    const tick = () => new Promise(r => setImmediate(r));
    const api = L.mount();
    const $ = id => globalThis.document.getElementById(id);

    // Corrupt/transient load: surfaced, Add opens nothing, save writes nothing.
    api.refresh(); await tick(); await tick();
    assert.equal($('link-audio-section').hidden, false, 'load failure is surfaced');
    assert.match($('link-audio-store-note').textContent, /could not be opened/);
    await $('add-by-link').onclick(); await tick();
    assert.equal($('link-audio-dialog').open, false, 'Add stays closed until the shelf opens');
    $('link-audio-url').value = 'https://example.org/book.mp3';
    $('link-audio-url').dispatch('input');
    $('link-audio-rights').checked = true; $('link-audio-rights').dispatch('change');
    await $('link-audio-save').onclick();
    assert.match($('link-audio-error').textContent, /nothing was added/);
    assert.equal(saves.length, 0, 'failed load is never overwritten by a save');
    assert.equal(api._test().entries.length, 0);
    assert.equal(api._test().loaded, false);
    assert.equal(api._test().loadFailed, true);

    // Transient failure clears: the saved shelf loads whole on retry.
    loadImpl = async () => [{ url: 'https://example.org/shelf-book.mp3', title: 'Shelf Book',
      author: 'A. Writer', rights: 'confirmed-by-user',
      approvedOrigin: 'https://example.org', positionSec: 42, clips: [], text: '' }];
    await $('add-by-link').onclick(); await tick();
    assert.equal($('link-audio-dialog').open, true, 'Add opens after a successful retry');
    assert.equal(api._test().entries.length, 1, 'saved shelf restored, not replaced');
    assert.equal(api._test().entries[0].positionSec, 42);

    // Consent ticked for origin A unticks when the link is edited to origin B.
    const url = $('link-audio-url'), rights = $('link-audio-rights');
    url.value = 'https://example.org/another.mp3'; url.dispatch('input');
    rights.checked = true; rights.dispatch('change');
    assert.equal(rights.checked, true);
    url.value = 'https://other.example/another.mp3'; url.dispatch('input');
    assert.equal(rights.checked, false, 'editing the link unticks consent');
    assert.match($('link-audio-rights-text').textContent, /https:\/\/other\.example/);
    const savesBefore = saves.length;
    await $('link-audio-save').onclick();
    assert.match($('link-audio-error').textContent, /Tick the consent/);
    assert.equal(saves.length, savesBefore, 'transferred tick saves nothing');
    assert.equal(api._test().entries.length, 1);
    // Re-ticking for the named origin saves with that exact origin sealed.
    rights.checked = true; rights.dispatch('change');
    await $('link-audio-save').onclick(); await tick();
    assert.equal(api._test().entries.length, 2);
    assert.equal(api._test().entries[0].approvedOrigin, 'https://other.example');
    assert.equal($('link-audio-player').open, true, 'saved entry opens in the player');
    assert.equal(saves.at(-1).length, 2, 'whole shelf persisted, old entry kept');

    // Stop persists the place before dropping current (pause event is late).
    $('la-fwd').onclick(); // loads the route, as seek does after consent
    const audio = audios.at(-1);
    assert.match(audio.src, /^\/link-media\?url=/);
    audio.currentTime = 123;
    $('la-stop').onclick(); await tick();
    assert.equal(api._test().current, null);
    assert.equal(saves.at(-1).find(e => e.title === api._test().entries[0].title).positionSec, 123,
      'Stop saved the position');
    const savesAfterStop = saves.length;
    audio.dispatch('pause'); await tick();
    assert.equal(saves.length, savesAfterStop, 'late pause event cannot clobber the saved place');

    // Lock blanks player/mini/add DOM and writes nothing.
    const listen = walk($('link-audio-cards')).find(n => n.tag === 'button' && n.textContent === 'Listen');
    listen.onclick(); await tick();
    assert.ok($('la-title').textContent.length > 0);
    assert.ok($('la-mini-title').textContent.length > 0);
    assert.ok($('la-source').href);
    const savesBeforeLock = saves.length;
    api.reset(); await tick();
    for (const id of ['la-title', 'la-meta', 'la-cover', 'la-part', 'la-msg',
      'la-mini-title', 'la-mini-left', 'link-audio-store-note'])
      assert.equal($(id).textContent, '', id + ' blanked on lock');
    assert.equal($('la-source').href, undefined, 'source href blanked on lock');
    assert.equal($('link-audio-section').hidden, true);
    assert.equal($('link-audio-mini').hidden, true);
    assert.equal($('link-audio-player').open, false);
    assert.equal(api._test().entries.length, 0);
    assert.equal(saves.length, savesBeforeLock, 'lock writes nothing and repaints no note');
    delete globalThis.window; delete globalThis.document; delete globalThis.Audio;
  }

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
  assert.doesNotMatch(index, /media-src[^;"]*https:/, 'no blanket https media');
  assert.match(app, /vendor\/link-player\.js/, 'app lazy-loads the player');
  assert.match(app, /ThingsLinkAudioStore/, 'sealed store bridge wired in app.js');
  assert.match(app, /linkAudioSealed/, 'entries sealed with the library key');
  assert.match(app, /ThingsOfflineShare\?\.reset\?\.\(\);cancelImport\(\);window\.ThingsLinkAudiobook\?\.reset\?\.\(\);window\.ThingsLinkAudio\?\.reset\?\.\(\);/,
    'lock stops and blanks both link panels, pinned union order kept');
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
  assert.match(androidCatalog, /status!=416&&length>=0/,
    'Android 416 never copies the upstream Content-Length onto an empty body');
  assert.match(androidCatalog, /class CappedInputStream extends FilterInputStream/,
    'Android link audio is byte-capped in-stream, not only by declared length');
  assert.match(androidCatalog, /new CappedInputStream\(c\.getInputStream\(\)\)/,
    'Android media stream goes through the cap');
  const backup = read('outputs/ThingsBook/vendor/backup.js');
  assert.match(backup, /'linkAudioSealed', 'linkJobsSealed'\]/,
    'encrypted backup carries both sealed link stores (round-trip in backup-stream.cjs)');
  assert.match(app, /vendor\/link-audiobook\.js/, 'combined slice lazy-loads the re-voice shelf beside the player');
  assert.match(app, /vendor\/link\.css/, 'link styles lazy-load with the modules, not at startup');
  assert.doesNotMatch(index, /link\.css/, 'link.css is not eager in index.html');
  const linkCss = read('outputs/ThingsBook/vendor/link.css');
  assert.match(linkCss, /\.la-card\{/, 'player styles kept whole in lazy link.css');
  assert.match(linkCss, /\.link-audiobook\{/, 'shelf styles kept whole in lazy link.css');
  assert.doesNotMatch(read('outputs/ThingsBook/style.css'), /\.la-card\{|\.link-audiobook\{/,
    'startup style.css carries neither link block');
  console.log('link-player: all assertions passed');
})().catch(e => { console.error(e); process.exit(1); });
