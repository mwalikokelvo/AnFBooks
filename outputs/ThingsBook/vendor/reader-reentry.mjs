// Use only verified exact-coordinate material strictly before the saved passage.
function earlier(book, current, passages, paragraphize) {
  const {location, paragraph} = current;
  const cache = new Map([[location, passages().map(n => n.textContent)]]);
  const marks = [...(book.highlights || [])].sort((a, b) => (b?.created || 0) - (a?.created || 0));
  for (const mark of marks) {
    if (!mark || !Number.isInteger(mark.location) || mark.location < 0 || mark.location > location ||
        !Number.isInteger(mark.paragraph) || mark.paragraph < 0 ||
        (mark.location === location && mark.paragraph >= paragraph) ||
        typeof mark.text !== 'string' || !mark.text.trim()) continue;
    if (!cache.has(mark.location)) {
      const urls = [];
      try {
        const {epub} = current;
        const host = ReaderCore.safeChapter(epub.chapters[mark.location], epub.files, urls);
        cache.set(mark.location, paragraphize(host).map(n => n.textContent));
      } catch { cache.set(mark.location, []); }
      finally { for (const url of urls) URL.revokeObjectURL(url); }
    }
    let source = cache.get(mark.location)[mark.paragraph];
    if (!source) continue;
    if (mark.start != null || mark.end != null) {
      if (!Number.isInteger(mark.start) || !Number.isInteger(mark.end) ||
          mark.start < 0 || mark.end <= mark.start || mark.end > source.length) continue;
      source = source.slice(mark.start, mark.end);
    }
    if (mark.text === source.trim().slice(0, 3000)) {
      const chars = [...mark.text];
      return chars.slice(0,240).join('') + (chars.length > 240 ? '…' : '');
    }
  }
  return '';
}

export function mount(book, current, reader, passages, paragraphize, pageSpan) {
  const saved = book.progress;
  if (!reader.open || document.querySelector('.privacy-curtain') || book.status === 'finished' ||
      saved?.percent === 100 || saved?.passageScheme !== 2 ||
      !Number.isInteger(saved.location) || !Number.isInteger(saved.paragraph) ||
      saved.location !== current.location || saved.paragraph !== current.paragraph ||
      !passages()[saved.paragraph]?.textContent.trim()) return;
  // The initial layout can still settle before this lazy module arrives.
  // Set the same saved fraction again immediately, never animate underneath
  // the card. Page/spread mode keeps the reader's existing page alignment.
  const content = document.getElementById('reader-content');
  const restoreScroll = () => {
    const paged = ['paged', 'spread'].includes(reader.dataset.layout);
    const offset = (saved.scroll || 0) * Math.max(0, paged ? content.scrollWidth-content.clientWidth : content.scrollHeight-content.clientHeight);
    const target = paged ? Math.round(offset/pageSpan())*pageSpan() : offset;
    content.scrollTo({[paged ? 'left' : 'top']:target, behavior:'instant'});
  };
  const dialog = document.createElement('dialog');
  dialog.id = 'reader-reentry';
  dialog.dataset.theme = reader.dataset.theme;
  dialog.setAttribute('aria-labelledby', 'reader-reentry-title');
  const add = (tag, text) => {
    const node = document.createElement(tag);
    node.textContent = text;
    dialog.append(node);
    return node;
  };
  add('h2', 'Where you left off').id = 'reader-reentry-title';
  add('p', current.epub.chapters[saved.location].title);
  const previous = earlier(book, current, passages, paragraphize);
  if (previous) add('blockquote', previous).setAttribute('aria-label', 'Earlier highlight');
  const label = add('label', 'What do you remember? In your own words (optional, not saved).');
  label.htmlFor = 'reader-reentry-draft';
  const draft = add('textarea', '');
  draft.id = label.htmlFor;
  draft.spellcheck = false;
  draft.setAttribute('autocomplete', 'off');
  const resume = add('button', 'Skip to saved place');
  resume.type = 'button';
  resume.className = 'primary';
  resume.autofocus = true;
  resume.onclick = () => dialog.close();
  dialog.addEventListener('keydown', event => {
    if (event.key !== 'Escape') return;
    event.preventDefault();
    event.stopPropagation();
    dialog.close();
  });
  dialog.addEventListener('close', () => {
    if (!dialog.isConnected) return;
    dialog.remove();
    content.focus({preventScroll:true});
    restoreScroll();
  }, {once:true});
  reader.append(dialog);
  try { dialog.showModal(); restoreScroll(); } catch { dialog.remove(); }
}
