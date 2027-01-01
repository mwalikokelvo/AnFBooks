'use strict';
(() => {
  const dock = window.ThingsReaderDock, dialog = document.getElementById('reader-dialog');
  if (!dock || !dialog) return;
  const make = (tag, cls, text) => { const node = document.createElement(tag); if (cls) node.className = cls; if (text) node.textContent = text; return node; };
  const label = (control, text, cls = '') => { if (!control || control.closest('label')) return; const wrap = make('label', cls); wrap.append(make('span', 'tool-label', text)); control.replaceWith(wrap); wrap.append(control); };

  const tools = dialog.querySelector('.sanctuary-reader-tools');
  if (tools) {
    const study = make('div', 'study-tools');
    for (const button of [...tools.querySelectorAll(':scope > button')]) if (/^(Reflections|Dictionary|Cite|Compare|Flashcard|Links?)$/.test(button.textContent.trim())) study.append(button);
    if (study.children.length) dock.addSection('Study', [study], 'Notes');
  }

  for (const button of document.querySelectorAll('.sidebar button.secondary')) { button.classList.remove('secondary'); button.classList.add('nav-item', 'study-link'); }

  const focus = document.getElementById('reader-focus');
  if (focus && typeof showDetail === 'function') {
    const details = make('button', 'secondary', 'Details'); details.type = 'button'; details.id = 'reader-details'; details.setAttribute('aria-label', 'Edit book details');
    details.onclick = () => { const id = ThingsReader.context()?.id; if (id) showDetail(id, true); };
    focus.before(details);
    document.getElementById('detail-dialog')?.addEventListener('close', () => {
      const book = typeof books !== 'undefined' && books.find(b => b.id === ThingsReader.context()?.id); if (!book) return;
      document.getElementById('reader-title').textContent = book.title;
      const eyebrow = dialog.querySelector('.dialog-heading .eyebrow'); if (eyebrow) eyebrow.textContent = [book.author && book.author !== 'Unknown author' ? book.author : '', book.format === 'PDF' ? 'PDF' : ''].filter(Boolean).join(' · ') || 'ONE MORE CHAPTER';
    });
  }

  label(dialog.querySelector('input[aria-label="Narration passage"]'), 'Passage in this chapter', 'wide-tool');
  label(dialog.querySelector('select[aria-label="Ambient sound"]'), 'Ambient sound');
  label(dialog.querySelector('input[aria-label="Ambient volume"]'), 'Ambient volume');
  const previous = document.getElementById('narrator-previous'), next = document.getElementById('narrator-next');
  if (previous) { previous.textContent = '↶ Previous passage'; previous.title = 'Read the previous passage'; }
  if (next) { next.textContent = 'Next passage ↷'; next.title = 'Skip to the next passage'; }

  const updaters = [];
  new MutationObserver(() => { for (const update of updaters) update(); }).observe(dialog, {attributes:true, attributeFilter:['open']});
  dock.onExpand = () => { for (const update of updaters) update(); };
  const show = (id, format) => { const input = typeof id === 'string' ? document.getElementById(id) : id; if (!input || input.dataset.valueShown) return; input.dataset.valueShown = 'true'; const value = make('output', 'tool-value'); const update = () => { value.textContent = format(Number(input.value)); }; input.addEventListener('input', update); input.addEventListener('change', update); input.after(value); update(); updaters.push(update); };
  show('reader-size', v => v + ' px');
  show('reader-tracking', v => v ? v.toFixed(2) + ' em' : 'Normal');
  show('reader-measure', v => v + ' characters');
  show('narrator-volume', v => Math.round(v * 100) + '%');
  show(dialog.querySelector('input[aria-label="Ambient volume"]'), v => Math.round(v * 100) + '%');

  for (const input of dialog.querySelectorAll('.reader-dock input[type=file]')) {
    const button = make('button', 'secondary', 'Choose a font file…'), name = make('span', 'tool-file-name', 'No font chosen');
    button.type = 'button'; button.onclick = () => input.click(); input.classList.add('visually-hidden'); input.tabIndex = -1;
    input.addEventListener('change', () => { name.textContent = input.files?.[0]?.name || 'No font chosen'; });
    input.after(button, name);
  }
})();
