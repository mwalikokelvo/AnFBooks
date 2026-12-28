'use strict';
/* Library & notes inbox — three honest piles, local only.
   Pattern adapted (original code and wording): sort the unlocked
   library into Needs you / Worth a look / Low priority, each item
   with a one-line summary and the reason it landed there. Nothing
   here deletes, archives, moves or edits a book or note; the only
   action offered is opening the book's details, and even that asks
   for an explicit confirm first. Rules are plain facts already on
   the book record — status, progress, last opened, highlight recall
   dates — never a model, never a network call. Titles render only
   while the library is unlocked; reset() blanks the panel on lock. */
(function (root) {
  const DAY = 86400000, CAP = 5;
  const days = n => n === 1 ? '1 day' : n + ' days';
  const dayKey = t => { const d = new Date(t); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }; // local day, same as recallDue

  const validTime = (t, now) => typeof t === 'number' && Number.isFinite(t) && t > 0 && t <= now;
  function validDay(day) {
    if (typeof day !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(day)) return false;
    const [y,m,d] = day.split('-').map(Number);
    const date = new Date(0); date.setUTCFullYear(y,m-1,d);
    return date.getUTCFullYear() === y && date.getUTCMonth() === m-1 && date.getUTCDate() === d;
  }
  const hasHighlight = h => !!(h && (h.has === true || (typeof h.text === 'string' && h.text.trim())));
  /* Minimal local snapshot; no note text is copied into the view. */
  function classify(books, now) {
    now = typeof now === 'number' ? now : Date.now();
    const today = dayKey(now);
    const piles = { needs: [], worth: [], low: [] };
    for (const b of books || []) {
      if (!b || typeof b !== 'object' || !b.id) continue;
      const title = b.title || 'Untitled';
      const raw = b.progress?.percent;
      const pct = typeof raw === 'number' && Number.isFinite(raw) && raw >= 0 && raw <= 100 ? raw : null;
      const reading = b.status === 'reading' || (pct !== null && pct > 0);
      const finished = b.status === 'finished' || pct === 100;
      const highlights = (b.highlights || []).filter(hasHighlight);
      const dueNotes = highlights.filter(h => validDay(h.recallDue) && h.recallDue <= today);
      const staleDays = validTime(b.lastRead, now) ? Math.floor((now - b.lastRead) / DAY) : null;
      const opened = validTime(b.lastRead, now) ? b.lastRead : 0;
      const added = validTime(b.added, now) ? b.added : 0;
      const dueOffset = !finished && validDay(b.dueDate)
        ? Math.round((Date.parse(b.dueDate + 'T12:00:00Z') - Date.parse(today + 'T12:00:00Z')) / DAY) : null;
      if (dueOffset !== null && dueOffset <= 3) {
        piles.needs.push({ id: b.id, title,
          summary: dueOffset < 0 ? 'Overdue — due back ' + days(-dueOffset) + ' ago'
            : dueOffset === 0 ? 'Due back today' : 'Due back in ' + days(dueOffset),
          why: 'Renew it, return it, or finish it — the date you set (' + b.dueDate +
            ') ' + (dueOffset < 0 ? 'has passed' : 'is close') + '; nothing here renews anything for you',
          sort: 10000 - dueOffset });
      } else if (dueNotes.length) {
        piles.needs.push({ id: b.id, title,
          summary: dueNotes.length + (dueNotes.length === 1 ? ' highlight' : ' highlights') + ' due for recall',
          why: 'You asked to remember ' + (dueNotes.length === 1 ? 'this passage' : 'these passages') +
            ' and the day has come', sort: dueNotes.length });
      } else if (!finished && reading && staleDays !== null && staleDays >= 14) {
        piles.needs.push({ id: b.id, title,
          summary: pct === null ? 'Reading stalled — progress unknown' : 'Reading stalled at ' + pct + '%',
          why: 'Last opened ' + days(staleDays) + ' ago — a page today keeps the thread', sort: staleDays });
      } else if (!finished && reading) {
        piles.worth.push({ id: b.id, title,
          summary: pct === null ? 'In progress — percentage unknown' : 'In progress — ' + pct + '% through',
          why: staleDays === null ? 'Last opened date unknown' : staleDays === 0 ? 'Opened within the last day; momentum is warm' :
            'Last opened ' + days(staleDays) + ' ago', sort: -opened });
      } else if (!finished && highlights.length) {
        piles.worth.push({ id: b.id, title,
          summary: highlights.length + (highlights.length === 1 ? ' saved highlight' : ' saved highlights') + ', not started',
          why: 'You marked passages before starting — worth a look before they cool', sort: -added });
      } else if (!finished && b.status === 'unread' && (pct === 0 || b.progress == null) && (b.lastRead == null || b.lastRead === 0) && added && now - added >= 30 * DAY) {
        piles.worth.push({ id: b.id, title,
          summary: 'Forgotten on the shelf — never opened',
          why: 'Added ' + days(Math.floor((now - added) / DAY)) + ' ago and not opened yet; a first page today, or let it go guilt-free',
          sort: -added });
      } else if (!finished) {
        piles.worth.push({ id: b.id, title,
          summary: 'To read' + (b.pages ? ' · ' + b.pages + ' pages' : ''),
          why: added && now - added < 7 * DAY ? 'Added this week' : 'Waiting on the shelf, no hurry stated',
          sort: -added });
      } else {
        piles.low.push({ id: b.id, title,
          summary: 'Finished' + (highlights.length ? ' · ' + highlights.length + (highlights.length === 1 ? ' highlight' : ' highlights') + ' kept' : ''),
          why: 'Done — revisiting is a choice, never a chore', sort: -opened });
      }
    }
    piles.needs.sort((a, b) => b.sort - a.sort);
    piles.worth.sort((a, b) => a.sort - b.sort);
    piles.low.sort((a, b) => a.sort - b.sort);
    return { ...piles, counts: { needs: piles.needs.length, worth: piles.worth.length, low: piles.low.length } };
  }

  function progressDraft(books, now) {
    const piles = classify(books, now);
    const top = piles.needs.slice(0, 3).map(i => i.title + ' — ' + i.summary.toLowerCase());
    return 'My reading follow-ups: ' + piles.counts.needs + ' needing me, ' +
      piles.counts.worth + ' worth a look, ' + piles.counts.low + ' resting.' +
      (top.length ? ' First up: ' + top.join('; ') + '.' : ' Nothing is overdue or stalled.') +
      ' (Draft only — edit before sharing; the app sends nothing.)';
  }

  const PILES = [
    ['needs', 'Needs you', 'Due back soon or overdue, highlights due for recall, or reading gone quiet for two weeks.'],
    ['worth', 'Worth a look', 'In progress, freshly added, or highlighted before starting.'],
    ['low', 'Low priority', 'Finished. Nothing here needs you today.']
  ];

  // A snapshot token names the exact record/owner/metadata shown, not just its ID.
  // Tokens are opaque, held locally and consumed even when validation fails.
  function makeSource(owner, read, open) {
    const tickets = new WeakMap();
    const record = b => ({id:b.id,title:b.title,status:b.status,added:b.added,lastRead:b.lastRead,pages:b.pages,dueDate:b.dueDate||null,
      progress:b.progress==null?null:{percent:b.progress.percent},
      highlights:(b.highlights||[]).map(h=>({has:!!(h && typeof h.text==='string' && h.text.trim()),recallDue:h?.recallDue}))});
    return {
      owner,
      snapshot() {
        const generation = owner(), current = generation && read();
        if (!current) return null;
        return current.map(b => {
          const view = record(b), token = {};
          tickets.set(token, {generation, book:b, signature:JSON.stringify(view)});
          return {...view,token};
        });
      },
      open(token) {
        const t = tickets.get(token); tickets.delete(token);
        if (!t || t.generation !== owner()) return false;
        const current = read(), b = current?.find(x=>x.id===t.book.id);
        if (!b || b !== t.book || JSON.stringify(record(b)) !== t.signature) return false;
        open(b.id); return true;
      }
    };
  }
  const mounts = new WeakMap(), drafts = new WeakMap();
  const visible = n => n.isConnected && !n.closest('[hidden],[inert],[aria-hidden="true"]') &&
    n.getClientRects().length > 0 && !['hidden','collapse'].includes(getComputedStyle(n).visibility) &&
    (!n.checkVisibility || n.checkVisibility({checkOpacity:true,checkVisibilityCSS:true}));
  function clearMount(host) {
    mounts.get(host)?.clear?.();
    mounts.delete(host);
    host.replaceChildren();
  }
  /* deps: snapshot returns null while locked; open validates the opaque token. */
  function mount(host, deps) {
    if (!host || !deps) return null;
    const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };
    clearMount(host);
    const owner = deps.owner?.(), generation = {};
    mounts.set(host,generation);
    const active = n => !!owner && deps.owner() === owner && mounts.get(host) === generation &&
      host.contains(n) && visible(host) && visible(n);
    let draft = drafts.get(host);
    if (!owner || draft?.owner !== owner) { drafts.delete(host); draft = null; }
    const books = deps.snapshot ? deps.snapshot() : null;
    if (!books) { drafts.delete(host); host.hidden = true; return null; }
    host.hidden = false;
    const piles = classify(books);
    host.append(el('h2', null, 'Your library, sorted'));
    host.append(el('p', 'fine',
      'Sorted on this device from your own progress, last-opened dates, due dates and note recall days. ' +
      'Nothing is deleted, archived or moved here, nothing is renewed for you, and nothing opens until you confirm.'));
    const total = piles.counts.needs + piles.counts.worth + piles.counts.low;
    if (!total) {
      host.append(el('p', 'fine', 'Empty inbox: no books yet. Add one and it will sort itself here.'));
      if (!draft) return piles;
    }
    for (const [key, label, blurb] of PILES) {
      const items = piles[key];
      const box = el('div', 'triage-pile triage-' + key);
      box.append(el('h3', null, label + ' (' + items.length + ')'));
      box.append(el('p', 'fine', blurb));
      if (!items.length) box.append(el('p', 'fine', 'Nothing here right now.'));
      for (const item of items.slice(0, CAP)) {
        const row = el('div', 'triage-item');
        row.append(el('strong', null, item.title));
        row.append(el('p', null, item.summary));
        row.append(el('p', 'fine', 'Why here: ' + item.why));
        const act = el('button', 'secondary', 'Open book details'); act.type = 'button';
        const confirmRow = el('div', 'triage-confirm'); confirmRow.hidden = true;
        confirmRow.append(el('span', null,
          'Confirm: open details for “' + item.title + '”? Nothing is deleted, archived or moved. '));
        const yes = el('button', 'primary', 'Confirm'); yes.type = 'button';
        const no = el('button', 'secondary', 'Cancel'); no.type = 'button';
        let armed = false;
        act.onclick = () => { if(!active(row) || !visible(act)) return; armed = true; act.hidden = true; confirmRow.hidden = false; yes.focus(); };
        no.onclick = () => { armed = false; if(!active(row)) return; confirmRow.hidden = true; act.hidden = false; act.focus(); };
        yes.onclick = () => {
          if(!armed) return;
          const allowed = active(row) && visible(confirmRow) && visible(yes);
          armed = false; confirmRow.hidden = true; act.hidden = false;
          if(!allowed) return;
          const shown = books.find(b=>b.id===item.id);
          if(!shown || !deps.open?.(shown.token)) return;
          act.disabled = true;
        };
        confirmRow.append(yes, no);
        row.append(act, confirmRow);
        box.append(row);
      }
      if (items.length > CAP)
        box.append(el('p', 'fine', '…and ' + (items.length - CAP) + ' more in this pile — shown short on purpose, none removed.'));
      host.append(box);
    }
    const draftBtn = el('button', 'secondary', 'Draft a progress note'); draftBtn.type = 'button';
    const draftBox = el('div', 'triage-draft'); draftBox.hidden = !draft;
    const draftText = el('textarea', 'triage-draft-text');
    draftText.rows = 4; draftText.setAttribute('aria-label', 'Progress note draft — edit, then copy');
    draftText.value = draft?.text ?? '';
    // Clear detached controls as well as the live view, even during a delayed lock.
    generation.clear = () => { draftText.value = ''; };
    const copyBtn = el('button', 'primary', 'Copy draft'); copyBtn.type = 'button';
    const draftNote = el('p', 'fine', 'Draft only: edit it, copy it, share it yourself. The app never sends it.');
    if (draft) draftBtn.textContent = 'Replace draft with current summary';
    draftBtn.onclick = () => {
      if (!active(draftBtn)) return;
      const current = deps.snapshot?.();
      if (!current || !active(draftBtn)) return;
      draft = {owner, text: progressDraft(current)};
      drafts.set(host,draft);
      draftText.value = draft.text; draftBtn.textContent = 'Replace draft with current summary';
      draftBox.hidden = false; draftText.focus();
    };
    draftText.oninput = () => {
      if (active(draftText) && draft && drafts.get(host) === draft) draft.text = draftText.value;
    };
    copyBtn.onclick = async () => {
      if (!active(copyBtn) || !draft || drafts.get(host) !== draft) return;
      const text = draftText.value;
      try {
        await navigator.clipboard.writeText(text);
        if (active(copyBtn)) draftNote.textContent = 'Copied. Paste it wherever you choose — nothing was sent.';
      } catch {
        if (active(copyBtn)) {
          draftText.select(); draftNote.textContent = 'Copy was blocked — the draft is selected, copy it manually. Nothing was sent.';
        }
      }
    };
    draftBox.append(draftText, copyBtn, draftNote);
    host.append(draftBtn, draftBox);
    return piles;
  }

  const detailVisits = new WeakMap();
  function openVisit(host, id) {
    const dialog = document.getElementById('detail-dialog');
    const owner = root.ThingsTriageOwner, generation = mounts.get(host);
    showDetail(id);
    if (!dialog?.open || !owner || root.ThingsTriageOwner !== owner || mounts.get(host) !== generation) return;
    let state = detailVisits.get(dialog);
    if (!state) {
      state = {visit:null};
      detailVisits.set(dialog,state);
      // The close event does not bubble. Renew only this confirmed visit's
      // still-current snapshot, never a different owner or detached panel.
      dialog.addEventListener('close', () => {
        if (dialog.open) return;
        const visit = state.visit; state.visit = null;
        if (visit && dialog.isConnected && visit.owner === root.ThingsTriageOwner && key &&
            document.getElementById('library-triage') === visit.host &&
            mounts.get(visit.host) === visit.generation && visible(visit.host)) api.refresh();
      });
    }
    state.visit = {owner,generation,host};
  }
  const api = { classify, mount, makeSource, progressDraft, CAP,
    refresh() {
      const host = document.getElementById('library-triage');
      const source = makeSource(()=>root.ThingsTriageOwner,
        ()=>root.ThingsTriageOwner && key ? books : null, id=>openVisit(host,id));
      return mount(host,source);
    },
    reset() {
      const visit = detailVisits.get(document.getElementById('detail-dialog')); if (visit) visit.visit = null;
      const h = document.getElementById('library-triage'); if (h) { drafts.delete(h); clearMount(h); h.hidden = true; }
    } };
  root.ThingsLibraryTriage = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
