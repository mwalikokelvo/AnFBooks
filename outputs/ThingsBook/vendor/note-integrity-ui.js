'use strict';
/* Note & source integrity panel, inside "Bookmarks, highlights &
   notes". Paste a note you plan to quote (or pull this book's saved
   notes in), record source + page, and get sentence-level evidence:
   uncited quotes, missing page/source, invented-looking references.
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
    let lastReceipt = '';

    const useSaved = el('button', 'secondary', 'Use this book’s saved notes');
    useSaved.type = 'button';
    useSaved.onclick = () => {
      const session = reader()?.context?.();
      const items = [...(session?.highlights || []), ...(session?.bookmarks || [])]
        .map(h => [h.text, h.note].filter(Boolean).join(' — ')).filter(Boolean);
      if (!items.length) { status.textContent = 'No saved notes or highlights in this book yet.'; return; }
      note.value = items.join('\n');
      const book = session?.book;
      if (book && !source.value) source.value = [book.title, book.author].filter(Boolean).join(' — ');
      status.textContent = items.length + ' saved item(s) loaded locally. Add the page for any quote.';
    };

    const check = el('button', 'primary', 'Check note (local, evidence only)');
    check.type = 'button';
    check.onclick = () => {
      if (!note.value.trim()) { status.textContent = 'Paste a note first, or load this book’s saved notes.'; return; }
      const report = window.NoteIntegrity.checkNote(note.value,
        { title: source.value, page: page.value }, references.value);
      lastReceipt = window.NoteIntegrity.receipt(report, new Date().toISOString().slice(0, 10));
      out.textContent = lastReceipt; out.hidden = false;
      status.textContent = report.flags.length
        ? report.flags.length + ' flag(s) to look at — evidence above, not a verdict.'
        : 'No pattern matched. That is not proof the note is clean.';
    };

    const copy = el('button', 'secondary', 'Copy receipt');
    copy.type = 'button';
    copy.onclick = async () => {
      if (!lastReceipt) { status.textContent = 'Run the check first.'; return; }
      try { await navigator.clipboard.writeText(lastReceipt); status.textContent = 'Receipt copied — limits travel with it.'; }
      catch { status.textContent = 'Copy failed; select the receipt text above instead.'; }
    };

    const row = el('div', 'row'); row.append(useSaved, check, copy);
    box.append(note, source, page, references, row, status, out);
    host.append(box);

    // Privacy lifecycle, same as the timeline panel: pasted notes and
    // the receipt blank when the reader closes or the passage empties,
    // so a hidden dialog never retains the previous book's text.
    const clear = () => {
      note.value = ''; source.value = ''; page.value = ''; references.value = '';
      out.textContent = ''; out.hidden = true; status.textContent = ''; lastReceipt = '';
    };
    const dialog = document.getElementById('reader-dialog');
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
