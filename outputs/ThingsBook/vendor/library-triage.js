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

  /* books: [{id,title,status,added,lastRead,pages,dueDate,
              progress:{percent},highlights:[{has,recallDue}]}]
     dueDate ('YYYY-MM-DD', optional) is the reading due date set in
     Book details; this panel only watches it — renewing or finishing
     stays the user's own action outside the app. */
  function classify(books, now) {
    now = typeof now === 'number' ? now : Date.now();
    const today = dayKey(now);
    const piles = { needs: [], worth: [], low: [] };
    for (const b of books || []) {
      if (!b || typeof b !== 'object' || !b.id) continue;
      const title = b.title || 'Untitled';
      const pct = Math.max(0, Math.min(100, Number(b.progress?.percent) || 0));
      const finished = b.status === 'finished' || pct >= 100;
      const highlights = (b.highlights || []).filter(h => h && (h.has || String(h.text || '').trim() || String(h.note || '').trim()));
      const dueNotes = highlights.filter(h => /^\d{4}-\d{2}-\d{2}$/.test(h.recallDue || '') && h.recallDue <= today);
      const staleDays = b.lastRead ? Math.floor((now - b.lastRead) / DAY) : null;
      const dueOffset = (!finished && /^\d{4}-\d{2}-\d{2}$/.test(b.dueDate || ''))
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
          summary: dueNotes.length + (dueNotes.length === 1 ? ' note' : ' notes') + ' due for recall',
          why: 'You asked to remember ' + (dueNotes.length === 1 ? 'this passage' : 'these passages') +
            ' and the day has come', sort: dueNotes.length });
      } else if (!finished && pct > 0 && staleDays !== null && staleDays >= 14) {
        piles.needs.push({ id: b.id, title,
          summary: 'Reading stalled at ' + pct + '%',
          why: 'Last opened ' + days(staleDays) + ' ago — a page today keeps the thread', sort: staleDays });
      } else if (!finished && pct > 0) {
        piles.worth.push({ id: b.id, title,
          summary: 'In progress — ' + pct + '% through',
          why: staleDays === 0 ? 'Opened today; momentum is warm' :
            'Last opened ' + days(Math.max(1, staleDays || 1)) + ' ago', sort: -(b.lastRead || 0) });
      } else if (!finished && highlights.length) {
        piles.worth.push({ id: b.id, title,
          summary: highlights.length + (highlights.length === 1 ? ' saved note' : ' saved notes') + ', not started',
          why: 'You marked passages before starting — worth a look before they cool', sort: -(b.added || 0) });
      } else if (!finished && !b.lastRead && b.added && now - b.added >= 30 * DAY) {
        const shelfDays = Math.floor((now - b.added) / DAY);
        piles.worth.push({ id: b.id, title,
          summary: 'Forgotten on the shelf — never opened',
          why: 'Added ' + days(shelfDays) + ' ago and not opened yet; a first page today, or let it go guilt-free',
          sort: -(b.added || 0) });
      } else if (!finished) {
        piles.worth.push({ id: b.id, title,
          summary: 'To read' + (b.pages ? ' · ' + b.pages + ' pages' : ''),
          why: b.added && now - b.added < 7 * DAY ? 'Added this week' : 'Waiting on the shelf, no hurry stated',
          sort: -(b.added || 0) });
      } else {
        piles.low.push({ id: b.id, title,
          summary: 'Finished' + (highlights.length ? ' · ' + highlights.length + (highlights.length === 1 ? ' note' : ' notes') + ' kept' : ''),
          why: 'Done — revisiting is a choice, never a chore', sort: -(b.lastRead || 0) });
      }
    }
    piles.needs.sort((a, b) => b.sort - a.sort);
    piles.worth.sort((a, b) => a.sort - b.sort);
    piles.low.sort((a, b) => a.sort - b.sort);
    return { ...piles, counts: { needs: piles.needs.length, worth: piles.worth.length, low: piles.low.length } };
  }

  /* Draft-and-approve: a plain progress note the user can edit and
     copy. It is never sent anywhere by the app. */
  function progressDraft(books, now) {
    const piles = classify(books, now);
    const top = piles.needs.slice(0, 3).map(i => i.title + ' — ' + i.summary.toLowerCase());
    return 'My reading follow-ups: ' + piles.counts.needs + ' needing me, ' +
      piles.counts.worth + ' worth a look, ' + piles.counts.low + ' resting.' +
      (top.length ? ' First up: ' + top.join('; ') + '.' : ' Nothing is overdue or stalled.') +
      ' (Draft only — edit before sharing; the app sends nothing.)';
  }

  const PILES = [
    ['needs', 'Needs you', 'Due back soon or overdue, notes due for recall, or reading gone quiet for two weeks.'],
    ['worth', 'Worth a look', 'In progress, freshly added, or marked before starting.'],
    ['low', 'Low priority', 'Finished. Nothing here needs you today.']
  ];

  /* deps: {snapshot(): books|null, open(id)} — open runs only after
     confirm. snapshot returns null while locked. */
  function mount(host, deps) {
    if (!host || !deps) return null;
    const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };
    host.replaceChildren();
    const books = deps.snapshot ? deps.snapshot() : null;
    if (!books) { host.hidden = true; return null; }
    host.hidden = false;
    const piles = classify(books);
    host.append(el('h2', null, 'Your library, sorted'));
    host.append(el('p', 'fine',
      'Sorted on this device from your own progress, last-opened dates, due dates and note recall days. ' +
      'Nothing is deleted, archived or moved here, nothing is renewed for you, and nothing opens until you confirm.'));
    const total = piles.counts.needs + piles.counts.worth + piles.counts.low;
    if (!total) {
      host.append(el('p', 'fine', 'Empty inbox: no books yet. Add one and it will sort itself here.'));
      return piles;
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
        act.onclick = () => { act.hidden = true; confirmRow.hidden = false; yes.focus(); };
        no.onclick = () => { confirmRow.hidden = true; act.hidden = false; act.focus(); };
        yes.onclick = () => { if (deps.open) deps.open(item.id); };
        confirmRow.append(yes, no);
        row.append(act, confirmRow);
        box.append(row);
      }
      if (items.length > CAP)
        box.append(el('p', 'fine', '…and ' + (items.length - CAP) + ' more in this pile — shown short on purpose, none removed.'));
      host.append(box);
    }
    const draftBtn = el('button', 'secondary', 'Draft a progress note'); draftBtn.type = 'button';
    const draftBox = el('div', 'triage-draft'); draftBox.hidden = true;
    const draftText = el('textarea', 'triage-draft-text');
    draftText.rows = 4; draftText.setAttribute('aria-label', 'Progress note draft — edit, then copy');
    const copyBtn = el('button', 'primary', 'Copy draft'); copyBtn.type = 'button';
    const draftNote = el('p', 'fine', 'Draft only: edit it, copy it, share it yourself. The app never sends it.');
    draftBtn.onclick = () => { draftText.value = progressDraft(books); draftBox.hidden = false; draftText.focus(); };
    copyBtn.onclick = async () => {
      try { await navigator.clipboard.writeText(draftText.value); draftNote.textContent = 'Copied. Paste it wherever you choose — nothing was sent.'; }
      catch { draftText.select(); draftNote.textContent = 'Copy was blocked — the draft is selected, copy it manually. Nothing was sent.'; }
    };
    draftBox.append(draftText, copyBtn, draftNote);
    host.append(draftBtn, draftBox);
    return piles;
  }

  const api = { classify, mount, progressDraft, CAP,
    refresh() { return mount(document.getElementById('library-triage'), root.ThingsTriageSource); },
    reset() { const h = document.getElementById('library-triage'); if (h) { h.replaceChildren(); h.hidden = true; } } };
  root.ThingsLibraryTriage = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
