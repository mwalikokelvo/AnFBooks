'use strict';
/*
 * Free Shelf (original code, lazy-loaded on first open; zero eager bytes).
 *
 * A curated catalogue of legitimately free places to read, listen and
 * learn: public-domain and openly licensed shelves, library-card lending,
 * official free tiers, free-with-ads licensed services and open-source
 * tools. Every entry names its licence and its true cost (free, freemium,
 * ads or account) so nothing here is dressed up as freer than it is.
 *
 * Boundary, enforced by test (work/tests/free-shelf.cjs): no piracy
 * indexes, shadow libraries, cracked software or paywall/DRM bypass
 * tools are listed or linked, ever. BANNED_HOSTS below is a blocklist
 * that validateCatalogue() checks every entry against; it is never
 * offered as a destination.
 *
 * Honest mechanics:
 * - "Open official site" leaves the app for the entry's exact official
 *   URL (allowlisted exactly in the desktop and Android shells).
 * - In-app download exists only where a stable public-domain file is
 *   pinned (entry.file); everywhere else the card says so plainly.
 * - Link check asks the app's own same-origin checker route; reachable
 *   is shown only on a real upstream answer, anything else is
 *   unreachable or unknown, never a fake green.
 * - Your own bookmarks are stored on this device only, are not shipped
 *   with the app and are not vetted by us; import/export is plain JSON.
 */
