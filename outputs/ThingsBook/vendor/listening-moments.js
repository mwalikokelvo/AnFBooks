'use strict';
// Fell-asleep moments: while narration plays, its place is kept every 30s
// so the listener can tap the last moment they remember and resume there.
// Local storage only — never in the book record, so never synced, backed
// up, or shipped. Capped, pruned, and deletable from the panel.
const ThingsListeningMoments = (() => {
  const STORAGE_KEY = 'thingsbook.listeningMoments.v1';
  const INTERVAL_MS = 30000;          // one moment per 30s of listening
  const SESSION_GAP_MS = 10 * 60000;  // a longer silence starts a new session
  const PER_BOOK_CAP = 240;           // ~2 hours of moments per book
  const TOTAL_CAP = 480;              // across all books
  const MAX_AGE_MS = 30 * 24 * 3600000;
  const integer = value => Math.max(0, Math.floor(Number(value) || 0));
  const text = (value, max) => String(value == null ? '' : value).replace(/\s+/g, ' ').trim().slice(0, max);

  function clean(raw) {
    if (!raw || typeof raw !== 'object') return null;
    const bookId = text(raw.bookId, 200);
    const at = Number(raw.at);
    if (!bookId || !Number.isFinite(at) || at <= 0) return null;
    return {
      id: text(raw.id, 80) || bookId + ':' + at,
      bookId,
      title: text(raw.title, 120),
      session: Number.isFinite(Number(raw.session)) && Number(raw.session) > 0 ? Number(raw.session) : at,
      at,
      location: integer(raw.location),
      paragraph: integer(raw.paragraph),
      chunk: integer(raw.chunk),
      character: integer(raw.character),
      snippet: String(raw.snippet == null ? '' : raw.snippet).trim().slice(0, 160),
    };
  }

  // Prune: past MAX_AGE_MS, then oldest past the per-book and total caps.
  function prune(moments, now) {
    let kept = moments.filter(m => now - m.at <= MAX_AGE_MS);
    const byBook = new Map();
    for (const m of kept) byBook.set(m.bookId, (byBook.get(m.bookId) || 0) + 1);
    kept = kept.filter(m => {
      const count = byBook.get(m.bookId);
      if (count <= PER_BOOK_CAP) return true;
      byBook.set(m.bookId, count - 1);
      return false; // kept is oldest-first, so this drops the oldest excess
    });
    if (kept.length > TOTAL_CAP) kept = kept.slice(kept.length - TOTAL_CAP);
    return kept;
  }

  function createStore(storage) {
    const load = () => {
      try {
        const parsed = JSON.parse(storage.getItem(STORAGE_KEY) || '[]');
        if (!Array.isArray(parsed)) return [];
        return parsed.map(clean).filter(Boolean).sort((a, b) => a.at - b.at);
      } catch { return []; }
    };
    const save = moments => { try { storage.setItem(STORAGE_KEY, JSON.stringify(moments)); } catch { /* full/blocked storage: moments are best-effort */ } };

    // Record one moment, or null inside the 30s spacing (enforced here).
    function record(place, now = Date.now()) {
      const moment = clean({ ...place, at: now, id: undefined, session: undefined });
      if (!moment) return null;
      const moments = load();
      const last = [...moments].reverse().find(m => m.bookId === moment.bookId);
      if (last && now - last.at < INTERVAL_MS) return null;
      moment.session = last && now - last.at <= SESSION_GAP_MS ? last.session : now;
      moment.id = moment.bookId + ':' + now;
      moments.push(moment);
      save(prune(moments, now)); return moment;
    }

    const list = (bookId, now = Date.now()) => prune(load(), now).filter(m => !bookId || m.bookId === bookId);
    function remove(id) { save(load().filter(m => m.id !== id)); }
    function clear(bookId) { save(bookId ? load().filter(m => m.bookId !== bookId) : []); }
    return { record, list, remove, clear };
  }

  return Object.freeze({ STORAGE_KEY, INTERVAL_MS, SESSION_GAP_MS, PER_BOOK_CAP, TOTAL_CAP, MAX_AGE_MS, createStore, prune, clean });
})();
if (typeof module !== 'undefined') module.exports = ThingsListeningMoments;

