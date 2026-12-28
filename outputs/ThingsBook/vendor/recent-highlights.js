'use strict';
/* Recent highlights across the library + tag a book by voice.
   Recent highlights: every book's saved passages (book.highlights[],
   the reader's real store) in one newest-first list; tapping one opens
   that book at that passage. Nothing is invented: a highlight with no
   passage and no note is left out, an unreadable date sorts last and
   is labelled as undated, and an empty library says so.
   Voice tagging: say (or type, where speech recognition is absent —
   the panel says which) "tag Dune as sci-fi" or "add tag sci-fi to
   Dune". The tag is written through the real updateBook path and the
   receipt is shown only after the saved book really carries it; an
   ambiguous title, a duplicate tag, or a failed save says so plainly
   and changes nothing. Lazy-loaded on first library render. */
(function (root) {
  const MAX_TAG = 40;
  const cleanTag = v => String(v == null ? '' : v)
    .replace(/[\u0000-\u001f\u007f<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, MAX_TAG).trim();
  const when = h => {
    const t = Number(h && h.created);
    return Number.isFinite(t) && t > 0 ? t : 0;
  };
  /* Newest first across every book. Ties break by book title then
     passage text so the order is stable, never random. */
  function recentList(bookList, limit) {
    const cap = Math.max(1, Math.min(100, Math.floor(Number(limit)) || 8));
    const out = [];
    for (const book of bookList || []) {
      if (!book || typeof book !== 'object' || typeof book.title !== 'string') continue;
      for (const h of book.highlights || []) {
        if (!h || typeof h !== 'object') continue;
        const text = String(h.text || '').trim(), note = String(h.note || '').trim();
        if (!text && !note) continue;
        out.push({ book, highlight: h, text, note, created: when(h) });
      }
    }
    out.sort((a, b) => b.created - a.created ||
      String(a.book.title || '').localeCompare(String(b.book.title || '')) ||
      a.text.localeCompare(b.text));
    return { items: out.slice(0, cap), total: out.length };
  }
  function spokenRecent(bookList, limit) {
    const { items, total } = recentList(bookList, limit);
    if (!total) return 'No highlights yet. Open a book and highlight a passage to save one.';
    const quote = t => { const s = String(t || '').trim(); return s ? '"' + s.slice(0, 60) + (s.length > 60 ? '…' : '') + '"' : ''; };
    const list = items.map(i => (quote(i.text) || 'note: ' + quote(i.note)) +
      ' in ' + (i.book.title || 'Untitled')).join('; ');
    return 'Your ' + (total === 1 ? 'highlight' : items.length + ' most recent of ' + total + ' highlights') +
      ': ' + list + '.';
  }
  /* Parse a spoken/typed tag command against the real library.
     Returns {book, tag} or {error}. Never guesses between books. */
  function parseTagCommand(command, bookList) {
    const raw = String(command || '').replace(/\s+/g, ' ').trim().replace(/[.!?]+$/, '');
    if (!raw) return { error: 'Say which book to tag, for example "tag Dune as sci-fi".' };
    const books = (bookList || []).filter(b => b && typeof b.title === 'string' && b.title.trim());
    const matchTitle = query => {
      const q = query.toLowerCase();
      const exact = books.filter(b => b.title.trim().toLowerCase() === q);
      if (exact.length) return exact;
      return books.filter(b => (b.title + ' ' + (b.author || '')).toLowerCase().includes(q));
    };
    const resolve = (titleQuery, tagRaw) => {
      const tag = cleanTag(tagRaw);
      if (!tag) return { error: 'Say the tag to add, for example "tag Dune as sci-fi".' };
      const hits = matchTitle(titleQuery.trim());
      if (!hits.length) return { error: 'I found no book matching "' + titleQuery.trim() + '" in your library. Nothing was tagged.' };
      if (hits.length > 1) return { error: '"' + titleQuery.trim() + '" matches ' + hits.length +
        ' books (' + hits.slice(0, 3).map(b => b.title).join(', ') + '). Say the full title; nothing was tagged.' };
      return { book: hits[0], tag };
    };
    let m = /^add (?:the )?tag (.+?) to (.+)$/i.exec(raw);
    if (m) return resolve(m[2], m[1]);
    m = /^tag (.+?) as (.+)$/i.exec(raw);
    if (m) return resolve(m[1], m[2]);
    m = /^tag (.+)$/i.exec(raw);
    if (m) {
      /* "tag Dune sci-fi": only when a real title is the prefix and the
         remainder is the tag — otherwise ask, never split blindly. */
      const rest = m[1];
      const byTitle = books
        .filter(b => rest.toLowerCase().startsWith(b.title.trim().toLowerCase() + ' '))
        .sort((a, b) => b.title.length - a.title.length);
      if (byTitle.length) {
        const book = byTitle[0];
        const tag = cleanTag(rest.slice(book.title.trim().length));
        if (tag) {
          const same = books.filter(b => b.title.trim().toLowerCase() === book.title.trim().toLowerCase());
          if (same.length > 1) return { error: '"' + book.title + '" matches ' + same.length +
            ' books. Say the full title with its author; nothing was tagged.' };
          return { book, tag };
        }
      }
      return { error: 'Say it as "tag <title> as <tag>", for example "tag Dune as sci-fi". Nothing was tagged.' };
    }
    return { error: 'Say "tag <title> as <tag>", for example "tag Dune as sci-fi".' };
  }

  const api = { recentList, spokenRecent, parseTagCommand, cleanTag };
  root.ThingsRecentHighlights = api;
  if (typeof module !== 'undefined' && module.exports) { module.exports = api; return; }
  if (typeof document === 'undefined') return;

  const el = (tag, cls, text) => { const n = document.createElement(tag);
    if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };
  let shown = 8, generation = 0;

  function mount() {
    const anchor = document.getElementById('highlight-of-day');
    if (!anchor || document.getElementById('recent-highlights')) return;
    const host = el('section', 'recent-highlights'); host.id = 'recent-highlights';
    host.setAttribute('aria-label', 'Recent highlights across your library');
    anchor.after(host);
    const style = el('style');
    style.textContent = '.rh-row{display:block;width:100%;text-align:left;margin:4px 0;padding:8px;cursor:pointer}' +
      '.rh-row blockquote{margin:0}.rh-voice{display:flex;gap:8px;flex-wrap:wrap;margin:8px 0}.rh-voice input{flex:1;min-width:180px}';
    host.append(style);
    const body = el('div'); body.id = 'rh-body'; host.append(body);
    /* Lock blanks the panel: highlights and any typed command are the
       owner's, and must not sit in the page behind the gate. */
    const app = document.getElementById('app');
    if (app) new MutationObserver(() => { if (app.hidden) reset(); else refresh(); })
      .observe(app, { attributes: true, attributeFilter: ['hidden'] });
    /* Library renders replace the shelves; refresh after them so new
       highlights/tags show without eager wiring in app.js. */
    const shelves = document.getElementById('shelves');
    let timer = 0;
    if (shelves) new MutationObserver(() => { clearTimeout(timer); timer = setTimeout(refresh, 200); })
      .observe(shelves, { childList: true });
    refresh();
  }
  function reset() {
    generation++; shown = 8;
    const body = document.getElementById('rh-body');
    if (body) body.replaceChildren();
    const host = document.getElementById('recent-highlights');
    if (host) host.hidden = true;
  }
  api.reset = reset;

  async function applyTag(command, status) {
    const gen = generation;
    const parsed = parseTagCommand(command, typeof books !== 'undefined' ? books : []);
    if (parsed.error) { status.textContent = parsed.error; return; }
    const { book, tag } = parsed;
    if ((book.tags || []).some(t => String(t).toLowerCase() === tag.toLowerCase())) {
      status.textContent = book.title + ' is already tagged ' + tag + '. Nothing changed.';
      return;
    }
    status.textContent = 'Tagging ' + book.title + '…';
    try {
      const next = await updateBook(book.id, b => ({ tags: [...(b.tags || []), tag] }));
      if (gen !== generation) return;
      const saved = (next && next.tags) || (books.find(b => b.id === book.id) || {}).tags || [];
      if (!saved.some(t => String(t).toLowerCase() === tag.toLowerCase()))
        throw new Error('not saved');
      status.textContent = 'Tagged ' + book.title + ' with ' + tag + '.';
      if (typeof render === 'function') render();
    } catch {
      if (gen === generation)
        status.textContent = 'Could not save that tag — ' + book.title + ' is unchanged. Try again.';
    }
  }

  function refresh() {
    const host = document.getElementById('recent-highlights');
    const body = document.getElementById('rh-body');
    if (!host || !body) return;
    const app = document.getElementById('app');
    const unlocked = app && !app.hidden && typeof key !== 'undefined' && !!key;
    host.hidden = !unlocked;
    if (!unlocked) { body.replaceChildren(); return; }
    const keep = body.querySelector('.rh-command')?.value || '';
    const keepStatus = body.querySelector('.rh-status')?.textContent || '';
    body.replaceChildren();
    body.append(el('p', 'eyebrow', 'RECENT HIGHLIGHTS'),
      el('h2', '', 'Across your library'));
    const { items, total } = recentList(books, shown);
    if (!total) {
      body.append(el('p', 'fine',
        'No highlights yet. Open a book and highlight a passage — it will appear here, newest first.'));
    } else {
      for (const item of items) {
        const row = el('button', 'rh-row secondary'); row.type = 'button';
        const quote = el('blockquote', '', item.text
          ? '“' + (item.text.length > 280 ? item.text.slice(0, 280).trimEnd() + '…' : item.text) + '”'
          : 'Note: ' + item.note);
        const meta = el('span', 'fine',
          (item.book.title || 'Untitled') + (item.book.author ? ' · ' + item.book.author : '') +
          (item.note && item.text ? ' · note: ' + item.note : '') +
          ' · ' + (item.created ? new Date(item.created).toLocaleDateString() : 'undated') +
          ' — tap to open this passage');
        row.append(quote, meta);
        row.onclick = async () => {
          await readBook(item.book.id);
          if (Number.isFinite(item.highlight.location))
            await ThingsReader.jump(item.highlight.location, item.highlight.paragraph || 0);
        };
        body.append(row);
      }
      if (total > items.length) {
        const more = el('button', 'secondary', 'Show more (' + items.length + ' of ' + total + ')');
        more.type = 'button';
        more.onclick = () => { shown = Math.min(100, shown + 16); refresh(); };
        body.append(more);
      }
    }
    /* Voice tagging, honest about the route: real speech recognition
       where the browser offers it, typed command where it does not. */
    const Rec = root.SpeechRecognition || root.webkitSpeechRecognition;
    body.append(el('h3', '', 'Tag a book by voice'));
    body.append(el('p', 'fine', Rec
      ? 'Tap the microphone and say "tag Dune as sci-fi". The tag is saved to that book in your library.'
      : 'Speech recognition is not available in this browser, so type the command instead: "tag Dune as sci-fi". The tag is saved to that book in your library.'));
    const row = el('div', 'rh-voice');
    const input = el('input', 'rh-command'); input.type = 'text'; input.maxLength = 200;
    input.placeholder = 'tag Dune as sci-fi'; input.value = keep;
    input.setAttribute('aria-label', 'Tag command, for example: tag Dune as sci-fi');
    const status = el('p', 'fine rh-status', keepStatus); status.setAttribute('role', 'status');
    const go = el('button', 'secondary', 'Tag it'); go.type = 'button';
    go.onclick = () => applyTag(input.value, status);
    input.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); go.click(); } };
    row.append(input, go);
    if (Rec) {
      const mic = el('button', 'secondary', '🎙 Say it'); mic.type = 'button';
      mic.onclick = () => {
        const rec = new Rec();
        rec.lang = navigator.language || 'en-US';
        rec.interimResults = false;
        status.textContent = 'Listening… say "tag <title> as <tag>".';
        rec.onresult = e => {
          const heard = e.results?.[0]?.[0]?.transcript || '';
          input.value = heard;
          if (heard) applyTag(heard, status);
          else status.textContent = 'I did not hear a command. Nothing was tagged.';
        };
        rec.onerror = () => { status.textContent = 'Speech recognition failed — type the command instead. Nothing was tagged.'; };
        try { rec.start(); } catch { status.textContent = 'Speech recognition could not start — type the command instead.'; }
      };
      row.append(mic);
    }
    body.append(row, status);
  }
  api.refresh = refresh;
  root.recentHighlights = limit => spokenRecent(typeof books !== 'undefined' ? books : [], limit);
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount);
  else mount();
})(typeof window !== 'undefined' ? window : globalThis);