(function (root) {
  var CHECKED = '2026-12-30';
  var STALE_DAYS = 45;
  var BOOKMARK_KEY = 'anfbooks-free-shelf-bookmarks-v1';
  var MAX_BOOKMARKS = 500;

  var CATEGORIES = [
    ['books', 'Books'], ['audiobooks', 'Audiobooks'], ['learning', 'Learning'],
    ['spanish', 'Spanish'], ['tools', 'Tools & software'], ['ai', 'AI'],
    ['movies-tv', 'Movies & TV (legit)'], ['music', 'Music'],
    ['games', 'Games'], ['privacy', 'Privacy'], ['dev', 'Dev']
  ];
  var LICENCES = ['PD', 'CC', 'open-source', 'free-tier', 'freemium', 'library-card', 'ad-supported'];
  var COSTS = ['free', 'freemium', 'ads', 'account'];

  // Blocklist only: validateCatalogue refuses any entry on these hosts
  // (or a subdomain of them). Never linked, never recommended.
  var BANNED_HOSTS = [
    'fmhy.net', 'z-lib.org', 'z-library.sk', 'annas-archive.org',
    'annas-archive.li', 'sci-hub.se', 'sci-hub.st', 'thepiratebay.org',
    '1337x.to', 'rarbg.to', 'yts.mx', 'nyaa.si', 'fitgirl-repacks.site',
    'oceanofpdf.com', 'pdfdrive.com', 'libgen.is', 'libgen.rs'
  ];

  // id, name, url, category, licence, cost, account, download, blurb
  // download = the licence allows downloading (PD/CC/open-source);
  // file = a pinned stable public-domain file for in-app download.
  var RAW = [
    ['gutenberg', 'Project Gutenberg', 'https://www.gutenberg.org/', 'books', 'PD', 'free', false, true, 'Tens of thousands of public-domain ebooks, free to download and keep.'],
    ['standard-ebooks', 'Standard Ebooks', 'https://standardebooks.org/', 'books', 'PD', 'free', false, true, 'Public-domain classics, carefully typeset; editorial work dedicated to the public domain.'],
    ['wikisource', 'Wikisource', 'https://en.wikisource.org/', 'books', 'CC', 'free', false, true, 'Volunteer-transcribed source texts, public domain or CC BY-SA.'],
    ['faded-page', 'Faded Page', 'https://www.fadedpage.com/', 'books', 'PD', 'free', false, true, 'Books public domain in Canada; check your own country before downloading.'],
    ['global-grey', 'Global Grey', 'https://www.globalgreyebooks.com/', 'books', 'PD', 'free', false, true, 'Public-domain ebooks in tidy EPUB and Kindle formats.'],
    ['loyal-books', 'Loyal Books', 'https://www.loyalbooks.com/', 'books', 'PD', 'free', false, true, 'Public-domain books and audiobooks gathered in one plain catalogue.'],
    ['internet-archive', 'Internet Archive', 'https://archive.org/', 'books', 'PD', 'free', false, true, 'Public-domain texts, audio and film; lending titles need an account and vary.'],
    ['open-library', 'Open Library', 'https://openlibrary.org/', 'books', 'PD', 'account', true, true, 'Public-domain shelf downloads free; newer books are borrow-only with an account.'],
    ['dpla', 'Digital Public Library of America', 'https://dp.la/', 'books', 'PD', 'free', false, true, 'Open metadata and public-domain items from US libraries and archives.'],
    ['public-domain-review', 'The Public Domain Review', 'https://publicdomainreview.org/', 'books', 'PD', 'free', false, true, 'Essays and images drawn from works now in the public domain.'],
    ['openstax', 'OpenStax', 'https://openstax.org/', 'books', 'CC', 'free', false, true, 'Free openly licensed college textbooks, downloadable as PDF.'],
    ['wikibooks', 'Wikibooks', 'https://en.wikibooks.org/', 'books', 'CC', 'free', false, true, 'Community-written open textbooks under CC BY-SA.'],
    ['hathitrust', 'HathiTrust', 'https://www.hathitrust.org/', 'books', 'library-card', 'account', true, false, 'Library partnership archive; full view mainly for public-domain works.'],
    ['librivox', 'LibriVox', 'https://librivox.org/', 'audiobooks', 'PD', 'free', false, true, 'Volunteer recordings of public-domain books, free to download.'],
    ['free-classic-audiobooks', 'Free Classic Audiobooks', 'https://freeclassicaudiobooks.com/', 'audiobooks', 'PD', 'free', false, true, 'Classic novels as free MP3 audiobooks; verify each title is public domain.'],
    ['storynory', 'Storynory', 'https://www.storynory.com/', 'audiobooks', 'free-tier', 'free', false, false, 'Free audio stories for children, streamed under the site terms.'],
    ['open-culture-audio', 'Open Culture: free audiobooks', 'https://www.openculture.com/freeaudiobooks', 'audiobooks', 'PD', 'free', false, true, 'A hand-kept index of free, mostly public-domain audiobooks.'],
    ['libby', 'Libby', 'https://libbyapp.com/', 'audiobooks', 'library-card', 'free', true, false, 'Borrow ebooks and audiobooks free with a participating library card.'],
    ['hoopla', 'Hoopla', 'https://www.hoopladigital.com/', 'audiobooks', 'library-card', 'free', true, false, 'Library-card streaming of audiobooks, ebooks, film and music; caps apply.'],
    ['audiobookshelf', 'Audiobookshelf', 'https://www.audiobookshelf.org/', 'audiobooks', 'open-source', 'free', false, true, 'Open-source self-hosted server for audiobooks and podcasts you own.'],
    ['khan-academy', 'Khan Academy', 'https://www.khanacademy.org/', 'learning', 'free-tier', 'free', false, false, 'Free nonprofit courses in maths, science, humanities and more.'],
    ['mit-ocw', 'MIT OpenCourseWare', 'https://ocw.mit.edu/', 'learning', 'CC', 'free', false, true, 'MIT course materials free under CC BY-NC-SA; no certificate.'],
    ['edx', 'edX', 'https://www.edx.org/', 'learning', 'freemium', 'freemium', true, false, 'Many university courses free to audit; certificates cost money.'],
    ['openlearn', 'OpenLearn', 'https://www.open.edu/openlearn/', 'learning', 'free-tier', 'free', false, false, 'Free Open University courses with statements of participation.'],
    ['saylor', 'Saylor Academy', 'https://www.saylor.org/', 'learning', 'CC', 'free', true, true, 'Free self-paced courses built from openly licensed materials.'],
    ['yale-oyc', 'Yale Open Courses', 'https://oyc.yale.edu/', 'learning', 'CC', 'free', false, true, 'Recorded Yale lectures, free to watch and download.'],
    ['crash-course', 'Crash Course', 'https://thecrashcourse.com/', 'learning', 'ad-supported', 'ads', false, false, 'Fast, friendly video courses; free with ads on the video host.'],
    ['class-central', 'Class Central', 'https://www.classcentral.com/', 'learning', 'free-tier', 'free', false, false, 'Search engine for free online courses across providers.'],
    ['libretexts', 'LibreTexts', 'https://libretexts.org/', 'learning', 'CC', 'free', false, true, 'Open textbooks under CC licences, free to download and adapt.'],
    ['phet', 'PhET Simulations', 'https://phet.colorado.edu/', 'learning', 'CC', 'free', false, true, 'Interactive science and maths simulations under CC BY.'],
    ['language-transfer', 'Language Transfer: Complete Spanish', 'https://www.languagetransfer.org/complete-spanish', 'spanish', 'free-tier', 'free', false, false, 'A full spoken Spanish course, free and donation-funded.'],
    ['fsi-spanish', 'FSI Spanish (public domain)', 'https://fsi-languages.yojik.eu/', 'spanish', 'PD', 'free', false, true, 'US Foreign Service Institute language courses, public domain.'],
    ['dreaming-spanish', 'Dreaming Spanish', 'https://www.dreamingspanish.com/', 'spanish', 'freemium', 'freemium', true, false, 'Free graded listening library; Premium adds more and costs money.'],
    ['cervantes-virtual-centre', 'Centro Virtual Cervantes', 'https://cvc.cervantes.es/', 'spanish', 'free-tier', 'free', false, false, 'Instituto Cervantes readings, games and teaching material; AVE courses paid.'],
    ['biblioteca-cervantes', 'Biblioteca Virtual Miguel de Cervantes', 'https://www.cervantesvirtual.com/', 'spanish', 'PD', 'free', false, true, 'Spanish-language classics and scholarship, largely public domain.'],
    ['bne-digital', 'Biblioteca Nacional de España', 'https://www.bne.es/en', 'spanish', 'PD', 'free', false, true, 'Spain national library digital collections; rights stated per item.'],
    ['wordreference', 'WordReference', 'https://www.wordreference.com/', 'spanish', 'ad-supported', 'ads', false, false, 'Spanish-English dictionary and forums, free with ads.'],
    ['calibre', 'calibre', 'https://calibre-ebook.com/', 'tools', 'open-source', 'free', false, true, 'Open-source ebook manager and converter (GPL-3.0).'],
    ['koreader', 'KOReader', 'https://koreader.rocks/', 'tools', 'open-source', 'free', false, true, 'Open-source document reader for e-ink and Android (AGPL-3.0).'],
    ['readest', 'Readest', 'https://readest.com/', 'tools', 'open-source', 'free', false, true, 'Open-source ebook reader with sync options (AGPL-3.0).'],
    ['anki', 'Anki', 'https://apps.ankiweb.net/', 'tools', 'open-source', 'free', false, true, 'Spaced-repetition flashcards; desktop and Android free, iOS paid.'],
    ['handbrake', 'HandBrake', 'https://handbrake.fr/', 'tools', 'open-source', 'free', false, true, 'Open-source video transcoder for files you own (GPL-2.0).'],
    ['chatgpt-free', 'ChatGPT Free', 'https://chatgpt.com/', 'ai', 'free-tier', 'account', true, false, 'Official free plan with rolling usage limits.'],
    ['claude-free', 'Claude Free', 'https://claude.ai/', 'ai', 'free-tier', 'account', true, false, 'Official free plan with rolling usage limits.'],
    ['gemini-free', 'Gemini Free', 'https://gemini.google.com/', 'ai', 'free-tier', 'account', true, false, 'Official free tier; needs a Google account.'],
    ['ollama', 'Ollama', 'https://ollama.com/', 'ai', 'open-source', 'free', false, true, 'Run open models locally on your own machine (MIT).'],
    ['tubi', 'Tubi', 'https://tubitv.com/', 'movies-tv', 'ad-supported', 'ads', false, false, 'Licensed films and shows free with ads; catalogue varies by country.'],
    ['pluto-tv', 'Pluto TV', 'https://pluto.tv/', 'movies-tv', 'ad-supported', 'ads', false, false, 'Licensed live channels and on-demand free with ads.'],
    ['kanopy', 'Kanopy', 'https://www.kanopy.com/', 'movies-tv', 'library-card', 'free', true, false, 'Ad-free films free with a participating library card; caps apply.'],
    ['arte', 'ARTE', 'https://www.arte.tv/en/', 'movies-tv', 'free-tier', 'free', false, false, 'Franco-German public broadcaster; availability windows and geo vary.'],
    ['nasa-plus', 'NASA+', 'https://plus.nasa.gov/', 'movies-tv', 'free-tier', 'free', false, false, 'Official NASA streaming, free with no account.'],
    ['bandcamp', 'Bandcamp', 'https://bandcamp.com/', 'music', 'freemium', 'freemium', false, false, 'Artists set their own prices; free and pay-what-you-want releases exist.'],
    ['jamendo', 'Jamendo', 'https://www.jamendo.com/', 'music', 'CC', 'free', false, true, 'Independent music, much of it under per-track CC licences.'],
    ['free-music-archive', 'Free Music Archive', 'https://freemusicarchive.org/', 'music', 'CC', 'free', false, true, 'Curated free music; licence stated per track, check before reuse.'],
    ['itch-free', 'itch.io free games', 'https://itch.io/games/free', 'games', 'free-tier', 'free', false, false, 'Indie games their makers chose to give away free.'],
    ['epic-free', 'Epic Games free games', 'https://store.epicgames.com/en-US/free-games', 'games', 'free-tier', 'account', true, false, 'Weekly giveaway games to claim and keep with a free account.'],
    ['gog', 'GOG', 'https://www.gog.com/', 'games', 'freemium', 'freemium', true, false, 'DRM-free store with a free-games shelf; most titles are paid.'],
    ['ublock-origin', 'uBlock Origin', 'https://github.com/gorhill/uBlock', 'privacy', 'open-source', 'free', false, true, 'Open-source content blocker (GPL-3.0).'],
    ['privacy-guides', 'Privacy Guides', 'https://www.privacyguides.org/', 'privacy', 'CC', 'free', false, true, 'Community privacy recommendations under CC BY-SA.'],
    ['llama-cpp', 'llama.cpp', 'https://github.com/ggml-org/llama.cpp', 'dev', 'open-source', 'free', false, true, 'Local LLM inference in plain C/C++ (MIT).'],
    ['ffmpeg', 'FFmpeg', 'https://ffmpeg.org/', 'dev', 'open-source', 'free', false, true, 'Audio/video processing toolkit; LGPL/GPL depending on build.'],
    ['obs-studio', 'OBS Studio', 'https://obsproject.com/', 'dev', 'open-source', 'free', false, true, 'Open-source recording and streaming studio (GPL-2.0).']
  ];

  // Pinned stable public-domain files for one-tap in-app download.
  // Only where the licence plainly allows it and the URL is stable;
  // every other card honestly says download happens at the source.
  var FILES = {
    'gutenberg': {
      url: 'https://www.gutenberg.org/ebooks/1342.epub.images',
      name: 'Pride and Prejudice — Jane Austen (EPUB)',
      filename: 'pride-and-prejudice-gutenberg.epub',
      licence: 'Public domain in the USA (Project Gutenberg)'
    },
    'standard-ebooks': {
      url: 'https://standardebooks.org/ebooks/jane-austen/pride-and-prejudice/downloads/jane-austen_pride-and-prejudice.epub?source=download',
      name: 'Pride and Prejudice — Jane Austen (EPUB)',
      filename: 'pride-and-prejudice-standard-ebooks.epub',
      licence: 'Public domain; editorial work CC0 (Standard Ebooks)'
    }
  };

  var CATALOGUE = RAW.map(function (r) {
    return {
      id: r[0], name: r[1], url: r[2], category: r[3], licence: r[4],
      cost: r[5], account: r[6], download: r[7], blurb: r[8],
      checked: CHECKED, file: FILES[r[0]] || null
    };
  });

  function hostOf(url) {
    try { return new URL(String(url || '')).hostname.toLowerCase(); } catch (e) { return ''; }
  }
  function isBannedHost(host) {
    host = String(host || '').toLowerCase().replace(/\.$/, '');
    return BANNED_HOSTS.some(function (b) { return host === b || host.endsWith('.' + b); });
  }

  // The catalogue is data we ship, so it must prove itself: shape,
  // https official URLs, known licence/cost/category, unique ids and
  // URLs, download only where the licence allows it, no banned host.
  function validateCatalogue(list) {
    var errors = [], ids = {}, urls = {};
    (list || []).forEach(function (e) {
      var at = (e && e.id) || '?';
      if (!e || !/^[a-z0-9][a-z0-9-]{1,60}$/.test(e.id || '')) errors.push(at + ': bad id');
      if (ids[e.id]) errors.push(at + ': duplicate id'); ids[e.id] = 1;
      if (!e.name || e.name.length > 90) errors.push(at + ': bad name');
      var u; try { u = new URL(e.url); } catch (err) { errors.push(at + ': bad url'); return; }
      if (u.protocol !== 'https:' || u.username || u.password || u.port) errors.push(at + ': url must be plain https');
      if (urls[e.url]) errors.push(at + ': duplicate url'); urls[e.url] = 1;
      if (isBannedHost(u.hostname)) errors.push(at + ': banned host');
      if (!CATEGORIES.some(function (c) { return c[0] === e.category; })) errors.push(at + ': bad category');
      if (LICENCES.indexOf(e.licence) < 0) errors.push(at + ': bad licence');
      if (COSTS.indexOf(e.cost) < 0) errors.push(at + ': bad cost');
      if (typeof e.account !== 'boolean' || typeof e.download !== 'boolean') errors.push(at + ': account/download must be boolean');
      if (e.download && ['PD', 'CC', 'open-source'].indexOf(e.licence) < 0)
        errors.push(at + ': download claimed but licence does not allow it');
      if (!e.blurb || e.blurb.length > 160) errors.push(at + ': bad blurb');
      if (!/^\d{4}-\d{2}-\d{2}$/.test(e.checked || '')) errors.push(at + ': bad checked date');
      if (e.file) {
        if (!e.download) errors.push(at + ': pinned file but download not allowed');
        var f; try { f = new URL(e.file.url); } catch (err) { errors.push(at + ': bad file url'); return; }
        if (f.protocol !== 'https:' || isBannedHost(f.hostname)) errors.push(at + ': file url not plain https / banned');
        if (!e.file.name || !e.file.filename || !e.file.licence) errors.push(at + ': file needs name, filename, licence');
      }
    });
    return errors;
  }

  function isStale(entry, now) {
    var checked = Date.parse((entry && entry.checked) + 'T00:00:00Z');
    if (!isFinite(checked)) return true;
    var at = now ? new Date(now).getTime() : Date.now();
    return at - checked > STALE_DAYS * 86400000;
  }

  function filterCatalogue(list, opts) {
    opts = opts || {};
    var q = String(opts.query || '').trim().toLowerCase();
    var out = (list || []).filter(function (e) {
      if (opts.category && opts.category !== 'all' && e.category !== opts.category) return false;
      if (opts.licence && opts.licence !== 'all' && e.licence !== opts.licence) return false;
      if (opts.cost && opts.cost !== 'all' && e.cost !== opts.cost) return false;
      if (opts.downloadable && !e.download) return false;
      if (opts.noAccount && e.account) return false;
      if (q && (e.name + ' ' + e.blurb + ' ' + e.category + ' ' + hostOf(e.url)).toLowerCase().indexOf(q) < 0) return false;
      return true;
    });
    var by = {
      name: function (a, b) { return a.name.localeCompare(b.name); },
      category: function (a, b) { return a.category.localeCompare(b.category) || a.name.localeCompare(b.name); },
      licence: function (a, b) { return a.licence.localeCompare(b.licence) || a.name.localeCompare(b.name); },
      cost: function (a, b) { return COSTS.indexOf(a.cost) - COSTS.indexOf(b.cost) || a.name.localeCompare(b.name); },
      checked: function (a, b) { return b.checked.localeCompare(a.checked) || a.name.localeCompare(b.name); }
    };
    return out.sort(by[opts.sort] || by.name);
  }

  // Dead-link verdicts. Only a real upstream answer counts as reachable;
  // a checker that cannot run here (plain browser, CORS, route absent)
  // is unknown, never green.
  function classifyCheck(routeStatus, body) {
    if (routeStatus !== 200 || !body || typeof body !== 'object')
      return { result: 'unknown', label: 'Unknown — link checker unavailable here' };
    if (body.result === 'reachable' && body.httpStatus >= 200 && body.httpStatus < 400)
      return { result: 'reachable', label: 'Reachable (HTTP ' + body.httpStatus + ')' };
    if (body.result === 'unreachable')
      return { result: 'unreachable', label: 'Unreachable' + (body.httpStatus ? ' (HTTP ' + body.httpStatus + ')' : '') };
    return { result: 'unknown', label: 'Unknown — could not verify from here' };
  }

  // --- Your bookmarks: this device only, not shipped, not vetted. ---
  function cleanBookmark(raw) {
    if (!raw || typeof raw !== 'object') return null;
    var name = String(raw.name || '').replace(/\s+/g, ' ').trim().slice(0, 90);
    var url = String(raw.url || '').trim().slice(0, 1600);
    var note = String(raw.note || '').replace(/\s+/g, ' ').trim().slice(0, 200);
    var u; try { u = new URL(url); } catch (e) { return null; }
    if (u.protocol !== 'https:' || u.username || u.password) return null;
    if (!name) name = u.hostname;
    return { name: name, url: u.href, note: note, added: /^\d{4}-\d{2}-\d{2}$/.test(raw.added || '') ? raw.added : CHECKED };
  }
  function loadBookmarks(storage) {
    try {
      var parsed = JSON.parse(storage.getItem(BOOKMARK_KEY) || '[]');
      if (!Array.isArray(parsed)) return [];
      var seen = {}, out = [];
      parsed.forEach(function (raw) {
        var b = cleanBookmark(raw);
        if (b && !seen[b.url] && out.length < MAX_BOOKMARKS) { seen[b.url] = 1; out.push(b); }
      });
      return out;
    } catch (e) { return []; }
  }
  function saveBookmarks(storage, list) {
    storage.setItem(BOOKMARK_KEY, JSON.stringify(list.slice(0, MAX_BOOKMARKS)));
  }
  function exportBookmarks(list) {
    return JSON.stringify({ format: 'anfbooks-free-shelf-bookmarks', version: 1, bookmarks: list }, null, 2);
  }
  // Returns {list, added, skipped} or {error}. Import merges; it never
  // silently replaces what is already saved.
  function importBookmarks(text, existing) {
    var data; try { data = JSON.parse(String(text || '')); } catch (e) { return { error: 'That file is not JSON, so nothing was imported.' }; }
    var rows = Array.isArray(data) ? data : data && data.bookmarks;
    if (!Array.isArray(rows)) return { error: 'That JSON has no bookmarks list, so nothing was imported.' };
    if (data && data.format && data.format !== 'anfbooks-free-shelf-bookmarks')
      return { error: 'That JSON is for something else, so nothing was imported.' };
    var list = (existing || []).slice(), seen = {}, added = 0, skipped = 0;
    list.forEach(function (b) { seen[b.url] = 1; });
    rows.forEach(function (raw) {
      var b = cleanBookmark(raw);
      if (!b || seen[b.url] || list.length >= MAX_BOOKMARKS) { skipped++; return; }
      seen[b.url] = 1; list.push(b); added++;
    });
    return { list: list, added: added, skipped: skipped };
  }

  var api = {
    CHECKED: CHECKED, STALE_DAYS: STALE_DAYS, BOOKMARK_KEY: BOOKMARK_KEY,
    CATEGORIES: CATEGORIES, LICENCES: LICENCES, COSTS: COSTS,
    BANNED_HOSTS: BANNED_HOSTS, CATALOGUE: CATALOGUE,
    hostOf: hostOf, isBannedHost: isBannedHost,
    validateCatalogue: validateCatalogue, isStale: isStale,
    filterCatalogue: filterCatalogue, classifyCheck: classifyCheck,
    cleanBookmark: cleanBookmark, loadBookmarks: loadBookmarks,
    saveBookmarks: saveBookmarks, exportBookmarks: exportBookmarks,
    importBookmarks: importBookmarks, renderPanel: renderPanel
  };

  // --- Panel UI (browser only; pure helpers above are Node-tested). ---
  function renderPanel(panel, storage, opts) {
    opts = opts || {};
    var doc = panel.ownerDocument;
    var fetchFn = opts.fetch || (typeof fetch !== 'undefined' ? fetch : null);
    var now = opts.now || new Date();
    panel.replaceChildren();
    var el = function (tag, cls, text) {
      var n = doc.createElement(tag);
      if (cls) n.className = cls;
      if (text != null) n.textContent = text;
      return n;
    };

    var intro = el('p', 'fine',
      'Legitimately free shelves only: public domain, openly licensed, ' +
      'library-card and official free tiers. Every card states its licence ' +
      'and true cost. Checked ' + CHECKED + '; entries older than ' + STALE_DAYS +
      ' days are flagged stale. Opening a site leaves the app.');
    panel.append(intro);
    var staleCount = CATALOGUE.filter(function (e) { return isStale(e, now); }).length;
    if (staleCount) panel.append(el('p', 'free-shelf-stale',
      staleCount + ' of ' + CATALOGUE.length + ' entries are stale (not re-checked in ' +
      STALE_DAYS + ' days) — treat their licence/cost as unverified until re-checked.'));

    var controls = el('div', 'free-shelf-controls');
    var search = el('input'); search.type = 'search';
    search.placeholder = 'Search the free shelf…'; search.setAttribute('aria-label', 'Search free shelf');
    var mkSelect = function (label, values) {
      var s = el('select'); s.setAttribute('aria-label', label);
      values.forEach(function (v) {
        var o = el('option', '', v[1]); o.value = v[0]; s.append(o);
      });
      return s;
    };
    var catSel = mkSelect('Category', [['all', 'All categories']].concat(CATEGORIES));
    var licSel = mkSelect('Licence', [['all', 'All licences']].concat(LICENCES.map(function (l) { return [l, l]; })));
    var costSel = mkSelect('Cost', [['all', 'All costs']].concat(COSTS.map(function (c) { return [c, c]; })));
    var sortSel = mkSelect('Sort', [['name', 'Name A–Z'], ['category', 'Category'],
      ['licence', 'Licence'], ['cost', 'Cost: free first'], ['checked', 'Recently checked']]);
    var dlLabel = el('label', 'free-shelf-check');
    var dlBox = el('input'); dlBox.type = 'checkbox';
    dlLabel.append(dlBox, doc.createTextNode(' Downloadable only'));
    var naLabel = el('label', 'free-shelf-check');
    var naBox = el('input'); naBox.type = 'checkbox';
    naLabel.append(naBox, doc.createTextNode(' No account'));
    var checkAll = el('button', 'secondary', 'Check links'); checkAll.type = 'button';
    controls.append(search, catSel, licSel, costSel, sortSel, dlLabel, naLabel, checkAll);
    panel.append(controls);
    var status = el('p', 'fine', ''); status.setAttribute('role', 'status');
    panel.append(status);
    var list = el('div', 'free-shelf-list');
    panel.append(list);

    var checkState = {}; // id -> classifyCheck result
    function card(e) {
      var node = el('article', 'free-shelf-card');
      var head = el('div', 'free-shelf-head');
      head.append(el('h3', '', e.name));
      if (isStale(e, now)) head.append(el('span', 'free-shelf-badge free-shelf-badge-stale', 'Stale — re-check due'));
      node.append(head, el('p', 'fine', e.blurb));
      var meta = el('p', 'free-shelf-meta',
        e.category + ' · licence: ' + e.licence + ' · cost: ' + e.cost +
        ' · account: ' + (e.account ? 'needed' : 'not needed') +
        ' · download: ' + (e.download ? 'allowed by licence' : 'stream/borrow only') +
        ' · checked ' + e.checked);
      node.append(meta);
      var detail = el('details', 'free-shelf-detail');
      detail.append(el('summary', '', 'Details'));
      detail.append(el('p', 'fine', 'Official site: ' + e.url));
      detail.append(el('p', 'fine', e.file
        ? 'In-app download pinned: ' + e.file.name + ' — ' + e.file.licence + '.'
        : e.download
          ? 'Downloads are allowed by the licence, but happen at the official site; no file is pinned in the app.'
          : 'No download here: this is streaming, borrowing or an account service at the official site.'));
      node.append(detail);
      node.append(el('p', 'fine', checkState[e.id] ? 'Link: ' + checkState[e.id].label : 'Link: not checked yet'));
      var actions = el('div', 'free-shelf-actions');
      var open = el('a', 'secondary', 'Open official site (leaves app)');
      open.href = e.url; open.target = '_blank'; open.rel = 'noopener noreferrer';
      actions.append(open);
      if (e.file) {
        var dl = el('button', 'secondary', 'Download in app — ' + e.file.licence);
        dl.type = 'button';
        dl.onclick = function () { downloadFile(e, dl); };
        actions.append(dl);
      }
      var check = el('button', 'secondary', 'Check link'); check.type = 'button';
      check.onclick = function () { checkLink(e).then(draw); };
      actions.append(check);
      node.append(actions);
      return node;
    }

    function downloadFile(e, button) {
      if (!fetchFn) { status.textContent = 'In-app download is unavailable here; open the official site instead.'; return; }
      button.disabled = true;
      status.textContent = 'Downloading ' + e.file.name + ' in the app…';
      fetchFn('/catalog?url=' + encodeURIComponent(e.file.url), { credentials: 'omit', cache: 'no-store', referrerPolicy: 'no-referrer' })
        .then(function (res) {
          if (!res.ok) throw new Error('route ' + res.status);
          return res.blob();
        })
        .then(function (blob) {
          if (!blob.size) throw new Error('empty');
          var a = el('a'); a.href = URL.createObjectURL(blob); a.download = e.file.filename;
          doc.body.append(a); a.click(); a.remove();
          setTimeout(function () { URL.revokeObjectURL(a.href); }, 4000);
          status.textContent = 'Download started for ' + e.file.name + ' (' + e.file.licence + '). ' +
            'Add it to your library with “Add books” if you want it on your shelf.';
        })
        .catch(function () {
          status.textContent = 'In-app download could not finish here (it needs the installed app). ' +
            'Nothing was saved; the same public-domain file is at the official site.';
        })
        .then(function () { button.disabled = false; });
    }

    function checkLink(e) {
      if (!fetchFn) { checkState[e.id] = classifyCheck(0, null); return Promise.resolve(); }
      return fetchFn('/free-shelf-check?url=' + encodeURIComponent(e.url),
        { credentials: 'omit', cache: 'no-store', referrerPolicy: 'no-referrer' })
        .then(function (res) {
          return res.json().catch(function () { return null; })
            .then(function (body) { checkState[e.id] = classifyCheck(res.status, body); });
        })
        .catch(function () { checkState[e.id] = classifyCheck(0, null); });
    }

    function draw() {
      var rows = filterCatalogue(CATALOGUE, {
        query: search.value, category: catSel.value, licence: licSel.value,
        cost: costSel.value, sort: sortSel.value,
        downloadable: dlBox.checked, noAccount: naBox.checked
      });
      list.replaceChildren();
      if (!rows.length) list.append(el('p', 'fine', 'Nothing on the free shelf matches those filters.'));
      rows.forEach(function (e) { list.append(card(e)); });
      status.textContent = rows.length + ' of ' + CATALOGUE.length + ' free places shown.';
    }
    [search, catSel, licSel, costSel, sortSel, dlBox, naBox].forEach(function (n) {
      n.addEventListener('input', draw); n.addEventListener('change', draw);
    });
    checkAll.onclick = function () {
      checkAll.disabled = true;
      status.textContent = 'Checking links one by one…';
      var rows = filterCatalogue(CATALOGUE, {
        query: search.value, category: catSel.value, licence: licSel.value,
        cost: costSel.value, sort: sortSel.value,
        downloadable: dlBox.checked, noAccount: naBox.checked
      });
      var done = 0;
      rows.reduce(function (p, e) { return p.then(function () {
        return checkLink(e).then(function () {
          done++; status.textContent = 'Checking links… ' + done + ' of ' + rows.length;
        });
      }); }, Promise.resolve())
        .then(function () {
          checkAll.disabled = false; draw();
          var bad = rows.filter(function (e) { return checkState[e.id] && checkState[e.id].result === 'unreachable'; }).length;
          var unknown = rows.filter(function (e) { return !checkState[e.id] || checkState[e.id].result === 'unknown'; }).length;
          status.textContent = 'Link check done: ' + (rows.length - bad - unknown) + ' reachable, ' +
            bad + ' unreachable, ' + unknown + ' unknown.';
        });
    };
    draw();

    // --- Your bookmarks ---
    var bm = el('section', 'free-shelf-bookmarks');
    bm.append(el('h3', '', 'Your bookmarks'));
    bm.append(el('p', 'fine',
      'Your links, not shipped, not vetted. Stored on this device only; ' +
      'export/import is plain JSON you control. The installed app only opens ' +
      'catalogue sites externally, so use Copy link for your own bookmarks there.'));
    var bmList = el('div', 'free-shelf-list');
    var bmStatus = el('p', 'fine', ''); bmStatus.setAttribute('role', 'status');
    var nameIn = el('input'); nameIn.placeholder = 'Name'; nameIn.maxLength = 90;
    nameIn.setAttribute('aria-label', 'Bookmark name');
    var urlIn = el('input'); urlIn.placeholder = 'https://…'; urlIn.maxLength = 1600;
    urlIn.setAttribute('aria-label', 'Bookmark URL (https only)');
    var noteIn = el('input'); noteIn.placeholder = 'Note (optional)'; noteIn.maxLength = 200;
    noteIn.setAttribute('aria-label', 'Bookmark note');
    var addBtn = el('button', 'secondary', 'Add bookmark'); addBtn.type = 'button';
    var exportBtn = el('button', 'secondary', 'Export JSON'); exportBtn.type = 'button';
    var importLabel = el('label', 'secondary free-shelf-import', 'Import JSON');
    var importIn = el('input'); importIn.type = 'file'; importIn.accept = '.json,application/json';
    importIn.hidden = true; importLabel.append(importIn);
    var bmControls = el('div', 'free-shelf-controls');
    bmControls.append(nameIn, urlIn, noteIn, addBtn, exportBtn, importLabel);
    bm.append(bmControls, bmStatus, bmList);
    panel.append(bm);

    function drawBookmarks() {
      var rows = loadBookmarks(storage);
      bmList.replaceChildren();
      if (!rows.length) bmList.append(el('p', 'fine', 'No bookmarks yet. Add your own link above.'));
      rows.forEach(function (b) {
        var node = el('article', 'free-shelf-card');
        node.append(el('h3', '', b.name), el('p', 'fine', b.url));
        if (b.note) node.append(el('p', 'fine', b.note));
        var actions = el('div', 'free-shelf-actions');
        var open = el('a', 'secondary', 'Open (leaves app)');
        open.href = b.url; open.target = '_blank'; open.rel = 'noopener noreferrer';
        var copy = el('button', 'secondary', 'Copy link'); copy.type = 'button';
        copy.onclick = function () {
          var done = function () { bmStatus.textContent = 'Copied ' + b.url; };
          if (root.navigator && root.navigator.clipboard && root.navigator.clipboard.writeText)
            root.navigator.clipboard.writeText(b.url).then(done, function () { bmStatus.textContent = b.url; });
          else bmStatus.textContent = b.url;
        };
        var del = el('button', 'secondary', 'Delete'); del.type = 'button';
        del.onclick = function () {
          saveBookmarks(storage, loadBookmarks(storage).filter(function (x) { return x.url !== b.url; }));
          bmStatus.textContent = 'Deleted bookmark “' + b.name + '”.';
          drawBookmarks();
        };
        actions.append(open, copy, del);
        node.append(actions);
        bmList.append(node);
      });
    }
    addBtn.onclick = function () {
      var b = cleanBookmark({ name: nameIn.value, url: urlIn.value, note: noteIn.value,
        added: new Date().toISOString().slice(0, 10) });
      if (!b) { bmStatus.textContent = 'That link was not saved: bookmarks need a plain https:// address.'; return; }
      var rows = loadBookmarks(storage);
      if (rows.some(function (x) { return x.url === b.url; })) {
        bmStatus.textContent = 'That link is already bookmarked.'; return;
      }
      if (rows.length >= MAX_BOOKMARKS) { bmStatus.textContent = 'Bookmark limit reached (' + MAX_BOOKMARKS + ').'; return; }
      rows.push(b); saveBookmarks(storage, rows);
      nameIn.value = ''; urlIn.value = ''; noteIn.value = '';
      bmStatus.textContent = 'Saved on this device only.';
      drawBookmarks();
    };
    exportBtn.onclick = function () {
      var blob = new Blob([exportBookmarks(loadBookmarks(storage))], { type: 'application/json' });
      var a = el('a'); a.href = URL.createObjectURL(blob);
      a.download = 'free-shelf-bookmarks.json';
      doc.body.append(a); a.click(); a.remove();
      setTimeout(function () { URL.revokeObjectURL(a.href); }, 4000);
      bmStatus.textContent = 'Exported your bookmarks as JSON.';
    };
    importIn.onchange = function () {
      var file = importIn.files && importIn.files[0];
      if (!file) return;
      file.text().then(function (text) {
        var result = importBookmarks(text, loadBookmarks(storage));
        if (result.error) { bmStatus.textContent = result.error; return; }
        saveBookmarks(storage, result.list);
        bmStatus.textContent = 'Imported ' + result.added + ' bookmark(s); skipped ' +
          result.skipped + ' (duplicate, invalid or over the limit).';
        drawBookmarks();
      }).catch(function () { bmStatus.textContent = 'That file could not be read; nothing was imported.'; });
      importIn.value = '';
    };
    drawBookmarks();
    return { draw: draw, drawBookmarks: drawBookmarks };
  }

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.FreeShelf = api;
})(typeof window !== 'undefined' ? window : globalThis);
