// One optional recall, only over the chapter already rendered in this reader.
export function excerpt(content) {
  for (const paragraph of content.querySelectorAll('p.reader-passage,blockquote.reader-passage')) {
    const text = paragraph.textContent.trim().replace(/\s+/g, ' ');
    if (!text) continue;
    if (text.length <= 280) return text;
    const prefix = text.slice(0, 280), space = prefix.lastIndexOf(' ');
    return (space > 0 ? prefix.slice(0, space) : Array.from(prefix).slice(0, 279).join('')) + '…';
  }
  return '';
}

export function mount(host, content) {
  if (!host) return;
  const quote = excerpt(content);
  if (!quote) return;
  const add = (parent, tag, text) => {
    const node = parent.ownerDocument.createElement(tag);
    if (text) node.textContent = text;
    parent.append(node);
    return node;
  };
  const panel = add(host, 'details');
  panel.className = 'reader-notes';
  add(panel, 'summary', 'Recall this chapter');
  const label = add(panel, 'label', 'What do you remember? Try one sentence before looking. This draft is not saved.');
  const draft = add(label, 'textarea');
  draft.rows = 2;
  draft.maxLength = 400;
  draft.autocomplete = 'off';
  draft.spellcheck = false;
  const compare = add(panel, 'button', 'Compare with a chapter excerpt');
  compare.className = 'secondary';
  compare.type = 'button';
  const source = add(panel, 'div');
  source.hidden = true;
  source.id = 'reader-recall-source';
  source.setAttribute('role', 'status');
  compare.setAttribute('aria-controls', source.id);
  compare.setAttribute('aria-expanded', 'false');
  compare.addEventListener('click', () => {
    source.hidden = false;
    source.textContent = 'From this chapter: “' + quote + '”';
    compare.setAttribute('aria-expanded', 'true');
  });
  panel.addEventListener('toggle', () => {
    if (panel.open) return;
    draft.value = '';
    source.textContent = '';
    source.hidden = true;
    compare.setAttribute('aria-expanded', 'false');
  });
}
