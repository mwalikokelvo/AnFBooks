// A local, optional picker over the reader's actual metadata. No persistence or network.
const norm = value => typeof value === 'string' ? value.trim().toLowerCase() : '';
const tagsOf = book => Array.isArray(book.tags) ? [...new Set(book.tags.map(norm).filter(Boolean))] : [];
const compare = (a,b) => a < b ? -1 : a > b ? 1 : 0;
export const bookTags = books => [...new Set(books.flatMap(tagsOf))].sort(compare);
export function estimate(book) {
  const progress = book.progress?.percent ?? (book.status === 'unread' ? 0 : NaN);
  if (typeof progress !== 'number' || !Number.isFinite(progress) || progress < 0 || progress >= 100 ||
      !Number.isFinite(book.pages) || book.pages <= 0) return null;
  const remaining = book.pages * (100 - progress) / 100;
  const pages = Math.ceil(remaining), minutes = Math.ceil(remaining * 1.5);
  return Number.isSafeInteger(pages) && pages > 0 && Number.isSafeInteger(minutes) && minutes > 0 ? {pages,minutes} : null;
}
export function pickBooks(books, {pages=null, minutes=null, include=[], exclude=[]} = {}) {
  const limit = n => n === null || (typeof n === 'number' && Number.isFinite(n) && n > 0);
  if (!limit(pages) || !limit(minutes)) throw new RangeError('Enter a positive finite limit or leave it blank.');
  const must = include.map(norm).filter(Boolean), avoid = exclude.map(norm).filter(Boolean);
  return books.filter(book => {
    if (!['unread','reading'].includes(book.status) || (book.progress?.percent ?? 0) >= 100) return false;
    const tags = tagsOf(book);
    return !tags.includes('dnf') && !tags.includes('did not finish') && !tags.includes('did-not-finish') && must.every(t => tags.includes(t)) && !avoid.some(t => tags.includes(t));
  }).map(book => ({book, estimate:estimate(book)})).filter(row =>
    (pages === null || (row.estimate && row.estimate.pages <= pages)) &&
    (minutes === null || (row.estimate && row.estimate.minutes <= minutes))
  ).sort((a,b) => (a.estimate?.pages ?? Infinity) - (b.estimate?.pages ?? Infinity) ||
    compare(norm(a.book.title),norm(b.book.title)) || compare(a.book.id,b.book.id)).slice(0,3);
}

export function openPicker(valid, getBooks, readBook) {
  if (!valid() || document.querySelector('dialog[open]')) return;
  const dialog = document.createElement('dialog');
  dialog.id = 'local-book-picker';
  dialog.setAttribute('aria-labelledby','constraint-title');
  dialog.innerHTML = `<style>
    #local-book-picker ul {padding:0;list-style:none}
    #local-book-picker li {display:flex;align-items:center;justify-content:space-between;gap:12px;border-top:1px solid var(--line);padding:8px 0}
    #local-book-picker li p {overflow-wrap:anywhere}
    #local-book-picker button {flex-shrink:0;min-height:48px}
    @media(prefers-color-scheme:dark){
      #local-book-picker {--paper:#243b33;--ink:#f7f5ef;--line:#647b6c;color-scheme:dark}
      #local-book-picker label {color:#d9dfd2}
      #local-book-picker input:not([type=file]),#local-book-picker select {background:#182e27;color:var(--ink)}
      #local-book-picker .secondary {background:#3a5147;color:var(--ink)}
    }
    </style><form><div class="dialog-heading"><h2 id="constraint-title">Find a book for now</h2><button class="close" type="button" aria-label="Close">×</button></div>
    <p>Choose limits and tags from your own library. Estimates use reading progress and about 1.5 minutes per remaining page, not your measured pace.</p>
    <label>Maximum remaining pages <input name="pages" type="number" min="1" step="1" inputmode="numeric" placeholder="Any"></label>
    <label>Maximum estimated minutes <input name="minutes" type="number" min="1" step="1" inputmode="numeric" placeholder="Any"></label>
    <label>Include all selected tags <select name="include" multiple size="3"></select></label>
    <label>Exclude any selected tags <select name="exclude" multiple size="3"></select></label>
    <p>Select no tags to leave that filter open.</p>
    <button type="submit" class="primary">Find matches</button>
    <div role="status" aria-live="polite"></div><ul aria-label="Matching books"></ul></form>`;
  const form = dialog.querySelector('form'), status = dialog.querySelector('[role=status]'), results = dialog.querySelector('ul');
  const fields = form.elements;
  const active = () => valid() && dialog.open && [...document.querySelectorAll('dialog[open]')].every(d => d === dialog);
  const purge = () => { observer.disconnect(); if (dialog.open) dialog.close(); dialog.replaceChildren(); dialog.remove(); };
  const observer = new MutationObserver(() => { if (!active()) purge(); });
  dialog.addEventListener('close',purge,{once:true});
  dialog.querySelector('.close').onclick = purge;
  for (const name of ['include','exclude']) for (const tag of bookTags(getBooks())) fields[name].add(new Option(tag,tag));
  form.oninput = () => { if (!active()) return purge(); results.replaceChildren(); status.textContent = ''; };
  form.onsubmit = event => {
    event.preventDefault();
    if (!active()) return purge();
    const snapshot = getBooks();
    const constraints = {pages:fields.pages.value === '' ? null : Number(fields.pages.value),
      minutes:fields.minutes.value === '' ? null : Number(fields.minutes.value),
      include:[...fields.include.selectedOptions].map(o=>o.value),exclude:[...fields.exclude.selectedOptions].map(o=>o.value)};
    results.replaceChildren();
    const matches = pickBooks(snapshot,constraints);
    status.textContent = !snapshot.length ? 'Your library is empty.' : matches.length ?
      `${matches.length} matching book${matches.length === 1 ? '' : 's'} (up to 3).` : 'No exact match. Try changing a limit or tag.';
    for (const {book,estimate} of matches) {
      const row = document.createElement('li'), detail = document.createElement('p'), button = document.createElement('button');
      detail.textContent = `${book.title} · ${estimate ? `about ${estimate.pages} pages / ${estimate.minutes} min left` : 'remaining pages and time unknown'}${tagsOf(book).length ? ' · Tags: '+tagsOf(book).join(', ') : ' · Untagged'}`;
      button.type = 'button'; button.className = 'secondary'; button.textContent = 'Open book';
      button.setAttribute('aria-label',`Open ${book.title}`);
      button.onclick = () => {
        if (!active() || !pickBooks(getBooks(),constraints).some(row => row.book.token === book.token && row.book.id === book.id && row.book.title === book.title && row.estimate?.pages === estimate?.pages && row.estimate?.minutes === estimate?.minutes && JSON.stringify(tagsOf(row.book)) === JSON.stringify(tagsOf(book)))) return purge();
        purge(); readBook(book.id);
      };
      row.append(detail,button); results.append(row);
    }
  };
  document.body.append(dialog);
  dialog.showModal();
  observer.observe(document.body,{subtree:true,attributes:true,attributeFilter:['open','inert','hidden']});
}
