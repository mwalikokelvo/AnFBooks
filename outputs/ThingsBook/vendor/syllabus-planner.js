'use strict';
/* Syllabus reading planner — approve-first, original slice.
   Lesson adapted (patterns only, no copied code): a helper may propose,
   but nothing is saved or scheduled until the user approves the exact
   proposal on screen. Paste syllabus lines, preview the dated readings
   and the day-by-day sessions, untick anything wrong, then approve.
   Parsing is local and deterministic: no model, no network, no guessing
   a date the line does not carry — undated lines are shown as undated
   and never scheduled. The approved plan is stored sealed with the
   library key through the app bridge; without that bridge the preview
   still works and saving says plainly that it cannot. */
(function (root) {
  const MONTHS = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, sept: 9, oct: 10, nov: 11, dec: 12,
    january: 1, february: 2, march: 3, april: 4, june: 6, july: 7, august: 8, september: 9, october: 10, november: 11, december: 12 };
  const MAX_TEXT = 20000, MAX_ITEMS = 60, MAX_SESSIONS = 1000;

  const pad = n => String(n).padStart(2, '0');
  const dayKey = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  function parseDayKey(key) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(key || ''));
    if (!m) return null;
    const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
    return dayKey(d) === key ? d : null;
  }
  const addDays = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
  const daysBetween = (a, b) => Math.round((parseDayKey(dayKey(b)) - parseDayKey(dayKey(a))) / 86400000);

  /* A date the line actually carries, or null. Numeric dates read as
     month/day unless the first number cannot be a month. A missing year
     means this year, rolled to next year only when the date is already
     well past (a December paste for a January term); the preview always
     shows the full date so the user approves the year they see. */
  function findDate(line, today) {
    let m = /\b(\d{4})-(\d{1,2})-(\d{1,2})\b/.exec(line);
    if (m) return valid(Number(m[1]), Number(m[2]), Number(m[3]), m[0]);
    const names = Object.keys(MONTHS).join('|');
    m = new RegExp(`\\b(${names})\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?(?:,?\\s+(\\d{4}))?\\b`, 'i').exec(line);
    if (m) return withYear(MONTHS[m[1].toLowerCase()], Number(m[2]), m[3], today, m[0]);
    m = new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)?\\s+(${names})\\.?(?:,?\\s+(\\d{4}))?\\b`, 'i').exec(line);
    if (m) return withYear(MONTHS[m[2].toLowerCase()], Number(m[1]), m[3], today, m[0]);
    m = /\b(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?\b/.exec(line);
    if (m) {
      let month = Number(m[1]), day = Number(m[2]);
      if (month > 12 && day <= 12) { const t = month; month = day; day = t; }
      let year = m[3] ? Number(m[3]) : null;
      if (year !== null && year < 100) year += 2000;
      return withYear(month, day, year, today, m[0]);
    }
    return null;
  }
  function valid(year, month, day, raw) {
    const d = new Date(year, month - 1, day);
    if (d.getFullYear() !== year || d.getMonth() !== month - 1 || d.getDate() !== day) return null;
    return { due: dayKey(d), raw };
  }
  function withYear(month, day, year, today, raw) {
    if (year) return valid(Number(year), month, day, raw);
    const first = valid(today.getFullYear(), month, day, raw);
    // Feb 29 pasted in a non-leap year for an upcoming leap term:
    // the preview shows the rolled year for approval.
    if (!first) return valid(today.getFullYear() + 1, month, day, raw);
    if (daysBetween(today, parseDayKey(first.due)) < -30) return valid(today.getFullYear() + 1, month, day, raw);
    return first;
  }

  function findPages(line) {
    const m = /\bpp?\.?\s*(\d{1,5})\s*[-–—]\s*(\d{1,5})\b/i.exec(line) ||
      /\bpages?\s+(\d{1,5})\s*(?:[-–—]|to)\s*(\d{1,5})\b/i.exec(line);
    if (!m) return null;
    const from = Number(m[1]), to = Number(m[2]);
    if (!(from >= 1 && to >= from && to - from <= 5000)) return null;
    return { from, to, raw: m[0] };
  }

  function cleanTitle(line, date, pages) {
    let title = line;
    if (date) title = title.replace(date.raw, ' ');
    if (pages) title = title.replace(pages.raw, ' ');
    title = title
      .replace(/^\s*(?:[-*•·]|\d+[.)])\s*/, '')
      .replace(/^\s*week\s+\d+\s*[:.\-–—]?\s*/i, '')
      .replace(/\b(?:due|by|read|reading|assigned)\s*[:\-–—]?\s*$/i, '')
      .replace(/^[\s:;,\-–—|]+|[\s:;,\-–—|]+$/g, '')
      .replace(/\s+/g, ' ').trim();
    return title.slice(0, 160);
  }

  /* One item per syllabus line that carries a date, plus undated lines
     that plainly name reading work. Headers and blank lines are counted
     as skipped, never invented into readings. */
  function parseSyllabus(text, today = new Date()) {
    const items = [], undated = [];
    let skipped = 0;
    for (const rawLine of String(text || '').slice(0, MAX_TEXT).split(/\r?\n/)) {
      const line = rawLine.replace(/\s+/g, ' ').trim();
      if (!line) continue;
      if (items.length + undated.length >= MAX_ITEMS) { skipped++; continue; }
      const date = findDate(line, today);
      const pages = findPages(line);
      const title = cleanTitle(line, date, pages) || (pages ? `Reading pp. ${pages.from}–${pages.to}` : '');
      if (date && title) {
        items.push({ title, due: date.due, pages: pages ? { from: pages.from, to: pages.to } : null });
      } else if (!date && title && (pages || /\b(read|reading|chapter|pages?|essay|paper|exam|quiz)\b|\bpp?\./i.test(line))) {
        undated.push({ title, due: null, pages: pages ? { from: pages.from, to: pages.to } : null });
      } else skipped++;
    }
    items.sort((a, b) => a.due < b.due ? -1 : a.due > b.due ? 1 : a.title.localeCompare(b.title));
    return { items, undated, skipped };
  }

  /* Sessions end the day before the due date when there is room (read
     before class), today when due today or overdue. Page ranges split
     evenly at pagesPerDay; unknown length is one honest session. */
  function proposeSessions(item, today = new Date(), pagesPerDay = 15) {
    const due = parseDayKey(item && item.due);
    if (!due) return [];
    const ppd = Math.min(200, Math.max(1, Math.floor(Number(pagesPerDay) || 15)));
    const overdue = daysBetween(today, due) < 0;
    const last = overdue || daysBetween(today, due) === 0 ? parseDayKey(dayKey(today)) : addDays(due, -1);
    const available = Math.max(1, daysBetween(today, last) + 1);
    const pages = item.pages && item.pages.to >= item.pages.from ? item.pages : null;
    if (!pages) return [{ date: dayKey(last), label: overdue ? 'Overdue — read today' : 'Reading (length unknown)' }];
    const total = pages.to - pages.from + 1;
    const count = Math.min(available, Math.ceil(total / ppd), MAX_SESSIONS);
    // Even split: sizes differ by at most one page, never empty or
    // reversed when the available days constrain the count.
    const base = Math.floor(total / count), extra = total % count;
    const sessions = [];
    let from = pages.from;
    for (let i = 0; i < count; i++) {
      const size = base + (i < extra ? 1 : 0);
      const to = from + size - 1;
      sessions.push({ date: dayKey(addDays(last, i - (count - 1))), label: `pp. ${from}–${to}`, from, to });
      from = to + 1;
    }
    return sessions;
  }

  function proposePlan(items, today = new Date(), pagesPerDay = 15) {
    return (Array.isArray(items) ? items : []).map(item => ({
      title: String(item.title || '').slice(0, 160),
      due: item.due || null,
      pages: item.pages || null,
      overdue: !!item.due && daysBetween(today, parseDayKey(item.due)) < 0,
      sessions: proposeSessions(item, today, pagesPerDay),
    }));
  }

  /* Saved plans come back from storage untrusted in shape: keep only
     well-formed items, cap everything, drop the rest. */
  function cleanPlan(raw) {
    if (!raw || typeof raw !== 'object' || !Array.isArray(raw.items)) return null;
    const items = [];
    for (const item of raw.items.slice(0, MAX_ITEMS)) {
      if (!item || typeof item.title !== 'string' || !item.title.trim() || !parseDayKey(item.due)) continue;
      const pages = item.pages && Number.isInteger(item.pages.from) && Number.isInteger(item.pages.to) &&
        item.pages.from >= 1 && item.pages.to >= item.pages.from
        ? { from: item.pages.from, to: item.pages.to } : null;
      const sessions = (Array.isArray(item.sessions) ? item.sessions : []).slice(0, MAX_SESSIONS)
        .filter(s => s && parseDayKey(s.date) && typeof s.label === 'string')
        .map(s => ({ date: s.date, label: s.label.slice(0, 80) }));
      items.push({ title: item.title.trim().slice(0, 160), due: item.due, pages, sessions, done: item.done === true });
    }
    return items.length ? { approvedAt: typeof raw.approvedAt === 'string' ? raw.approvedAt : '', items } : null;
  }

  function nextSession(plan, today = new Date()) {
    const clean = cleanPlan(plan);
    if (!clean) return null;
    const key = dayKey(today);
    let best = null;
    for (const item of clean.items) {
      if (item.done) continue;
      for (const s of item.sessions) {
        if (s.date >= key && (!best || s.date < best.date)) best = { date: s.date, label: s.label, title: item.title, due: item.due };
      }
    }
    return best;
  }

  const api = { parseSyllabus, proposeSessions, proposePlan, cleanPlan, nextSession, findDate, findPages };
  root.ThingsSyllabusPlanner = api;
  if (typeof module !== 'undefined' && module.exports) { module.exports = api; return; }
  if (typeof document === 'undefined') return;

  /* ---- UI: preview first, approve to save, nothing before that. ---- */
  let proposal = null;      // proposed items awaiting approval (memory only)
  let savedPlan = null;     // approved plan from the sealed store
  let loadedOnce = false;
  let dirty = false;        // user is mid-paste / mid-preview: never re-render under them
  let generation = 0;       // bumped on lock: a pending load must not resurrect the plan
  let saveChain = Promise.resolve(); // mutations serialize: two quick ticks cannot revert each other
  const enqueueSave = (gen, job) => {
    const run = () => { if (gen === generation) return job(); };
    saveChain = saveChain.then(run, run);
    return saveChain;
  };

  const el = (tag, cls, text) => {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text != null) node.textContent = text;
    return node;
  };
  const pretty = key => {
    const d = parseDayKey(key);
    return d ? d.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' }) : key;
  };

  function render() {
    const host = document.getElementById('syllabus-planner');
    if (!host) return;
    const gen = generation;
    const draft = dirty ? (document.getElementById('syllabus-text')?.value || '') : '';
    host.replaceChildren();
    host.append(el('p', 'eyebrow', 'SYLLABUS READING PLANNER'));
    host.append(el('h2', '', 'Turn a syllabus into reading days'));
    host.append(el('p', 'fine',
      'Paste syllabus lines with dates. You preview every reading and session first — ' +
      'nothing is saved or scheduled until you approve. Undated lines are shown, never guessed. ' +
      'An approved plan is stored sealed with your library key, on this device only.'));

    if (savedPlan) {
      const next = nextSession(savedPlan);
      host.append(el('p', '', next
        ? `Next session: ${pretty(next.date)} — ${next.label} · ${next.title} (due ${pretty(next.due)})`
        : 'Approved plan: every session is past or done. Paste a new syllabus to replace it.'));
      const list = el('ul', 'syllabus-saved');
      savedPlan.items.forEach((item, index) => {
        const row = el('li');
        const label = el('label');
        const box = el('input'); box.type = 'checkbox'; box.checked = item.done;
        box.setAttribute('aria-label', `Mark done: ${item.title}`);
        box.onchange = () => {
          const wanted = box.checked;
          const boundTitle = item.title, boundDue = item.due;
          enqueueSave(gen, async () => {
            // A replacement plan approved meanwhile must not inherit
            // a tick meant for the old plan's reading at this index.
            if (!savedPlan || !savedPlan.items[index] ||
                savedPlan.items[index].title !== boundTitle ||
                savedPlan.items[index].due !== boundDue) return;
            const nextPlan = { ...savedPlan, items: savedPlan.items.map((it, i) => i === index ? { ...it, done: wanted } : it) };
            try { await root.ThingsSyllabusStore.save(nextPlan); if (gen !== generation) return; savedPlan = cleanPlan(nextPlan); }
            catch { if (gen !== generation) return; status(document.getElementById('syllabus-planner'), 'Could not save that change — your approved plan is unchanged.'); return; }
            render();
          });
        };
        label.append(box, document.createTextNode(
          ` ${item.title} — due ${pretty(item.due)}` +
          (item.sessions.length ? ` · ${item.sessions.map(s => `${pretty(s.date)}: ${s.label}`).join('; ')}` : '')));
        row.append(label);
        list.append(row);
      });
      host.append(list);
      const clear = el('button', 'secondary', 'Remove approved plan');
      clear.type = 'button';
      clear.onclick = () => enqueueSave(gen, async () => {
        try { await root.ThingsSyllabusStore.clear(); if (gen !== generation) return; savedPlan = null; proposal = null; dirty = false; render(); }
        catch { if (gen !== generation) return; status(document.getElementById('syllabus-planner'), 'Could not remove the plan — it is still saved.'); }
      });
      host.append(clear);
    }

    const area = el('textarea');
    area.id = 'syllabus-text'; area.rows = 6; area.maxLength = MAX_TEXT;
    area.placeholder = 'Jan 12 — Church Fathers, pp. 7-31\nJan 18 — Essay due\n2027-01-20 Read chapter 4, pages 40 to 58';
    area.setAttribute('aria-label', 'Paste syllabus lines');
    if (draft) area.value = draft;
    area.oninput = () => { dirty = true; };
    const ppdLabel = el('label', 'fine', 'Pages a day ');
    const ppd = el('input'); ppd.type = 'number'; ppd.min = '1'; ppd.max = '200'; ppd.value = '15';
    ppd.id = 'syllabus-pages-per-day'; ppd.setAttribute('aria-label', 'Pages a day');
    ppdLabel.append(ppd);
    const preview = el('button', 'secondary', 'Preview plan — saves nothing');
    preview.type = 'button';
    const out = el('div'); out.id = 'syllabus-preview'; out.setAttribute('aria-live', 'polite');
    preview.onclick = () => {
      const parsed = parseSyllabus(area.value);
      proposal = proposePlan(parsed.items, new Date(), Number(ppd.value));
      out.replaceChildren();
      if (!proposal.length && !parsed.undated.length) {
        out.append(el('p', 'fine', 'No dated readings found. Add a date to each line, for example “Jan 12 — pp. 7-31”. Nothing was saved.'));
        return;
      }
      out.append(el('p', '', 'Preview only — untick anything wrong, check each year, then approve. Nothing is saved yet.'));
      const list = el('ul', 'syllabus-proposal');
      proposal.forEach((item, index) => {
        const row = el('li');
        const label = el('label');
        const box = el('input'); box.type = 'checkbox'; box.checked = true;
        box.dataset.index = String(index);
        box.setAttribute('aria-label', `Include: ${item.title}`);
        label.append(box, document.createTextNode(
          ` ${item.title} — due ${pretty(item.due)}${item.overdue ? ' (overdue)' : ''} · ` +
          item.sessions.map(s => `${pretty(s.date)}: ${s.label}`).join('; ')));
        row.append(label);
        list.append(row);
      });
      out.append(list);
      if (parsed.undated.length) {
        out.append(el('p', 'fine',
          `No date found, so not scheduled: ${parsed.undated.map(u => u.title).join('; ')}. ` +
          'Add a date to the line and preview again.'));
      }
      if (parsed.skipped) out.append(el('p', 'fine', `${parsed.skipped} line(s) skipped as headings or unreadable.`));
      if (proposal.length) {
        const approve = el('button', 'primary', 'Approve & save selected');
        approve.type = 'button';
        approve.onclick = async () => {
          if (gen !== generation) return;
          const chosen = [...out.querySelectorAll('input[type="checkbox"][data-index]')]
            .filter(box => box.checked).map(box => proposal[Number(box.dataset.index)]);
          if (!chosen.length) { status(host, 'Nothing ticked — nothing saved.'); return; }
          if (!root.ThingsSyllabusStore) {
            status(host, 'Preview only in this build: the sealed library store is unavailable, so nothing was saved.');
            return;
          }
          const plan = cleanPlan({ approvedAt: new Date().toISOString(), items: chosen });
          enqueueSave(gen, async () => {
            try { await root.ThingsSyllabusStore.save(plan); }
            catch { if (gen !== generation) return; status(document.getElementById('syllabus-planner'), 'Could not save the approved plan — nothing was scheduled. Try again.'); return; }
            if (gen !== generation) return;
            savedPlan = plan; proposal = null; dirty = false;
            render();
            status(document.getElementById('syllabus-planner'), 'Approved plan saved, sealed with your library key.');
          });
        };
        const discard = el('button', 'secondary', 'Discard preview');
        discard.type = 'button';
        discard.onclick = () => { proposal = null; dirty = false; out.replaceChildren(el('p', 'fine', 'Preview discarded. Nothing was saved.')); };
        out.append(approve, document.createTextNode(' '), discard);
      }
    };
    host.append(area, ppdLabel, document.createTextNode(' '), preview, out);
  }
  function status(host, text) {
    if (!host) return;
    let node = host.querySelector('.syllabus-status');
    if (!node) { node = el('p', 'fine syllabus-status'); node.setAttribute('role', 'status'); host.append(node); }
    node.textContent = text;
  }

  /* Called by the library render after unlock. Loads the sealed plan
     once; never re-renders over a paste or an open preview. */
  api.refresh = async () => {
    if (!document.getElementById('syllabus-planner')) return;
    if (!loadedOnce) {
      loadedOnce = true;
      const gen = generation;
      try {
        const loaded = root.ThingsSyllabusStore ? cleanPlan(await root.ThingsSyllabusStore.load()) : null;
        if (gen !== generation) return; // locked while loading: stay cleared
        savedPlan = loaded;
      } catch { if (gen !== generation) return; savedPlan = null; }
      if (!dirty && !proposal) render();
      return;
    }
    if (!dirty && !proposal && !document.getElementById('syllabus-text')) render();
  };
  /* Locking the library drops the plan from memory too: a restored or
     different library must never see, or save over, the previous plan. */
  api.reset = () => { generation++; saveChain = Promise.resolve(); proposal = null; savedPlan = null; loadedOnce = false; dirty = false; const host = document.getElementById('syllabus-planner'); if (host) host.replaceChildren(); };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', render);
  else render();
})(typeof window !== 'undefined' ? window : globalThis);
