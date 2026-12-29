'use strict';
/* Reading queue import + cover collage — rescued ideas, original code.
   Import ONE reading-queue JSON file (e.g. exported by AnF): the file is
   read on this device only. Nothing is fetched, subscribed to, or opened:
   a url in the file is shown as plain text, never as a link, and the app
   never visits it. Queue titles are stored unencrypted in this browser
   profile (they are a wish list, not your books) — the panel says so and
   offers Clear. The collage mirrors the books currently on screen (the
   shelf/tag/filter you picked): real cover art where a book has it, a
   title tile where it does not. Tapping a tile searches that title. */
(function (root) {
  const KEY = 'anfbooks-reading-queue-v1', CAP = 500;
  const clean = (v, n) => typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, n) : '';
  function parseQueue(text) {
    let data;
    try { data = JSON.parse(String(text || '')); } catch { return { error: 'That file is not valid JSON.' }; }
    const list = Array.isArray(data) ? data
      : Array.isArray(data?.queue) ? data.queue
      : Array.isArray(data?.books) ? data.books
      : Array.isArray(data?.items) ? data.items : null;
    if (!list) return { error: 'No queue found. Expected a JSON list, or an object with a "queue", "books" or "items" list.' };
    const seen = new Set(), items = [];
    let skipped = 0;
    for (const entry of list) {
      if (items.length >= CAP) { skipped++; continue; }
      const raw = typeof entry === 'string' ? { title: entry } : (entry && typeof entry === 'object' ? entry : {});
      const title = clean(raw.title || raw.name, 300);
      if (!title) { skipped++; continue; }
      const author = clean(raw.author, 200);
      const dedupe = (title + '|' + author).toLowerCase();
      if (seen.has(dedupe)) { skipped++; continue; }
      seen.add(dedupe);
      items.push({ title, author, note: clean(raw.note || raw.why, 500),
        source: clean(raw.source || raw.url, 500), done: false });
    }
    if (!items.length) return { error: 'The queue had no usable titles.' };
    return { items, skipped };
  }
  function mergeQueue(existing, incoming) {
    const seen = new Set((existing || []).map(i => (i.title + '|' + (i.author || '')).toLowerCase()));
    const added = [];
    for (const item of incoming || []) {
      const k = (item.title + '|' + (item.author || '')).toLowerCase();
      if (seen.has(k) || (existing || []).length + added.length >= CAP) continue;
      seen.add(k); added.push(item);
    }
    return { queue: [...(existing || []), ...added], added: added.length };
  }
  const api = { parseQueue, mergeQueue, CAP };
  root.ThingsReadingQueue = api;
  if (typeof module !== 'undefined' && module.exports) { module.exports = api; return; }
  if (typeof document === 'undefined') return;
  const el = (tag, cls, text) => { const n = document.createElement(tag);
    if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };
  // A failed/unreadable read is NOT an empty queue: writing over it would
  // destroy whatever is stored. Blocked state refuses every mutation until
  // the user explicitly discards the unreadable data (verified removal).
  const load = () => { try { const raw = localStorage.getItem(KEY);
      if (raw == null) return { queue: [], blocked: false };
      const q = JSON.parse(raw);
      if (!Array.isArray(q)) return { queue: [], blocked: true };
      return { queue: q.filter(i => i && typeof i.title === 'string'), blocked: false };
    } catch { return { queue: [], blocked: true }; } };
  // Save only counts when the stored bytes read back identical.
  const save = q => { try { const raw = JSON.stringify(q);
      localStorage.setItem(KEY, raw);
      return localStorage.getItem(KEY) === raw;
    } catch { return false; } };
  const loaded = load();
  let queue = loaded.queue, blocked = loaded.blocked, importGen = 0;

  function mount() {
    const anchor = document.getElementById('library-triage');
    if (!anchor || document.getElementById('reading-queue')) return;
    const host = el('section', 'reading-queue'); host.id = 'reading-queue';
    host.setAttribute('aria-label', 'Reading queue and cover collage');
    anchor.after(host);
    const style = el('style');
    style.textContent = '.rq-collage{display:grid;grid-template-columns:repeat(auto-fill,minmax(72px,1fr));gap:8px;margin:8px 0}' +
      '.rq-tile{aspect-ratio:2/3;border-radius:8px;overflow:hidden;padding:6px;text-align:left;cursor:pointer;' +
      'background:var(--surface,#223);color:inherit;border:1px solid rgba(127,127,127,.35);font-size:.72rem}' +
      '.rq-tile img{width:100%;height:100%;object-fit:cover;display:block}.rq-row{display:flex;gap:8px;align-items:baseline;margin:4px 0}' +
      '.rq-row .done{text-decoration:line-through;opacity:.6}';
    host.append(style, el('h2', null, 'Reading queue & cover collage'));
    const collageLabel = el('p', 'fine', '');
    const collage = el('div', 'rq-collage'); collage.id = 'rq-collage';
    host.append(collageLabel, collage);
    host.append(el('p', 'fine',
      'Import one reading-queue JSON file (for example from AnF). It is read on this device only: ' +
      'nothing is fetched or subscribed to, and any address in the file is shown as plain text, never opened. ' +
      'Queue titles are stored unencrypted in this browser profile — a wish list, not your books. Clear removes them.'));
    const file = el('input'); file.type = 'file'; file.accept = '.json,application/json';
    file.setAttribute('aria-label', 'Choose a reading-queue JSON file');
    const status = el('p', 'fine', ''); status.setAttribute('role', 'status');
    const list = el('div'); list.id = 'rq-list';
    const clear = el('button', 'secondary', blocked ? 'Discard unreadable queue data' : 'Clear queue'); clear.type = 'button';
    clear.onclick = () => { importGen++;
      if (blocked) { try { localStorage.removeItem(KEY);
          if (localStorage.getItem(KEY) != null) throw new Error('still there');
        } catch { status.textContent = 'Could not remove the unreadable queue data — it is still stored. Nothing was changed.'; return; }
        blocked = false; queue = []; clear.textContent = 'Clear queue';
        status.textContent = 'Unreadable queue data discarded. The queue is empty.'; renderList(); return; }
      if (!save([])) { status.textContent = 'Could not clear the queue — storage refused the write, so your queue is unchanged.'; return; }
      queue = []; status.textContent = 'Queue cleared.'; renderList(); };
    host.append(file, status, list, clear);
    file.addEventListener('change', async () => {
      const f = file.files && file.files[0]; file.value = '';
      if (!f) return;
      if (blocked) { status.textContent = 'The stored queue could not be read, so importing is paused — discard the unreadable data first, or your old queue would be overwritten.'; return; }
      if (f.size > 2 * 1024 * 1024) { status.textContent = 'That file is over 2 MB — a queue list should be small.'; return; }
      const gen = importGen;
      let text; try { text = await f.text(); } catch { status.textContent = 'That file could not be read.'; return; }
      if (gen !== importGen) { status.textContent = 'Import cancelled — the queue was cleared while the file was reading, so nothing was added back.'; return; }
      const parsed = parseQueue(text);
      if (parsed.error) { status.textContent = parsed.error; return; }
      const merged = mergeQueue(queue, parsed.items);
      if (!save(merged.queue)) { status.textContent = 'Could not save the imported queue — storage refused the write, so your queue is unchanged.'; return; }
      queue = merged.queue;
      status.textContent = 'Imported ' + merged.added + ' new title' + (merged.added === 1 ? '' : 's') +
        (parsed.skipped ? ' (' + parsed.skipped + ' skipped: blank, duplicate, or over the ' + CAP + ' cap)' : '') +
        '. Nothing was fetched.';
      renderList();
    });
    function renderList() {
      list.replaceChildren();
      if (blocked) { list.append(el('p', 'fine', 'Your stored queue could not be read. It has not been changed or overwritten. Discard it below to start again, or leave it untouched.')); return; }
      if (!queue.length) { list.append(el('p', 'fine', 'No queue yet. Import a JSON list of titles you mean to read.')); return; }
      queue.forEach((item, i) => {
        const row = el('div', 'rq-row');
        const label = el('span', item.done ? 'done' : '',
          item.title + (item.author ? ' — ' + item.author : '') +
          (item.note ? ' · ' + item.note : '') + (item.source ? ' · ' + item.source : ''));
        const done = el('button', 'secondary', item.done ? 'Reopen' : 'Done'); done.type = 'button';
        done.onclick = () => { const next = queue.map((x, j) => j === i ? { ...x, done: !x.done } : x);
          if (!save(next)) { status.textContent = 'Could not save that change — your queue is unchanged.'; return; }
          queue = next; renderList(); };
        const find = el('button', 'secondary', 'Find in library'); find.type = 'button';
        find.onclick = () => { const s = document.getElementById('search');
          if (s) { s.value = item.title; s.dispatchEvent(new Event('input', { bubbles: true })); s.focus(); } };
        const remove = el('button', 'text-button danger', 'Remove'); remove.type = 'button';
        remove.onclick = () => { const next = queue.filter((_, j) => j !== i);
          if (!save(next)) { status.textContent = 'Could not remove that title — your queue is unchanged.'; return; }
          queue = next; renderList(); };
        row.append(label, find, done, remove); list.append(row);
      });
    }
    function renderCollage() {
      const app = document.getElementById('app');
      host.hidden = !app || app.hidden;
      if (host.hidden) return;
      const cards = [...document.querySelectorAll('#shelves .book')].slice(0, 24);
      const where = document.getElementById('location')?.textContent || 'All books';
      collageLabel.textContent = cards.length
        ? 'Cover collage — ' + where + ' (' + cards.length + ' shown). Tap a cover to find that book.'
        : 'Cover collage — no books on screen for ' + where + ' yet.';
      collage.replaceChildren();
      for (const card of cards) {
        const title = card.querySelector('.book-title')?.textContent || 'Untitled';
        const img = card.querySelector('img.custom-cover');
        const tile = el('button', 'rq-tile'); tile.type = 'button';
        tile.setAttribute('aria-label', 'Find ' + title);
        if (img && /^data:image\/jpeg;base64,/.test(img.getAttribute('src') || '')) {
          const copy = el('img'); copy.src = img.getAttribute('src'); copy.alt = title; tile.append(copy);
        } else tile.textContent = title;
        tile.onclick = () => card.click();
        collage.append(tile);
      }
    }
    renderList(); renderCollage();
    let timer = 0;
    const shelves = document.getElementById('shelves');
    if (shelves) new MutationObserver(() => { clearTimeout(timer); timer = setTimeout(renderCollage, 250); })
      .observe(shelves, { childList: true, subtree: true });
    const app = document.getElementById('app');
    if (app) new MutationObserver(renderCollage).observe(app, { attributes: true, attributeFilter: ['hidden'] });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount);
  else mount();
})(typeof window !== 'undefined' ? window : globalThis);
