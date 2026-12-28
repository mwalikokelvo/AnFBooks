'use strict';
/* Borrow, find & study — free-learning shelf.
   1. LibriVox borrow shelf: public catalogue API (no key, verified live)
      + per-book RSS chapter list; chapters download in-app with
      progress / pause / resume over Range requests through the same
      narrow /link-media route link-audio uses. LibriVox publishes no
      checksum, so the SHA-256 shown is computed on this device and
      labelled as such. Palace / Libby / Hoopla / cloudLibrary are
      MANUAL library-card routes: honest steps, opened in their own
      apps; this app never signs in, scrapes, or borrows for you.
   2. Book finder: mood / pace / length over your own shelf first, then
      Open Library public search. Original scoring; no Goodreads.
   3. Chapter summary: extractive sentence picking, always offline and
      labelled NOT AI. Optional own-key/local endpoint, labelled, using
      the same Tier A endpoint guard as Ask-about-this-book.
   4. Flashcard import: Anki text export (TSV/CSV) and Quizlet export
      text into a book's existing FSRS study cards, deduped with a
      receipt. .apkg is a zip+SQLite package; this app ships no SQLite
      reader, so .apkg is a labelled manual route (export as text). */
(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.ThingsFreeLearning = api;
})(typeof window !== 'undefined' ? window : globalThis, function () {
  const clean = (v, n) => String(v == null ? '' : v).replace(/\s+/g, ' ').trim().slice(0, n || 300);
  const MAX_CHAPTER_BYTES = 200 * 1024 * 1024;
  const CHUNK = 1024 * 1024;

  /* ---------- LibriVox (public API, no key) ---------- */
  const LV_FIELDS = '{id,title,authors,language,url_librivox,url_rss,totaltime,num_sections}';
  function librivoxSearchUrl(query) {
    const q = clean(query, 160);
    if (!q) throw Error('Enter a title.');
    return 'https://librivox.org/api/feed/audiobooks/?title=' + encodeURIComponent(q) +
      '&format=json&limit=20&fields=' + encodeURIComponent(LV_FIELDS);
  }
  function librivoxRssUrl(id) {
    return /^[1-9]\d{0,12}$/.test(String(id || '')) ? 'https://librivox.org/rss/' + id : '';
  }
  function parseLibrivox(json) {
    if (!json || !Array.isArray(json.books)) throw Error('catalog unavailable: invalid metadata');
    const books = [], seen = new Set();
    for (const b of json.books.slice(0, 20)) {
      const id = String((b && b.id) || '');
      if (!b || !clean(b.title) || !/^[1-9]\d{0,12}$/.test(id) || seen.has(id)) continue;
      // The chapter feed must be the canonical RSS for this exact id;
      // anything else is dropped, never followed.
      if (b.url_rss !== librivoxRssUrl(id)) continue;
      seen.add(id);
      books.push({
        source: 'librivox', id, title: clean(b.title),
        author: (Array.isArray(b.authors) ? b.authors.slice(0, 10)
          .map(a => a && [a.first_name, a.last_name].filter(v => typeof v === 'string')
            .map(v => clean(v, 100)).join(' ')).filter(Boolean).join('; ') : '') || 'Unknown author',
        language: clean(b.language, 40),
        totaltime: /^\d{1,3}:\d{2}:\d{2}$/.test(String(b.totaltime || '')) ? b.totaltime : '',
        sections: /^\d{1,4}$/.test(String(b.num_sections || '')) ? Number(b.num_sections) : 0,
        rssUrl: b.url_rss,
        note: 'LibriVox · public domain in the US; rights vary by country'
      });
    }
    return books;
  }
  const decodeEntities = s => String(s || '')
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"')
    .replace(/&#0?39;|&apos;/g, "'").replace(/&amp;/g, '&');
  /* Chapter list from the book's own LibriVox RSS. Only archive.org MP3
     enclosures are accepted; any other host/shape is dropped. */
  function parseRssChapters(xml) {
    const text = String(xml || '');
    if (/<!DOCTYPE|<!ENTITY/i.test(text)) throw Error('catalog unavailable');
    const chapters = [];
    for (const item of text.split(/<item[\s>]/).slice(1, 501)) {
      const enc = item.match(/<enclosure[^>]*\burl="([^"]+)"/i);
      const url = enc ? decodeEntities(enc[1]) : '';
      if (!/^https:\/\/(?:www\.)?archive\.org\/download\/[A-Za-z0-9][A-Za-z0-9._-]{0,120}\/[A-Za-z0-9][A-Za-z0-9._-]{0,160}\.mp3$/.test(url)) continue;
      const title = clean(decodeEntities((item.match(/<title>([\s\S]*?)<\/title>/i) || [])[1] || ''), 200);
      chapters.push({ title: title || 'Chapter ' + (chapters.length + 1), url });
    }
    return chapters;
  }

  /* In-app chapter download with progress, pause and resume.
     state = {parts:[Uint8Array], received, total}; pass the same state
     back in to resume exactly where it paused. fetchImpl(url, {headers,
     signal}) must resolve to a Response-like {status, headers.get,
     arrayBuffer}. The URL handed to fetchImpl is the same-origin
     /link-media route, never a reroute to the publisher's site. */
  async function downloadChapter({ url, fetchImpl, state, onProgress, shouldPause } = {}) {
    if (!/^https:\/\/(?:www\.)?archive\.org\/download\/[A-Za-z0-9][A-Za-z0-9._-]{0,120}\/[A-Za-z0-9][A-Za-z0-9._-]{0,160}\.mp3$/.test(String(url || ''))) {
      throw Error('That chapter link is not a supported LibriVox archive file.');
    }
    const st = state || { parts: [], received: 0, total: 0 };
    const route = '/link-media?url=' + encodeURIComponent(url);
    while (!st.total || st.received < st.total) {
      if (shouldPause && shouldPause()) return { done: false, state: st };
      const end = st.received + CHUNK - 1;
      const res = await fetchImpl(route, { headers: { Range: 'bytes=' + st.received + '-' + end } });
      if (res.status === 416 && st.received > 0) { st.total = st.received; break; }
      if (res.status !== 206 && res.status !== 200) throw Error('download failed (' + res.status + ')');
      const range = res.headers.get('content-range') || '';
      const m = range.match(/\/(\d+)\s*$/);
      if (m) st.total = Number(m[1]);
      const bytes = new Uint8Array(await res.arrayBuffer());
      if (!bytes.length) { if (st.total && st.received < st.total) throw Error('download stalled before the chapter finished'); st.total = st.received; break; }
      if (res.status === 200 && st.received > 0) {
        // Server ignored Range and sent the whole file: restart from it
        // rather than stitching a corrupt copy.
        st.parts = [bytes]; st.received = bytes.length; st.total = bytes.length;
      } else {
        st.parts.push(bytes); st.received += bytes.length;
        if (res.status === 200) st.total = st.received;
      }
      if (st.received > MAX_CHAPTER_BYTES) throw Error('That chapter is over the 200 MB in-app limit.');
      if (onProgress) onProgress({ received: st.received, total: st.total });
      if (bytes.length < CHUNK && !st.total) st.total = st.received;
    }
    const out = new Uint8Array(st.received);
    let at = 0;
    for (const p of st.parts) { out.set(p, at); at += p.length; }
    return { done: true, state: st, bytes: out };
  }
  async function sha256Hex(bytes, subtle) {
    const digest = await (subtle || crypto.subtle).digest('SHA-256', bytes);
    return [...new Uint8Array(digest)].map(b => b.toString(16).padStart(2, '0')).join('');
  }

  /* Manual library-card routes. Labelled manual in the UI: borrowing
     happens in that service's own app with the user's library card. */
  const MANUAL_ROUTES = [
    { id: 'palace', name: 'Palace', url: 'https://thepalaceproject.org/',
      steps: ['Install the Palace app (free, from your public library).', 'Add your library and sign in with your library card there.', 'Borrow the ebook or audiobook in Palace; it stays in that app.'] },
    { id: 'libby', name: 'Libby (OverDrive)', url: 'https://libbyapp.com/',
      steps: ['Install Libby and add your library card there.', 'Search, borrow or place a hold in Libby.', 'Read or listen in Libby, or send Kindle books from Libby.'] },
    { id: 'hoopla', name: 'Hoopla', url: 'https://www.hoopladigital.com/',
      steps: ['Create a Hoopla account with your library card on Hoopla.', 'Borrow instantly where your library offers it (monthly limits apply).', 'Read, listen or watch in the Hoopla app.'] },
    { id: 'cloudlibrary', name: 'cloudLibrary', url: 'https://www.cloudlibrary.com/',
      steps: ['Install cloudLibrary and sign in with your library card there.', 'Borrow or hold titles in cloudLibrary.', 'Read or listen in that app; loans return themselves.'] }
  ];

  /* ---------- Book finder (own shelf + Open Library) ---------- */
  const MOODS = {
    cozy: { label: 'Cozy', subjects: ['cozy mysteries', 'comfort', 'friendship'], words: ['cozy', 'gentle', 'warm', 'village', 'tea', 'home'] },
    thrilling: { label: 'Thrilling', subjects: ['thrillers', 'suspense', 'mystery'], words: ['thriller', 'suspense', 'mystery', 'danger', 'secret'] },
    thoughtful: { label: 'Thoughtful', subjects: ['philosophy', 'essays', 'ethics'], words: ['philosophy', 'essays', 'meaning', 'ethics', 'wisdom'] },
    joyful: { label: 'Joyful', subjects: ['humor', 'comedy', 'happiness'], words: ['humor', 'funny', 'comedy', 'joy', 'laughter'] },
    moving: { label: 'Moving', subjects: ['grief', 'family', 'memoir'], words: ['grief', 'family', 'memoir', 'loss', 'love', 'hope'] },
    adventurous: { label: 'Adventurous', subjects: ['adventure', 'travel', 'exploration'], words: ['adventure', 'journey', 'quest', 'travel', 'sea'] },
    learning: { label: 'Learning something new', subjects: ['science', 'history', 'biography'], words: ['science', 'history', 'how', 'guide', 'biography'] },
    spiritual: { label: 'Spiritual', subjects: ['spirituality', 'prayer', 'saints'], words: ['prayer', 'saint', 'spiritual', 'faith', 'god', 'soul'] }
  };
  const LENGTHS = { short: [0, 200], medium: [200, 450], long: [450, Infinity] };
  function scoreBook(book, { mood, pace, length } = {}) {
    const reasons = [];
    let score = 0;
    const hay = [book.title, book.author, ...(book.tags || []), ...(book.subjects || [])]
      .join(' ').toLowerCase();
    const m = MOODS[mood];
    if (m) for (const w of m.words) if (hay.includes(w)) { score += 3; reasons.push('matches “' + w + '”'); break; }
    const pages = Number(book.pages) || 0;
    if (length && LENGTHS[length]) {
      const [lo, hi] = LENGTHS[length];
      if (pages && pages >= lo && pages < hi) { score += 2; reasons.push(pages + ' pages — ' + length); }
      else if (!pages) reasons.push('length unknown');
    }
    if (pace === 'gentle' && pages && pages < 300) { score += 1; reasons.push('gentle pace'); }
    if (pace === 'page-turner' && /thriller|mystery|suspense|adventure/.test(hay)) { score += 1; reasons.push('page-turner signs'); }
    if (book.status === 'unread' || !book.status) score += 1;
    if (Number(book.rating) >= 4) { score += 1; reasons.push('you rated it highly'); }
    return { score, reasons };
  }
  function findOnShelf(books, prefs) {
    return (Array.isArray(books) ? books : [])
      .filter(b => b && b.title && b.status !== 'finished')
      .map(b => ({ book: b, ...scoreBook(b, prefs) }))
      .sort((a, b) => b.score - a.score || String(a.book.title).localeCompare(String(b.book.title)))
      .slice(0, 8);
  }
  const OL_FINDER_FIELDS = 'key,title,author_name,number_of_pages_median,subject,ebook_access,first_publish_year';
  function openLibraryFinderUrl({ mood, length } = {}) {
    const m = MOODS[mood] || MOODS.cozy;
    const subject = m.subjects[0];
    const q = 'subject:"' + subject + '"';
    return 'https://openlibrary.org/search.json?q=' + encodeURIComponent(q) +
      '&page=1&limit=20&fields=' + OL_FINDER_FIELDS;
  }
  function parseFinderResults(json, prefs) {
    const docs = Array.isArray(json && json.docs) ? json.docs : [];
    return docs.slice(0, 20).map(d => {
      const book = {
        title: clean(d && d.title), author: (Array.isArray(d && d.author_name) ? d.author_name.map(v => clean(v)).filter(Boolean).join('; ') : '') || 'Unknown author',
        pages: Number.isInteger(d && d.number_of_pages_median) ? d.number_of_pages_median : 0,
        subjects: (Array.isArray(d && d.subject) ? d.subject.slice(0, 6).map(v => clean(v, 60)) : []),
        year: Number.isInteger(d && d.first_publish_year) ? String(d.first_publish_year) : '',
        access: clean(d && d.ebook_access, 20)
      };
      return { book, ...scoreBook(book, prefs) };
    }).filter(r => r.book.title)
      .sort((a, b) => b.score - a.score).slice(0, 8);
  }

  /* ---------- Chapter summary: extractive, offline, not AI ---------- */
  const STOP = new Set('the a an and or of to in is was were are be been it its this that with as at by for on from who what when where why how which did does do had has have he she they his her their him them you your i me my we our not but so if then than too very can will would there here about into over after before'.split(' '));
  function summarizeExtractive(text, { sentences = 5 } = {}) {
    const plain = String(text || '').replace(/\s+/g, ' ').trim();
    const all = (plain.match(/[^.!?…]+[.!?…]+["'”’)]?\s*/g) || [])
      .map(s => s.trim()).filter(s => s.length >= 25);
    if (!all.length) return { summary: [], label: 'Extractive summary (not AI)', note: 'Not enough chapter text to summarize yet.' };
    const freq = new Map();
    for (const w of plain.toLowerCase().match(/[\p{L}\p{N}']+/gu) || []) {
      if (w.length > 2 && !STOP.has(w)) freq.set(w, (freq.get(w) || 0) + 1);
    }
    const scored = all.map((s, i) => {
      const words = [...new Set(s.toLowerCase().match(/[\p{L}\p{N}']+/gu) || [])]
        .filter(w => freq.has(w));
      const score = words.reduce((n, w) => n + Math.log(1 + freq.get(w)), 0) / Math.sqrt(s.length)
        + (i < 3 ? 0.35 : 0) + (i >= all.length - 2 ? 0.15 : 0);
      return { s, i, score };
    });
    const picked = scored.sort((a, b) => b.score - a.score)
      .slice(0, Math.max(1, Math.min(sentences, all.length)))
      .sort((a, b) => a.i - b.i).map(x => x.s);
    return {
      summary: picked,
      label: 'Extractive summary (not AI) — key sentences picked on this device, works offline',
      note: picked.length + ' of ' + all.length + ' sentences, in chapter order.'
    };
  }

  /* ---------- Flashcard import (Anki text / Quizlet export) ---------- */
  function stripHtml(s) {
    return String(s || '')
      .replace(/<br\s*\/?>/gi, '\n').replace(/<\/(p|div|li)>/gi, '\n')
      .replace(/<[^>]+>/g, '')
      .replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
      .replace(/&quot;/g, '"').replace(/&#0?39;|&apos;/g, "'").replace(/&amp;/g, '&')
      .replace(/[ \t]+\n/g, '\n').trim();
  }
  function parseDelimited(text, sep) {
    const rows = [];
    let row = [], field = '', quoted = false;
    const src = String(text || '');
    for (let i = 0; i < src.length; i++) {
      const c = src[i];
      if (quoted) {
        if (c === '"') { if (src[i + 1] === '"') { field += '"'; i++; } else quoted = false; }
        else field += c;
      } else if (c === '"' && field === '') quoted = true;
      else if (c === sep) { row.push(field); field = ''; }
      else if (c === '\n' || c === '\r') {
        if (c === '\r' && src[i + 1] === '\n') i++;
        row.push(field); field = ''; rows.push(row); row = [];
      } else field += c;
    }
    if (field !== '' || row.length) { row.push(field); rows.push(row); }
    return rows;
  }
  /* Returns {cards:[{front,back,tags}], format, skipped}. Throws a plain
     manual-route message for .apkg (zip+SQLite, no reader shipped). */
  function parseFlashcards(text, filename) {
    const name = String(filename || '').toLowerCase();
    if (name.endsWith('.apkg') || String(text || '').startsWith('PK\x03\x04')) {
      throw Error('Manual step: .apkg packages need Anki itself here — in Anki choose File → Export → “Notes in Plain Text”, then import that file. Nothing was imported.');
    }
    let src = String(text || '').replace(/^\uFEFF/, '');
    let sep = null, format = 'quizlet';
    const lines = src.split(/\r?\n/);
    const body = [];
    for (const line of lines) {
      const head = line.match(/^#(separator|html|tags column|notetype column|deck column):\s*(.+)$/i);
      if (head) {
        format = 'anki-text';
        if (/separator/i.test(head[1])) {
          const v = head[2].trim().toLowerCase();
          sep = v === 'tab' ? '\t' : v === 'comma' ? ',' : v === 'semicolon' ? ';' : v === 'pipe' ? '|' : sep;
        }
        continue;
      }
      if (line.startsWith('#')) continue;
      body.push(line);
    }
    src = body.join('\n');
    if (!sep) {
      const first = body.find(l => l.trim()) || '';
      sep = first.includes('\t') ? '\t' : first.includes(',') ? ',' : '\t';
      if (sep === ',' && name.endsWith('.csv')) format = 'csv';
    }
    const rows = parseDelimited(src, sep);
    const cards = [];
    let skipped = 0;
    for (const row of rows.slice(0, 5000)) {
      let front = stripHtml(row[0] || ''), back = stripHtml(row[1] || '');
      const tags = stripHtml(row[2] || '').split(/\s+/).filter(Boolean).slice(0, 12);
      // Anki cloze {{c1::answer::hint}} → this app's {{hidden}} shape.
      const cloze = front.match(/\{\{c\d+::([\s\S]+?)(?:::([\s\S]+?))?\}\}/);
      if (cloze) {
        if (!back) back = stripHtml(cloze[1]);
        front = front.replace(/\{\{c\d+::([\s\S]+?)(?:::([\s\S]+?))?\}\}/g,
          (m, answer, hint) => '{{' + stripHtml(hint || answer) + '}}');
      }
      front = front.slice(0, 5000); back = back.slice(0, 10000);
      if (!front || !back) { if (front || back) skipped++; continue; }
      cards.push({ front, back, tags });
    }
    if (rows.length > 5000) skipped += rows.length - 5000;
    return { cards, format, skipped };
  }
  const cardKey = front => String(front || '').toLowerCase().replace(/\s+/g, ' ').trim();
  function dedupeImport(existing, incoming, cap = 1000) {
    const seen = new Set((existing || []).map(c => cardKey(c && c.front)));
    const added = [];
    let duplicates = 0, overCap = 0;
    for (const card of incoming || []) {
      const k = cardKey(card.front);
      if (seen.has(k)) { duplicates++; continue; }
      if ((existing || []).length + added.length >= cap) { overCap++; continue; }
      seen.add(k); added.push(card);
    }
    return { added, duplicates, overCap };
  }

  const api = {
    librivoxSearchUrl, librivoxRssUrl, parseLibrivox, parseRssChapters,
    downloadChapter, sha256Hex, MANUAL_ROUTES,
    MOODS, scoreBook, findOnShelf, openLibraryFinderUrl, parseFinderResults,
    summarizeExtractive, parseFlashcards, dedupeImport, cardKey
  };
  if (typeof document !== 'undefined') buildUi(api);
  return api;

  /* ---------------- UI (browser only) ---------------- */
  function buildUi(core) {
    const q = id => document.getElementById(id);
    const dialog = el('dialog', 'sanctuary-dialog discovery-dialog');
    dialog.id = 'free-learning-dialog';
    const close = el('button', 'secondary', 'Close'); close.type = 'button';
    close.onclick = () => clear();
    const heading = el('div', 'dialog-heading');
    heading.append(el('h2', '', 'Borrow, find & study'), close);
    const help = el('p', 'fine', 'Free legal borrowing, a mood-based book finder, an offline chapter summary, and flashcard import. LibriVox chapters download here in the app. Library-card services are manual routes in their own apps — this app never signs in for you.');
    const consentLabel = el('label', 'catalog-consent');
    const consent = el('input'); consent.type = 'checkbox';
    consentLabel.append(consent, document.createTextNode(' Allow catalog connections for this visit (LibriVox / Open Library)'));
    const tabs = el('div', 'catalog-sources');
    const panes = {};
    const status = el('p', 'fine'); status.setAttribute('role', 'status');
    dialog.append(heading, help, consentLabel, tabs);
    for (const [id, label] of [['borrow', 'Borrow shelf'], ['find', 'Book finder'], ['summary', 'Chapter summary'], ['cards', 'Flashcard import']]) {
      const b = el('button', 'secondary', label); b.type = 'button'; b.dataset.tab = id;
      b.onclick = () => show(id); tabs.append(b);
      const pane = el('section', ''); pane.hidden = true;
      panes[id] = pane; dialog.append(pane);
    }
    dialog.append(status);
    document.body.append(dialog);
    let epoch = 0, controller = null, download = null;
    function show(id) {
      for (const [k, pane] of Object.entries(panes)) pane.hidden = k !== id;
      tabs.querySelectorAll('button').forEach(b => {
        b.classList.toggle('primary', b.dataset.tab === id);
        b.setAttribute('aria-pressed', b.dataset.tab === id ? 'true' : 'false');
      });
    }
    function clear() {
      epoch++; controller?.abort(); controller = null;
      if (download) download.paused = true;
      consent.checked = false; status.textContent = '';
      if (dialog.open) dialog.close();
    }
    dialog.addEventListener('close', () => { if (!dialog.open) clear(); });
    dialog.addEventListener('cancel', e => { e.preventDefault(); clear(); });
    consent.onchange = () => { if (!consent.checked) { epoch++; controller?.abort(); } };
    async function catalogText(url) {
      if (!consent.checked) throw Error('Allow catalog connections first. Nothing has been sent.');
      controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 45000);
      let res;
      try {
        res = await fetch('/catalog?url=' + encodeURIComponent(url),
          { signal: controller.signal, credentials: 'omit', cache: 'no-store', referrerPolicy: 'no-referrer' });
      } finally { clearTimeout(timer); }
      if (!res.ok) throw Error('catalog unavailable ' + res.status);
      const text = await res.text();
      if (text.length > 2 * 1024 * 1024) throw Error('catalog response too large');
      return text;
    }
    const ownerOk = owner => typeof key !== 'undefined' && key === owner && dialog.open;

    /* --- Borrow shelf --- */
    const borrowForm = el('form', 'catalog-search');
    const borrowInput = el('input'); borrowInput.type = 'search'; borrowInput.maxLength = 160;
    borrowInput.placeholder = 'LibriVox audiobook title';
    borrowInput.setAttribute('aria-label', 'Search LibriVox by audiobook title');
    const borrowSearch = el('button', 'primary', 'Search LibriVox'); borrowSearch.type = 'submit';
    borrowForm.append(borrowInput, borrowSearch);
    const borrowResults = el('div', 'catalog-results');
    const manual = el('div', 'catalog-results');
    manual.append(el('h3', '', 'Your library card (manual routes)'),
      el('p', 'fine', 'Manual: these borrow in their own app with your library card. This app does not sign in, hold, or download from them.'));
    for (const route of core.MANUAL_ROUTES) {
      const row = el('article', 'catalog-result');
      row.append(el('h3', '', route.name + ' — manual'));
      const ol = el('ol', 'fine');
      for (const step of route.steps) ol.append(el('li', '', step));
      const link = el('a', 'secondary catalog-borrow', 'Open ' + route.name);
      link.href = route.url; link.target = '_blank'; link.rel = 'noopener noreferrer';
      row.append(ol, link); manual.append(row);
    }
    panes.borrow.append(borrowForm, borrowResults, manual);
    borrowForm.onsubmit = async e => {
      e.preventDefault();
      const owner = key, id = ++epoch;
      status.textContent = 'Searching LibriVox…'; borrowResults.replaceChildren();
      try {
        const found = core.parseLibrivox(JSON.parse(await catalogText(core.librivoxSearchUrl(borrowInput.value))));
        if (!ownerOk(owner) || id !== epoch) return;
        if (!found.length) { status.textContent = 'No matching LibriVox audiobooks. Try the exact title.'; return; }
        status.textContent = found.length + ' LibriVox audiobook(s). Pick one to see its chapters.';
        for (const book of found) {
          const row = el('article', 'catalog-result');
          row.append(el('h3', '', book.title),
            el('p', 'fine', book.author),
            el('p', 'fine', [book.language, book.totaltime && ('length ' + book.totaltime),
              book.sections && (book.sections + ' chapters')].filter(Boolean).join(' · ')),
            el('p', 'fine', book.note));
          const chaptersBtn = el('button', 'secondary', 'Chapters — download in app');
          chaptersBtn.type = 'button';
          chaptersBtn.onclick = () => showChapters(book, row);
          row.append(chaptersBtn); borrowResults.append(row);
        }
      } catch (err) { if (ownerOk(owner) && id === epoch) status.textContent = plain(err); }
    };
    async function showChapters(book, row) {
      const owner = key, id = ++epoch;
      status.textContent = 'Loading chapters for ' + book.title + '…';
      try {
        const chapters = core.parseRssChapters(await catalogText(book.rssUrl));
        if (!ownerOk(owner) || id !== epoch) return;
        status.textContent = chapters.length + ' chapter(s). One tap starts the download here in the app — no trip to a website.';
        const list = el('div', 'catalog-results');
        chapters.forEach((chapter, i) => {
          const line = el('article', 'catalog-result');
          line.append(el('p', '', (i + 1) + '. ' + chapter.title));
          const bar = el('progress', 'import-progress'); bar.max = 1; bar.value = 0; bar.hidden = true;
          const note = el('p', 'fine');
          const start = el('button', 'secondary', 'Download chapter in app'); start.type = 'button';
          const pause = el('button', 'secondary', 'Pause'); pause.type = 'button'; pause.hidden = true;
          start.onclick = () => runDownload(chapter, { bar, note, start, pause });
          pause.onclick = () => { if (download) download.paused = true; };
          line.append(bar, note, start, pause); list.append(line);
        });
        row.append(list);
      } catch (err) { if (ownerOk(owner) && id === epoch) status.textContent = plain(err); }
    }
    async function runDownload(chapter, ui) {
      if (!consent.checked) { status.textContent = 'Allow catalog connections first. Nothing has been sent.'; return; }
      if (download && download.running) { status.textContent = 'Finish or pause the current chapter download first.'; return; }
      const state = (download && download.url === chapter.url) ? download.state : null;
      download = { url: chapter.url, state, paused: false, running: true };
      ui.start.disabled = true; ui.pause.hidden = false; ui.bar.hidden = false;
      ui.note.textContent = state ? 'Resuming…' : 'Downloading in app…';
      try {
        const result = await core.downloadChapter({
          url: chapter.url, state,
          fetchImpl: (route, opts) => fetch(route, { ...opts, credentials: 'omit', cache: 'no-store', referrerPolicy: 'no-referrer' }),
          shouldPause: () => download.paused,
          onProgress: ({ received, total }) => {
            ui.bar.value = total ? received / total : 0;
            ui.note.textContent = 'Downloaded ' + mb(received) + (total ? ' of ' + mb(total) : '') + ' in app.';
          }
        });
        download.state = result.state;
        if (!result.done) {
          ui.note.textContent = 'Paused at ' + mb(result.state.received) + '. Tap Download to resume from there.';
          ui.start.textContent = 'Resume download in app';
          return;
        }
        const sha = await core.sha256Hex(result.bytes);
        const blob = new Blob([result.bytes], { type: 'audio/mpeg' });
        const a = el('a'); a.href = URL.createObjectURL(blob);
        a.download = chapter.url.split('/').pop();
        document.body.append(a); a.click(); a.remove();
        setTimeout(() => URL.revokeObjectURL(a.href), 60000);
        ui.note.textContent = 'Saved ' + a.download + ' (' + mb(result.bytes.length) + '). SHA-256 computed on this device (LibriVox publishes no checksum): ' + sha.slice(0, 16) + '…';
        ui.start.textContent = 'Download again in app';
        download = null;
      } catch (err) {
        ui.note.textContent = plain(err) + ' Partial download kept — tap Download to resume.';
        ui.start.textContent = 'Resume download in app';
      } finally {
        if (download) download.running = false;
        ui.start.disabled = false; ui.pause.hidden = true;
      }
    }
    const mb = n => (n / 1048576).toFixed(1) + ' MB';
    const plain = err => /allow catalog/i.test(String(err && err.message)) ? err.message
      : /cancel|abort/i.test(String(err && err.message)) ? 'Request cancelled. Your library was not changed.'
      : 'Could not reach that catalog. Check your connection and try again.';

    /* --- Book finder --- */
    const moodSel = select('Mood', Object.entries(core.MOODS).map(([v, m]) => [v, m.label]));
    const paceSel = select('Pace', [['any', 'Any pace'], ['gentle', 'Gentle'], ['page-turner', 'Page-turner']]);
    const lengthSel = select('Length', [['any', 'Any length'], ['short', 'Short (under 200 pages)'], ['medium', 'Medium (200–450)'], ['long', 'Long (450+)']]);
    const findBtn = el('button', 'primary', 'Find a book'); findBtn.type = 'button';
    const findResults = el('div', 'catalog-results');
    panes.find.append(el('p', 'fine', 'Your own shelf first — no account, nothing sent. Open Library suggestions need the catalog consent above.'),
      moodSel.wrap, paceSel.wrap, lengthSel.wrap, findBtn, findResults);
    findBtn.onclick = async () => {
      const prefs = { mood: moodSel.input.value, pace: paceSel.input.value,
        length: lengthSel.input.value === 'any' ? '' : lengthSel.input.value };
      findResults.replaceChildren(el('h3', '', 'From your shelf'));
      const mine = core.findOnShelf(typeof books !== 'undefined' ? books : [], prefs);
      if (!mine.length) findResults.append(el('p', 'fine', 'Nothing unread on your shelf yet.'));
      for (const r of mine) {
        const row = el('article', 'catalog-result');
        row.append(el('h3', '', r.book.title), el('p', 'fine', r.book.author || ''),
          el('p', 'fine', r.reasons.join(' · ') || 'on your shelf'));
        findResults.append(row);
      }
      if (!consent.checked) {
        findResults.append(el('p', 'fine', 'Allow catalog connections above to also see Open Library suggestions.'));
        return;
      }
      const owner = key, id = ++epoch;
      try {
        const json = JSON.parse(await catalogText(core.openLibraryFinderUrl(prefs)));
        if (!ownerOk(owner) || id !== epoch) return;
        findResults.append(el('h3', '', 'Open Library suggestions'));
        for (const r of core.parseFinderResults(json, prefs)) {
          const row = el('article', 'catalog-result');
          row.append(el('h3', '', r.book.title), el('p', 'fine', r.book.author),
            el('p', 'fine', [r.book.pages && (r.book.pages + ' pages'), r.book.year,
              r.book.access === 'public' ? 'public-domain scan' : r.book.access === 'borrowable' ? 'borrowable on Open Library' : '']
              .filter(Boolean).join(' · ')),
            el('p', 'fine', r.reasons.join(' · ')));
          findResults.append(row);
        }
      } catch (err) { if (ownerOk(owner) && id === epoch) status.textContent = plain(err); }
    };
    function select(label, options) {
      const wrap = el('label', '', label + ' ');
      const input = el('select');
      for (const [v, text] of options) { const o = el('option', '', text); o.value = v; input.append(o); }
      wrap.append(input);
      return { wrap, input };
    }

    /* --- Chapter summary --- */
    const summaryText = el('textarea');
    summaryText.rows = 8; summaryText.maxLength = 200000;
    summaryText.placeholder = 'Paste a chapter, or open a book first and tap “Use current chapter”.';
    summaryText.setAttribute('aria-label', 'Chapter text to summarize');
    const useChapter = el('button', 'secondary', 'Use current chapter'); useChapter.type = 'button';
    useChapter.onclick = () => {
      const node = q('reader-content');
      const text = node ? node.textContent.trim() : '';
      summaryText.value = text.slice(0, 200000);
      status.textContent = text ? 'Current chapter loaded.' : 'Open a book chapter first, or paste text.';
    };
    const summarizeBtn = el('button', 'primary', 'Summarize offline (extractive, not AI)');
    summarizeBtn.type = 'button';
    const summaryOut = el('div', 'catalog-results');
    const byok = el('details');
    byok.append(el('summary', '', 'Optional: your own key / local endpoint (labelled AI)'));
    const endpoint = el('input'); endpoint.type = 'url';
    endpoint.placeholder = 'https://api.groq.com/openai/v1/chat/completions';
    endpoint.setAttribute('aria-label', 'Your endpoint');
    const model = el('input'); model.type = 'text'; model.placeholder = 'Model name';
    model.setAttribute('aria-label', 'Model name');
    const apiKey = el('input'); apiKey.type = 'password'; apiKey.autocomplete = 'off';
    apiKey.placeholder = 'Your key (never stored)'; apiKey.setAttribute('aria-label', 'Your key, never stored');
    const aiBtn = el('button', 'secondary', 'Summarize with my endpoint (AI)'); aiBtn.type = 'button';
    byok.append(el('p', 'fine', 'Only with your own key, only to a Tier A provider (Groq, Cerebras, OpenRouter with training opt-out on) or your own loopback gateway. Chapter text is sent only when you tap this. Your key is never stored.'),
      endpoint, model, apiKey, aiBtn);
    panes.summary.append(summaryText, useChapter, summarizeBtn, summaryOut, byok);
    summarizeBtn.onclick = () => {
      const r = core.summarizeExtractive(summaryText.value);
      summaryOut.replaceChildren(el('p', 'fine', r.label), el('p', 'fine', r.note),
        ...r.summary.map(s => el('p', '', s)));
    };
    aiBtn.onclick = async () => {
      const guard = window.ThingsAskBook && window.ThingsAskBook.checkEndpoint(endpoint.value);
      if (!guard || !guard.ok) { status.textContent = guard ? guard.reason : 'Endpoint check unavailable.'; return; }
      if (!summaryText.value.trim()) { status.textContent = 'Add chapter text first.'; return; }
      status.textContent = 'Asking your endpoint…';
      try {
        const res = await fetch(guard.url, {
          method: 'POST', credentials: 'omit', referrerPolicy: 'no-referrer',
          headers: { 'Content-Type': 'application/json', ...(apiKey.value ? { Authorization: 'Bearer ' + apiKey.value } : {}) },
          body: JSON.stringify({ model: model.value || 'default', messages: [
            { role: 'system', content: 'Summarize this chapter faithfully in a short paragraph plus key points. Do not invent.' },
            { role: 'user', content: summaryText.value.slice(0, 60000) }] })
        });
        if (!res.ok) throw Error('endpoint ' + res.status);
        const json = await res.json();
        const text = json && json.choices && json.choices[0] && json.choices[0].message
          && json.choices[0].message.content;
        if (!text) throw Error('empty answer');
        summaryOut.replaceChildren(
          el('p', 'fine', 'AI summary from your own endpoint (' + new URL(guard.url).hostname + ') — check it against the chapter.'),
          el('p', '', String(text).slice(0, 20000)));
        status.textContent = '';
      } catch { status.textContent = 'Your endpoint did not answer. The offline extractive summary still works.'; }
      finally { apiKey.value = ''; }
    };

    /* --- Flashcard import --- */
    const bookSel = select('Add cards to book', []);
    const fileInput = el('input'); fileInput.type = 'file';
    fileInput.accept = '.txt,.tsv,.csv,.apkg';
    fileInput.setAttribute('aria-label', 'Anki text export or Quizlet export file');
    const paste = el('textarea'); paste.rows = 6; paste.maxLength = 2000000;
    paste.placeholder = '…or paste Quizlet export text here (term ⇥ definition per line)';
    paste.setAttribute('aria-label', 'Paste flashcard export text');
    const importBtn = el('button', 'primary', 'Import flashcards'); importBtn.type = 'button';
    const receipt = el('p', 'fine'); receipt.setAttribute('role', 'status');
    panes.cards.append(
      el('p', 'fine', 'Anki: File → Export → “Notes in Plain Text”. Quizlet: Export → copy the text, or save it as .txt. Cards join the book’s existing study cards (FSRS), duplicates are skipped. .apkg is manual: export as text in Anki first — this app has no SQLite reader.'),
      bookSel.wrap, fileInput, paste, importBtn, receipt);
    function refreshBooks() {
      bookSel.input.replaceChildren();
      for (const b of (typeof books !== 'undefined' ? books : [])) {
        const o = el('option', '', b.title); o.value = b.id; bookSel.input.append(o);
      }
    }
    importBtn.onclick = async () => {
      try {
        const book = (typeof books !== 'undefined' ? books : []).find(b => b.id === bookSel.input.value);
        if (!book) throw Error('Add a book first — cards live with a book.');
        let text = paste.value, name = 'pasted.txt';
        const file = fileInput.files && fileInput.files[0];
        if (file) {
          if (file.size > 16 * 1024 * 1024) throw Error('That export is over 16 MB.');
          name = file.name; text = await file.text();
        }
        if (!text.trim()) throw Error('Choose an export file or paste Quizlet text.');
        const parsed = core.parseFlashcards(text, name);
        const existing = book.flashcards || [];
        const { added, duplicates, overCap } = core.dedupeImport(existing, parsed.cards, 1000);
        if (added.length) {
          const now = Date.now();
          await updateBook(book.id, { flashcards: [...existing, ...added.map(c => ({
            id: crypto.randomUUID(), front: c.front, back: c.back,
            location: 'imported', created: now,
            schedule: FSRS.createEmptyCard(new Date()), reviews: []
          }))] });
        }
        receipt.textContent = 'Import receipt (' + parsed.format + '): ' + added.length + ' added, '
          + duplicates + ' duplicates skipped, ' + parsed.skipped + ' rows skipped'
          + (overCap ? ', ' + overCap + ' over the 1000-card book cap' : '')
          + '. Cards are due in Daily recall.';
        paste.value = ''; fileInput.value = '';
      } catch (err) { receipt.textContent = String((err && err.message) || err); }
    };

    show('borrow');
    api.clear = clear;
    api.open = () => {
      if (typeof key === 'undefined' || !key) return;
      refreshBooks(); show('borrow'); dialog.showModal(); borrowInput.focus();
    };
  }
});
