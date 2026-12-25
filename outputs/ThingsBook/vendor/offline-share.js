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
   confirmed, kept sealed with the library key (through the app's
   vault bridge) so they survive closing the app without ever sitting
   in plaintext storage; the panel itself blanks on lock, and without
   the unlocked bridge the queue cannot be read or written at all.
   A pre-fix plaintext queue in local storage is migrated into the
   sealed queue once, then the plaintext copy is removed. */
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
     the user copies/sends them by hand and marks them sent. The queue
     is persisted ONLY through the app's vault bridge (sealed with the
     library key, like the syllabus plan): titles, authors, progress
     and notes inside packets must never sit in plaintext local
     storage, readable while the library is locked. Every operation
     is async and a persistence failure rejects — success is never
     reported for a queue that was not actually saved. */
  function normalizeQueue(q) {
    return (Array.isArray(q) ? q : []).filter(x => x && typeof x.packet === 'string' && x.packet)
      .map(x => ({ packet: x.packet, label: String(x.label || '').slice(0, 120),
        state: x.state === 'received' ? 'received' : x.state === 'sent' ? 'sent' : 'waiting',
        day: String(x.day || '').slice(0, 10) })).slice(-100);
  }
  function queueBridge(store) {
    if (!store || typeof store.load !== 'function' || typeof store.save !== 'function')
      throw new Error('Open your library first — the share queue is sealed with your library key.');
    return store;
  }
  async function loadQueue(store) { return normalizeQueue(await queueBridge(store).load()); }
  async function saveQueue(store, q) {
    const clean = normalizeQueue(q);
    await queueBridge(store).save(clean); // rejects on quota/lock: caller must say so
    return clean;
  }
  let queueChain = Promise.resolve();
  function serialized(fn) { const run = queueChain.then(fn, fn); queueChain = run.catch(() => {}); return run; }
  function enqueue(store, entry) { return serialized(() => enqueueNow(store, entry)); }
  async function enqueueNow(store, entry) {
    const q = await loadQueue(store);
    const state = entry.state === 'received' ? 'received' : 'waiting';
    if (q.some(x => x.packet === entry.packet && x.state === state)) return { queue: q, duplicate: true };
    q.push({ packet: entry.packet, label: String(entry.label || '').slice(0, 120), state,
      day: entry.day || new Date().toISOString().slice(0, 10) });
    return { queue: await saveQueue(store, q), duplicate: false };
  }
  function markSent(store, packet) { return serialized(() => markSentNow(store, packet)); }
  async function markSentNow(store, packet) {
    const q = (await loadQueue(store)).map(x => x.packet === packet && x.state === 'waiting' ? { ...x, state: 'sent' } : x);
    return saveQueue(store, q);
  }
  function removeFromQueue(store, packet) { return serialized(() => removeNow(store, packet)); }
  async function removeNow(store, packet) {
    return saveQueue(store, (await loadQueue(store)).filter(x => x.packet !== packet));
  }
  /* One-time migration of the pre-fix plaintext queue: merge any valid
     legacy entries into the sealed queue, save sealed FIRST, and only
     then remove the plaintext copy. If the sealed save fails, the
     legacy copy is left untouched and the error propagates. */
  function legacyQueue(legacy) {
    if (!legacy || typeof legacy.getItem !== 'function') return [];
    const raw = legacy.getItem(QUEUE_KEY);
    if (raw == null) return [];
    try { return normalizeQueue(JSON.parse(raw)); } catch { return []; }
  }
  function migrateLegacyQueue(store, legacy) { return serialized(() => migrateNow(store, legacy)); }
  async function migrateNow(store, legacy) {
    if (!legacy || typeof legacy.getItem !== 'function') return { migrated: 0 };
    const raw = legacy.getItem(QUEUE_KEY);
    if (raw == null) return { migrated: 0 };
    let old = [];
    try { old = normalizeQueue(JSON.parse(raw)); } catch { old = []; }
    if (old.length) {
      const q = await loadQueue(store);
      for (const item of old)
        if (!q.some(x => x.packet === item.packet && x.state === item.state)) q.push(item);
      await saveQueue(store, q);
      // Verified durable sealed record before the plain copy may go:
      // read back through the bridge and require every legacy record.
      const back = await loadQueue(store);
      if (!old.every(item => back.some(x => x.packet === item.packet && x.state === item.state)))
        throw new Error('Sealed queue could not be verified; plain copy kept.');
    }
    legacy.removeItem(QUEUE_KEY);
    return { migrated: old.length };
  }

  let mountSeq = 0;
  function mount(host, deps) {
    if (!host || !deps) return null;
    const seq = ++mountSeq;
    const alive = () => seq === mountSeq && host.isConnected;
    const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };
    host.replaceChildren();
    const books = deps.snapshot ? deps.snapshot() : null;
    if (!books) { host.hidden = true; return null; }
    host.hidden = false;
    const bridge = deps.queueStore || root.ThingsShareQueueStore;
    const owner = bridge && typeof bridge.owner === 'function' ? bridge.owner() : null;
    const store = bridge ? { load: () => bridge.load(owner), save: q => bridge.save(q, owner) } : null;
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
    make.onclick = async () => {
      const b = books.find(x => x.id === pick.value);
      if (!b) { status.textContent = 'Add a book first — there is nothing to share yet.'; return; }
      const made = encodePacket({ title: b.title, author: b.author, percent: b.percent, note: note.value });
      if (made.error) { status.textContent = made.error; return; }
      current = made.packet; out.value = current; chunkBox.hidden = true;
      try {
        const r = await enqueue(store, { packet: current, label: b.title, state: 'waiting' });
        status.textContent = r.duplicate ? 'That exact packet is already waiting in your queue.'
          : 'Packet queued on this device (sealed with your library key). Copy it and send it however you like — then mark it sent below.';
      } catch {
        status.textContent = 'Packet made, but it could NOT be queued — storage failed or the library locked. Copy it now; it is not saved.';
      }
      if (alive()) renderQueue();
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
    let validated = null; // exact packet+body captured at Check time; Confirm never rereads editable input
    incoming.oninput = () => { if (validated) { validated = null; preview.hidden = true;
      status.textContent = 'Packet text changed — check it again before confirming.'; } };
    check.onclick = () => {
      const r = reassemble(incoming.value);
      preview.replaceChildren();
      if (r.error) { validated = null; status.textContent = r.error; preview.hidden = true; return; }
      validated = { body: r.body, packet: incoming.value.trim().startsWith(PREFIX)
        ? incoming.value.trim() : encodePacket({ ...r.body }).packet };
      preview.append(el('p', null, '“' + r.body.title + '”' + (r.body.author ? ' by ' + r.body.author : '') +
        ' · ' + r.body.percent + '% read' + (r.body.note ? ' · Note: ' + r.body.note : '')));
      preview.append(el('p', 'fine', r.receipt + '. Confirming only logs this receipt in your queue — it adds no book and changes no progress.'));
      const yes = el('button', 'primary', 'Confirm receipt'); yes.type = 'button';
      const no = el('button', 'secondary', 'Discard'); no.type = 'button';
      yes.onclick = async () => {
        if (!validated) { status.textContent = 'Check the packet first — nothing was logged.'; return; }
        const { packet, body } = validated; validated = null;
        try {
          const q = await enqueue(store, { packet, label: body.title, state: 'received' });
          status.textContent = q.duplicate ? 'That packet is already in your queue — receipt not duplicated.'
            : 'Receipt logged in your queue. No book was added and no progress changed.';
          preview.hidden = true; incoming.value = '';
        } catch {
          status.textContent = 'Receipt could NOT be saved — storage failed or the library locked. Nothing was logged.';
        }
        if (alive()) renderQueue();
      };
      no.onclick = () => { validated = null; preview.hidden = true; status.textContent = 'Discarded. Nothing was imported.'; };
      preview.append(yes, no); preview.hidden = false;
    };
    host.append(incoming, check, preview);

    const queueBox = el('div', 'share-queue');
    async function renderQueue() {
      let q;
      try { q = await loadQueue(store); if (!alive()) return; }
      catch { queueBox.replaceChildren(el('h3', null, 'Queue on this device'),
        el('p', 'fine', 'The sealed queue could not be opened. Unlock your library and reopen this panel.')); return; }
      queueBox.replaceChildren(el('h3', null, 'Queue on this device (' + q.length + ')'));
      if (!q.length) queueBox.append(el('p', 'fine', 'Empty. Packets you make or receive wait here, sealed with your library key, until you act.'));
      for (const item of q) {
        const row = el('div', 'share-queue-item');
        row.append(el('strong', null, item.label || 'Packet'),
          el('span', 'fine', ' · ' + item.state + ' · ' + item.day));
        const open = el('button', 'secondary', 'Open packet'); open.type = 'button';
        open.onclick = () => { current = item.packet; out.value = current; chunkBox.hidden = true;
          out.scrollIntoView({ block: 'center' });
          status.textContent = 'Saved packet loaded above — Copy packet or Show numbered chunks to send it.'; };
        row.append(open);
        if (item.state === 'waiting') {
          const sent = el('button', 'secondary', 'Mark sent'); sent.type = 'button';
          sent.onclick = async () => {
            try { await markSent(store, item.packet);
              status.textContent = 'Marked sent. The packet stays as your receipt until you remove it.'; }
            catch { status.textContent = 'Could NOT mark it sent — storage failed or the library locked. It is still waiting.'; }
            if (alive()) renderQueue(); };
          row.append(sent);
        }
        const rm = el('button', 'secondary', 'Remove'); rm.type = 'button';
        rm.onclick = async () => {
          try { await removeFromQueue(store, item.packet); status.textContent = 'Removed from your queue.'; }
          catch { status.textContent = 'Could NOT remove it — storage failed or the library locked.'; }
          if (alive()) renderQueue(); };
        row.append(rm); queueBox.append(row);
      }
    }
    host.append(queueBox, status);
    // A pre-fix plaintext queue is never auto-migrated or auto-deleted,
    // and never silently attributed to this library: the user chooses.
    // Moving preserves every legacy record, verifies the sealed record
    // by reading it back, and only then removes the plain copy.
    const legacy = deps.legacyStore || root.localStorage;
    const legacyItems = legacyQueue(legacy);
    if (legacyItems.length) {
      const box = el('div', 'share-legacy');
      box.append(el('p', 'fine', 'An earlier plain-text share queue (' + legacyItems.length +
        ') was found on this device. It is not part of this library until you move it into sealed storage here.'));
      const move = el('button', 'primary', 'Move into sealed queue'); move.type = 'button';
      const leave = el('button', 'secondary', 'Leave for now'); leave.type = 'button';
      move.onclick = async () => {
        move.disabled = leave.disabled = true;
        try {
          const r = await migrateLegacyQueue(store, legacy);
          if (!alive()) return;
          box.remove();
          status.textContent = 'Moved ' + r.migrated + ' packet(s) into sealed storage; the plain copy was removed after verification.';
        } catch {
          if (!alive()) return;
          move.disabled = leave.disabled = false;
          status.textContent = 'Could not move the earlier queue — nothing was deleted. Unlock this library and try again.';
        }
        if (alive()) renderQueue();
      };
      leave.onclick = () => { box.remove();
        status.textContent = 'Left as found. It stays plain-text on this device until you move or remove it.'; };
      box.append(move, leave);
      host.insertBefore(box, queueBox);
    }
    renderQueue();
    return { books: books.length };
  }

  const api = { encodePacket, decodePacket, chunkPacket, reassemble, loadQueue, enqueue, markSent, removeFromQueue, migrateLegacyQueue, legacyQueue, normalizeQueue, mount, PREFIX, QUEUE_KEY,
    refresh() { return mount(document.getElementById('offline-share'), root.ThingsShareSource); },
    reset() { mountSeq++; const h = document.getElementById('offline-share'); if (h) { h.replaceChildren(); h.hidden = true; } } };
  root.ThingsOfflineShare = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