// Browser wiring: Moments button + panel in the narrator bar. The reader
// calls ThingsMoments.note() from narration events (no polling); places use
// bookmark coordinates and resume reuses the saved-place jump.
if (typeof document !== 'undefined' && typeof window !== 'undefined') {
  const bar = document.querySelector('.narrator-bar');
  if (bar && window.localStorage) {
    const store = ThingsListeningMoments.createStore(window.localStorage);
    const existing = document.querySelector('#narrator-moments');
    const button = existing || document.createElement('button');
    if (!existing) {
      button.type = 'button';
      button.className = 'secondary';
      button.id = 'narrator-moments';
      button.textContent = '☾ Moments';
      button.setAttribute('aria-expanded', 'false');
    }
    const panel = document.createElement('section');
    panel.id = 'listening-moments';
    panel.hidden = true;
    panel.setAttribute('aria-label', 'Listening moments');
    panel.style.cssText = 'border-top:1px solid var(--line,#ccc);padding:10px 0;font-size:12px;max-height:46vh;overflow:auto';
    if (!existing) bar.append(button);
    bar.after(panel);

    const currentBook = () => window.ThingsReader?.context?.() || null;
    const fmtTime = at => new Date(at).toLocaleTimeString([], {hour:'numeric',minute:'2-digit'});
    const fmtDay = at => new Date(at).toLocaleDateString([], {weekday:'short',month:'short',day:'numeric'});

    function render() {
      panel.replaceChildren();
      const book = currentBook();
      const heading = document.createElement('p');
      heading.style.cssText = 'margin:0 0 6px;font-size:12px';
      if (!book) {
        heading.textContent = 'Open a book and press Read aloud; a moment is kept every 30 seconds.';
        panel.append(heading);
        return;
      }
      const moments = store.list(book.id).slice().reverse(); // newest first
      heading.textContent = moments.length
        ? 'Tap the last moment you remember and listening resumes there.'
        : 'No moments yet for this book. Press Read aloud and one is kept every 30 seconds.';
      panel.append(heading);
      let sessionShown = null;
      for (const moment of moments.slice(0, 60)) {
        if (moment.session !== sessionShown) {
          sessionShown = moment.session;
          const label = document.createElement('p');
          label.style.cssText = 'margin:10px 0 2px;font-weight:600';
          label.textContent = fmtDay(moment.session) + ' · from ' + fmtTime(moment.session);
          panel.append(label);
        }
        const row = document.createElement('div');
        row.style.cssText = 'display:flex;gap:8px;align-items:center;padding:5px 0;border-top:1px solid var(--line,#ddd)';
        const resume = document.createElement('button');
        resume.type = 'button';
        resume.className = 'secondary';
        resume.style.cssText = 'flex:1;text-align:left;min-width:0';
        resume.textContent = fmtTime(moment.at) + ' · ' + (book.pdf ? 'Page ' : 'Chapter ') + (moment.location + 1) +
          (moment.snippet ? ' — ' + moment.snippet : '');
        resume.onclick = async () => {
          panel.hidden = true;
          button.setAttribute('aria-expanded', 'false');
          try { await window.ThingsReader.resumeAt({ ...moment, text: moment.snippet }); }
          catch (error) { heading.textContent = error.message || 'Could not resume there.'; panel.hidden = false; }
        };
        const remove = document.createElement('button');
        remove.type = 'button';
        remove.className = 'secondary';
        remove.textContent = '✕';
        remove.setAttribute('aria-label', 'Delete the ' + fmtTime(moment.at) + ' moment');
        remove.onclick = () => { store.remove(moment.id); render(); };
        row.append(resume, remove);
        panel.append(row);
      }
      if (moments.length > 60) {
        const more = document.createElement('p');
        more.textContent = '…and ' + (moments.length - 60) + ' older moments.';
        panel.append(more);
      }
      const footer = document.createElement('p');
      footer.style.cssText = 'margin:10px 0 0;opacity:.75';
      footer.textContent = 'Kept only on this device — never synced or backed up. Newest ' +
        ThingsListeningMoments.PER_BOOK_CAP + ' moments per book (about 2 hours); moments older than 30 days are removed.';
      panel.append(footer);
      if (moments.length) {
        const clear = document.createElement('button');
        clear.type = 'button';
        clear.className = 'secondary';
        clear.style.marginTop = '8px';
        clear.textContent = 'Delete all moments for this book';
        clear.onclick = () => { store.clear(book.id); render(); };
        panel.append(clear);
      }
    }

    button.onclick = () => {
      panel.hidden = !panel.hidden;
      button.setAttribute('aria-expanded', String(!panel.hidden));
      if (!panel.hidden) render();
    };

    let lastNoteAt = 0;
    function recordNow() {
      if (Date.now() - lastNoteAt < ThingsListeningMoments.INTERVAL_MS) return null;
      const book = currentBook();
      if (!book || !window.ThingsReader.isSpeaking()) return null;
      const place = window.ThingsReader.narrationPlace?.();
      if (!place) return null;
      const node = document.querySelector('#reader-content .reader-passage[data-passage="' + place.paragraph + '"]');
      lastNoteAt = Date.now();
      return store.record({
        bookId: book.id, title: book.title,
        location: place.location, paragraph: place.paragraph,
        chunk: place.chunk, character: place.character,
        snippet: node ? node.textContent : '',
      });
    }
    document.addEventListener('visibilitychange', () => { if (document.hidden) recordNow(); });
    window.ThingsMoments = { store, render, note: recordNow };
  }
}
