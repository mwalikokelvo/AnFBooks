'use strict';
/* Offline share packet + store-and-forward queue — original code.
   Pattern learned (not copied) from offline mesh/share tools: a tiny
   self-describing packet that can travel by any channel (paste, QR
   scan of chunks, a note passed hand to hand), numbered chunks that
   reassemble out of order, a checksum so a mangled copy is caught,
   and a local queue that holds packets until the user sends them —
   the app itself never sends anything. A packet carries only what
   the user chose: one book's title, author, progress percent and an
   optional short note. Never the book file, never notes/highlights,
   never the library. Import is a receipt only: it previews what
   arrived and logs it after confirm; it creates no book and changes
   no progress. Queue entries are packets the user explicitly made or
   confirmed, kept in local storage so they survive closing the app;
   the panel itself blanks on lock. */
(function (root) {
  const PREFIX = 'ANFB1.';
  const CHUNK = 120; // chars per chunk: short enough to type/scan reliably
  const QUEUE_KEY = 'anfbooks-offline-share-queue-v1';
  const MAX_NOTE = 280;

  function checksum(s) { // FNV-1a, hex — integrity, not security
    let h = 0x811c9dc5;
    for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
    return h.toString(16).padStart(8, '0');
  }
  const b64e = s => btoa(unescape(encodeURIComponent(s))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const b64d = s => decodeURIComponent(escape(atob(s.replace(/-/g, '+').replace(/_/g, '/'))));

  function encodePacket(input) {
    const title = String(input?.title || '').trim().slice(0, 200);
    if (!title) return { error: 'Pick a book first — a packet needs a title.' };
    const body = {
      v: 1, kind: 'book-share', title,
      author: String(input.author || '').trim().slice(0, 120),
      percent: Math.max(0, Math.min(100, Math.round(Number(input.percent) || 0))),
      note: String(input.note || '').trim().slice(0, MAX_NOTE),
      made: input.made || new Date().toISOString().slice(0, 10)
    };
    const payload = b64e(JSON.stringify(body));
    return { packet: PREFIX + payload + '.' + checksum(payload), body };
  }

  function decodePacket(text) {
    const t = String(text || '').trim();
    if (!t.startsWith(PREFIX)) return { error: 'That is not an AnF Books share packet (it should start with ' + PREFIX + ').' };
    const rest = t.slice(PREFIX.length), dot = rest.lastIndexOf('.');
    if (dot < 1) return { error: 'Packet is incomplete — its checksum is missing.' };
    const payload = rest.slice(0, dot), sum = rest.slice(dot + 1);
    if (checksum(payload) !== sum) return { error: 'Checksum mismatch — this copy was mangled in transit. Ask for it again; nothing was imported.' };
    let body;
    try { body = JSON.parse(b64d(payload)); } catch { return { error: 'Packet payload could not be read. Nothing was imported.' }; }
    if (!body || body.v !== 1 || body.kind !== 'book-share' || !String(body.title || '').trim())
      return { error: 'Packet is not a book-share packet this version understands. Nothing was imported.' };
    return { body: { title: String(body.title).slice(0, 200), author: String(body.author || '').slice(0, 120),
      percent: Math.max(0, Math.min(100, Math.round(Number(body.percent) || 0))),
      note: String(body.note || '').slice(0, MAX_NOTE), made: String(body.made || '').slice(0, 10) },
      receipt: 'Packet ' + sum.slice(0, 6) + ' · made ' + (body.made || 'unknown day') };
  }

  /* Numbered chunks for QR-style / hand-copied transfer:
     ANFB1/2/3:<slice> — reassemble accepts any order, repeats, and
     surrounding chatter lines; it names exactly which parts miss. */
  function chunkPacket(packet) {
    const parts = [];
    for (let i = 0; i < packet.length; i += CHUNK) parts.push(packet.slice(i, i + CHUNK));
    return parts.map((p, i) => 'ANFB1/' + (i + 1) + '/' + parts.length + ':' + p);
  }
  function reassemble(text) {
    const found = new Map(); let total = 0;
    for (const line of String(text || '').split(/\s+/)) {
      const m = line.match(/^ANFB1\/(\d+)\/(\d+):(.+)$/);
      if (!m) continue;
      const n = +m[1], of = +m[2];
      if (n >= 1 && n <= of && of <= 50) { found.set(n, m[3]); total = Math.max(total, of); }
    }
    if (!found.size) return decodePacket(text); // maybe a whole packet
    const missing = [];
    for (let i = 1; i <= total; i++) if (!found.has(i)) missing.push(i);
    if (missing.length) return { error: 'Missing chunk' + (missing.length > 1 ? 's' : '') + ' ' + missing.join(', ') +
      ' of ' + total + ' — ask for just those; nothing was imported.', missing, total };
    return decodePacket([...Array(total)].map((_, i) => found.get(i + 1)).join(''));
  }

  /* Store-and-forward queue: packets wait here, on this device, until
     the user copies/sends them by hand and marks them sent. */
  function loadQueue(store) {
    try { const q = JSON.parse(store.getItem(QUEUE_KEY) || '[]'); return Array.isArray(q) ? q.filter(x => x && x.packet) : []; }
    catch { return []; }
  }
  function saveQueue(store, q) { try { store.setItem(QUEUE_KEY, JSON.stringify(q.slice(-30))); } catch {} return q; }
  function enqueue(store, entry) {
    const q = loadQueue(store);
    if (q.some(x => x.packet === entry.packet && x.state === entry.state)) return { queue: q, duplicate: true };
    q.push({ packet: entry.packet, label: String(entry.label || '').slice(0, 120),
      state: entry.state === 'received' ? 'received' : 'waiting',
      day: entry.day || new Date().toISOString().slice(0, 10) });
    return { queue: saveQueue(store, q), duplicate: false };
  }
  function markSent(store, packet) {
    const q = loadQueue(store).map(x => x.packet === packet && x.state === 'waiting' ? { ...x, state: 'sent' } : x);
    return saveQueue(store, q);
  }
  function removeFromQueue(store, packet) { return saveQueue(store, loadQueue(store).filter(x => x.packet !== packet)); }

  function mount(host, deps) {
    if (!host || !deps) return null;
    const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };
    host.replaceChildren();
    const books = deps.snapshot ? deps.snapshot() : null;
    if (!books) { host.hidden = true; return null; }
    host.hidden = false;
    const store = deps.store || root.localStorage;
    host.append(el('h2', null, 'Share offline, by packet'));
    host.append(el('p', 'fine',
      'Make a tiny packet for one book — title, author, your progress and a short note — and pass it by any ' +
      'channel: paste, message, or numbered chunks shown one at a time for a camera. Packets wait in a queue ' +
      'on this device until you send them yourself; the app sends nothing, and a packet never contains the book, your notes or your library.'));
    const status = el('p', 'fine'); status.setAttribute('role', 'status');

    const pick = el('select'); pick.setAttribute('aria-label', 'Book to share');
    for (const b of books) { const o = el('option', null, b.title + (b.percent ? ' · ' + b.percent + '%' : '')); o.value = b.id; pick.append(o); }
    const note = el('input'); note.maxLength = MAX_NOTE; note.placeholder = 'Optional short note (280 characters)';
    note.setAttribute('aria-label', 'Optional short note for the packet');
    const make = el('button', 'primary', 'Make packet & queue it'); make.type = 'button';
    const out = el('textarea', 'share-packet-out'); out.rows = 4; out.readOnly = true;
    out.setAttribute('aria-label', 'Your share packet — copy it, or copy the numbered chunks below');
    const copy = el('button', 'secondary', 'Copy packet'); copy.type = 'button';
    const chunksBtn = el('button', 'secondary', 'Show numbered chunks'); chunksBtn.type = 'button';
    const chunkBox = el('div', 'share-chunks'); chunkBox.hidden = true;
    let current = '';
    make.onclick = () => {
      const b = books.find(x => x.id === pick.value);
      if (!b) { status.textContent = 'Add a book first — there is nothing to share yet.'; return; }
      const made = encodePacket({ title: b.title, author: b.author, percent: b.percent, note: note.value });
      if (made.error) { status.textContent = made.error; return; }
      current = made.packet; out.value = current; chunkBox.hidden = true;
      const r = enqueue(store, { packet: current, label: b.title, state: 'waiting' });
      status.textContent = r.duplicate ? 'That exact packet is already waiting in your queue.'
        : 'Packet queued on this device. Copy it and send it however you like — then mark it sent below.';
      renderQueue();
    };
    copy.onclick = async () => {
      if (!current) { status.textContent = 'Make a packet first.'; return; }
      try { await navigator.clipboard.writeText(current); status.textContent = 'Copied. Nothing was sent by the app.'; }
      catch { out.select(); status.textContent = 'Copy was blocked — the packet is selected, copy it manually.'; }
    };
    chunksBtn.onclick = () => {
      if (!current) { status.textContent = 'Make a packet first.'; return; }
      chunkBox.replaceChildren(el('p', 'fine',
        'Send these numbered chunks in any order; the other side pastes them all in and missing parts are named.'));
      for (const c of chunkPacket(current)) { const t = el('textarea', 'share-chunk'); t.rows = 3; t.readOnly = true; t.value = c; chunkBox.append(t); }
      chunkBox.hidden = false;
    };
    const makeRow = el('div', 'share-row'); makeRow.append(pick, note, make);
    host.append(makeRow, out, copy, chunksBtn, chunkBox);

    host.append(el('h3', null, 'Receive a packet'));
    const incoming = el('textarea', 'share-packet-in'); incoming.rows = 4;
    incoming.placeholder = 'Paste a packet, or all its numbered chunks in any order…';
    incoming.setAttribute('aria-label', 'Paste a received packet or its numbered chunks');
    const check = el('button', 'secondary', 'Check packet'); check.type = 'button';
    const preview = el('div', 'share-preview'); preview.hidden = true;
    check.onclick = () => {
      const r = reassemble(incoming.value);
      preview.replaceChildren();
      if (r.error) { status.textContent = r.error; preview.hidden = true; return; }
      preview.append(el('p', null, '“' + r.body.title + '”' + (r.body.author ? ' by ' + r.body.author : '') +
        ' · ' + r.body.percent + '% read' + (r.body.note ? ' · Note: ' + r.body.note : '')));
      preview.append(el('p', 'fine', r.receipt + '. Confirming only logs this receipt in your queue — it adds no book and changes no progress.'));
      const yes = el('button', 'primary', 'Confirm receipt'); yes.type = 'button';
      const no = el('button', 'secondary', 'Discard'); no.type = 'button';
      yes.onclick = () => {
        const packet = incoming.value.trim().startsWith(PREFIX) ? incoming.value.trim()
          : encodePacket({ ...r.body }).packet;
        const q = enqueue(store, { packet, label: r.body.title, state: 'received' });
        status.textContent = q.duplicate ? 'That packet is already in your queue — receipt not duplicated.'
          : 'Receipt logged in your queue. No book was added and no progress changed.';
        preview.hidden = true; incoming.value = ''; renderQueue();
      };
      no.onclick = () => { preview.hidden = true; status.textContent = 'Discarded. Nothing was imported.'; };
      preview.append(yes, no); preview.hidden = false;
    };
    host.append(incoming, check, preview);

    const queueBox = el('div', 'share-queue');
    function renderQueue() {
      const q = loadQueue(store);
      queueBox.replaceChildren(el('h3', null, 'Queue on this device (' + q.length + ')'));
      if (!q.length) queueBox.append(el('p', 'fine', 'Empty. Packets you make or receive wait here until you act.'));
      for (const item of q) {
        const row = el('div', 'share-queue-item');
        row.append(el('strong', null, item.label || 'Packet'),
          el('span', 'fine', ' · ' + item.state + ' · ' + item.day));
        if (item.state === 'waiting') {
          const sent = el('button', 'secondary', 'Mark sent'); sent.type = 'button';
          sent.onclick = () => { markSent(store, item.packet); status.textContent = 'Marked sent. The packet stays as your receipt until you remove it.'; renderQueue(); };
          row.append(sent);
        }
        const rm = el('button', 'secondary', 'Remove'); rm.type = 'button';
        rm.onclick = () => { removeFromQueue(store, item.packet); renderQueue(); };
        row.append(rm); queueBox.append(row);
      }
    }
    host.append(queueBox, status);
    renderQueue();
    return { books: books.length };
  }

  const api = { encodePacket, decodePacket, chunkPacket, reassemble, loadQueue, enqueue, markSent, removeFromQueue, mount, PREFIX, QUEUE_KEY,
    refresh() { return mount(document.getElementById('offline-share'), root.ThingsShareSource); },
    reset() { const h = document.getElementById('offline-share'); if (h) { h.replaceChildren(); h.hidden = true; } } };
  root.ThingsOfflineShare = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
