// One optional recall, only over the chapter already rendered in this reader.
export function excerpt(content) {
  for (const paragraph of content.querySelectorAll('p.reader-passage,blockquote.reader-passage,li.reader-passage,pre.reader-passage')) {
    const text = paragraph.tagName === 'PRE' ? paragraph.textContent.trim() : paragraph.textContent.trim().replace(/\s+/g, ' ');
    if (!text) continue;
    if (text.length <= 280) return text;
    const prefix = text.slice(0, 280), space = Math.max(prefix.lastIndexOf(' '), prefix.lastIndexOf('\n'));
    return (space > 0 ? prefix.slice(0, space) : Array.from(prefix).slice(0, 279).join('')) + '…';
  }
  return '';
}

// Read only whole passages strictly before the current passage. Ordinals
// match the reader's .reader-passage cursor, including skipped headings.
export function earlierPassages(content, cursor) {
  const nodes = [...content.querySelectorAll('.reader-passage')];
  if (!Number.isInteger(cursor) || cursor < 1 || cursor >= nodes.length || nodes[cursor].dataset.passage !== String(cursor)) return [];
  const result = [];
  for (let i = cursor - 1; i >= 0 && result.length < 3; i--) {
    const node = nodes[i];
    if (node.dataset.passage !== String(i)) return [];
    if (!['P','BLOCKQUOTE','LI','PRE'].includes(node.tagName)) continue;
    const text = node.textContent.trim().replace(/\s+/g, ' ');
    if (!text) continue;
    const chars = Array.from(text);
    result.unshift({ordinal:i+1, text:chars.length > 180 ? chars.slice(0,179).join('')+'…' : text});
  }
  return result;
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
  // The Notes tool expands native details automatically. Keep this exercise collapsed with its own button.
  const toggle = add(host, 'button', 'Recall this chapter');
  toggle.type = 'button';
  toggle.className = 'secondary';
  const panel = add(host, 'div');
  panel.id = 'reader-recall-exercise';
  panel.hidden = true;
  toggle.setAttribute('aria-controls', panel.id);
  toggle.setAttribute('aria-expanded', 'false');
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
  // Bind this lazy view to the exact live reader owner and chapter instance.
  let clearReview = () => {};
  const reader = typeof ThingsReader === 'undefined' ? null : ThingsReader;
  const owner = reader?.context();
  if (owner?.epub) {
    const location = owner.location, doc = host.ownerDocument, dialog = host.closest('dialog');
    const button = add(panel, 'button', 'Review earlier passages');
    button.type = 'button'; button.className = 'secondary';
    const review = add(panel, 'div');
    review.id = 'reader-earlier-review'; review.hidden = true; review.setAttribute('role','status');
    review.style.cssText='font-size:.875rem;line-height:1.4;overflow-wrap:anywhere;margin-top:.4rem';
    button.setAttribute('aria-controls',review.id); button.setAttribute('aria-expanded','false');
    const privacy = doc.getElementById('privacy-screen');
    let observer = null, cursor = null;
    const current = () => reader.context() === owner && owner.location === location &&
      !owner.loading && !owner.disposing && panel.isConnected && content.isConnected &&
      !panel.hidden && panel.getClientRects().length > 0 && (!dialog || dialog.open) && !privacy?.open && doc.visibilityState !== 'hidden';
    clearReview = () => {
      observer?.disconnect(); observer = null;
      doc.removeEventListener('visibilitychange', clearReview);
      doc.defaultView.removeEventListener('pagehide', clearReview);
      content.removeEventListener('scroll', check);
      cursor = null; review.replaceChildren(); review.hidden = true;
      button.setAttribute('aria-expanded','false');
    };
    const check = () => {
      if (!current() || owner.paragraph !== cursor) { clearReview(); return false; }
      return true;
    };
    button.addEventListener('click', () => {
      if (!review.hidden) { clearReview(); return; }
      if (!current()) { clearReview(); return; }
      cursor = owner.paragraph;
      const rows = earlierPassages(content,cursor);
      review.replaceChildren();
      add(review,'p','Earlier in this chapter, before your current place. These are source excerpts, not a summary or proof of what you read or heard.');
      if (!rows.length) add(review,'p','No complete earlier passage at this place.');
      for (const row of rows) add(review,'p','Chapter '+(location+1)+', passage '+row.ordinal+': “'+row.text+'”');
      if (!check()) return;
      review.hidden = false; button.setAttribute('aria-expanded','true');
      // Reader setPassage/updateScreen and progress already publish their
      // cursor receipts in the DOM, including narration with follow off.
      // Listen only while explicitly revealed: no idle animation-frame poll.
      const lineage = [];
      for (let node = host; node; node = node.parentElement) lineage.push(node);
      observer = new MutationObserver(records => {
        // Even a same-task hide/show or detach/reinsert invalidates a reveal.
        if (records.some(record => record.type === 'attributes' ||
          record.target === host || [...record.removedNodes].some(node => lineage.includes(node)))) {
          clearReview(); return;
        }
        check();
      });
      for (const node of lineage)
        observer.observe(node,{childList:true,attributes:true,attributeFilter:['hidden','open']});
      if (privacy) observer.observe(privacy,{attributes:true,attributeFilter:['hidden','open']});
      for (const id of ['reader-progress','reader-screen-status']) {
        const receipt = doc.getElementById(id);
        if (receipt) observer.observe(receipt,{childList:true,characterData:true,subtree:true});
      }
      doc.addEventListener('visibilitychange',clearReview);
      doc.defaultView.addEventListener('pagehide',clearReview);
      content.addEventListener('scroll',check,{passive:true});
    });
  }
  toggle.addEventListener('click', () => {
    panel.hidden = !panel.hidden;
    toggle.setAttribute('aria-expanded', String(!panel.hidden));
    if (!panel.hidden) return;
    clearReview();
    draft.value = '';
    source.textContent = '';
    source.hidden = true;
    compare.setAttribute('aria-expanded', 'false');
  });
}
