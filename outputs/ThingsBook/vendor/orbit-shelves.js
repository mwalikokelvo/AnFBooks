'use strict';
/* Orbit shelves — smart scopes, series gaps, same-work editions.
   Pattern adapted from studying a self-hosted library server
   (Dec 23, 2026): rule-based shelves that refill themselves, a
   series view that names owned/missing numbers, and editions of
   one work grouped together. Original code and wording; no copied
   code or look, and none of that server's locks (no premium, no
   attestation, no download automation). Everything here reads the
   unlocked library already in memory and opens book details; it
   never moves, deletes, downloads or sends a book. Saved scope
   rules go through the sealed settings bridge in app.js — never
   plaintext storage. Titles render only while unlocked; reset()
   blanks the panel on lock. */
(function (root) {
  const DAY = 86400000, CAP = 8;
  const pct = b => {
    const p = b && b.progress && b.progress.percent;
    return typeof p === 'number' && Number.isFinite(p) && p >= 0 && p <= 100 ? p : null;
  };
  const finished = b => b.status === 'finished' || pct(b) === 100;
  const reading = b => !finished(b) && (b.status === 'reading' || (pct(b) || 0) > 0);
  const validTime = (t, now) => typeof t === 'number' && Number.isFinite(t) && t > 0 && t <= now;
  const norm = s => String(s || '').toLowerCase().normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();

  /* One rule = one smart scope. Every field is optional; a book
     must match every field that is set. Unknown fields are dropped
     by sanitizeRule, so a hand-edited saved scope cannot widen. */
  const STATUSES = ['reading', 'unread', 'finished'];
  function sanitizeRule(raw) {
    const r = {};
    if (!raw || typeof raw !== 'object') return r;
    if (STATUSES.includes(raw.status)) r.status = raw.status;
    for (const k of ['format', 'language', 'tag', 'authorContains']) {
      if (typeof raw[k] === 'string' && raw[k].trim()) r[k] = raw[k].trim().slice(0, 80);
    }
    if (typeof raw.minRating === 'number' && raw.minRating >= 1 && raw.minRating <= 5)
      r.minRating = Math.round(raw.minRating);
    if (typeof raw.maxPages === 'number' && raw.maxPages > 0 && raw.maxPages <= 100000)
      r.maxPages = Math.round(raw.maxPages);
    if (raw.hasSeries === true) r.hasSeries = true;
    if (raw.missingMetadata === true) r.missingMetadata = true;
    return r;
  }
  function missingMeta(b) {
    return !b.author || b.author === 'Unknown author' || !b.year || !b.language;
  }
  function matches(b, rule) {
    if (!b || !b.id) return false;
    if (rule.status) {
      const st = finished(b) ? 'finished' : reading(b) ? 'reading' : 'unread';
      if (st !== rule.status) return false;
    }
    if (rule.format && norm(b.format) !== norm(rule.format)) return false;
    if (rule.language && norm(b.language) !== norm(rule.language)) return false;
    if (rule.tag && !(b.tags || []).some(t => norm(t) === norm(rule.tag))) return false;
    if (rule.authorContains && !norm(b.author).includes(norm(rule.authorContains))) return false;
    if (rule.minRating && !(typeof b.rating === 'number' && b.rating >= rule.minRating)) return false;
    if (rule.maxPages && !(typeof b.pages === 'number' && b.pages > 0 && b.pages <= rule.maxPages)) return false;
    if (rule.hasSeries && !b.series) return false;
    if (rule.missingMetadata && !missingMeta(b)) return false;
    return true;
  }
  const applyRule = (books, rule) =>
    (books || []).filter(b => matches(b, sanitizeRule(rule)));

  /* Preset scopes: each is a live rule over the real library, with
     the reason stated. Empty scopes are reported, never hidden. */
  function presetScopes(books, now) {
    now = typeof now === 'number' ? now : Date.now();
    const list = (books || []).filter(b => b && b.id);
    const defs = [
      { id: 'stalled', name: 'Reading, gone quiet',
        why: 'Started, not finished, not opened in 14+ days',
        pick: b => reading(b) && validTime(b.lastRead, now) && now - b.lastRead >= 14 * DAY },
      { id: 'short-unfinished', name: 'Short and unfinished',
        why: 'Under 250 pages and not finished — a finishable win',
        pick: b => !finished(b) && typeof b.pages === 'number' && b.pages > 0 && b.pages < 250 },
      { id: 'rated-unread', name: 'Highly rated, not started',
        why: 'You rated it 4–5 stars and have not opened it',
        pick: b => !reading(b) && !finished(b) && typeof b.rating === 'number' && b.rating >= 4 },
      { id: 'needs-metadata', name: 'Missing details',
        why: 'No author, year or language on record — worth a tidy',
        pick: b => missingMeta(b) },
      { id: 'series-books', name: 'In a series',
        why: 'Every book with a series name; gaps are named below',
        pick: b => !!b.series }
    ];
    return defs.map(d => {
      const items = list.filter(d.pick)
        .map(b => ({ id: b.id, title: b.title || 'Untitled', author: b.author || '' }));
      return { id: d.id, name: d.name, why: d.why, count: items.length, items };
    });
  }

  /* Series gaps: numbers owned vs numbers missing between the
     lowest and highest owned. Only books with a numeric series
     number count; unnumbered series books are named as such.
     Nothing here claims a missing book exists to buy or fetch —
     it only reports what your own shelf does not hold. */
  function seriesGaps(books) {
    const groups = new Map();
    for (const b of books || []) {
      if (!b || !b.id || !b.series) continue;
      const k = norm(b.series);
      if (!groups.has(k)) groups.set(k, { name: b.series, owned: [], unnumbered: 0 });
      const g = groups.get(k);
      const n = typeof b.seriesNumber === 'number' ? b.seriesNumber
        : parseFloat(b.seriesNumber);
      if (Number.isFinite(n) && n > 0) g.owned.push(n); else g.unnumbered++;
    }
    return [...groups.values()].map(g => {
      const owned = [...new Set(g.owned)].sort((a, b) => a - b);
      const missing = [];
      if (owned.length > 1) {
        for (let n = Math.ceil(owned[0]); n <= Math.floor(owned[owned.length - 1]); n++)
          if (!owned.includes(n)) missing.push(n);
      }
      return { name: g.name, owned, missing, unnumbered: g.unnumbered,
        complete: owned.length > 0 && missing.length === 0 };
    }).sort((a, b) => a.name.localeCompare(b.name));
  }

  /* Same work, several editions: same normalised title + author,
     more than one record. Grouping only — merging or deleting a
     copy stays a manual decision in book details, because progress
     and highlights live on each copy. */
  function editions(books) {
    const groups = new Map();
    for (const b of books || []) {
      if (!b || !b.id || !b.title) continue;
      const k = norm(b.title) + '|' + norm(b.author);
      if (!groups.has(k)) groups.set(k, []);
      groups.get(k).push({ id: b.id, title: b.title, author: b.author || '',
        format: b.format || '', percent: pct(b) });
    }
    return [...groups.values()].filter(g => g.length > 1)
      .sort((a, b) => a[0].title.localeCompare(b[0].title));
  }

  function sanitizeScopes(raw) {
    if (!Array.isArray(raw)) return [];
    return raw.slice(0, 20).map(s => ({
      name: typeof (s && s.name) === 'string' ? s.name.trim().slice(0, 60) : '',
      rule: sanitizeRule(s && s.rule)
    })).filter(s => s.name && Object.keys(s.rule).length);
  }

  /* ---- UI ---- */
  const el = (tag, cls, text) => {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  };
  let generation = 0;

  function mount(host, deps) {
    if (!host) return null;
    const gen = ++generation;
    const books = deps.books();
    if (!books) { host.replaceChildren(); host.hidden = true; return null; }
    host.hidden = false;
    host.replaceChildren();
    host.append(el('p', 'eyebrow', 'ORBIT SHELVES'));
    host.append(el('h2', '', 'Shelves that refill themselves'));
    host.append(el('p', 'fine',
      'Rule-based shelves over the books you own, series gaps on your ' +
      'own shelf, and editions of one work grouped. Nothing is moved, ' +
      'deleted, downloaded or sent; opening a book asks first.'));

    const bookRow = item => {
      const row = el('div', 'orbit-item');
      row.append(el('span', '', item.title + (item.author ? ' · ' + item.author : '')));
      const open = el('button', 'secondary', 'Open details');
      open.type = 'button';
      open.onclick = () => {
        if (gen !== generation) return;
        if (open.dataset.armed) { deps.open(item.id); return; }
        open.dataset.armed = '1';
        open.textContent = 'Confirm: open details';
      };
      row.append(open);
      return row;
    };
    const scopeBlock = (name, why, items) => {
      const box = el('section', 'orbit-scope');
      const head = el('button', 'secondary', name + ' (' + items.length + ')');
      head.type = 'button';
      head.setAttribute('aria-expanded', 'false');
      const body = el('div');
      body.hidden = true;
      body.append(el('p', 'fine', why));
      if (!items.length) body.append(el('p', 'fine', 'No books match right now.'));
      items.slice(0, CAP).forEach(i => body.append(bookRow(i)));
      if (items.length > CAP)
        body.append(el('p', 'fine', '…and ' + (items.length - CAP) +
          ' more match — shown short on purpose, none removed.'));
      head.onclick = () => {
        body.hidden = !body.hidden;
        head.setAttribute('aria-expanded', String(!body.hidden));
      };
      box.append(head, body);
      return box;
    };

    for (const s of presetScopes(books)) host.append(scopeBlock(s.name, s.why, s.items));

    const gaps = seriesGaps(books);
    if (gaps.length) {
      host.append(el('h3', '', 'Series on your shelf'));
      for (const g of gaps) {
        const line = g.name + ': owned ' +
          (g.owned.length ? '#' + g.owned.join(', #') : 'no numbered books') +
          (g.missing.length ? ' · missing #' + g.missing.join(', #') +
            ' between them (your shelf only — this app fetches nothing)' : '') +
          (g.complete ? ' · no gaps between first and last owned' : '') +
          (g.unnumbered ? ' · ' + g.unnumbered + ' without a number' : '');
        host.append(el('p', 'fine', line));
      }
    }

    const eds = editions(books);
    if (eds.length) {
      host.append(el('h3', '', 'One work, several editions'));
      host.append(el('p', 'fine',
        'Same title and author, more than one copy. Progress and ' +
        'highlights live on each copy, so nothing is merged for you.'));
      for (const g of eds) {
        host.append(el('p', 'fine', g[0].title + ' — ' + g.length + ' copies'));
        g.forEach(i => host.append(bookRow(i)));
      }
    }

    /* Custom scope builder: build a rule, see it match live, save
       it sealed. The saved thing is the rule, never book titles. */
    host.append(el('h3', '', 'Make your own scope'));
    const status = el('select');
    status.setAttribute('aria-label', 'Reading status');
    [['', 'Any status'], ['reading', 'Reading'], ['unread', 'Not started'],
     ['finished', 'Finished']].forEach(([v, t]) => {
      const o = el('option', '', t); o.value = v; status.append(o);
    });
    const tag = el('input'); tag.placeholder = 'Tag (optional)';
    tag.setAttribute('aria-label', 'Tag');
    const lang = el('input'); lang.placeholder = 'Language (optional)';
    lang.setAttribute('aria-label', 'Language');
    const rating = el('select');
    rating.setAttribute('aria-label', 'Minimum rating');
    [['', 'Any rating'], ['3', '3+ stars'], ['4', '4+ stars'], ['5', '5 stars']]
      .forEach(([v, t]) => { const o = el('option', '', t); o.value = v; rating.append(o); });
    const nameIn = el('input'); nameIn.placeholder = 'Scope name to save it';
    nameIn.setAttribute('aria-label', 'Scope name');
    const out = el('div');
    out.setAttribute('aria-live', 'polite');
    const currentRule = () => sanitizeRule({
      status: status.value || undefined,
      tag: tag.value || undefined,
      language: lang.value || undefined,
      minRating: rating.value ? Number(rating.value) : undefined
    });
    const preview = () => {
      out.replaceChildren();
      const rule = currentRule();
      if (!Object.keys(rule).length) {
        out.append(el('p', 'fine', 'Pick at least one rule to preview matches.'));
        return;
      }
      const items = applyRule(deps.books() || [], rule)
        .map(b => ({ id: b.id, title: b.title || 'Untitled', author: b.author || '' }));
      out.append(scopeBlock('Preview', 'Live match of your rule.', items));
    };
    [status, tag, lang, rating].forEach(n => n.addEventListener('input', preview));
    const save = el('button', 'primary', 'Save this scope');
    save.type = 'button';
    const note = el('p', 'fine',
      'Saved scopes are rules only (no book titles), sealed with your ' +
      'library key on this device.');
    save.onclick = async () => {
      if (gen !== generation) return;
      const rule = currentRule();
      const name = nameIn.value.trim().slice(0, 60);
      if (!name || !Object.keys(rule).length) {
        note.textContent = 'Give the scope a name and at least one rule first.';
        return;
      }
      try {
        const existing = sanitizeScopes(await deps.store.load());
        const next = sanitizeScopes(
          existing.filter(s => s.name !== name).concat([{ name, rule }]));
        await deps.store.save(next);
        if (gen !== generation) return;
        note.textContent = 'Saved “' + name + '”. It will refill itself as your library changes.';
        drawSaved(next);
      } catch (e) {
        if (gen === generation)
          note.textContent = 'Could not save — is the library still open? Nothing was written.';
      }
    };
    const savedHost = el('div');
    function drawSaved(scopes) {
      savedHost.replaceChildren();
      for (const s of scopes) {
        const items = applyRule(deps.books() || [], s.rule)
          .map(b => ({ id: b.id, title: b.title || 'Untitled', author: b.author || '' }));
        const block = scopeBlock(s.name, 'Your saved rule.', items);
        const del = el('button', 'secondary', 'Delete scope');
        del.type = 'button';
        del.onclick = async () => {
          if (gen !== generation) return;
          try {
            const next = sanitizeScopes(await deps.store.load())
              .filter(x => x.name !== s.name);
            await deps.store.save(next);
            if (gen === generation) drawSaved(next);
          } catch (e) { /* locked mid-delete: panel resets on lock */ }
        };
        block.append(del);
        savedHost.append(block);
      }
    }
    host.append(status, tag, lang, rating, nameIn, save, note, out, savedHost);
    preview();
    if (deps.store) deps.store.load()
      .then(s => { if (gen === generation) drawSaved(sanitizeScopes(s)); })
      .catch(() => {});
    return { scopes: presetScopes(books).length, gaps: gaps.length, editions: eds.length };
  }

  /* Sealed scope store, in this lazy module (not eager app.js): rules
     only, sealed with the library key, owner-fenced on load and save. */
  if (typeof document !== 'undefined') root.ThingsOrbitStore = {
    owner: () => (typeof key !== 'undefined' ? key : null),
    async load(o) { const k = key; if (!k || (o && o !== k)) throw new Error('Locked');
      if (!config?.orbitScopesSealed) return [];
      const v = await ThingsVault.readJSON(config.orbitScopesSealed, k);
      if (key !== k) throw new Error('Changed'); return v; },
    save(scopes, o) { return settingsWrite(async () => { const k = key;
      if (!k || (o && o !== k) || !config) throw new Error('Locked');
      const sealed = await ThingsVault.sealJSON(scopes, k);
      if (key !== k) throw new Error('Changed');
      const u = { ...config, orbitScopesSealed: sealed };
      await transaction(['settings'], x => x.objectStore('settings').put(u, 'vault'));
      if (key !== k) throw new Error('Changed'); config = u; }); }
  };
  const api = { sanitizeRule, matches, applyRule, presetScopes, seriesGaps,
    editions, sanitizeScopes, mount,
    refresh() {
      /* render() calls this often; remounting would wipe the scope
         builder and expanded shelves, so skip when nothing the
         panel shows has changed. */
      const sig = (typeof key !== 'undefined' && key ? books : [])
        .map(b => [b.id, b.status, pct(b), b.lastRead, b.rating, b.series,
          b.seriesNumber, (b.tags || []).join(',')].join(':')).join('|');
      if (sig === api._sig && document.getElementById('orbit-shelves')?.firstChild)
        return null;
      api._sig = sig;
      return mount(document.getElementById('orbit-shelves'), {
        books: () => (typeof key !== 'undefined' && key ? books : null),
        open: id => showDetail(id),
        store: root.ThingsOrbitStore
      });
    },
    reset() {
      generation++;
      api._sig = null;
      const h = document.getElementById('orbit-shelves');
      if (h) { h.replaceChildren(); h.hidden = true; }
    } };
  root.ThingsOrbitShelves = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
