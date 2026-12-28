'use strict';
/* Daily reading ritual — one abstract a day, at your own pace.
   You bring the abstract (paste it, name its source); this panel keeps
   your unclear words with your own definitions, your one-sentence
   summary, and your transfer note ("how this applies"). It does not
   fetch, choose, or write abstracts, summaries, or definitions for you —
   that reading work is yours, and the panel says so on screen.
   Entries are stored sealed with the library key through the app
   bridge (window.ThingsRitualStore); without that bridge nothing is
   saved and the panel says so plainly instead of pretending.
   No guilt mechanics: an unfinished day simply waits, gaps are rest
   days, and the only counts shown are honest ones — days completed,
   days waiting, and the current run of completed days. */
(function (root) {
  const FIELDS = ['intelligence', 'memory', 'education', 'skills', 'money'];
  const MAX_ENTRIES = 2000, MAX_TEXT = 20000, MAX_WORDS = 60;

  const pad = n => String(n).padStart(2, '0');
  const dayKey = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  function parseDayKey(key) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(key || ''));
    if (!m) return null;
    const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
    return dayKey(d) === key ? d : null;
  }
  const addDays = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
  const text = (v, max) => String(v == null ? '' : v).slice(0, max || MAX_TEXT);

  /* The field suggestion rotates by calendar day so the five fields take
     turns; it is only a suggestion — the entry keeps whatever field the
     reader picks. */
  function suggestedField(key) {
    const d = parseDayKey(key) || new Date();
    const ordinal = Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86400000);
    return FIELDS[((ordinal % FIELDS.length) + FIELDS.length) % FIELDS.length];
  }

  function cleanWords(words) {
    if (!Array.isArray(words)) return [];
    const out = [];
    for (const w of words.slice(0, MAX_WORDS)) {
      if (!w || typeof w !== 'object') continue;
      const word = text(w.word, 120).trim();
      if (!word) continue;
      out.push({ word, definition: text(w.definition, 1000).trim() });
    }
    return out;
  }

  /* Anything unusable in storage becomes an empty list, never a crash and
     never invented entries. Valid entries keep only known fields. */
  function cleanEntries(raw) {
    if (!Array.isArray(raw)) return [];
    const out = [], seen = new Set();
    for (const e of raw.slice(0, MAX_ENTRIES)) {
      if (!e || typeof e !== 'object' || !parseDayKey(e.date)) continue;
      const id = text(e.id, 80).trim() || `ritual-${e.date}`;
      if (seen.has(id)) continue;
      seen.add(id);
      out.push({
        id,
        date: e.date,
        field: FIELDS.includes(e.field) ? e.field : suggestedField(e.date),
        abstract: text(e.abstract),
        source: text(e.source, 500),
        words: cleanWords(e.words),
        summary: text(e.summary, 2000),
        transfer: text(e.transfer, 4000),
        sample: e.sample === true,
        updatedAt: Number.isFinite(e.updatedAt) ? e.updatedAt : 0,
      });
    }
    return out.sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : b.updatedAt - a.updatedAt));
  }

  /* A day counts as completed when the reader has done the whole ritual:
     an abstract, a one-sentence summary, and a transfer note. Unclear
     words may honestly be none, so they never block completion. A
     future-dated entry can never be complete yet, and neither can the
     labelled sample (or any entry whose abstract still starts SAMPLE) —
     adding a summary to the sample must not fake a completed day. */
  const isSampleAbstract = abstract => /^SAMPLE\b/.test(String(abstract || '').trim());
  function isComplete(e, todayKey) {
    if (!e || e.sample || isSampleAbstract(e.abstract)) return false;
    const today = parseDayKey(todayKey) ? todayKey : dayKey(new Date());
    if (!parseDayKey(e.date) || e.date > today) return false;
    return !!(e.abstract.trim() && e.summary.trim() && e.transfer.trim());
  }
  /* Editing the sample keeps its flag while the abstract still starts
     SAMPLE; replacing the abstract with the reader's own clears it. */
  const sampleFlagFor = (existing, abstract) => !!(existing && existing.sample && isSampleAbstract(abstract));

  /* Honest counts only, units named: completed/run/rest are days,
     waiting/sample/future are entries. `run` is consecutive completed
     days ending today, or ending yesterday when today is still open —
     an open today never breaks anything. Days inside the span with no
     completed entry are rest days, named neutrally. The sample and
     future-dated entries are counted separately, never as waiting. */
  function stats(entries, todayKey) {
    const list = cleanEntries(entries);
    const today = parseDayKey(todayKey) || new Date();
    const todayStr = dayKey(today);
    const done = new Set(list.filter(e => isComplete(e, todayStr)).map(e => e.date));
    const waiting = list.filter(e => e.date <= todayStr && !e.sample && !isComplete(e, todayStr)).length;
    const sample = list.filter(e => e.sample).length;
    /* Sample takes precedence: a future-dated sample is counted once,
       as the sample, never again as future. */
    const future = list.filter(e => e.date > todayStr && !e.sample).length;
    let run = 0, cursor = done.has(todayStr) ? today : addDays(today, -1);
    while (done.has(dayKey(cursor))) { run++; cursor = addDays(cursor, -1); }
    let restDays = 0;
    if (done.size) {
      const days = [...done].sort();
      const span = Math.round((parseDayKey(days[days.length - 1]) - parseDayKey(days[0])) / 86400000) + 1;
      restDays = Math.max(0, span - done.size);
    }
    return { completed: done.size, waiting, run, restDays, sample, future };
  }

  /* Unfinished entries, oldest first: they wait, gently, in the order
     they were started. Nothing here expires or stacks up as a debt.
     Sample and future-dated entries stay visible here (labelled in the
     UI) even though stats counts them separately. */
  const pending = (entries, todayKey) => cleanEntries(entries).filter(e => !isComplete(e, todayKey))
    .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));

  const validationError = msg => Object.assign(new Error(msg), { ritualValidation: true });

  /* At the entry cap a new entry must be refused honestly: cleanEntries
     slices to MAX_ENTRIES, so silently appending past the cap would drop
     the new entry while the receipt claimed it saved. Editing an entry
     that is already here stays allowed at the cap. Callers run this
     inside the queued save (makeNext) against then-current entries. */
  function assertEntryFits(entries, entry) {
    const list = cleanEntries(entries);
    if (list.length >= MAX_ENTRIES && !list.some(e => e.id === (entry && entry.id))) {
      throw validationError(`Your ritual is full (${MAX_ENTRIES} entries) — delete an entry before adding a new one. Nothing was saved.`);
    }
  }

  function upsert(entries, entry) {
    const list = cleanEntries(entries);
    const clean = cleanEntries([entry])[0];
    if (!clean) return list;
    const at = list.findIndex(e => e.id === clean.id);
    if (at >= 0) list[at] = clean; else list.push(clean);
    return cleanEntries(list);
  }
  const remove = (entries, id) => cleanEntries(entries).filter(e => e.id !== id);

  function exportJSON(entries, now) {
    const list = cleanEntries(entries);
    return JSON.stringify({
      kind: 'anfbooks-reading-ritual', version: 1,
      exportedAt: new Date(now || Date.now()).toISOString(),
      count: list.length, entries: list,
    }, null, 2);
  }

  /* Import merges by id: re-importing your own export adds nothing twice.
     A file that is not a ritual export is refused with a plain reason.
     The receipt accounts for every entry in the file: added + skipped
     (id already here, yours kept — `conflicts` of those differ in
     content) + dropped (invalid, duplicate id inside the file, or over
     the entry cap) always equals the file's entry count. */
  function importJSON(current, rawText) {
    let parsed;
    try { parsed = JSON.parse(String(rawText || '')); } catch { return { ok: false, error: 'That file is not readable JSON — nothing was imported.' }; }
    if (!parsed || parsed.kind !== 'anfbooks-reading-ritual' || !Array.isArray(parsed.entries)) {
      return { ok: false, error: 'That is not a reading-ritual export — nothing was imported.' };
    }
    const raw = parsed.entries;
    let dropped = Math.max(0, raw.length - MAX_ENTRIES);
    const valid = [];
    for (const e of raw.slice(0, MAX_ENTRIES)) {
      const clean = cleanEntries([e])[0];
      if (clean) valid.push(clean); else dropped++;
    }
    const incoming = cleanEntries(valid);
    dropped += valid.length - incoming.length; // duplicate ids inside the file
    const before = cleanEntries(current);
    const byId = new Map(before.map(e => [e.id, e]));
    const candidates = incoming.filter(e => !byId.has(e.id));
    const skippedEntries = incoming.filter(e => byId.has(e.id));
    const conflicts = skippedEntries.filter(e => JSON.stringify(byId.get(e.id)) !== JSON.stringify(e)).length;
    const combined = cleanEntries([...before, ...candidates]);
    /* Combined-cap overflow: cleanEntries slices to MAX_ENTRIES, so a
       candidate past the cap is not in the result — count it dropped,
       and count as added only candidates actually present. */
    const present = new Set(combined.map(e => e.id));
    const added = candidates.filter(e => present.has(e.id));
    dropped += candidates.length - added.length;
    return {
      ok: true, entries: combined,
      added: added.length, skipped: skippedEntries.length, conflicts, dropped,
    };
  }

  /* One clearly-labelled sample so the shape is visible on a fresh
     install; it is deletable like any entry and never counted as a
     completed day unless the reader edits it into their own. */
  function sampleEntry(todayKey) {
    const date = parseDayKey(todayKey) ? todayKey : dayKey(new Date());
    return {
      id: 'ritual-sample', date, field: suggestedField(date), sample: true,
      abstract: 'SAMPLE — replace or delete me. Paste a short abstract here, in your own copy, from a source you chose.',
      source: 'Sample entry (not a real source)',
      words: [{ word: 'sample', definition: 'An example shown so you can see the shape; write definitions in your own words.' }],
      summary: '', transfer: '', updatedAt: 0,
    };
  }

  const api = { FIELDS, MAX_ENTRIES, dayKey, parseDayKey, suggestedField, cleanEntries, isComplete, isSampleAbstract, sampleFlagFor, stats, pending, assertEntryFits, upsert, remove, exportJSON, importJSON, sampleEntry };
  root.ThingsReadingRitual = api;
  if (typeof module !== 'undefined' && module.exports) { module.exports = api; return; }
  if (typeof document === 'undefined') return;

  /* ---- UI ---- */
  /* Load state machine: idle -> loading -> ready | error. Saving (and
     sample/import) stays off until the first load succeeds; an error
     leaves loadedOnce false so the next refresh retries, and the panel
     never claims an empty install before a successful load. */
  let entries = [], loadedOnce = false, loadState = 'idle', loadPromise = null, loadedOwner = null;
  let generation = 0, editingId = null, dirty = false, persisting = 0;
  let saveChain = Promise.resolve();
  const canSave = () => loadState === 'ready' && !!store() && persisting === 0;
  const enqueueSave = (gen, job) => {
    const run = () => { if (gen === generation) return job(); };
    saveChain = saveChain.then(run, run);
    return saveChain;
  };
  const el = (tag, cls, txt) => {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (txt != null) node.textContent = txt;
    return node;
  };
  const pretty = key => {
    const d = parseDayKey(key);
    return d ? d.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' }) : key;
  };
  /* Sealed store bridge, in this lazy module (not eager app.js): entries
     sealed with the library key, owner-fenced; a late write for a
     previous owner is refused. Bare key/config/settingsWrite/transaction
     are app.js globals, present whenever this module is lazy-loaded. */
  if (typeof document !== 'undefined') root.ThingsRitualStore = {
    owner: () => (typeof key !== 'undefined' ? key : null),
    async load(o) { const k = key; if (!k || o !== k) throw new Error('Locked');
      if (!config?.ritualSealed) return [];
      const e = await ThingsVault.readJSON(config.ritualSealed, k);
      if (key !== k) throw new Error('Changed'); return e; },
    save(entries, o) { return settingsWrite(async () => { const k = key;
      if (!k || o !== k || !config) throw new Error('Locked');
      const sealed = await ThingsVault.sealJSON(entries, k);
      if (key !== k) throw new Error('Changed');
      const u = { ...config, ritualSealed: sealed };
      await transaction(['settings'], x => x.objectStore('settings').put(u, 'vault'));
      if (key !== k) throw new Error('Changed'); config = u; }); }
  };
  const store = () => root.ThingsRitualStore || null;

  function status(host, msg) {
    let node = host.querySelector('.ritual-status');
    if (!node) { node = el('p', 'fine ritual-status'); node.setAttribute('role', 'status'); host.append(node); }
    node.textContent = msg;
  }

  /* Disable every action button while a persist is in flight (or before
     the first load succeeds), so a second tap cannot race the first. */
  function syncButtons(host) {
    const off = !canSave();
    host.querySelectorAll('.ritual-form button, .ritual-entry button, .ritual-tools button, .ritual-tools input')
      .forEach(node => { node.disabled = off; });
  }

  /* Persist through the sealed bridge, owner-fenced: the owner is
     captured when the action starts and passed to save(next, owner);
     the bridge refuses if the library changed meanwhile. `makeNext`
     runs inside the queued job against the then-current entries, so
     concurrent persists compose instead of clobbering each other.
     Returns the saved entries, or false. */
  async function persist(host, makeNext, receipt) {
    const gen = generation;
    const owner = store() && store().owner ? store().owner() : undefined;
    if (!store()) { status(host, 'Saving is off in this build: the sealed library store is unavailable, so nothing was saved.'); return false; }
    if (loadState !== 'ready') { status(host, "couldn't load saved entries — saving off until this loads."); return false; }
    persisting++; syncButtons(host);
    try {
      const next = await enqueueSave(gen, async () => {
        const computed = typeof makeNext === 'function' ? makeNext(entries) : makeNext;
        await store().save(computed, owner);
        if (gen === generation) entries = computed;
        return computed;
      });
      if (gen !== generation || next === undefined) return false;
      status(host, typeof receipt === 'function' ? receipt(next) : receipt);
      return next;
    } catch (err) {
      if (gen === generation) {
        status(host, err && err.ritualValidation ? err.message
          : 'Could not save — your saved entries are unchanged. Try again.');
      }
      return false;
    } finally {
      persisting = Math.max(0, persisting - 1);
      if (gen === generation) syncButtons(host);
    }
  }
  function render() {
    const host = document.getElementById('reading-ritual');
    if (!host) return;
    const today = dayKey(new Date());
    const keep = dirty ? readForm(host) : null;
    host.replaceChildren();
    host.append(el('p', 'eyebrow', 'DAILY READING RITUAL'));
    host.append(el('h2', '', 'One abstract a day, at your pace.'));
    host.append(el('p', 'fine',
      'You bring the abstract — paste it and name its source. This page keeps your unclear words with your own definitions, ' +
      'your one-sentence summary, and your transfer note, sealed with your library key on this device. ' +
      'It does not fetch, choose, or write abstracts or answers for you.'));
    const s = stats(entries, today);
    host.append(el('p', 'fine ritual-counts',
      loadState === 'error'
        ? "Sorry — couldn't load saved entries — saving off until this loads. Unlock or refresh to try again; nothing was overwritten."
        : loadState !== 'ready'
          ? 'Loading your saved entries — saving off until this loads.'
          : entries.length
            ? `${s.completed} day${s.completed === 1 ? '' : 's'} completed · ${s.waiting} waiting entr${s.waiting === 1 ? 'y' : 'ies'} when you're ready · current run ${s.run} day${s.run === 1 ? '' : 's'}${s.restDays ? ` · ${s.restDays} rest day${s.restDays === 1 ? '' : 's'} along the way` : ''}${s.sample ? ` · ${s.sample} labelled sample (not counted)` : ''}${s.future ? ` · ${s.future} future-dated entr${s.future === 1 ? 'y' : 'ies'} (can't complete yet)` : ''}. Rest days are just rest days.`
            : 'Nothing here yet — installs start empty. Add today\'s abstract below, or look at a labelled sample first.'));

    const form = el('div', 'ritual-form');
    const dateLabel = el('label', '', 'Day ');
    const date = el('input'); date.type = 'date'; date.id = 'ritual-date'; date.value = keep?.date || today;
    date.max = today; // a future day cannot be completed yet
    dateLabel.append(date);
    const fieldLabel = el('label', '', 'Field ');
    const field = el('select'); field.id = 'ritual-field';
    for (const f of FIELDS) { const o = el('option', '', f); o.value = f; field.append(o); }
    field.value = keep?.field || suggestedField(date.value);
    fieldLabel.append(field);
    const suggestion = el('p', 'fine', `Suggested field for this day: ${suggestedField(date.value)} (the five fields take turns — pick any).`);
    date.onchange = () => {
      if (!editingId) field.value = suggestedField(date.value);
      suggestion.textContent = `Suggested field for this day: ${suggestedField(date.value)} (the five fields take turns — pick any).`;
      const saveBtn = host.querySelector('.ritual-form button.primary');
      if (saveBtn && !editingId) saveBtn.textContent = date.value === today ? 'Save today\'s entry' : 'Save entry for this day';
    };
    const abstract = el('textarea'); abstract.id = 'ritual-abstract'; abstract.rows = 5;
    abstract.placeholder = 'Paste the abstract here, in your own copy…';
    abstract.value = keep?.abstract || '';
    const source = el('input'); source.id = 'ritual-source'; source.placeholder = 'Source (title, author, where you found it)';
    source.value = keep?.source || '';
    const words = el('textarea'); words.id = 'ritual-words'; words.rows = 3;
    words.placeholder = 'Unclear words, one per line: word = definition in your own words (none is fine too)';
    words.value = keep?.wordsText || '';
    const summary = el('input'); summary.id = 'ritual-summary'; summary.placeholder = 'One-sentence summary, in your own words';
    summary.value = keep?.summary || '';
    const transfer = el('textarea'); transfer.id = 'ritual-transfer'; transfer.rows = 3;
    transfer.placeholder = 'Transfer: how does this apply — to your life, work, or reading?';
    transfer.value = keep?.transfer || '';
    for (const node of [date, field, abstract, source, words, summary, transfer]) {
      node.addEventListener('input', () => { dirty = true; });
    }
    const save = el('button', 'primary',
      editingId ? 'Save changes' : date.value === today ? 'Save today\'s entry' : 'Save entry for this day');
    save.type = 'button';
    save.onclick = async () => {
      const entry = {
        id: editingId || `ritual-${date.value}-${Date.now().toString(36)}`,
        date: date.value, field: field.value, abstract: abstract.value, source: source.value,
        words: words.value.split('\n').map(line => {
          const at = line.indexOf('=');
          return at > 0 ? { word: line.slice(0, at), definition: line.slice(at + 1) } : { word: line, definition: '' };
        }),
        summary: summary.value, transfer: transfer.value, updatedAt: Date.now(),
      };
      if (!parseDayKey(entry.date)) { status(host, 'Pick a day first — nothing was saved.'); return; }
      if (entry.date > today) { status(host, 'That day is in the future — it cannot be completed yet. Pick today or an earlier day; nothing was saved.'); return; }
      if (!entry.abstract.trim()) { status(host, 'Paste the abstract first — nothing was saved.'); return; }
      let saved = null;
      const receipt = () => {
        if (saved && saved.sample) return 'Saved as the labelled sample — it is not counted. Replace the SAMPLE abstract with your own to make it a real entry.';
        if (isSampleAbstract(entry.abstract)) return `Saved. ${pretty(entry.date)} is waiting — an abstract starting SAMPLE cannot complete a day; replace it with your own abstract.`;
        return isComplete(saved, today)
          ? `Saved. ${pretty(entry.date)} is complete — abstract, summary, and transfer note are on this device.`
          : `Saved. ${pretty(entry.date)} is waiting when you're ready — finish the summary and transfer note whenever.`;
      };
      if (await persist(host, current => {
        const existing = current.find(e => e.id === entry.id) || null;
        saved = cleanEntries([{ ...entry, sample: sampleFlagFor(existing, entry.abstract) }])[0];
        if (!saved) throw validationError('That entry could not be read — nothing was saved.');
        if (saved.date > dayKey(new Date())) throw validationError('That day is in the future — it cannot be completed yet. Nothing was saved.');
        assertEntryFits(current, saved); // new id at the cap: refused, never a phantom save
        return upsert(current, saved);
      }, receipt)) {
        editingId = null; dirty = false; render();
        status(host, receipt());
      }
    };
    form.append(dateLabel, document.createTextNode(' '), fieldLabel, suggestion, abstract, source, words, summary, transfer, save);
    if (!entries.length) {
      const sample = el('button', 'secondary', 'Show a labelled sample');
      sample.type = 'button';
      sample.onclick = async () => {
        if (await persist(host, current => {
          if (current.length) throw validationError('Sample not added — you already have entries.');
          return upsert(current, sampleEntry(today));
        }, 'Sample added — it is labelled SAMPLE, not counted, and you can delete it any time.')) {
          render();
          status(host, 'Sample added — it is labelled SAMPLE, not counted, and you can delete it any time.');
        }
      };
      form.append(document.createTextNode(' '), sample);
    }
    host.append(form);

    const waiting = loadState === 'ready' ? pending(entries, today) : [];
    if (waiting.length) {
      host.append(el('h3', '', 'Waiting when you\'re ready'));
      host.append(el('p', 'fine', 'Unfinished entries wait here quietly. Answer them at your pace — nothing expires, nothing stacks up.'));
      const list = el('ul', 'ritual-pending');
      for (const e of waiting) list.append(entryRow(host, e, e.date > today ? 'future' : 'waiting'));
      host.append(list);
    }
    const history = loadState === 'ready' ? entries.filter(e => isComplete(e, today)) : [];
    if (history.length) {
      host.append(el('h3', '', 'Completed days'));
      const list = el('ul', 'ritual-history');
      for (const e of history) list.append(entryRow(host, e, 'complete'));
      host.append(list);
    }

    const tools = el('div', 'ritual-tools');
    const exp = el('button', 'secondary', 'Export ritual JSON');
    exp.type = 'button';
    exp.onclick = () => {
      const blob = new Blob([exportJSON(entries)], { type: 'application/json' });
      const a = el('a'); a.href = URL.createObjectURL(blob); a.download = 'reading-ritual.json';
      document.body.append(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 4000);
      status(host, `Exported ${entries.length} entr${entries.length === 1 ? 'y' : 'ies'} to reading-ritual.json.`);
    };
    const impLabel = el('label', '', 'Import ritual JSON ');
    const imp = el('input'); imp.type = 'file'; imp.accept = '.json,application/json';
    imp.onchange = async () => {
      const file = imp.files && imp.files[0];
      imp.value = '';
      if (!file) return;
      let text;
      try { text = await file.text(); }
      catch { status(host, 'Could not read that file — nothing was imported.'); return; }
      const precheck = importJSON(entries, text);
      if (!precheck.ok) { status(host, precheck.error); return; }
      let result = precheck;
      const receipt = () => `Import done: ${result.added} added, ${result.skipped} skipped (${result.conflicts} with the same id but different content — yours kept), ${result.dropped} dropped as invalid, duplicate in the file, or over the ${MAX_ENTRIES}-entry limit.`;
      if (await persist(host, current => {
        result = importJSON(current, text);
        if (!result.ok) throw validationError(result.error);
        return result.entries;
      }, receipt)) {
        render(); status(host, receipt());
      }
    };
    impLabel.append(imp);
    tools.append(exp, document.createTextNode(' '), impLabel);
    host.append(tools);
    syncButtons(host);
    if (!store()) status(host, 'Preview only in this build: the sealed library store is unavailable, so entries cannot be saved here.');
    else if (loadState === 'error') status(host, "couldn't load saved entries — saving off until this loads.");
  }

  function readForm(host) {
    const get = id => host.querySelector(`#${id}`)?.value || '';
    if (!host.querySelector('#ritual-date')) return null;
    return {
      date: get('ritual-date'), field: get('ritual-field'), abstract: get('ritual-abstract'),
      source: get('ritual-source'), wordsText: get('ritual-words'),
      summary: get('ritual-summary'), transfer: get('ritual-transfer'),
    };
  }

  function entryRow(host, e, state) {
    const row = el('li', 'ritual-entry');
    const title = `${pretty(e.date)} · ${e.field}${e.sample ? ' · SAMPLE (not counted)' : ''} · ${state === 'complete' ? 'complete' : state === 'future' ? 'future-dated — cannot complete yet' : 'waiting when you\'re ready'}`;
    row.append(el('strong', '', title));
    if (e.source) row.append(el('p', 'fine', e.source));
    if (e.summary) row.append(el('p', '', e.summary));
    if (e.words.length) row.append(el('p', 'fine', e.words.map(w => w.definition ? `${w.word} = ${w.definition}` : w.word).join(' · ')));
    const edit = el('button', 'secondary', state === 'complete' ? 'Open' : 'Continue');
    edit.type = 'button';
    edit.onclick = () => {
      editingId = e.id; dirty = true; render();
      const set = (id, v) => { const n = document.getElementById(id); if (n) n.value = v; };
      set('ritual-date', e.date); set('ritual-field', e.field); set('ritual-abstract', e.abstract);
      set('ritual-source', e.source);
      set('ritual-words', e.words.map(w => w.definition ? `${w.word} = ${w.definition}` : w.word).join('\n'));
      set('ritual-summary', e.summary); set('ritual-transfer', e.transfer);
      document.getElementById('ritual-summary')?.focus();
    };
    const del = el('button', 'secondary', 'Delete');
    del.type = 'button';
    del.onclick = async () => {
      if (await persist(host, current => remove(current, e.id), `Deleted the ${pretty(e.date)} entry.`)) {
        if (editingId === e.id) { editingId = null; dirty = false; }
        render(); status(host, `Deleted the ${pretty(e.date)} entry.`);
      }
    };
    row.append(edit, document.createTextNode(' '), del);
    return row;
  }

  /* Called by the library render after unlock. State machine:
     idle/error -> loading -> ready | error. A refresh during an
     in-flight load returns that same load instead of starting a second
     one that could clobber entries or a half-written form. An error
     keeps loadedOnce false, so the next refresh retries the load. */
  api.refresh = () => {
    if (!document.getElementById('reading-ritual')) return Promise.resolve();
    if (loadState === 'loading' && loadPromise) return loadPromise;
    const owner = store() && store().owner ? store().owner() : undefined;
    if (loadState === 'ready' && owner === loadedOwner) {
      if (!dirty) render();
      return Promise.resolve();
    }
    if (loadState === 'ready') { // owner changed without a reset: drop, reload
      entries = []; editingId = null; dirty = false;
    }
    loadState = 'loading'; loadedOnce = false;
    const gen = generation;
    render();
    loadPromise = (async () => {
      try {
        /* A decrypted payload that is not a list is corrupt, not empty:
           error state (saving off, retry on next refresh), never a
           ready-empty panel whose first save overwrites the payload. */
        let loaded = [];
        if (store()) {
          const payload = await store().load(owner);
          if (!Array.isArray(payload)) throw new Error('Saved ritual entries are not a list');
          loaded = cleanEntries(payload);
        }
        if (gen !== generation) return;
        const nowOwner = store() && store().owner ? store().owner() : undefined;
        if (nowOwner !== owner) { // library changed mid-load: discard, retry next refresh
          entries = []; loadedOwner = null; loadState = 'idle'; loadedOnce = false;
          render();
          return;
        }
        entries = loaded; loadedOwner = owner;
        loadState = 'ready'; loadedOnce = true;
      } catch {
        if (gen !== generation) return;
        loadedOwner = null; loadState = 'error'; loadedOnce = false;
      } finally {
        if (gen === generation) loadPromise = null;
      }
      if (gen === generation) render();
    })();
    return loadPromise;
  };
  /* Locking drops entries from memory: another library must never see them. */
  api.reset = () => {
    generation++; saveChain = Promise.resolve(); entries = [];
    loadedOnce = false; loadState = 'idle'; loadPromise = null; loadedOwner = null;
    editingId = null; dirty = false; persisting = 0;
    const host = document.getElementById('reading-ritual');
    if (host) host.replaceChildren();
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', render);
  else render();
})(typeof window !== 'undefined' ? window : globalThis);
