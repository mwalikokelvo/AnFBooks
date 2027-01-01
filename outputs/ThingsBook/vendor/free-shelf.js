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
  var PAGE_SIZE = 50;
  var CHECK_CONCURRENCY = 4;
  var SEARCH_DEBOUNCE_MS = 150;

  var CATEGORIES = [
    ['books', 'Books'], ['audiobooks', 'Audiobooks'], ['learning', 'Learning'],
    ['spanish', 'Spanish'], ['tools', 'Tools & software'], ['ai', 'AI'],
    ['movies-tv', 'Movies & TV (legit)'], ['music', 'Music'],
    ['games', 'Games'], ['privacy', 'Privacy'], ['dev', 'Dev']
  ];
  var LICENCES = ['PD', 'CC', 'open-source', 'free-tier', 'freemium', 'library-card', 'ad-supported', 'verify'];
  var COSTS = ['free', 'freemium', 'ads', 'account', 'check'];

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
    ['dreaming-spanish', 'Dreaming Spanish', 'https://www.dreamingspanish.com/', 'spanish', 'freemium', 'freemium', true, false, 'Free graded listening library; the paid tier adds more and costs money.'],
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
    ['obs-studio', 'OBS Studio', 'https://obsproject.com/', 'dev', 'open-source', 'free', false, true, 'Open-source recording and streaming studio (GPL-2.0).'],
    // Dec 30 expansion: high-confidence audit entries only, head-checked
    // (kept <400 plus 403/429 bot-wall/rate-limit; dead dropped), junk and
    // duplicate subpages removed. Blurbs are original. Where licence/cost
    // was not verified, licence is 'verify' and cost is 'check' — the card
    // says so plainly instead of dressing the entry up as known-free.
    ['audacity', 'Audacity', 'https://www.audacityteam.org/', 'tools', 'open-source', 'free', false, true, 'Audacity: audio editing / audio editors / daws. Open-source; licence terms are stated at the official site.'],
    ['basic-pitch', 'Basic Pitch', 'https://basicpitch.spotify.com/', 'tools', 'verify', 'check', true, false, 'Basic Pitch: audio editing / audio editors / daws. Licence and cost not verified here — check terms at the source before relying on it.'],
    ['webchuck-ide', 'WebChuck IDE', 'https://ccrma.stanford.edu/~tzfeng/webchuck-ide/', 'tools', 'free-tier', 'check', false, false, 'WebChuck IDE: audio editing / audio editors / daws. Official free tier; confirm current limits, account need and terms there.'],
    ['citizen-dj', 'Citizen DJ', 'https://citizen-dj.labs.loc.gov/', 'tools', 'verify', 'check', false, false, 'Citizen DJ: audio editing / sfx / samples. Licence and cost not verified here — check terms at the source before relying on it.'],
    ['freesound', 'Freesound', 'https://freesound.org/', 'tools', 'verify', 'check', true, false, 'Freesound: audio editing / sfx / samples. Licence and cost not verified here — check terms at the source before relying on it.'],
    ['audiomack', 'Audiomack', 'https://audiomack.com/', 'music', 'free-tier', 'check', true, false, 'Audiomack: audio streaming / streaming sites. Official free tier; confirm current limits, account need and terms there.'],
    ['audionautix', 'AudionautiX', 'https://audionautix.com/', 'music', 'free-tier', 'check', false, false, 'AudionautiX: audio streaming / streaming sites. Official free tier; confirm current limits, account need and terms there.'],
    ['audius', 'Audius', 'https://audius.co/', 'music', 'free-tier', 'check', true, false, 'Audius: audio streaming / streaming sites. Official free tier; confirm current limits, account need and terms there.'],
    ['deezer', 'Deezer', 'https://www.deezer.com/', 'music', 'free-tier', 'check', true, false, 'Deezer: audio streaming / streaming sites. Official free tier; confirm current limits, account need and terms there.'],
    ['hype-machine', 'Hype Machine', 'https://hypem.com/popular', 'music', 'free-tier', 'check', true, false, 'Hype Machine: audio streaming / streaming sites. Official free tier; confirm current limits, account need and terms there.'],
    ['jiosaavn', 'JioSaavn', 'https://www.jiosaavn.com/', 'music', 'free-tier', 'check', true, false, 'JioSaavn: audio streaming / streaming sites. Official free tier; confirm current limits, account need and terms there.'],
    ['mirlo', 'Mirlo', 'https://mirlo.space/', 'music', 'free-tier', 'check', true, false, 'Mirlo: audio streaming / streaming sites. Official free tier; confirm current limits, account need and terms there.'],
    ['newgrounds-audio', 'Newgrounds Audio', 'https://www.newgrounds.com/audio', 'music', 'free-tier', 'check', true, false, 'Newgrounds Audio: audio streaming / streaming sites. Official free tier; confirm current limits, account need and terms there.'],
    ['openwhyd', 'Openwhyd', 'https://openwhyd.org/', 'music', 'free-tier', 'check', true, false, 'Openwhyd: audio streaming / streaming sites. Official free tier; confirm current limits, account need and terms there.'],
    ['pandora', 'Pandora', 'https://www.pandora.com/', 'music', 'free-tier', 'check', true, false, 'Pandora: audio streaming / streaming sites. Official free tier; confirm current limits, account need and terms there.'],
    ['soundclick', 'SoundClick', 'https://www.soundclick.com/default.cfm', 'music', 'free-tier', 'check', true, false, 'SoundClick: audio streaming / streaming sites. Official free tier; confirm current limits, account need and terms there.'],
    ['soundcloud', 'SoundCloud', 'https://soundcloud.com/', 'music', 'ad-supported', 'ads', true, false, 'SoundCloud: audio streaming / streaming sites. Free with ads at the official site; paid tiers may exist.'],
    ['spotify', 'Spotify', 'https://open.spotify.com/', 'music', 'ad-supported', 'ads', true, false, 'Spotify: audio streaming / streaming sites. Free with ads at the official site; paid tiers may exist.'],
    ['bbc-audio', 'BBC Audio', 'https://www.bbc.com/audio', 'music', 'free-tier', 'check', false, false, 'BBC Audio: radio streaming. Official free tier; confirm current limits, account need and terms there.'],
    ['iheartradio', 'iHeartRadio', 'https://www.iheart.com/', 'music', 'ad-supported', 'ads', true, false, 'iHeartRadio: radio streaming. Free with ads at the official site; paid tiers may exist.'],
    ['mixcloud', 'Mixcloud', 'https://www.mixcloud.com/', 'music', 'free-tier', 'check', true, false, 'Mixcloud: radio streaming. Official free tier; confirm current limits, account need and terms there.'],
    ['tunein', 'TuneIn', 'https://tunein.com/', 'music', 'ad-supported', 'ads', true, false, 'TuneIn: radio streaming. Free with ads at the official site; paid tiers may exist.'],
    ['somafm', 'SomaFM', 'https://somafm.com/', 'music', 'free-tier', 'check', false, false, 'SomaFM: radio streaming / internet radio. Official free tier; confirm current limits, account need and terms there.'],
    ['radio-garden', 'Radio Garden', 'https://radio.garden/', 'music', 'free-tier', 'check', false, false, 'Radio Garden: radio streaming / radio directories. Official free tier; confirm current limits, account need and terms there.'],
    ['bensound', 'BenSound', 'https://www.bensound.com/', 'music', 'verify', 'check', true, false, 'BenSound: royalty free music. Licence and cost not verified here — check terms at the source before relying on it.'],
    ['incompetech-music', 'Incompetech Music', 'https://incompetech.com/music/royalty-free/music.html', 'music', 'verify', 'check', false, false, 'Incompetech Music: royalty free music. Licence and cost not verified here — check terms at the source before relying on it.'],
    ['pixabay-music', 'Pixabay Music', 'https://pixabay.com/music/', 'music', 'verify', 'check', true, false, 'Pixabay Music: royalty free music. Licence and cost not verified here — check terms at the source before relying on it.'],
    ['ucsb-cylinder-audio-archive', 'UCSB Cylinder Audio Archive', 'https://cylinders.library.ucsb.edu/index.php', 'music', 'free-tier', 'check', false, false, 'UCSB Cylinder Audio Archive: specialty streaming. Official free tier; confirm current limits, account need and terms there.'],
    ['tiny-desk-concerts', 'Tiny Desk Concerts', 'https://www.npr.org/series/tiny-desk-concerts/', 'music', 'free-tier', 'check', false, false, 'Tiny Desk Concerts: specialty streaming / concerts / live performances. Official free tier; confirm current limits, account need and terms there.'],
    ['nts-radio', 'NTS Radio', 'https://www.nts.live/', 'music', 'free-tier', 'check', false, false, 'NTS Radio: specialty streaming / dj mixes / livesets. Official free tier; confirm current limits, account need and terms there.'],
    ['apple-podcasts', 'Apple Podcasts', 'https://podcasts.apple.com/', 'music', 'free-tier', 'check', false, false, 'Apple Podcasts: specialty streaming / podcast streaming. Official free tier; confirm current limits, account need and terms there.'],
    ['bbc-podcasts', 'BBC Podcasts', 'https://www.bbc.co.uk/sounds/podcasts', 'music', 'free-tier', 'check', false, false, 'BBC Podcasts: specialty streaming / podcast streaming. Official free tier; confirm current limits, account need and terms there.'],
    ['podbean', 'Podbean', 'https://www.podbean.com/', 'music', 'free-tier', 'check', true, false, 'Podbean: specialty streaming / podcast streaming. Official free tier; confirm current limits, account need and terms there.'],
    ['discography-of-american-historical-recordings', 'Discography of American Historical Recordings', 'https://adp.library.ucsb.edu/index.php', 'music', 'free-tier', 'check', false, false, 'Discography of American Historical Recordings: tracking / databases. Official free tier; confirm current limits, account need and terms there.'],
    ['bandcamp-daily', 'Bandcamp Daily', 'https://daily.bandcamp.com/', 'music', 'verify', 'check', false, false, 'Bandcamp Daily: tracking / databases / curated recommendations. Licence and cost not verified here — check terms at the source before relying on it.'],
    ['orbitmusic', 'OrbitMusic', 'https://www.bbc.co.uk/orbitmusic', 'music', 'verify', 'check', false, false, 'OrbitMusic: tracking / databases / music discovery. Licence and cost not verified here — check terms at the source before relying on it.'],
    ['uiuc-applied-aerodynamics-group', 'UIUC Applied Aerodynamics Group', 'https://m-selig.ae.illinois.edu/ads.html', 'learning', 'free-tier', 'check', false, false, 'UIUC Applied Aerodynamics Group: aerospace engineering. Official free tier; confirm current limits, account need and terms there.'],
    ['gresham-college', 'Gresham College', 'https://www.gresham.ac.uk/', 'learning', 'free-tier', 'check', false, false, 'Gresham College: courses / streaming. Official free tier; confirm current limits, account need and terms there.'],
    ['open-learning-initiative', 'Open Learning Initiative', 'https://oli.cmu.edu/independent-learner-courses/', 'learning', 'free-tier', 'check', false, false, 'Open Learning Initiative: courses / streaming. Official free tier; confirm current limits, account need and terms there.'],
    ['saylor-academy-courses', 'Saylor Academy Courses', 'https://learn.saylor.org/', 'learning', 'free-tier', 'check', false, false, 'Saylor Academy Courses: courses / streaming. Official free tier; confirm current limits, account need and terms there.'],
    ['linux-kernel-archives', 'Linux Kernel Archives', 'https://kernel.org/', 'learning', 'verify', 'check', false, false, 'Linux Kernel Archives: developer learning. Licence and cost not verified here — check terms at the source before relying on it.'],
    ['freecodecamp', 'freeCodeCamp', 'https://www.freecodecamp.org/', 'learning', 'verify', 'check', false, false, 'freeCodeCamp: developer learning. Licence and cost not verified here — check terms at the source before relying on it.'],
    ['geeksforgeeks', 'GeeksforGeeks', 'https://www.geeksforgeeks.org/', 'learning', 'verify', 'check', true, false, 'GeeksforGeeks: developer learning. Licence and cost not verified here — check terms at the source before relying on it.'],
    ['scratch', 'Scratch', 'https://scratch.mit.edu/', 'learning', 'free-tier', 'check', false, false, 'Scratch: developer learning. Official free tier; confirm current limits, account need and terms there.'],
    ['the-linux-kernel', 'The Linux Kernel', 'https://kernel.org/doc/', 'learning', 'verify', 'check', false, false, 'The Linux Kernel: developer learning. Licence and cost not verified here — check terms at the source before relying on it.'],
    ['mit-app-inventor', 'MIT App Inventor', 'https://appinventor.mit.edu/', 'learning', 'free-tier', 'check', false, false, 'MIT App Inventor: developer learning. Official free tier; confirm current limits, account need and terms there.'],
    ['w3schools', 'W3Schools', 'https://www.w3schools.com/', 'learning', 'verify', 'check', true, false, 'W3Schools: developer learning. Licence and cost not verified here — check terms at the source before relying on it.'],
    ['hugging-face-learn', 'Hugging Face Learn', 'https://huggingface.co/learn', 'learning', 'verify', 'check', false, false, 'Hugging Face Learn: developer learning / ai / ml learning. Licence and cost not verified here — check terms at the source before relying on it.'],
    ['iailab', 'IAILab', 'https://iailab.kaist.ac.kr/teaching/deep-learning', 'learning', 'verify', 'check', false, false, 'IAILab: developer learning / ai / ml learning. Licence and cost not verified here — check terms at the source before relying on it.'],
    ['code-org', 'Code.org', 'https://code.org/', 'learning', 'verify', 'check', false, false, 'Code.org: developer learning / computer science. Licence and cost not verified here — check terms at the source before relying on it.'],
    ['cs50', 'CS50', 'https://cs50.harvard.edu/x/', 'learning', 'free-tier', 'check', false, false, 'CS50: developer learning / computer science. Official free tier; confirm current limits, account need and terms there.'],
    ['missing-semester', 'Missing Semester', 'https://missing.csail.mit.edu/', 'learning', 'free-tier', 'check', false, false, 'Missing Semester: developer learning / computer science. Official free tier; confirm current limits, account need and terms there.'],
    ['stanford-engineering-everywhere', 'Stanford Engineering Everywhere', 'https://see.stanford.edu/', 'learning', 'free-tier', 'check', false, false, 'Stanford Engineering Everywhere: developer learning / computer science. Official free tier; confirm current limits, account need and terms there.'],
    ['applied-cybersecurity', 'Applied Cybersecurity', 'https://www.nist.gov/itl/applied-cybersecurity/nice/resources/online-learning-content', 'learning', 'free-tier', 'check', false, false, 'Applied Cybersecurity: developer learning / cybersecurity. Official free tier; confirm current limits, account need and terms there.'],
    ['data-visualization-guide', 'Data Visualization Guide', 'https://data.europa.eu/apps/data-visualisation-guide/', 'learning', 'verify', 'check', false, false, 'Data Visualization Guide: developer learning / data science. Licence and cost not verified here — check terms at the source before relying on it.'],
    ['data-structure-visualizations', 'Data Structure Visualizations', 'https://www.cs.usfca.edu/~galles/visualization/Algorithms.html', 'learning', 'free-tier', 'check', false, false, 'Data Structure Visualizations: developer learning / data structures. Official free tier; confirm current limits, account need and terms there.'],
    ['mdn-web-docs', 'MDN Web Docs', 'https://developer.mozilla.org/', 'learning', 'CC', 'free', false, true, 'MDN Web Docs: developer learning / web development. Licence and cost not verified here — check terms at the source before relying on it.'],
    ['odin-project', 'Odin Project', 'https://www.theodinproject.com/', 'learning', 'verify', 'check', false, false, 'Odin Project: developer learning / web development. Licence and cost not verified here — check terms at the source before relying on it.'],
    ['pbs', 'PBS', 'https://www.pbs.org/video/', 'movies-tv', 'verify', 'check', false, false, 'PBS: documentaries. Licence and cost not verified here — check terms at the source before relying on it.'],
    ['converter-pro', 'Converter Pro', 'https://f-droid.org/packages/com.ferrarid.converterpro/', 'tools', 'open-source', 'free', false, true, 'Converter Pro: educational tools / calculators. Open-source; licence terms are stated at the official site.'],
    ['desmos', 'Desmos', 'https://www.desmos.com/', 'tools', 'verify', 'check', false, false, 'Desmos: educational tools / calculators. Licence and cost not verified here — check terms at the source before relying on it.'],
    ['geogebra', 'GeoGebra', 'https://www.geogebra.org/', 'tools', 'verify', 'check', false, false, 'GeoGebra: educational tools / calculators. Licence and cost not verified here — check terms at the source before relying on it.'],
    ['symbolab', 'Symbolab', 'https://www.symbolab.com/', 'tools', 'verify', 'check', true, false, 'Symbolab: educational tools / calculators. Licence and cost not verified here — check terms at the source before relying on it.'],
    ['historical-thesaurus-of-english', 'Historical Thesaurus of English', 'https://ht.ac.uk/', 'tools', 'verify', 'check', false, false, 'Educational tools / dictionaries / thesaurus. Licence and cost not verified here — check terms at the source before relying on it.'],
    ['merriam-webster', 'Merriam-Webster', 'https://www.merriam-webster.com/', 'tools', 'verify', 'check', true, false, 'Merriam-Webster: educational tools / dictionaries / thesaurus. Licence and cost not verified here — check terms at the source before relying on it.'],
    ['wiktionary', 'Wiktionary', 'https://www.wiktionary.org/', 'learning', 'CC', 'free', false, true, 'Wiktionary: educational tools / dictionaries / thesaurus. Licence and cost not verified here — check terms at the source before relying on it.'],
    ['britannica', 'Britannica', 'https://www.britannica.com/', 'learning', 'verify', 'check', true, false, 'Britannica: educational tools / encyclopedias. Licence and cost not verified here — check terms at the source before relying on it.'],
    ['wikipedia', 'Wikipedia', 'https://www.wikipedia.org/', 'learning', 'CC', 'free', false, true, 'Wikipedia: educational tools / encyclopedias. Licence and cost not verified here — check terms at the source before relying on it.'],
    ['co-storm', 'Co-STORM', 'https://storm.genie.stanford.edu/', 'tools', 'free-tier', 'check', false, false, 'Co-STORM: educational tools / research tools. Official free tier; confirm current limits, account need and terms there.'],
    ['mendeley', 'Mendeley', 'https://www.mendeley.com/', 'tools', 'verify', 'check', true, false, 'Mendeley: educational tools / research tools. Licence and cost not verified here — check terms at the source before relying on it.'],
    ['zotero', 'Zotero', 'https://www.zotero.org/', 'tools', 'open-source', 'free', false, true, 'Zotero: educational tools / research tools. Open-source; licence terms are stated at the official site.'],
    ['bbc-bitesize', 'BBC Bitesize', 'https://www.bbc.co.uk/bitesize', 'learning', 'verify', 'check', false, false, 'BBC Bitesize: educational tools / study tools. Licence and cost not verified here — check terms at the source before relying on it.'],
    ['quizlet', 'Quizlet', 'https://quizlet.com/', 'tools', 'verify', 'check', true, false, 'Quizlet: educational tools / study tools. Licence and cost not verified here — check terms at the source before relying on it.'],
    ['smithsonian-institution-archives', 'Smithsonian Institution Archives', 'https://siarchives.si.edu/', 'learning', 'free-tier', 'check', false, false, 'Smithsonian Institution Archives: history. Official free tier; confirm current limits, account need and terms there.'],
    ['fashion-history-timeline', 'Fashion History Timeline', 'https://fashionhistory.fitnyc.edu/', 'learning', 'free-tier', 'check', false, false, 'Fashion History Timeline: history. Official free tier; confirm current limits, account need and terms there.'],
    ['princeton-digital-collections', 'Princeton Digital Collections', 'https://digital-collections.princeton.edu/', 'learning', 'free-tier', 'check', false, false, 'Princeton Digital Collections: history. Official free tier; confirm current limits, account need and terms there.'],
    ['nuremberg-trials-project', 'Nuremberg Trials Project', 'https://nuremberg.law.harvard.edu/', 'learning', 'free-tier', 'check', false, false, 'Nuremberg Trials Project: history / military / conflict history. Official free tier; confirm current limits, account need and terms there.'],
    ['anzac-portal', 'Anzac Portal', 'https://anzacportal.dva.gov.au/', 'learning', 'free-tier', 'check', false, false, 'Anzac Portal: history / military / conflict history. Official free tier; confirm current limits, account need and terms there.'],
    ['center-of-military-history', 'Center of Military History', 'https://history.army.mil/', 'learning', 'verify', 'check', false, false, 'Center of Military History: history / military / conflict history. Licence and cost not verified here — check terms at the source before relying on it.'],
    ['coast-guard-historian-s-office', 'Coast Guard Historian\'s Office', 'https://www.history.uscg.mil/', 'learning', 'verify', 'check', false, false, 'Coast Guard Historian\'s Office: history / military / conflict history. Licence and cost not verified here — check terms at the source before relying on it.'],
    ['folktexts', 'FolkTexts', 'https://sites.pitt.edu/~dash/folktexts.html', 'learning', 'free-tier', 'check', false, false, 'FolkTexts: history / mythology / folklore. Official free tier; confirm current limits, account need and terms there.'],
    ['bureau-of-labor-statistics', 'Bureau of Labor Statistics', 'https://www.bls.gov/', 'learning', 'free-tier', 'check', false, false, 'Bureau of Labor Statistics: humanities / economics. Official free tier; confirm current limits, account need and terms there.'],
    ['the-atlas-of-economic-complexity', 'The Atlas of Economic Complexity', 'https://atlas.hks.harvard.edu/', 'learning', 'free-tier', 'check', false, false, 'The Atlas of Economic Complexity: humanities / economics. Official free tier; confirm current limits, account need and terms there.'],
    ['un-comtrade', 'UN Comtrade', 'https://comtradeplus.un.org/', 'learning', 'verify', 'check', false, false, 'UN Comtrade: humanities / economics. Licence and cost not verified here — check terms at the source before relying on it.'],
    ['internet-encyclopedia-of-philosophy', 'Internet Encyclopedia of Philosophy', 'https://iep.utm.edu/', 'learning', 'free-tier', 'check', false, false, 'Internet Encyclopedia of Philosophy: humanities / philosophy. Official free tier; confirm current limits, account need and terms there.'],
    ['stanford-encyclopedia-of-philosophy', 'Stanford Encyclopedia of Philosophy', 'https://plato.stanford.edu/index.html', 'learning', 'free-tier', 'check', false, false, 'Stanford Encyclopedia of Philosophy: humanities / philosophy. Official free tier; confirm current limits, account need and terms there.'],
    ['data-gov', 'Data.gov', 'https://data.gov/', 'learning', 'free-tier', 'check', false, false, 'Data.gov: humanities / world data. Official free tier; confirm current limits, account need and terms there.'],
    ['global-volcanism-program', 'Global Volcanism Program', 'https://volcano.si.edu/', 'learning', 'free-tier', 'check', false, false, 'Global Volcanism Program: humanities / world data. Official free tier; confirm current limits, account need and terms there.'],
    ['globaledge', 'GlobalEdge', 'https://globaledge.msu.edu/', 'learning', 'free-tier', 'check', false, false, 'GlobalEdge: humanities / world data. Official free tier; confirm current limits, account need and terms there.'],
    ['un-data', 'UN Data', 'https://data.un.org/', 'learning', 'verify', 'check', false, false, 'UN Data: humanities / world data. Licence and cost not verified here — check terms at the source before relying on it.'],
    ['us-census', 'US Census', 'https://data.census.gov/', 'learning', 'free-tier', 'check', false, false, 'US Census: humanities / world data. Official free tier; confirm current limits, account need and terms there.'],
    ['onlinecantonese', 'OnlineCantonese', 'https://www.ilc.cuhk.edu.hk/workshop/Chinese/Cantonese/OnlineCantonese/', 'learning', 'free-tier', 'check', false, false, 'OnlineCantonese: language learning / cantonese. Official free tier; confirm current limits, account need and terms there.'],
    ['polyu-cantonese', 'PolyU Cantonese', 'https://www.polyu.edu.hk/clc/cantonese/home/?lang=en', 'learning', 'free-tier', 'check', false, false, 'PolyU Cantonese: language learning / cantonese. Official free tier; confirm current limits, account need and terms there.'],
    ['chinese-character-database', 'Chinese Character Database', 'https://humanum.arts.cuhk.edu.hk/Lexis/lexi-mf/', 'learning', 'free-tier', 'check', false, false, 'Chinese Character Database: language learning / chinese. Official free tier; confirm current limits, account need and terms there.'],
    ['concised-dictionary', 'Concised Dictionary', 'https://dict.concised.moe.edu.tw/', 'learning', 'free-tier', 'check', false, false, 'Concised Dictionary: language learning / chinese. Official free tier; confirm current limits, account need and terms there.'],
    ['lindict', 'Lindict', 'https://humanum.arts.cuhk.edu.hk/Lexis/Lindict/', 'learning', 'free-tier', 'check', false, false, 'Lindict: language learning / chinese. Official free tier; confirm current limits, account need and terms there.'],
    ['bbc-english', 'BBC English', 'https://www.bbc.co.uk/learningenglish/', 'learning', 'verify', 'check', false, false, 'BBC English: language learning / english. Licence and cost not verified here — check terms at the source before relying on it.'],
    ['early-indo-european-online', 'Early Indo-European Online', 'https://lrc.la.utexas.edu/', 'learning', 'free-tier', 'check', false, false, 'Early Indo-European Online: language learning / european. Official free tier; confirm current limits, account need and terms there.'],
    ['dw-german-course', 'DW German Course', 'https://learngerman.dw.com/en/learn-german/s-9528', 'learning', 'verify', 'check', false, false, 'DW German Course: language learning / german. Licence and cost not verified here — check terms at the source before relying on it.'],
    ['ojad-japanese-accent-dictionary', 'OJAD Japanese Accent Dictionary', 'https://www.gavo.t.u-tokyo.ac.jp/ojad/eng/pages/home', 'learning', 'verify', 'check', false, false, 'OJAD Japanese Accent Dictionary: language learning / japanese. Licence and cost not verified here — check terms at the source before relying on it.'],
    ['tsunahiro', 'Tsunahiro', 'https://tsunagarujp.mext.go.jp/?lang_id=EN', 'learning', 'verify', 'check', false, false, 'Tsunahiro: language learning / japanese. Licence and cost not verified here — check terms at the source before relying on it.'],
    ['national-institute-of-korean-language', 'National Institute of Korean Language', 'https://www.korean.go.kr/front_eng/main.do', 'learning', 'verify', 'check', false, false, 'National Institute of Korean Language: language learning / korean. Licence and cost not verified here — check terms at the source before relying on it.'],
    ['dliflc-language-resources', 'DLIFLC Language Resources', 'https://gloss.dliflc.edu/', 'learning', 'free-tier', 'check', false, false, 'DLIFLC Language Resources: language learning / multi-language. Official free tier; confirm current limits, account need and terms there.'],
    ['bsl-signbank', 'BSL Signbank', 'https://bslsignbank.ucl.ac.uk/', 'learning', 'verify', 'check', false, false, 'BSL Signbank: language learning / sign languages. Licence and cost not verified here — check terms at the source before relying on it.'],
    ['interpreter-services', 'Interpreter Services', 'https://alb-accmedia.austincc.edu/signs', 'learning', 'free-tier', 'check', false, false, 'Interpreter Services: language learning / sign languages. Official free tier; confirm current limits, account need and terms there.'],
    ['rochester-asl-lsf', 'Rochester ASL / LSF', 'https://projects.lib.rochester.edu/lsf-asl-app/', 'learning', 'free-tier', 'check', false, false, 'Rochester ASL / LSF: language learning / sign languages. Official free tier; confirm current limits, account need and terms there.'],
    ['scottish-sensory-centre-bsl', 'Scottish Sensory Centre BSL', 'https://www.ssc.education.ed.ac.uk/BSL/', 'learning', 'verify', 'check', false, false, 'Scottish Sensory Centre BSL: language learning / sign languages. Licence and cost not verified here — check terms at the source before relying on it.'],
    ['diccionario-lesco', 'Diccionario LESCO', 'https://lesco.cenarec.go.cr/index.php/diccionariolesco', 'learning', 'verify', 'check', false, false, 'Diccionario LESCO: language learning / sign languages. Licence and cost not verified here — check terms at the source before relying on it.'],
    ['art-institute-of-chicago', 'Art Institute of Chicago', 'https://www.artic.edu/collection', 'learning', 'free-tier', 'check', false, false, 'Art Institute of Chicago: learning sites / art galleries / collections. Official free tier; confirm current limits, account need and terms there.'],
    ['national-gallery-of-art', 'National Gallery of Art', 'https://www.nga.gov/', 'learning', 'free-tier', 'check', false, false, 'National Gallery of Art: learning sites / art galleries / collections. Official free tier; confirm current limits, account need and terms there.'],
    ['victoria-and-albert-museum', 'Victoria and Albert Museum', 'https://www.vam.ac.uk/', 'learning', 'verify', 'check', false, false, 'Victoria and Albert Museum: learning sites / art galleries / collections. Licence and cost not verified here — check terms at the source before relying on it.'],
    ['natural-history-museum', 'Natural History Museum', 'https://naturalhistory.si.edu/visit/virtual-tour', 'learning', 'free-tier', 'check', false, false, 'Natural History Museum: learning sites / virtual tours. Official free tier; confirm current limits, account need and terms there.'],
    ['persepolis-reimagined', 'Persepolis Reimagined', 'https://persepolis.getty.edu/', 'learning', 'free-tier', 'check', false, false, 'Persepolis Reimagined: learning sites / virtual tours. Official free tier; confirm current limits, account need and terms there.'],
    ['smithsonian-3d', 'Smithsonian 3D', 'https://3d.si.edu/', 'learning', 'free-tier', 'check', false, false, 'Smithsonian 3D: learning sites / virtual tours. Official free tier; confirm current limits, account need and terms there.'],
    ['virtual-museum-resources', 'Virtual Museum Resources', 'https://mcn.edu/a-guide-to-virtual-museum-resources/', 'learning', 'free-tier', 'check', false, false, 'Virtual Museum Resources: learning sites / virtual tours. Official free tier; confirm current limits, account need and terms there.'],
    ['boinc', 'BOINC', 'https://boinc.berkeley.edu/', 'learning', 'free-tier', 'check', false, false, 'BOINC: science / math. Official free tier; confirm current limits, account need and terms there.'],
    ['number-theory', 'Number Theory', 'https://numberfields.asu.edu/NumberFields/', 'learning', 'free-tier', 'check', false, false, 'Number Theory: science / math. Official free tier; confirm current limits, account need and terms there.'],
    ['ucar-center-simulations', 'UCAR Center Simulations', 'https://scied.ucar.edu/interactive', 'learning', 'free-tier', 'check', false, false, 'UCAR Center Simulations: science / math. Official free tier; confirm current limits, account need and terms there.'],
    ['birdnet', 'BirdNET', 'https://birdnet.cornell.edu/', 'learning', 'free-tier', 'check', false, false, 'BirdNET: science / math / biology. Official free tier; confirm current limits, account need and terms there.'],
    ['whobird', 'whoBIRD', 'https://f-droid.org/fr/packages/org.woheller69.whobird/', 'learning', 'open-source', 'free', false, true, 'whoBIRD: science / math / biology. Open-source; licence terms are stated at the official site.'],
    ['wikispecies', 'Wikispecies', 'https://species.wikimedia.org/', 'learning', 'verify', 'check', false, false, 'Wikispecies: science / math / biology. Licence and cost not verified here — check terms at the source before relying on it.'],
    ['the-biology-project', 'The Biology Project', 'https://biology.arizona.edu/', 'learning', 'free-tier', 'check', false, false, 'The Biology Project: science / math / biology. Official free tier; confirm current limits, account need and terms there.'],
    ['illustrated-glossary-of-organic-chemistry', 'Illustrated Glossary of Organic Chemistry', 'https://www.chem.ucla.edu/~harding/IGOC/IGOC.html', 'learning', 'free-tier', 'check', false, false, 'Illustrated Glossary of Organic Chemistry: science / math / chemistry. Official free tier; confirm current limits, account need and terms there.'],
    ['molecule-of-the-month', 'Molecule of the Month', 'https://www.chm.bris.ac.uk/motm/motm.htm', 'learning', 'verify', 'check', false, false, 'Molecule of the Month: science / math / chemistry. Licence and cost not verified here — check terms at the source before relying on it.'],
    ['nist-chemistry-webbook', 'NIST Chemistry WebBook', 'https://webbook.nist.gov/chemistry/', 'learning', 'free-tier', 'check', false, false, 'NIST Chemistry WebBook: science / math / chemistry. Official free tier; confirm current limits, account need and terms there.'],
    ['not-voodoo-redux', 'Not Voodoo ReduX', 'https://www.chem.rochester.edu/notvoodoo/', 'learning', 'free-tier', 'check', false, false, 'Not Voodoo ReduX: science / math / chemistry. Official free tier; confirm current limits, account need and terms there.'],
    ['pubchem', 'PubChem', 'https://pubchem.ncbi.nlm.nih.gov/', 'learning', 'free-tier', 'check', false, false, 'PubChem: science / math / chemistry. Official free tier; confirm current limits, account need and terms there.'],
    ['nptel-courses', 'NPTEL Courses', 'https://nptel.ac.in/courses', 'learning', 'verify', 'check', false, false, 'NPTEL Courses: science / math / engineering. Licence and cost not verified here — check terms at the source before relying on it.'],
    ['paul-s-online-math-notes', 'Paul\'s Online Math Notes', 'https://tutorial.math.lamar.edu/', 'learning', 'free-tier', 'check', false, false, 'Paul\'s Online Math Notes: science / math / math. Official free tier; confirm current limits, account need and terms there.'],
    ['seeing-theory', 'Seeing Theory', 'https://seeing-theory.brown.edu/', 'learning', 'free-tier', 'check', false, false, 'Seeing Theory: science / math / math. Official free tier; confirm current limits, account need and terms there.'],
    ['wolfram-mathworld', 'Wolfram MathWorld', 'https://mathworld.wolfram.com/', 'learning', 'verify', 'check', false, false, 'Wolfram MathWorld: science / math / math. Licence and cost not verified here — check terms at the source before relying on it.'],
    ['immortal-s-maths-problems', 'Immortal\'s Maths Problems', 'https://www.math.umd.edu/~immortal/', 'learning', 'free-tier', 'check', false, false, 'Immortal\'s Maths Problems: science / math / math. Official free tier; confirm current limits, account need and terms there.'],
    ['mathnet', 'MathNet', 'https://mathnet.mit.edu/', 'learning', 'free-tier', 'check', false, false, 'MathNet: science / math / math. Official free tier; confirm current limits, account need and terms there.'],
    ['ximera-mooculus', 'Ximera MOOCulus', 'https://ximera.osu.edu/mooculus', 'learning', 'free-tier', 'check', false, false, 'Ximera MOOCulus: science / math / math. Official free tier; confirm current limits, account need and terms there.'],
    ['ecg-wave-maven-self-assessment-program', 'ECG Wave-Maven: Self-Assessment Program', 'https://ecg.bidmc.harvard.edu/maven/mavenmain.asp', 'learning', 'free-tier', 'check', false, false, 'ECG Wave-Maven: Self-Assessment Program: science / math / med school. Official free tier; confirm current limits, account need and terms there.'],
    ['hyper-heart', 'Hyper Heart', 'https://library.med.utah.edu/kw/pharm/hyperheart/', 'learning', 'free-tier', 'check', false, false, 'Hyper Heart: science / math / med school. Official free tier; confirm current limits, account need and terms there.'],
    ['nih-3d-print-exchange', 'NIH 3D Print Exchange', 'https://3d.nih.gov/', 'learning', 'free-tier', 'check', false, false, 'NIH 3D Print Exchange: science / math / med school. Official free tier; confirm current limits, account need and terms there.'],
    ['tulane-university-pharmacology', 'Tulane University Pharmacology', 'https://tmedweb.tulane.edu/pharmwiki/doku.php/start', 'learning', 'free-tier', 'check', false, false, 'Tulane University Pharmacology: science / math / med school. Official free tier; confirm current limits, account need and terms there.'],
    ['uc-san-diego-clinical-medicine-guide', 'UC San Diego Clinical Medicine Guide', 'https://sites.ucsd.edu/clinicalmedguide/', 'learning', 'free-tier', 'check', false, false, 'UC San Diego Clinical Medicine Guide: science / math / med school. Official free tier; confirm current limits, account need and terms there.'],
    ['the-histology-guide', 'The Histology Guide', 'https://histology.leeds.ac.uk/', 'learning', 'verify', 'check', false, false, 'The Histology Guide: science / math / med school. Licence and cost not verified here — check terms at the source before relying on it.'],
    ['physics-animations', 'Physics Animations', 'https://www.animations.physics.unsw.edu.au/', 'learning', 'free-tier', 'check', false, false, 'Physics Animations: science / math / physics. Official free tier; confirm current limits, account need and terms there.'],
    ['the-feynman-lectures', 'The Feynman Lectures', 'https://www.feynmanlectures.caltech.edu/', 'learning', 'free-tier', 'check', false, false, 'The Feynman Lectures: science / math / physics. Official free tier; confirm current limits, account need and terms there.'],
    ['jazz-improvisor', 'Jazz Improvisor', 'https://www.cs.hmc.edu/~keller/jazz/improvisor/', 'learning', 'free-tier', 'check', false, false, 'Jazz Improvisor: skills / hobbies / diy / music. Official free tier; confirm current limits, account need and terms there.'],
    ['apollo-image-atlas', 'Apollo Image Atlas', 'https://www.lpi.usra.edu/resources/apollo/', 'learning', 'free-tier', 'check', false, false, 'Apollo Image Atlas: space. Official free tier; confirm current limits, account need and terms there.'],
    ['european-space-agency', 'European Space Agency', 'https://www.esa.int/', 'learning', 'verify', 'check', false, false, 'European Space Agency: space. Licence and cost not verified here — check terms at the source before relying on it.'],
    ['nasa-image-library', 'NASA Image Library', 'https://images.nasa.gov/', 'learning', 'free-tier', 'check', false, false, 'NASA Image Library: space. Official free tier; confirm current limits, account need and terms there.'],
    ['isro', 'ISRO', 'https://www.isro.gov.in/', 'learning', 'free-tier', 'check', false, false, 'ISRO: space. Official free tier; confirm current limits, account need and terms there.'],
    ['nasa', 'NASA', 'https://www.nasa.gov/', 'learning', 'free-tier', 'check', false, false, 'NASA: space. Official free tier; confirm current limits, account need and terms there.'],
    ['nasa-ebooks', 'NASA Ebooks', 'https://www.nasa.gov/ebooks/', 'learning', 'free-tier', 'check', false, false, 'NASA Ebooks: space. Official free tier; confirm current limits, account need and terms there.'],
    ['nasa-s-eyes', 'NASA\'s Eyes', 'https://science.nasa.gov/eyes/', 'learning', 'free-tier', 'check', false, false, 'NASA\'s Eyes: space. Official free tier; confirm current limits, account need and terms there.'],
    ['nasa-astronomy-picture-of-the-day', 'NASA Astronomy Picture of the Day', 'https://science.nasa.gov/apod/', 'learning', 'free-tier', 'check', false, false, 'NASA Astronomy Picture of the Day: space / astronomy. Official free tier; confirm current limits, account need and terms there.'],
    ['esa-sky', 'ESA Sky', 'https://sky.esa.int/esasky/', 'learning', 'verify', 'check', false, false, 'ESA Sky: space / astronomy. Licence and cost not verified here — check terms at the source before relying on it.'],
    ['nasa-exoplanet-archive', 'NASA Exoplanet Archive', 'https://exoplanetarchive.ipac.caltech.edu/', 'learning', 'free-tier', 'check', false, false, 'NASA Exoplanet Archive: space / astronomy. Official free tier; confirm current limits, account need and terms there.'],
    ['hubblesite', 'HubbleSite', 'https://science.nasa.gov/mission/hubble/', 'learning', 'free-tier', 'check', false, false, 'HubbleSite: space / astronomy. Official free tier; confirm current limits, account need and terms there.'],
    ['james-webb-space-telescope', 'James Webb Space Telescope', 'https://science.nasa.gov/mission/webb/', 'learning', 'free-tier', 'check', false, false, 'James Webb Space Telescope: space / astronomy. Official free tier; confirm current limits, account need and terms there.'],
    ['jpl-images', 'JPL Images', 'https://www.jpl.nasa.gov/images', 'learning', 'free-tier', 'check', false, false, 'JPL Images: space / astronomy. Official free tier; confirm current limits, account need and terms there.'],
    ['jpl-photojournal', 'JPL Photojournal', 'https://science.nasa.gov/photojournal/', 'learning', 'free-tier', 'check', false, false, 'JPL Photojournal: space / astronomy. Official free tier; confirm current limits, account need and terms there.'],
    ['solar-dynamics-observatory', 'Solar Dynamics Observatory', 'https://sdo.gsfc.nasa.gov/data/dashboard/', 'learning', 'free-tier', 'check', false, false, 'Solar Dynamics Observatory: space / astronomy. Official free tier; confirm current limits, account need and terms there.'],
    ['eyes-on-exoplanets', 'Eyes on Exoplanets', 'https://eyes.nasa.gov/apps/exo', 'learning', 'free-tier', 'check', false, false, 'Eyes on Exoplanets: space / astronomy. Official free tier; confirm current limits, account need and terms there.'],
    ['space-weather-gov', 'Space Weather (gov)', 'https://www.spaceweather.gov/', 'learning', 'free-tier', 'check', false, false, 'Space Weather (gov): space / astronomy. Official free tier; confirm current limits, account need and terms there.'],
    ['earth-observatory', 'Earth Observatory', 'https://science.nasa.gov/earth/earth-observatory/', 'learning', 'free-tier', 'check', false, false, 'Earth Observatory: space / spacecraft. Official free tier; confirm current limits, account need and terms there.'],
    ['earthdata', 'EarthData', 'https://worldview.earthdata.nasa.gov/', 'learning', 'free-tier', 'check', false, false, 'EarthData: space / spacecraft. Official free tier; confirm current limits, account need and terms there.'],
    ['goes-16-satellite-imagery', 'GOES-16 Satellite Imagery', 'https://slider.cira.colostate.edu/', 'learning', 'free-tier', 'check', false, false, 'GOES-16 Satellite Imagery: space / spacecraft. Official free tier; confirm current limits, account need and terms there.'],
    ['spot-the-station', 'Spot The Station', 'https://www.nasa.gov/spot-the-station/', 'learning', 'free-tier', 'check', false, false, 'Spot The Station: space / spacecraft. Official free tier; confirm current limits, account need and terms there.'],
    ['albalearning', 'AlbaLearning', 'https://albalearning.com/', 'spanish', 'verify', 'check', false, false, 'AlbaLearning: spanish / espaol / reading / leer. Licence and cost not verified here — check terms at the source before relying on it.'],
    ['cervantes-virtual-signed-videoteca', 'Cervantes Virtual signed videoteca', 'https://www.cervantesvirtual.com/portales/literatura/multimedia_videoteca_signada/', 'spanish', 'verify', 'check', false, false, 'Cervantes Virtual signed videoteca: spanish / espaol / reading / leer. Licence and cost not verified here — check terms at the source before relying on it.'],
    ['el-libro-total', 'El Libro Total', 'https://www.ellibrototal.com/ltotal/', 'spanish', 'verify', 'check', false, false, 'El Libro Total: spanish / espaol / reading / leer. Licence and cost not verified here — check terms at the source before relying on it.'],
    ['elejandria', 'Elejandría', 'https://www.elejandria.com/', 'spanish', 'verify', 'check', false, false, 'Elejandría: spanish / espaol / reading / leer. Licence and cost not verified here — check terms at the source before relying on it.'],
    ['librivox-en-espanol', 'LibriVox en español', 'https://librivox.org/search?primary_key=5&search_category=language&search_page=1&search_form=get_results&search_order=alpha', 'spanish', 'PD', 'free', false, true, 'LibriVox en español: spanish / espaol / reading / leer. Public-domain material; check the title and your country before reuse.'],
    ['bne-biblioteca-digital-hispanica', 'BNE Biblioteca Digital Hispánica', 'https://bdh.bne.es/', 'spanish', 'verify', 'check', false, false, 'BNE Biblioteca Digital Hispánica: spanish / espaol / reading / leer. Licence and cost not verified here — check terms at the source before relying on it.'],
    ['textos-info', 'Textos.info', 'https://www.textos.info/', 'spanish', 'verify', 'check', false, false, 'Textos.info: spanish / espaol / reading / leer. Licence and cost not verified here — check terms at the source before relying on it.'],
    ['cine-ar-play', 'Cine.Ar Play', 'https://play.cine.ar/', 'spanish', 'free-tier', 'check', false, false, 'Cine.Ar Play: spanish / espaol / streaming / streamear. Official free tier; confirm current limits, account need and terms there.'],
    ['plex-live-tv-spanish', 'Plex Live TV (Spanish)', 'https://watch.plex.tv/es/live-tv', 'spanish', 'ad-supported', 'ads', false, false, 'Plex Live TV (Spanish): spanish / espaol / streaming / streamear. Free with ads at the official site; paid tiers may exist.'],
    ['plex-en-espanol', 'Plex en español', 'https://watch.plex.tv/es/on-demand/category/en-espanol', 'spanish', 'ad-supported', 'ads', false, false, 'Plex en español: spanish / espaol / streaming / streamear. Free with ads at the official site; paid tiers may exist.'],
    ['rtvcplay', 'RTVCPlay', 'https://rtvcplay.co/', 'spanish', 'free-tier', 'check', false, false, 'RTVCPlay: spanish / espaol / streaming / streamear. Official free tier; confirm current limits, account need and terms there.'],
    ['tubi-en-espanol', 'Tubi en español', 'https://tubitv.com/category/spanish_language', 'spanish', 'ad-supported', 'ads', false, false, 'Tubi en español: spanish / espaol / streaming / streamear. Free with ads at the official site; paid tiers may exist.'],
    ['internet-archive-audio-poetry', 'Internet Archive Audio Poetry', 'https://archive.org/details/audio_bookspoetry', 'audiobooks', 'verify', 'check', false, false, 'Internet Archive Audio Poetry: audiobook downloads. Licence and cost not verified here — check terms at the source before relying on it.'],
    ['goodreads', 'Goodreads', 'https://www.goodreads.com/', 'books', 'verify', 'check', true, false, 'Goodreads: book tracking and discovery. Licence and cost not verified here — check terms at the source before relying on it.'],
    ['librarything', 'LibraryThing', 'https://www.librarything.com/', 'books', 'verify', 'check', true, false, 'LibraryThing: book tracking and discovery. Licence and cost not verified here — check terms at the source before relying on it.'],
    ['storygraph', 'StoryGraph', 'https://www.thestorygraph.com/', 'books', 'verify', 'check', true, false, 'StoryGraph: book tracking and discovery. Licence and cost not verified here — check terms at the source before relying on it.'],
    ['worldcat-search', 'WorldCat Search', 'https://search.worldcat.org/', 'books', 'verify', 'check', false, false, 'WorldCat Search: book tracking and discovery. Licence and cost not verified here — check terms at the source before relying on it.'],
    ['npr-s-books-we-love', 'NPR\'s Books We Love', 'https://apps.npr.org/best-books/', 'books', 'verify', 'check', false, false, 'NPR\'s Books We Love: curated book recommendations. Licence and cost not verified here — check terms at the source before relying on it.'],
    ['air-force-pubs', 'Air Force Pubs', 'https://www.e-publishing.af.mil/product-index/', 'books', 'verify', 'check', false, false, 'Air Force Pubs: public documents and articles. Licence and cost not verified here — check terms at the source before relying on it.'],
    ['army-pubs', 'Army Pubs', 'https://armypubs.army.mil/', 'books', 'verify', 'check', false, false, 'Army Pubs: public documents and articles. Licence and cost not verified here — check terms at the source before relying on it.'],
    ['cia-publications', 'CIA Publications', 'https://www.cia.gov/resources/publications/', 'books', 'free-tier', 'check', false, false, 'CIA Publications: public documents and articles. Official free tier; confirm current limits, account need and terms there.'],
    ['einstein-papers', 'Einstein Papers', 'https://einsteinpapers.press.princeton.edu/', 'books', 'free-tier', 'check', false, false, 'Einstein Papers: public documents and articles. Official free tier; confirm current limits, account need and terms there.'],
    ['institute-of-education-sciences', 'Institute of Education Sciences', 'https://eric.ed.gov/', 'books', 'free-tier', 'check', false, false, 'Institute of Education Sciences: public documents and articles. Official free tier; confirm current limits, account need and terms there.'],
    ['marine-corps-pubs', 'Marine Corps Pubs', 'https://www.marines.mil/News/Publications/MCPEL/', 'books', 'verify', 'check', false, false, 'Marine Corps Pubs: public documents and articles. Licence and cost not verified here — check terms at the source before relying on it.'],
    ['nsa-archive', 'NSA Archive', 'https://nsarchive.gwu.edu/', 'books', 'free-tier', 'check', false, false, 'NSA Archive: public documents and articles. Official free tier; confirm current limits, account need and terms there.'],
    ['pandora-archive-nla', 'Pandora Archive (NLA)', 'https://pandora.nla.gov.au/', 'books', 'free-tier', 'check', false, false, 'Pandora Archive (NLA): public documents and articles. Official free tier; confirm current limits, account need and terms there.'],
    ['the-american-presidency-project', 'The American Presidency Project', 'https://www.presidency.ucsb.edu/', 'books', 'free-tier', 'check', false, false, 'The American Presidency Project: public documents and articles. Official free tier; confirm current limits, account need and terms there.'],
    ['epa-archive-mirror', 'EPA Archive Mirror', 'https://lil.law.harvard.edu/epa-archive-mirror/', 'books', 'free-tier', 'check', false, false, 'EPA Archive Mirror: public documents and articles. Official free tier; confirm current limits, account need and terms there.'],
    ['fbi-vault', 'FBI Vault', 'https://vault.fbi.gov/', 'books', 'free-tier', 'check', false, false, 'FBI Vault: documents / articles / declassified / leaked documents. Official free tier; confirm current limits, account need and terms there.'],
    ['ck-12', 'CK-12', 'https://www.ck12.org/browse/', 'books', 'verify', 'check', true, false, 'CK-12: educational books. Licence and cost not verified here — check terms at the source before relying on it.'],
    ['online-books-page', 'Online Books Page', 'https://onlinebooks.library.upenn.edu/', 'books', 'free-tier', 'check', false, false, 'Online Books Page: educational books. Official free tier; confirm current limits, account need and terms there.'],
    ['opendoar', 'OpenDOAR', 'https://v2.sherpa.ac.uk/opendoar/', 'books', 'verify', 'check', false, false, 'OpenDOAR: educational books. Licence and cost not verified here — check terms at the source before relying on it.'],
    ['academia', 'Academia', 'https://www.academia.edu/', 'books', 'free-tier', 'check', true, false, 'Academia: academic papers and research. Official free tier; confirm current limits, account need and terms there.'],
    ['ucsb-alexandria-digital-library', 'UCSB Alexandria Digital Library', 'https://digital.library.ucsb.edu/', 'books', 'free-tier', 'check', false, false, 'UCSB Alexandria Digital Library: academic papers and research. Official free tier; confirm current limits, account need and terms there.'],
    ['arxiv', 'arXiv', 'https://arxiv.org/', 'books', 'verify', 'check', false, false, 'arXiv: academic papers and research. Licence and cost not verified here — check terms at the source before relying on it.'],
    ['association-for-learning-technology', 'Association for learning Technology', 'https://repository.alt.ac.uk/view/subjects/', 'books', 'verify', 'check', false, false, 'Association for learning Technology: academic papers and research. Licence and cost not verified here — check terms at the source before relying on it.'],
    ['biorxiv', 'bioRxiv', 'https://www.biorxiv.org/', 'books', 'verify', 'check', false, false, 'bioRxiv: academic papers and research. Licence and cost not verified here — check terms at the source before relying on it.'],
    ['caltech-library', 'Caltech Library', 'https://authors.library.caltech.edu/', 'books', 'free-tier', 'check', false, false, 'Caltech Library: academic papers and research. Official free tier; confirm current limits, account need and terms there.'],
    ['daily-papers', 'Daily Papers', 'https://huggingface.co/papers', 'books', 'verify', 'check', false, false, 'Daily Papers: academic papers and research. Licence and cost not verified here — check terms at the source before relying on it.'],
    ['internet-archive-scholar', 'Internet Archive Scholar', 'https://scholar.archive.org/', 'books', 'verify', 'check', false, false, 'Internet Archive Scholar: academic papers and research. Licence and cost not verified here — check terms at the source before relying on it.'],
    ['core', 'CORE', 'https://core.ac.uk/', 'books', 'verify', 'check', false, false, 'CORE: academic papers and research. Licence and cost not verified here — check terms at the source before relying on it.'],
    ['medrxiv', 'medRxiv', 'https://www.medrxiv.org/', 'books', 'verify', 'check', false, false, 'medRxiv: academic papers and research. Licence and cost not verified here — check terms at the source before relying on it.'],
    ['pubmed', 'PubMed', 'https://pubmed.ncbi.nlm.nih.gov/', 'books', 'verify', 'check', false, false, 'PubMed: academic papers and research. Licence and cost not verified here — check terms at the source before relying on it.'],
    ['science-gov', 'Science.gov', 'https://www.science.gov/', 'books', 'free-tier', 'check', false, false, 'Science.gov: academic papers and research. Official free tier; confirm current limits, account need and terms there.'],
    ['amherst-college-digital-collections', 'Amherst College Digital Collections', 'https://acdc.amherst.edu/', 'books', 'free-tier', 'check', false, false, 'Amherst College Digital Collections: history collections. Official free tier; confirm current limits, account need and terms there.'],
    ['archives-gov', 'Archives.gov', 'https://archives.gov/', 'books', 'free-tier', 'check', false, false, 'Archives.gov: history collections. Official free tier; confirm current limits, account need and terms there.'],
    ['diamm', 'DIAMM', 'https://www.diamm.ac.uk/', 'books', 'verify', 'check', false, false, 'DIAMM: history collections. Licence and cost not verified here — check terms at the source before relying on it.'],
    ['early-english-books', 'Early English Books', 'https://quod.lib.umich.edu/e/eebogroup/', 'books', 'free-tier', 'check', false, false, 'Early English Books: history collections. Official free tier; confirm current limits, account need and terms there.'],
    ['making-of-america', 'Making of America', 'https://quod.lib.umich.edu/m/moa/', 'books', 'free-tier', 'check', false, false, 'Making of America: history collections. Official free tier; confirm current limits, account need and terms there.'],
    ['msu-digital-repository', 'MSU Digital Repository', 'https://d.lib.msu.edu/', 'books', 'free-tier', 'check', false, false, 'MSU Digital Repository: history collections. Official free tier; confirm current limits, account need and terms there.'],
    ['perseus-digital-library', 'Perseus Digital Library', 'https://www.perseus.tufts.edu/hopper/', 'books', 'free-tier', 'check', false, false, 'Perseus Digital Library: history collections. Official free tier; confirm current limits, account need and terms there.'],
    ['radical-scatters', 'Radical Scatters', 'https://radicalscatters.unl.edu/indices.html', 'books', 'free-tier', 'check', false, false, 'Radical Scatters: history collections. Official free tier; confirm current limits, account need and terms there.'],
    ['the-national-archives', 'The National Archives', 'https://nationalarchives.gov.uk/', 'books', 'free-tier', 'check', false, false, 'The National Archives: history collections. Official free tier; confirm current limits, account need and terms there.'],
    ['brown-digital-repository', 'Brown Digital Repository', 'https://repository.library.brown.edu/studio/collections/library/', 'books', 'free-tier', 'check', false, false, 'Brown Digital Repository: history collections. Official free tier; confirm current limits, account need and terms there.'],
    ['david-kleinfeld-laboratory', 'David Kleinfeld Laboratory', 'https://neurophysics.ucsd.edu/Manuals/', 'books', 'free-tier', 'check', false, false, 'David Kleinfeld Laboratory: manuals. Official free tier; confirm current limits, account need and terms there.'],
    ['software-foundations', 'Software Foundations', 'https://softwarefoundations.cis.upenn.edu/', 'books', 'free-tier', 'check', false, false, 'Software Foundations: programming books. Official free tier; confirm current limits, account need and terms there.'],
    ['poets-org', 'Poets.org', 'https://poets.org/', 'books', 'verify', 'check', false, false, 'Poets.org: poetry. Licence and cost not verified here — check terms at the source before relying on it.'],
    ['open-textbook-library', 'Open Textbook Library', 'https://open.umn.edu/opentextbooks/', 'books', 'free-tier', 'check', false, false, 'Open Textbook Library: open textbooks. Official free tier; confirm current limits, account need and terms there.'],
    ['sacred-text-archive', 'Sacred Text Archive', 'https://sacred-texts.com/', 'books', 'PD', 'free', false, true, 'Sacred Text Archive: classic cultural and religious texts. Public-domain material; check the title and your country before reuse.'],
    ['bible-hub', 'Bible Hub', 'https://biblehub.com/', 'books', 'verify', 'check', false, false, 'Bible Hub: esoteric / cultural / abrahamic. Licence and cost not verified here — check terms at the source before relying on it.'],
    ['biblegateway', 'BibleGateway', 'https://www.biblegateway.com/', 'books', 'verify', 'check', false, false, 'BibleGateway: esoteric / cultural / abrahamic. Licence and cost not verified here — check terms at the source before relying on it.'],
    ['classics-ethereal-library', 'Classics Ethereal Library', 'https://www.ccel.org/', 'books', 'PD', 'free', false, true, 'Classics Ethereal Library: esoteric / cultural / abrahamic. Public-domain material; check the title and your country before reuse.'],
    ['quran-com', 'Quran.com', 'https://quran.com/', 'books', 'verify', 'check', false, false, 'Quran.com: esoteric / cultural / abrahamic. Licence and cost not verified here — check terms at the source before relying on it.'],
    ['sefaria', 'Sefaria', 'https://www.sefaria.org/', 'books', 'verify', 'check', false, false, 'Sefaria: esoteric / cultural / abrahamic. Licence and cost not verified here — check terms at the source before relying on it.'],
    ['sunnah-com', 'Sunnah.com', 'https://sunnah.com/', 'books', 'verify', 'check', false, false, 'Sunnah.com: esoteric / cultural / abrahamic. Licence and cost not verified here — check terms at the source before relying on it.'],
    ['baldwin-library', 'Baldwin Library', 'https://ufdc.ufl.edu/juv', 'books', 'free-tier', 'check', false, false, 'Baldwin Library: children\'s book collections. Official free tier; confirm current limits, account need and terms there.'],
    ['chronicling-america', 'Chronicling America', 'https://www.loc.gov/collections/chronicling-america/titles/', 'books', 'verify', 'check', false, false, 'Chronicling America: historic newspapers. Licence and cost not verified here — check terms at the source before relying on it.'],
    ['europeana-newspapers', 'Europeana Newspapers', 'https://www.europeana.eu/en/collections/topic/18-newspapers', 'books', 'verify', 'check', false, false, 'Europeana Newspapers: historic newspapers. Licence and cost not verified here — check terms at the source before relying on it.'],
    ['library-of-congress-newspapers', 'Library of Congress Newspapers', 'https://www.loc.gov/newspapers/', 'books', 'verify', 'check', false, false, 'Library of Congress Newspapers: historic newspapers. Licence and cost not verified here — check terms at the source before relying on it.'],
    ['komga', 'Komga', 'https://komga.org/', 'tools', 'open-source', 'free', false, true, 'Komga: comics library software. Open-source; licence terms are stated at the official site.'],
    // Dec 30 reconcile slice: top add-Books entries from the union audit
    // (both-source/starred/high-confidence first; candidate pool had no
    // both/starred/high Books rows), head-checked (no 404 kept; 403 and
    // timeouts kept as bot-wall/unverified, not dressed as reachable),
    // ancillary name-matches, duplicates and sideload/source-aggregator
    // readers excluded. Original blurbs; verify/check unless open-source
    // was evident.
    ['abook-of-creatures', 'A Book of Creatures', 'https://abookofcreatures.com/', 'learning', 'verify', 'check', false, false, 'Folklore and mythology creatures gathered into readable illustrated entries. Licence/cost not verified — check terms at source.'],
    ['academica', 'Academica', 'https://academica.edu.pl/', 'books', 'verify', 'check', false, false, 'Polish digital library of books and periodicals from research collections. Licence/cost not verified — check terms at source.'],
    ['activist-handbook', 'Activist Handbook', 'https://activisthandbook.org/', 'learning', 'verify', 'check', false, false, 'Practical guides for organising campaigns and community action. Licence/cost not verified — check terms at source.'],
    ['aftergleam', 'Aftergleam', 'https://aftergleam.app/', 'books', 'verify', 'check', false, false, 'Android reader that ranks new arXiv and preprint papers for you. Licence/cost not verified — check terms at source.'],
    ['algorithms-book', 'Algorithms Books', 'https://algorithmsbook.com/', 'learning', 'verify', 'check', false, false, 'Open book on algorithms and data structures with worked examples. Licence/cost not verified — check terms at source.'],
    ['antique-pattern-library', 'Antique Pattern Library', 'https://www.antiquepatternlibrary.org/', 'books', 'verify', 'check', false, false, 'Scanned historic craft pattern books preserved for makers. Licence/cost not verified — check terms at source.'],
    ['anx-reader', 'Anx Reader', 'https://anx.anxcye.com/', 'books', 'verify', 'check', false, false, 'Cross-platform ebook reader with notes and reading statistics. Licence/cost not verified — check terms at source.'],
    ['basmo', 'Basmo', 'https://basmo.app/', 'books', 'verify', 'check', true, false, 'Reading companion to track books and save ideas worth keeping. Licence/cost not verified — check terms at source.'],
    ['biodiversity-heritage-library', 'Biodiversity Heritage Library', 'https://www.biodiversitylibrary.org/', 'books', 'verify', 'check', false, false, 'Natural-history literature digitised by libraries around the world. Licence/cost not verified — check terms at source.'],
    ['book-of-shapes', 'Book of Shapes', 'https://bookofshapes.com/', 'learning', 'verify', 'check', false, false, 'Visual reference for drawing common shapes in SVG. Licence/cost not verified — check terms at source.'],
    ['book-stack', 'BookStack', 'https://www.bookstackapp.com/', 'tools', 'open-source', 'free', false, true, 'Self-hosted wiki and documentation platform organised like books. Open-source; licence terms are stated at the official site.'],
    ['book-story', 'Book\'s Story', 'https://github.com/Acclorite/book-story', 'books', 'verify', 'check', false, false, 'Material You Android ebook reader for your own files. Licence/cost not verified — check terms at source.'],
    ['braceletbook', 'BraceletBook', 'https://www.braceletbook.com/', 'learning', 'verify', 'check', false, false, 'Friendship-bracelet patterns with step-by-step making guides. Licence/cost not verified — check terms at source.'],
    ['bubble2', 'Bubble2', 'https://github.com/edeso/bubble2', 'books', 'verify', 'check', false, false, 'Android comic and image-archive reader for CBZ, PDF and folders. Licence/cost not verified — check terms at source.'],
    ['chaka-reader', 'Chaka', 'https://github.com/elementdavv/chaka', 'books', 'verify', 'check', false, false, 'Android book reader for files you already own. Licence/cost not verified — check terms at source.'],
    ['chordbook', 'ChordBook', 'https://chordbook.com/', 'learning', 'verify', 'check', false, false, 'Chord charts and song sheets for practising instruments. Licence/cost not verified — check terms at source.'],
    ['cloud-cost-handbook', 'Cloud Cost Handbook', 'https://handbook.vantage.sh/', 'learning', 'verify', 'check', false, false, 'Guide to understanding and reducing cloud computing costs. Licence/cost not verified — check terms at source.'],
    ['comic-book-canon', 'ComicBookCanon', 'https://www.comicbookcanon.com/', 'books', 'verify', 'check', false, false, 'Curated comic reading lists ranked by critical acclaim. Licence/cost not verified — check terms at source.'],
    ['computer-magazines-archive', 'Computer Magazines (Internet Archive)', 'https://archive.org/details/computermagazines', 'books', 'verify', 'check', false, false, 'Historic computer magazines preserved in an archive collection. Licence/cost not verified — check terms at source.'],
    ['cronobook', 'Cronobook', 'https://cronobook.com/', 'learning', 'verify', 'check', false, false, 'Then-and-now street photography showing how places changed. Licence/cost not verified — check terms at source.'],
    ['cruinne-reading-room', 'Cruinne\'s D&D Reading Room', 'https://arcadia.net/Cruinne/DnD/Articles/worldbuilding.html', 'learning', 'verify', 'check', false, false, 'Worldbuilding essays for tabletop role-playing game masters. Licence/cost not verified — check terms at source.'],
    ['cyber-intel-handbook', 'Cyber Intel Handbook', 'https://www.shenouda.nl/cti-handbook/', 'learning', 'verify', 'check', false, false, 'Handbook on cyber threat intelligence methods and sources. Licence/cost not verified — check terms at source.'],
    ['data-engineer-handbook', 'Data Engineer Handbook', 'https://github.com/DataExpert-io/data-engineer-handbook', 'learning', 'verify', 'check', false, false, 'Roadmap and resources for learning data engineering. Licence/cost not verified — check terms at source.'],
    ['drawing-books', 'Drawingbooks.org', 'https://www.drawingbooks.org/', 'learning', 'verify', 'check', false, false, 'Classic drawing instruction books gathered for art students. Licence/cost not verified — check terms at source.'],
    ['ebook-foundation', 'Ebook Foundation: Free Programming Books', 'https://ebookfoundation.github.io/free-programming-books/', 'learning', 'verify', 'check', false, false, 'Community-kept index of free programming books by language. Licence/cost not verified — check terms at source.'],
    ['ebook2audiobook', 'Ebook2Audiobook', 'https://github.com/DrewThomasson/ebook2audiobook', 'audiobooks', 'verify', 'check', false, false, 'Turn your own ebooks into audiobooks with text-to-speech engines. Licence/cost not verified — check terms at source.'],
    ['eboox', 'eBoox', 'https://eboox.app/', 'books', 'verify', 'check', false, false, 'Book reader app for ebooks in common formats. Licence/cost not verified — check terms at source.'],
    ['elevenreader', 'ElevenReader', 'https://elevenreader.io/', 'audiobooks', 'verify', 'check', true, false, 'Read-aloud app that narrates PDFs, ebooks and articles. Licence/cost not verified — check terms at source.'],
    ['fable', 'Fable', 'https://fable.co/', 'books', 'verify', 'check', true, false, 'Book clubs and reading tracking with a social community. Licence/cost not verified — check terms at source.'],
    ['fireside-reader', 'Fireside', 'https://firesidereader.com/', 'learning', 'verify', 'check', false, false, 'Learn a language by reading books with gradual translation help. Licence/cost not verified — check terms at source.'],
    ['five-books', 'Five Books', 'https://fivebooks.com/', 'books', 'verify', 'check', false, false, 'Experts recommend five books on a topic, with interviews. Licence/cost not verified — check terms at source.'],
    ['freebsd-handbook', 'FreeBSD Handbook', 'https://docs.freebsd.org/en/books/handbook/', 'learning', 'verify', 'check', false, false, 'Official handbook for installing and running FreeBSD. Licence/cost not verified — check terms at source.'],
    ['gitbook', 'GitBook', 'https://www.gitbook.com/', 'tools', 'verify', 'check', true, false, 'Write and publish documentation and knowledge bases online. Licence/cost not verified — check terms at source.'],
    ['google-play-books', 'Google Play Books', 'https://play.google.com/books', 'books', 'verify', 'check', true, false, 'Google bookstore and reader; free titles sit beside paid ones. Licence/cost not verified — check terms at source.'],
    ['gutenberg-audiobooks', 'Project Gutenberg: Audiobooks', 'https://www.gutenberg.org/browse/categories/1', 'audiobooks', 'verify', 'check', false, false, 'Public-domain audiobook shelf within Project Gutenberg. Licence/cost not verified — check terms at source.'],
    ['hardcover', 'Hardcover', 'https://hardcover.app/', 'books', 'verify', 'check', true, false, 'Track reading, rate books and follow other readers. Licence/cost not verified — check terms at source.'],
    ['interactive-4d-handbook', 'Interactive 4D Handbook', 'https://baileysnyder.com/interactive-4d/', 'learning', 'verify', 'check', false, false, 'Playable introduction to four-dimensional geometry. Licence/cost not verified — check terms at source.'],
    ['internet-archive-texts', 'Internet Archive: Texts', 'https://archive.org/details/texts', 'books', 'verify', 'check', false, false, 'The text collection of the Internet Archive, browsable by subject. Licence/cost not verified — check terms at source.'],
    ['jellybook', 'JellyBook', 'https://github.com/JellyBookOrg/JellyBook', 'books', 'verify', 'check', false, false, 'Read books and comics served from your own Jellyfin library. Licence/cost not verified — check terms at source.'],
    ['kiwix-library', 'Kiwix Library', 'https://browse.library.kiwix.org/', 'books', 'verify', 'check', false, false, 'Offline-ready library packs of Wikipedia and other references. Licence/cost not verified — check terms at source.'],
    ['koodo-reader', 'Koodo Reader', 'https://www.koodoreader.com/', 'books', 'verify', 'check', false, false, 'Cross-platform ebook reader with notes and sync options. Licence/cost not verified — check terms at source.'],
    ['lastbook', 'Lastbook', 'https://lastbook.org/', 'learning', 'verify', 'check', false, false, 'Offline survival and rebuilding library with maps and guides. Licence/cost not verified — check terms at source.'],
    ['league-of-comic-geeks', 'League of Comic Geeks', 'https://leagueofcomicgeeks.com/', 'books', 'verify', 'check', true, false, 'Track comic pull lists, collections and new releases. Licence/cost not verified — check terms at source.'],
    ['level-design-book', 'Level Design Book', 'https://book.leveldesignbook.com/', 'learning', 'verify', 'check', false, false, 'Open book on designing levels for games, with examples. Licence/cost not verified — check terms at source.'],
    ['librera', 'Librera', 'https://librera.mobi/', 'books', 'verify', 'check', false, false, 'Android ebook and PDF reader with text-to-speech support. Licence/cost not verified — check terms at source.'],
    ['library-of-juggling', 'Library of Juggling', 'https://libraryofjuggling.com/', 'learning', 'verify', 'check', false, false, 'Animated juggling patterns explained trick by trick. Licence/cost not verified — check terms at source.'],
    ['librarything-awards', 'LibraryThing Awards', 'https://www.librarything.com/award', 'books', 'verify', 'check', false, false, 'Book award winners and shortlists gathered in one place. Licence/cost not verified — check terms at source.'],
    ['librisync', 'LibriSync', 'https://github.com/Promises/LibriSync', 'audiobooks', 'verify', 'check', false, false, 'Audiobook tool for syncing listening across devices. Licence/cost not verified — check terms at source.'],
    ['magazine-rack-archive', 'Magazine Rack (Internet Archive)', 'https://archive.org/details/magazine_rack', 'books', 'verify', 'check', false, false, 'Preserved magazine issues browsable in an archive collection. Licence/cost not verified — check terms at source.'],
    ['manga-baka', 'MangaBaka', 'https://mangabaka.org/', 'books', 'verify', 'check', true, false, 'Open database of manga, manhwa and light novels to track. Licence/cost not verified — check terms at source.'],
    ['mj-pdf', 'MJ PDF', 'https://github.com/mudlej/mj_pdf', 'books', 'verify', 'check', false, false, 'Lightweight Android PDF reader for your own documents. Licence/cost not verified — check terms at source.'],
    ['mlsys-book', 'Machine Learning Systems Book', 'https://www.mlsysbook.ai/', 'learning', 'verify', 'check', false, false, 'Open textbook on building machine-learning systems. Licence/cost not verified — check terms at source.'],
    ['moon-reader', 'Moon+ Reader', 'https://www.moondownload.com/', 'books', 'verify', 'check', false, false, 'Long-running Android ebook reader with many format options. Licence/cost not verified — check terms at source.'],
    ['myanimelist', 'MyAnimeList', 'https://myanimelist.net/', 'books', 'verify', 'check', true, false, 'Track manga reading and discover series by rating. Licence/cost not verified — check terms at source.'],
    ['myne', 'Myne', 'https://github.com/Pool-Of-Tears/Myne', 'books', 'verify', 'check', false, false, 'Android app to download and read Project Gutenberg ebooks. Licence/cost not verified — check terms at source.'],
    ['nasa-ntrs', 'NASA NTRS', 'https://ntrs.nasa.gov/collections/pubspace', 'learning', 'verify', 'check', false, false, 'NASA technical reports and research publications archive. Licence/cost not verified — check terms at source.'],
    ['never-too-many-books', 'NeverTooManyBooks', 'https://github.com/tfonteyn/NeverTooManyBooks', 'books', 'verify', 'check', false, false, 'Android app to catalogue your personal book collection. Licence/cost not verified — check terms at source.'],
    ['nginx-admins-handbook', 'Nginx Admins Handbook', 'https://github.com/trimstray/nginx-admins-handbook', 'learning', 'verify', 'check', false, false, 'Practical handbook for administering the Nginx web server. Licence/cost not verified — check terms at source.'],
    ['novelist', 'Novelist', 'https://www.novelist.app/', 'tools', 'verify', 'check', true, false, 'Writing app for drafting and organising a novel. Licence/cost not verified — check terms at source.'],
    ['novelwriter', 'novelWriter', 'https://novelwriter.io/', 'tools', 'open-source', 'free', false, true, 'Plain-text novel drafting tool for long manuscripts. Open-source; licence terms are stated at the official site.'],
    ['open-library-api', 'Open Library API', 'https://openlibrary.org/developers/api', 'dev', 'verify', 'check', false, false, 'Developer API for Open Library book and author data. Licence/cost not verified — check terms at source.'],
    ['open-factbook', 'OpenFactBook', 'https://openfactbook.org/', 'learning', 'verify', 'check', false, false, 'World country facts presented as an open reference. Licence/cost not verified — check terms at source.'],
    ['openreads', 'Openreads', 'https://github.com/mateusz-bak/openreads', 'books', 'verify', 'check', false, false, 'Private mobile tracker for books you read and want to read. Licence/cost not verified — check terms at source.'],
    ['pinouts-book', 'The Pinouts Book', 'https://pinouts.org/', 'learning', 'verify', 'check', false, false, 'Connector and cable pinout reference for electronics work. Licence/cost not verified — check terms at source.'],
    ['poetry-foundation', 'Poetry Foundation', 'https://www.poetryfoundation.org/', 'books', 'verify', 'check', false, false, 'Poems, poet biographies and essays from the Poetry Foundation. Licence/cost not verified — check terms at source.'],
    ['readwise-reader', 'Readwise Reader', 'https://readwise.io/read', 'books', 'verify', 'check', true, false, 'Read-later app for articles, PDFs and newsletters. Licence/cost not verified — check terms at source.'],
    ['readera', 'ReadEra', 'https://readera.org/', 'books', 'verify', 'check', false, false, 'Android reader for books and documents in many formats. Licence/cost not verified — check terms at source.'],
    ['sav-pdf-viewer', 'Sav PDF Viewer Pro', 'https://github.com/Sav22999/sav-pdf-viewer-pro', 'books', 'verify', 'check', false, false, 'Simple, private PDF viewer for Android. Licence/cost not verified — check terms at source.'],
    ['senseis-library', 'Sensei\'s Library', 'https://senseis.xmp.net/', 'learning', 'verify', 'check', false, false, 'Community wiki for learning the board game Go. Licence/cost not verified — check terms at source.'],
    ['serial-reader', 'Serial Reader', 'https://www.serialreader.org/', 'books', 'verify', 'check', false, false, 'Classic books delivered in daily bite-sized instalments. Licence/cost not verified — check terms at source.'],
    ['spacebook', 'Spacebook', 'https://www.spacebook.com/', 'learning', 'verify', 'check', false, false, 'Reference on spacecraft and spaceflight systems. Licence/cost not verified — check terms at source.'],
    ['survivor-library', 'Survivor Library', 'https://www.survivorlibrary.com/', 'books', 'verify', 'check', false, false, 'Historic practical-knowledge books for self-reliance skills. Licence/cost not verified — check terms at source.'],
    ['book-of-secret-knowledge', 'The Book of Secret Knowledge', 'https://github.com/trimstray/the-book-of-secret-knowledge', 'learning', 'verify', 'check', false, false, 'Curated lists of tools, manuals and cheat sheets. Licence/cost not verified — check terms at source.'],
    ['book-of-shaders', 'The Book of Shaders', 'https://thebookofshaders.com/', 'learning', 'verify', 'check', false, false, 'Gentle interactive introduction to fragment shaders. Licence/cost not verified — check terms at source.'],
    ['copenhagen-book', 'The Copenhagen Book', 'https://thecopenhagenbook.com/', 'learning', 'verify', 'check', false, false, 'Guide to implementing authentication in web applications. Licence/cost not verified — check terms at source.'],
    ['greatest-books', 'The Greatest Books', 'https://www.thegreatestbooks.org/', 'books', 'verify', 'check', false, false, 'Aggregated greatest-books lists ranked across sources. Licence/cost not verified — check terms at source.'],
    ['history-books-library', 'The Library: History Books', 'https://philological.cal.bham.ac.uk/library.html', 'learning', 'verify', 'check', false, false, 'History book lists and reading guidance from Birmingham. Licence/cost not verified — check terms at source.'],
    ['typebook', 'TypeBook', 'https://typebook.lol/', 'learning', 'verify', 'check', false, false, 'Typing lessons and practice in a book-like format. Licence/cost not verified — check terms at source.'],
    ['udl-book', 'Understanding Deep Learning (udlbook)', 'https://udlbook.github.io/udlbook/', 'learning', 'verify', 'check', false, false, 'Open textbook on deep learning with notebooks and slides. Licence/cost not verified — check terms at source.'],
    ['voice-audiobook-player', 'Voice', 'https://voice.woitaschek.de/', 'audiobooks', 'open-source', 'free', false, true, 'Android audiobook player for files you own. Open-source; licence terms are stated at the official site.'],
    ['wikibooks-cookbook', 'Wikibooks Cookbook', 'https://wikibooks.org/wiki/Category:Cookbook', 'learning', 'verify', 'check', false, false, 'Community cookbook of recipes and kitchen techniques. Licence/cost not verified — check terms at source.'],
    ['wikwok', 'WikWok', 'https://github.com/terrakok/Wikwok', 'books', 'verify', 'check', false, false, 'Android reader app for books in common formats. Licence/cost not verified — check terms at source.'],
    ['encyclopedia-of-hinduism', 'Encyclopedia of Hinduism (Internet Archive)', 'https://archive.org/details/ConstanceA.JonesJamesD.RyanEncyclopediaOfHinduism/', 'books', 'verify', 'check', false, false, 'Reference encyclopedia on Hinduism held in an archive collection. Licence/cost not verified — check terms at source.'],
    ['encyclopedia-of-buddhism', 'Encyclopedia of Buddhism (Internet Archive)', 'https://archive.org/details/EdwardA.IronsEncyclopediaOfBuddhismEncyclopediaOfWorldReligions/', 'books', 'verify', 'check', false, false, 'Reference encyclopedia on Buddhism held in an archive collection. Licence/cost not verified — check terms at source.'],
    ['nasa-sti', 'NASA STI', 'https://sti.nasa.gov/', 'learning', 'verify', 'check', false, false, 'NASA Scientific and Technical Information programme publications. Licence/cost not verified — check terms at source.'],
    ['monde-library', 'MondeLibrary', 'https://library.mondecast.com/?price=free', 'books', 'verify', 'check', false, false, 'Multilingual library shelf filtered to free titles. Licence/cost not verified — check terms at source.'],
    ['producer-library', 'Producer Library', 'https://producerlibrary.carrd.co/', 'music', 'verify', 'check', false, false, 'Curated music-production tutorials organised by topic. Licence/cost not verified — check terms at source.'],
    ['comicsflow', 'ComicsFlow', 'https://comicsflow.com/', 'tools', 'verify', 'check', true, false, 'Organise and schedule comic and illustration projects. Licence/cost not verified — check terms at source.'],
    ['unsloth-notebooks', 'Unsloth Notebooks', 'https://github.com/unslothai/notebooks', 'learning', 'verify', 'check', false, false, 'Hands-on notebooks for fine-tuning language models. Licence/cost not verified — check terms at source.'],
    // Dec 31 voice-services truth slice: checked against the official
    // pages; limits and licence walls stated, never "unlimited free".
    ['speechma', 'Speechma', 'https://speechma.com/text-to-speech', 'audiobooks', 'freemium', 'ads', false, false, 'Free TTS, no sign-up: 2,300+ voices, 75+ languages, commercial audio included. Limit: 2,000 chars/conversion, captcha, ads; API paid.'],
    ['lovevoice', 'Lovevoice', 'https://lovevoice.ai/pricing', 'audiobooks', 'freemium', 'freemium', false, false, 'TTS, NOT unlimited free: 1,000-char guest box, then sign-in and paid character packs; commercial use is paid.'],
    ['naturalreader', 'NaturalReader', 'https://www.naturalreaders.com', 'audiobooks', 'freemium', 'freemium', true, false, 'Read-aloud app. Free/personal plans are personal listening only; cloning paid; commercial use is a separate paid version.'],
    ['voice-notebook', 'VoiceNotebook', 'https://voicenotebook.com/', 'tools', 'verify', 'check', true, false, 'Transcribe voice notes into searchable text. Licence/cost not verified — check terms at source.'],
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
      if (e.cost === 'check' && ['verify', 'free-tier'].indexOf(e.licence) < 0)
        errors.push(at + ': check cost only where licence is verify/free-tier');
      if (e.licence === 'verify' && e.cost !== 'check')
        errors.push(at + ': unverified licence must carry check cost');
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

  // Pagination: 50 cards a page so a ~300-entry catalogue never renders
  // (or link-checks) all at once. Page is clamped into range.
  function paginate(list, page, perPage) {
    var size = perPage || PAGE_SIZE;
    var total = (list || []).length;
    var pages = Math.max(1, Math.ceil(total / size));
    var at = Math.min(pages, Math.max(1, page || 1));
    return { rows: (list || []).slice((at - 1) * size, at * size),
      page: at, pages: pages, total: total, perPage: size };
  }

  // Run checkFn over rows with a hard concurrency cap; resolves when
  // every row has been checked exactly once.
  function runChecks(rows, checkFn, concurrency, onDone) {
    var cap = Math.max(1, concurrency || CHECK_CONCURRENCY);
    var next = 0, done = 0;
    function worker() {
      if (next >= rows.length) return Promise.resolve();
      var row = rows[next++];
      return Promise.resolve().then(function () { return checkFn(row); })
        .catch(function () {})
        .then(function () { done++; if (onDone) onDone(done, rows.length); return worker(); });
    }
    var workers = [];
    for (var i = 0; i < Math.min(cap, rows.length); i++) workers.push(worker());
    return Promise.all(workers);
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


  // AI reading shelf: commercial titles to borrow or own, never bundled.
  // Original why-read notes only; no copyrighted text, no download claim,
  // no store link (shell allowlists stay exactly the free catalogue).
  var AI_WANT_KEY = 'anfbooks-ai-reading-want-v1';
  var AI_ROUTE = 'Borrow with a library card (Libby/hoopla where your library holds it) or import a copy you own. No text is bundled or downloaded here.';
  var AI_READING = [
    { id: 'co-intelligence', title: 'Co-Intelligence', author: 'Ethan Mollick', stance: 'builder', pair: 'ai-snake-oil',
      why: 'The optimistic working case: treat AI as a co-worker, delegate, and learn by using it daily.',
      question: 'Which of these gains survive when the demo becomes a routine job?' },
    { id: 'i-am-not-a-robot', title: 'I Am Not a Robot', author: 'Joanna Stern', stance: 'witness', pair: 'new-age-of-sexism',
      why: 'A reporter tests AI against ordinary life, so the claims meet kitchens, cars and family.',
      question: 'Where does convenience quietly become dependence?' },
    { id: 'infinity-machine', title: 'The Infinity Machine', author: 'Sebastian Mallaby', stance: 'builder', pair: 'empire-of-ai',
      why: 'Inside the race to build frontier AI: the money, talent and belief driving the labs.',
      question: 'Who checks the builders when speed is the prize?' },
    { id: 'empire-of-ai', title: 'Empire of AI', author: 'Karen Hao', stance: 'sceptic', pair: 'infinity-machine',
      why: 'The critical account of concentrated AI power, its costs to workers, data and places.',
      question: 'What would the same technology look like under public control?' },
    { id: 'nerd-reich', title: 'The Nerd Reich', author: 'Gil Durán', stance: 'sceptic', pair: 'co-intelligence',
      why: 'How a tech-elite worldview can harden into politics; read it against the builder case.',
      question: 'When does building the future become ruling it?' },
    { id: 'new-age-of-sexism', title: 'The New Age of Sexism', author: 'Laura Bates', stance: 'sceptic', pair: 'i-am-not-a-robot',
      why: 'How AI and online systems can scale old harms against women, with named mechanisms.',
      question: 'Who is harmed first, and who gets believed?' },
    { id: 'ai-snake-oil', title: 'AI Snake Oil', author: 'Arvind Narayanan and Sayash Kapoor', stance: 'sceptic', pair: 'co-intelligence',
      why: 'The sceptic pairing for every AI claim: separate what works from what is sold.',
      question: 'What evidence would change this claim from pitch to proof?' }
  ];
  function validateAiReading(list) {
    var problems = [], ids = {};
    (list || []).forEach(function (b) {
      if (!b.id || ids[b.id]) problems.push('duplicate/missing id ' + b.id);
      ids[b.id] = true;
      ['title','author','stance','why','pair','question'].forEach(function (k) {
        if (!b[k]) problems.push(b.id + ' missing ' + k);
      });
      if (['builder','sceptic','witness'].indexOf(b.stance) < 0) problems.push(b.id + ' bad stance');
      if (b.url || b.download || b.file) problems.push(b.id + ' must not link/download commercial text');
    });
    (list || []).forEach(function (b) {
      if (!ids[b.pair] || b.pair === b.id) problems.push(b.id + ' pair must be another shelf title');
    });
    if (!/library card/.test(AI_ROUTE) || !/copy you own/.test(AI_ROUTE) || !/No text is bundled/.test(AI_ROUTE))
      problems.push('route must be library/owned only, nothing bundled');
    return problems;
  }
  function loadWant(storage) {
    try { var v = JSON.parse(storage.getItem(AI_WANT_KEY) || '[]'); return Array.isArray(v) ? v : []; }
    catch (e) { return []; }
  }
  function toggleWant(storage, id) {
    var list = loadWant(storage), i = list.indexOf(id);
    if (i >= 0) list.splice(i, 1); else list.push(id);
    storage.setItem(AI_WANT_KEY, JSON.stringify(list));
    return list;
  }

  var api = {
    CHECKED: CHECKED, STALE_DAYS: STALE_DAYS, BOOKMARK_KEY: BOOKMARK_KEY,
    CATEGORIES: CATEGORIES, LICENCES: LICENCES, COSTS: COSTS,
    BANNED_HOSTS: BANNED_HOSTS, CATALOGUE: CATALOGUE,
    hostOf: hostOf, isBannedHost: isBannedHost,
    validateCatalogue: validateCatalogue, isStale: isStale,
    PAGE_SIZE: PAGE_SIZE, CHECK_CONCURRENCY: CHECK_CONCURRENCY,
    SEARCH_DEBOUNCE_MS: SEARCH_DEBOUNCE_MS,
    filterCatalogue: filterCatalogue, paginate: paginate, runChecks: runChecks,
    classifyCheck: classifyCheck,
    cleanBookmark: cleanBookmark, loadBookmarks: loadBookmarks,
    saveBookmarks: saveBookmarks, exportBookmarks: exportBookmarks,
    importBookmarks: importBookmarks, renderPanel: renderPanel,
    AI_READING: AI_READING, AI_ROUTE: AI_ROUTE, AI_WANT_KEY: AI_WANT_KEY,
    validateAiReading: validateAiReading, loadWant: loadWant, toggleWant: toggleWant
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


    function aiReadingSection() {
      var wrap = el('section', 'ai-reading-shelf');
      wrap.append(el('h3', '', 'AI reading shelf — borrow or own'));
      wrap.append(el('p', 'fine',
        'Seven current AI books, builder case paired with sceptic case. ' + AI_ROUTE));
      var filterLabel = el('label', 'free-shelf-check', 'Stance ');
      var filter = el('select'); filter.setAttribute('aria-label', 'AI reading stance'); filterLabel.append(filter);
      [['all','All stances'],['builder','Builder'],['sceptic','Sceptic'],['witness','Witness']]
        .forEach(function (v) { var o = el('option', '', v[1]); o.value = v[0]; filter.append(o); });
      var status = el('p', 'fine', ''); status.setAttribute('role', 'status');
      var list = el('div', 'free-shelf-list');
      function drawAi() {
        var want = loadWant(storage);
        list.replaceChildren();
        AI_READING.filter(function (b) { return filter.value === 'all' || b.stance === filter.value; })
          .forEach(function (b) {
            var pair = AI_READING.filter(function (x) { return x.id === b.pair; })[0];
            var card = el('article', 'free-shelf-card');
            card.append(el('h3', '', b.title + ' — ' + b.author));
            card.append(el('p', 'fine', 'Why read: ' + b.why));
            card.append(el('p', 'free-shelf-meta', b.stance + ' · pair with: ' +
              (pair ? pair.title + ' (' + pair.author + ')' : b.pair) + ' · ask: ' + b.question));
            card.append(el('p', 'fine', AI_ROUTE));
            var btn = el('button', 'secondary', want.indexOf(b.id) >= 0 ? 'On my want-to-read list' : 'Want to read');
            btn.type = 'button'; btn.setAttribute('aria-pressed', want.indexOf(b.id) >= 0 ? 'true' : 'false');
            btn.onclick = function () { toggleWant(storage, b.id); drawAi(); };
            card.append(btn); list.append(card);
          });
        status.textContent = want.length + ' of ' + AI_READING.length + ' on your want-to-read list (this device only).';
      }
      filter.addEventListener('change', drawAi);
      wrap.append(filterLabel, status, list); drawAi();
      return wrap;
    }
    var intro = el('p', 'fine',
      'Legitimately free shelves only: public domain, openly licensed, ' +
      'library-card and official free tiers. Every card states its licence ' +
      'and cost; where either is unverified the card says verify/check at ' +
      'source instead of claiming free. Checked ' + CHECKED + '; entries older than ' + STALE_DAYS +
      ' days are flagged stale. Opening a site leaves the app.');
    panel.append(intro);
    panel.append(aiReadingSection());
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
    var checkAll = el('button', 'secondary', 'Check links on this page'); checkAll.type = 'button';
    controls.append(search, catSel, licSel, costSel, sortSel, dlLabel, naLabel, checkAll);
    panel.append(controls);
    var status = el('p', 'fine', ''); status.setAttribute('role', 'status');
    panel.append(status);
    var list = el('div', 'free-shelf-list');
    panel.append(list);
    var pager = el('div', 'free-shelf-controls');
    var prevBtn = el('button', 'secondary', '← Previous page'); prevBtn.type = 'button';
    var pageLabel = el('span', 'fine', '');
    var nextBtn = el('button', 'secondary', 'Next page →'); nextBtn.type = 'button';
    pager.append(prevBtn, pageLabel, nextBtn);
    panel.append(pager);
    var page = 1, currentRows = [];

    var checkState = {}; // id -> classifyCheck result
    function card(e) {
      var node = el('article', 'free-shelf-card');
      var head = el('div', 'free-shelf-head');
      head.append(el('h3', '', e.name));
      if (isStale(e, now)) head.append(el('span', 'free-shelf-badge free-shelf-badge-stale', 'Stale — re-check due'));
      node.append(head, el('p', 'fine', e.blurb));
      var meta = el('p', 'free-shelf-meta',
        e.category + ' · licence: ' + (e.licence === 'verify' ? 'verify at source' : e.licence) +
        ' · cost: ' + (e.cost === 'check' ? 'check at source' : e.cost) +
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
          // A pinned .epub must really be a zip (EPUB), sniffed from its
          // first bytes: the Android catalog proxy retypes every fetched
          // file application/octet-stream, so blob.type cannot tell an
          // HTML error page from a book. Its saved type is forced by
          // filename, not trusted from fetch.
          if (/\.epub$/i.test(e.file.filename)) {
            return blob.slice(0, 4).arrayBuffer().then(function (head) {
              var b = new Uint8Array(head);
              if (b.length < 4 || b[0] !== 0x50 || b[1] !== 0x4b ||
                  b[2] !== 0x03 || b[3] !== 0x04) {
                status.textContent = 'Not saved: the source did not return an EPUB file — what arrived is not a book (it may be a web page or an error). Nothing was saved; try the official site.';
                return null;
              }
              return save(new Blob([blob], { type: 'application/epub+zip' }));
            });
          }
          return save(blob);
          function save(toSave) {
            return root.ThingsDownloadBlob(toSave, e.file.filename).then(function () {
              status.textContent = (root.ThingsBookAndroid
                ? 'Saved ' + e.file.name + ' (' + e.file.licence + ') to your chosen location. '
                : 'Download started for ' + e.file.name + ' (' + e.file.licence + '). ') +
                'Add it to your library with “Add books” if you want it on your shelf.';
            }, function (err) {
              status.textContent = 'Not saved: ' + (err.message || err);
            });
          }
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

    function filtered() {
      return filterCatalogue(CATALOGUE, {
        query: search.value, category: catSel.value, licence: licSel.value,
        cost: costSel.value, sort: sortSel.value,
        downloadable: dlBox.checked, noAccount: naBox.checked
      });
    }
    function draw() {
      var rows = filtered();
      var view = paginate(rows, page, PAGE_SIZE);
      page = view.page; currentRows = view.rows;
      list.replaceChildren();
      if (!rows.length) list.append(el('p', 'fine', 'Nothing on the free shelf matches those filters.'));
      view.rows.forEach(function (e) { list.append(card(e)); });
      var from = rows.length ? (view.page - 1) * PAGE_SIZE + 1 : 0;
      var to = (view.page - 1) * PAGE_SIZE + view.rows.length;
      status.textContent = 'Showing ' + from + '–' + to + ' of ' + rows.length +
        ' matching (' + CATALOGUE.length + ' free places in all), ' + PAGE_SIZE + ' a page.';
      pageLabel.textContent = 'Page ' + view.page + ' of ' + view.pages;
      prevBtn.disabled = view.page <= 1;
      nextBtn.disabled = view.page >= view.pages;
    }
    prevBtn.onclick = function () { if (page > 1) { page--; draw(); } };
    nextBtn.onclick = function () { page++; draw(); };
    var searchTimer = null;
    search.addEventListener('input', function () {
      if (searchTimer) clearTimeout(searchTimer);
      searchTimer = setTimeout(function () { page = 1; draw(); }, SEARCH_DEBOUNCE_MS);
    });
    [catSel, licSel, costSel, sortSel, dlBox, naBox].forEach(function (n) {
      n.addEventListener('input', function () { page = 1; draw(); });
      n.addEventListener('change', function () { page = 1; draw(); });
    });
    checkAll.onclick = function () {
      var rows = currentRows.slice(); // this page only, never the whole catalogue
      checkAll.disabled = true;
      status.textContent = 'Checking links on this page (' + rows.length +
        '), ' + CHECK_CONCURRENCY + ' at a time…';
      runChecks(rows, checkLink, CHECK_CONCURRENCY, function (done, total) {
        status.textContent = 'Checking links on this page… ' + done + ' of ' + total;
      }).then(function () {
        checkAll.disabled = false; draw();
        var bad = rows.filter(function (e) { return checkState[e.id] && checkState[e.id].result === 'unreachable'; }).length;
        var unknown = rows.filter(function (e) { return !checkState[e.id] || checkState[e.id].result === 'unknown'; }).length;
        status.textContent = 'Link check done for this page: ' + (rows.length - bad - unknown) +
          ' reachable, ' + bad + ' unreachable, ' + unknown + ' unknown.';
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
    exportBtn.onclick = async function () {
      try {
        await root.ThingsDownloadBlob(
          new Blob([exportBookmarks(loadBookmarks(storage))], { type: 'application/json' }),
          'free-shelf-bookmarks.json');
        bmStatus.textContent = root.ThingsBookAndroid
          ? 'Bookmarks saved as JSON to your chosen location.'
          : 'Exported your bookmarks as JSON.';
      } catch (e) { bmStatus.textContent = 'Not saved: ' + (e.message || e); }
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
