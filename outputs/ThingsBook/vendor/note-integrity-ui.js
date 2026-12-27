'use strict';
/* Note & source integrity panel, inside "Bookmarks, highlights &
   notes". Paste a note you plan to quote (or pull this book's saved
   notes in), record source + page, and get sentence-level evidence:
   uncited quotes, missing page/source, reference-format cues.
   Local only; the limits banner shows before any result. Nothing
   here judges who wrote a sentence. */
(function () {
  const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };
  const reader = () => (typeof ThingsReader !== 'undefined' ? ThingsReader : null);

  function mount() {
    const host = document.querySelector('.reader-notes');
    if (!host || document.getElementById('note-integrity') || !window.NoteIntegrity) return;
    const box = el('section', 'note-integrity'); box.id = 'note-integrity';
    box.append(el('h3', null, 'Note & source integrity — evidence, never a verdict'));
    box.append(el('p', 'fine integrity-limits', window.NoteIntegrity.LIMITS));

    const note = el('textarea'); note.rows = 4; note.maxLength = 20000;
    note.setAttribute('aria-label', 'Note or quote you plan to use');
    note.placeholder = 'Paste the note or quote you plan to use. It stays on this device.';
    const source = el('input'); source.type = 'text'; source.maxLength = 300;
    source.setAttribute('aria-label', 'Source title and author');
    source.placeholder = 'Source title / author (as recorded)';
    const page = el('input'); page.type = 'text'; page.maxLength = 40;
    page.setAttribute('aria-label', 'Page or location in the source');
    page.placeholder = 'Page / location';
    const references = el('textarea'); references.rows = 2; references.maxLength = 5000;
    references.setAttribute('aria-label', 'References, one per line');
    references.placeholder = 'Optional: one reference per line. DOI / arXiv / year shape only — existence is not checked.';

    const status = el('p', 'fine'); status.setAttribute('role', 'status');
    const out = el('pre', 'integrity-output'); out.hidden = true;
    let lastReceipt = '', owner = null, receiptInputs = null, generation = 0;
    const dialog = document.getElementById('reader-dialog');
    const fields = [note, source, page, references];
    const live = () => {
      const session = reader()?.context?.();
      return session && !session.disposing && !session.loading && dialog?.open &&
        !window.ThingsNoteIntegrityLocked && typeof pendingLock !== 'undefined' && !pendingLock &&
        typeof key !== 'undefined' && key &&
        !document.getElementById('app')?.inert ? session : null;
    };
    const invalidate = () => {
      generation++; lastReceipt = ''; receiptInputs = null;
      out.textContent = ''; out.hidden = true; status.textContent = '';
    };
    const clear = () => {
      invalidate(); owner = null;
      fields.forEach(field => field.value = '');
    };
    const bind = () => {
      const current = live();
      if (!current || (owner && owner !== current)) { clear(); return null; }
      owner = current;
      return current;
    };
    fields.forEach(field => field.addEventListener('input', () => {
      if (bind()) invalidate();
    }));
    window.ThingsNoteIntegrity = { clear };

    const useSaved = el('button', 'secondary', 'Use this book’s saved notes');
    useSaved.type = 'button';
    useSaved.onclick = () => {
      const session = bind();
      if (!session) return;
      invalidate();
      const items = [...(session?.highlights || []), ...(session?.bookmarks || [])]
        .map(h => [h.text, h.note].filter(Boolean).join(' — ')).filter(Boolean);
      if (!items.length) { status.textContent = 'No saved notes or highlights in this book yet.'; return; }
      note.value = items.join('\n').slice(0, note.maxLength);
      source.value = [session.title, session.author === 'Unknown author' ? '' : session.author].filter(Boolean).join(' — ').slice(0, source.maxLength);
      page.value = ''; references.value = '';
      status.textContent = items.length + ' saved item(s) loaded locally. Add the page for any quote.';
    };

    const check = el('button', 'primary', 'Check note (local, evidence only)');
    check.type = 'button';
    check.onclick = () => {
      if (!bind()) return;
      invalidate();
      if (!note.value.trim()) { status.textContent = 'Paste a note first, or load this book’s saved notes.'; return; }
      const report = window.NoteIntegrity.checkNote(note.value,
        { title: source.value, page: page.value }, references.value);
      lastReceipt = window.NoteIntegrity.receipt(report, new Date().toISOString().slice(0, 10));
      receiptInputs = fields.map(field => field.value);
      out.textContent = lastReceipt; out.hidden = false;
      status.textContent = report.flags.length
        ? report.flags.length + ' flag(s) to look at — evidence above, not a verdict.'
        : 'No pattern matched. That is not proof the note is clean.';
    };

    const copy = el('button', 'secondary', 'Copy receipt');
    copy.type = 'button';
    copy.onclick = async () => {
      if (!bind()) return;
      if (!lastReceipt || !receiptInputs || fields.some((field, i) => field.value !== receiptInputs[i])) {
        invalidate(); status.textContent = 'Run the check first.'; return;
      }
      const ticket = generation, current = owner;
      try {
        await navigator.clipboard.writeText(lastReceipt);
        if (live() === current && generation === ticket) status.textContent = 'Receipt copied — limits travel with it.';
      } catch {
        if (live() === current && generation === ticket) status.textContent = 'Copy failed; select the receipt text above instead.';
      }
    };

    const row = el('div', 'row'); row.append(useSaved, check, copy);
    box.append(note, source, page, references, row, status, out);
    host.append(box);

    // Reader close/lock invalidate synchronously before any awaited save;
    // observers also clear on an emptied passage, hidden dialog or pagehide.
    if (dialog) new MutationObserver(() => { if (!dialog.open) clear(); })
      .observe(dialog, { attributes: true, attributeFilter: ['open'] });
    const content = document.getElementById('reader-content');
    if (content) new MutationObserver(() => { if (!content.querySelector('.reader-passage')) clear(); })
      .observe(content, { childList: true });
    window.addEventListener('pagehide', clear);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount);
  else mount();
})();
