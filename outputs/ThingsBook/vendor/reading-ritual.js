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
     words may honestly be none, so they never block completion. */
  const isComplete = e => !!(e && e.abstract.trim() && e.summary.trim() && e.transfer.trim());

  /* Honest counts only. `run` is consecutive completed days ending today,
     or ending yesterday when today is still open — an open today never
     breaks anything. Days inside the span with no completed entry are
     rest days, named neutrally. */
  function stats(entries, todayKey) {
    const list = cleanEntries(entries);
    const today = parseDayKey(todayKey) || new Date();
    const done = new Set(list.filter(isComplete).map(e => e.date));
    const waiting = list.filter(e => !isComplete(e)).length;
    let run = 0, cursor = done.has(dayKey(today)) ? today : addDays(today, -1);
    while (done.has(dayKey(cursor))) { run++; cursor = addDays(cursor, -1); }
    let restDays = 0;
    if (done.size) {
      const days = [...done].sort();
      const span = Math.round((parseDayKey(days[days.length - 1]) - parseDayKey(days[0])) / 86400000) + 1;
      restDays = Math.max(0, span - done.size);
    }
    return { completed: done.size, waiting, run, restDays };
  }

  /* Unfinished entries, oldest first: they wait, gently, in the order
     they were started. Nothing here expires or stacks up as a debt. */
  const pending = entries => cleanEntries(entries).filter(e => !isComplete(e))
    .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));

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
     A file that is not a ritual export is refused with a plain reason. */
  function importJSON(current, rawText) {
    let parsed;
    try { parsed = JSON.parse(String(rawText || '')); } catch { return { ok: false, error: 'That file is not readable JSON — nothing was imported.' }; }
    if (!parsed || parsed.kind !== 'anfbooks-reading-ritual' || !Array.isArray(parsed.entries)) {
      return { ok: false, error: 'That is not a reading-ritual export — nothing was imported.' };
    }
    const incoming = cleanEntries(parsed.entries);
    const before = cleanEntries(current);
    const ids = new Set(before.map(e => e.id));
    const added = incoming.filter(e => !ids.has(e.id));
    return { ok: true, entries: cleanEntries([...before, ...added]), added: added.length, skipped: incoming.length - added.length };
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

  const api = { FIELDS, dayKey, parseDayKey, suggestedField, cleanEntries, isComplete, stats, pending, upsert, remove, exportJSON, importJSON, sampleEntry };
  root.ThingsReadingRitual = api;
  if (typeof module !== 'undefined' && module.exports) { module.exports = api; return; }
  if (typeof document === 'undefined') return;

  /* ---- UI ---- */
  let entries = [], loadedOnce = false, generation = 0, editingId = null, dirty = false;
  let saveChain = Promise.resolve();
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
  const store = () => root.ThingsRitualStore || null;

  function status(host, msg) {
    let node = host.querySelector('.ritual-status');
    if (!node) { node = el('p', 'fine ritual-status'); node.setAttribute('role', 'status'); host.append(node); }
    node.textContent = msg;
  }

  async function persist(host, next, receipt) {
    const gen = generation;
    if (!store()) { status(host, 'Saving is off in this build: the sealed library store is unavailable, so nothing was saved.'); return false; }
    try {
      await enqueueSave(gen, () => store().save(next));
      if (gen !== generation) return false;
      entries = next;
      status(host, receipt);
      return true;
    } catch {
      if (gen === generation) status(host, 'Could not save — your saved entries are unchanged. Try again.');
      return false;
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
      entries.length
        ? `${s.completed} day${s.completed === 1 ? '' : 's'} completed · ${s.waiting} waiting when you're ready · current run ${s.run} day${s.run === 1 ? '' : 's'}${s.restDays ? ` · ${s.restDays} rest day${s.restDays === 1 ? '' : 's'} along the way` : ''}. Rest days are just rest days.`
        : 'Nothing here yet — installs start empty. Add today\'s abstract below, or look at a labelled sample first.'));

    const form = el('div', 'ritual-form');
    const dateLabel = el('label', '', 'Day ');
    const date = el('input'); date.type = 'date'; date.id = 'ritual-date'; date.value = keep?.date || today;
    dateLabel.append(date);
    const fieldLabel = el('label', '', 'Field ');
    const field = el('select'); field.id = 'ritual-field';
    for (const f of FIELDS) { const o = el('option', '', f); o.value = f; field.append(o); }
    field.value = keep?.field || suggestedField(date.value);
    fieldLabel.append(field);
    const suggestion = el('p', 'fine', `Suggested field for this day: ${suggestedField(date.value)} (the five fields take turns — pick any).`);
    date.onchange = () => { if (!editingId) field.value = suggestedField(date.value); suggestion.textContent = `Suggested field for this day: ${suggestedField(date.value)} (the five fields take turns — pick any).`; };
    const abstract = el('textarea'); abstract.id = 'ritual-abstract'; abstract.rows = 5;
    abstract.placeholder = 'Paste today\'s abstract here, in your own copy…';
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
    const save = el('button', 'primary', editingId ? 'Save changes' : 'Save today\'s entry');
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
      if (!entry.abstract.trim()) { status(host, 'Paste the abstract first — nothing was saved.'); return; }
      const next = upsert(entries, entry);
      const done = isComplete(cleanEntries([entry])[0]);
      if (await persist(host, next, done
        ? `Saved. ${pretty(entry.date)} is complete — abstract, summary, and transfer note are on this device.`
        : `Saved. ${pretty(entry.date)} is waiting when you're ready — finish the summary and transfer note whenever.`)) {
        editingId = null; dirty = false; render();
        status(host, done ? `Saved. ${pretty(entry.date)} is complete.` : `Saved. ${pretty(entry.date)} is waiting when you're ready.`);
      }
    };
    form.append(dateLabel, document.createTextNode(' '), fieldLabel, suggestion, abstract, source, words, summary, transfer, save);
    if (!entries.length) {
      const sample = el('button', 'secondary', 'Show a labelled sample');
      sample.type = 'button';
      sample.onclick = async () => {
        if (await persist(host, upsert(entries, sampleEntry(today)), 'Sample added — it is labelled SAMPLE and you can delete it any time.')) render();
      };
      form.append(document.createTextNode(' '), sample);
    }
    host.append(form);

    const waiting = pending(entries);
    if (waiting.length) {
      host.append(el('h3', '', 'Waiting when you\'re ready'));
      host.append(el('p', 'fine', 'Unfinished days wait here quietly. Answer them at your pace — nothing expires, nothing stacks up.'));
      const list = el('ul', 'ritual-pending');
      for (const e of waiting) list.append(entryRow(host, e, 'waiting'));
      host.append(list);
    }
    const history = entries.filter(isComplete);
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
      if (!file) return;
      const result = importJSON(entries, await file.text());
      if (!result.ok) { status(host, result.error); return; }
      if (await persist(host, result.entries, `Import done: ${result.added} added, ${result.skipped} already here.`)) {
        render(); status(host, `Import done: ${result.added} added, ${result.skipped} already here.`);
      }
    };
    impLabel.append(imp);
    tools.append(exp, document.createTextNode(' '), impLabel);
    host.append(tools);
    if (!store()) status(host, 'Preview only in this build: the sealed library store is unavailable, so entries cannot be saved here.');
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
    const title = `${pretty(e.date)} · ${e.field}${e.sample ? ' · SAMPLE' : ''} · ${state === 'complete' ? 'complete' : 'waiting when you\'re ready'}`;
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
      if (await persist(host, remove(entries, e.id), `Deleted the ${pretty(e.date)} entry.`)) {
        if (editingId === e.id) { editingId = null; dirty = false; }
        render(); status(host, `Deleted the ${pretty(e.date)} entry.`);
      }
    };
    row.append(edit, document.createTextNode(' '), del);
    return row;
  }

  /* Called by the library render after unlock. Loads sealed entries once;
     never re-renders over a half-written entry. */
  api.refresh = async () => {
    if (!document.getElementById('reading-ritual')) return;
    if (!loadedOnce) {
      loadedOnce = true;
      const gen = generation;
      try {
        const loaded = store() ? cleanEntries(await store().load()) : [];
        if (gen !== generation) return;
        entries = loaded;
      } catch { if (gen !== generation) return; entries = []; }
      if (!dirty) render();
      return;
    }
    if (!dirty) render();
  };
  /* Locking drops entries from memory: another library must never see them. */
  api.reset = () => {
    generation++; saveChain = Promise.resolve(); entries = []; loadedOnce = false;
    editingId = null; dirty = false;
    const host = document.getElementById('reading-ritual');
    if (host) host.replaceChildren();
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', render);
  else render();
})(typeof window !== 'undefined' ? window : globalThis);
