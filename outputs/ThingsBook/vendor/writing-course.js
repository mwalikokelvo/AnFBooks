'use strict';
/* Writing course companion: take a free, public university lecture series
   like a real class — syllabus order, a pace you choose, one original
   practice exercise per lecture, writing sprints that feed a manuscript
   word goal, a critique packet for a writing group, and a publishing
   checklist. Lecture titles are factual metadata; every exercise, prompt
   and checklist here is original to this app. No lecture audio, video or
   transcript is bundled, copied or re-hosted: watching/listening happens
   on the lecturer's own official pages, linked below. Pure logic is
   fixture-tested in Node; the UI wires itself into the library sidebar. */
(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.ThingsWritingCourse = api;
})(typeof window !== 'undefined' ? window : globalThis, function () {
  const LINKS = {
    playlist2025: 'https://www.youtube.com/playlist?list=PLSH_xM-KC3ZvzkfVo_Dls0B5GiE2oMcLY',
    playlistEarlier: 'https://www.youtube.com/playlist?list=PLSH_xM-KC3Zv-79sVZTTj-YA6IAqh8qeQ',
    blogWeek1: 'https://www.brandonsanderson.com/blogs/blog/brandon-sandersons-writing-class-2025-week-1',
    byuInfo: 'https://www.brandonsanderson.com/pages/byu-class-information',
    podcast: 'https://podcasts.apple.com/au/podcast/on-writing-with-brandon-sanderson-full-writing/id1798308121'
  };
  // Factual lecture titles from the official 2025 playlist (16 entries,
  // lectures #1-#12 plus .5 Q&A sessions). Practice prompts are original.
  const LECTURES = [
    ['l01', 'Foundations', 'The Philosophy of Professional Writing (#1)',
      'Write one page: what kind of writer do you want to be in five years, and what weekly habit gets you there?',
      'Escribe una página: ¿qué tipo de escritor quieres ser en cinco años y qué hábito semanal te lleva allí?'],
    ['l02', 'Plot', 'Promise, Progress, Payoff — Plot Theory (#2)',
      'List three promises your opening chapter makes to a reader, then note where each one pays off.',
      'Enumera tres promesas que tu primer capítulo hace al lector y anota dónde se cumple cada una.'],
    ['l03', 'Plot', 'Story Structures — Plot Theory (#3)',
      'Outline your story in three acts on one page; mark the point where everything gets worse.',
      'Resume tu historia en tres actos en una página; marca el punto donde todo empeora.'],
    ['l04', 'Plot', 'Plot Q&A (#4)',
      'Write the five hardest questions about your plot, then answer each in two sentences or less.',
      'Escribe las cinco preguntas más difíciles sobre tu trama y responde cada una en dos frases o menos.'],
    ['l05', 'Plot', 'Frequently Asked Questions on Writing Plot (#4.5)',
      'Take one stuck scene and rewrite it so the character fails in a new, costlier way.',
      'Toma una escena atascada y reescríbela para que el personaje fracase de una forma nueva y más costosa.'],
    ['l06', 'Character', 'Creating Proactive, Relatable, and Capable Characters (#5)',
      'Give your lead one want, one need and one skill; write a scene where the want fights the need.',
      'Dale a tu protagonista un deseo, una necesidad y una habilidad; escribe una escena donde el deseo lucha contra la necesidad.'],
    ['l07', 'Character', 'Customizing your Character (#6)',
      'Write three small, specific habits only your character has, and use one in a scene today.',
      'Escribe tres hábitos pequeños y específicos que solo tiene tu personaje y usa uno en una escena hoy.'],
    ['l08', 'Character', 'Types of Character Arcs (#6.5)',
      'Chart your lead from first page to last: belief at the start, belief at the end, and the wound between.',
      'Traza a tu protagonista de la primera a la última página: creencia inicial, creencia final y la herida entre ambas.'],
    ['l09', 'World', "Sanderson's Laws of Magic (#7)",
      'State your world\u2019s strangest rule in one sentence, then list two things it forbids and one price it charges.',
      'Expresa la regla más extraña de tu mundo en una frase y enumera dos cosas que prohíbe y un precio que cobra.'],
    ['l10', 'World', 'The Tools to Make Your Worlds Better (#8)',
      'Pick one place in your story and write its sounds, smells and one rule everyone there obeys.',
      'Elige un lugar de tu historia y escribe sus sonidos, olores y una regla que todos allí obedecen.'],
    ['l11', 'World', 'How To Worldbuild on Earth? (#9)',
      'Set a scene in a real place you know; change exactly one thing about it and follow the consequences.',
      'Sitúa una escena en un lugar real que conoces; cambia exactamente una cosa y sigue las consecuencias.'],
    ['l12', 'World', 'Answering Your Worldbuilding Questions (#9.5)',
      'Write the ten questions a curious reader would ask your world; answer the three that change the plot.',
      'Escribe las diez preguntas que un lector curioso haría a tu mundo; responde las tres que cambian la trama.'],
    ['l13', 'Publishing', 'How Publishing Works (#10)',
      'Write a one-paragraph pitch of your book as if for a stranger in a lift; read it aloud and cut half.',
      'Escribe un resumen de un párrafo de tu libro como para un desconocido en un ascensor; léelo en voz alta y recorta la mitad.'],
    ['l14', 'Publishing', 'What Publishing Does For You (#11)',
      'List what you want from publishing (readers, income, craft, community) in honest order of importance.',
      'Enumera lo que quieres de publicar (lectores, ingresos, oficio, comunidad) en orden honesto de importancia.'],
    ['l15', 'Publishing', 'Demystifying the Publishing Process (#11.5)',
      'Draft your submission packet skeleton: query paragraph, synopsis outline, first-page hook.',
      'Prepara el esqueleto de tu paquete de envío: párrafo de presentación, esquema de sinopsis y gancho de la primera página.'],
    ['l16', 'Ending', 'An Ending and A Beginning (#12)',
      'Write your final scene first, then list the three earlier scenes that must exist to earn it.',
      'Escribe primero tu escena final y luego enumera las tres escenas anteriores que deben existir para merecerla.']
  ].map(([id, unit, title, prompt, promptEs]) => ({ id, unit, title, prompt, promptEs }));
  const IDS = new Set(LECTURES.map(l => l.id));
  const PACES = [1, 2, 3, 7]; // lectures per week; 7 = one a day
  const PUBLISHING = [
    'Finished draft exists end to end (not only strong chapters)',
    'One full revision pass for structure before polishing sentences',
    'At least two outside readers have read the whole manuscript',
    'Query / pitch paragraph written and read aloud',
    'Synopsis fits on one page',
    'First page hooks without explaining the whole world',
    'Submission list researched from each publisher\u2019s own guidelines',
    'Rights, contracts and payment terms read before signing anything'
  ];
  const CRITIQUE = [
    'Say what the piece is trying to do before saying what fails',
    'Name one moment that worked, with the line that proves it',
    'Ask questions instead of rewriting the other writer\u2019s voice',
    'Separate taste ("not for me") from craft ("this confused me")',
    'End with the single change that would help most'
  ];
  const clean = (v, n) => String(v == null ? '' : v).replace(/\s+/g, ' ').trim().slice(0, n || 300);
  const dayMs = 86400000;
  const toDay = v => { const d = new Date(v); return Number.isNaN(d.getTime()) ? null : Math.floor(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()) / dayMs); };
  const dayToISO = d => new Date(d * dayMs).toISOString().slice(0, 10);
  const countWords = text => (String(text || '').match(/[\p{L}\p{N}][\p{L}\p{N}'\u2019-]*/gu) || []).length;

  function normalizeState(raw) {
    const s = raw && typeof raw === 'object' ? raw : {};
    const done = {}, notes = {}, drafts = {};
    for (const id of IDS) {
      if (s.done && /^\d{4}-\d{2}-\d{2}$/.test(clean(s.done[id], 10)) && toDay(clean(s.done[id], 10)) !== null) done[id] = clean(s.done[id], 10);
      if (s.notes && s.notes[id]) notes[id] = String(s.notes[id]).slice(0, 4000);
      if (s.drafts && s.drafts[id]) drafts[id] = String(s.drafts[id]).slice(0, 20000);
    }
    const log = (Array.isArray(s.log) ? s.log : []).slice(-365)
      .map(e => ({ date: clean(e && e.date, 10), words: Math.max(0, Math.min(100000, Math.floor(Number(e && e.words) || 0))), lecture: IDS.has(e && e.lecture) ? e.lecture : '' }))
      .filter(e => toDay(e.date) !== null && e.words > 0);
    const checks = (list, src) => list.map((_, i) => !!(src && src[i]));
    return {
      pace: PACES.includes(s.pace) ? s.pace : 1,
      start: toDay(s.start) !== null ? clean(s.start, 10) : '',
      goalWords: Number(s.goalWords) >= 1000 ? Math.min(500000, Math.floor(Number(s.goalWords))) : 30000,
      lang: s.lang === 'es' ? 'es' : 'en',
      done, notes, drafts, log,
      publishing: checks(PUBLISHING, s.publishing),
      critique: checks(CRITIQUE, s.critique)
    };
  }
  function progress(state) {
    const s = normalizeState(state);
    const doneCount = LECTURES.filter(l => s.done[l.id]).length;
    const words = s.log.reduce((a, e) => a + e.words, 0);
    return { doneCount, total: LECTURES.length, pct: Math.round(doneCount / LECTURES.length * 100),
      words, goalWords: s.goalWords, goalPct: Math.min(100, Math.round(words / s.goalWords * 100)),
      next: LECTURES.find(l => !s.done[l.id]) || null };
  }
  // Due date for lecture index i under the chosen pace, from the start day.
  function schedule(state) {
    const s = normalizeState(state);
    const start = toDay(s.start);
    return LECTURES.map((l, i) => ({
      id: l.id, done: !!s.done[l.id],
      due: start === null ? '' : dayToISO(start + Math.floor(i / s.pace) * 7 + (s.pace === 7 ? i % 7 : Math.floor((i % s.pace) * 7 / s.pace)))
    }));
  }
  function finishDate(state) {
    const rows = schedule(state);
    return rows.length && rows[rows.length - 1].due ? rows[rows.length - 1].due : '';
  }
  function logWords(state, words, lectureId, dateISO) {
    const s = normalizeState(state);
    const n = Math.max(0, Math.min(100000, Math.floor(Number(words) || 0)));
    if (!n) return s;
    s.log.push({ date: toDay(dateISO) !== null ? dateISO : dayToISO(Math.floor(Date.now() / dayMs)), words: n, lecture: IDS.has(lectureId) ? lectureId : '' });
    return normalizeState(s);
  }
  function exportMarkdown(state) {
    const s = normalizeState(state), p = progress(s), rows = schedule(s);
    const lines = ['# Writing course journal', '',
      `Lectures done: ${p.doneCount}/${p.total} · Manuscript words logged: ${p.words} of ${p.goalWords}`,
      `Pace: ${s.pace === 7 ? 'one lecture a day' : s.pace + ' lecture(s) a week'}${s.start ? ' · started ' + s.start : ''}${finishDate(s) ? ' · planned finish ' + finishDate(s) : ''}`,
      '', 'Watch/listen on the lecturer\u2019s official playlist: ' + LINKS.playlist2025, ''];
    LECTURES.forEach((l, i) => {
      lines.push(`## ${s.done[l.id] ? '[x]' : '[ ]'} ${l.title} (${l.unit})${rows[i].due ? ' — due ' + rows[i].due : ''}`);
      lines.push('Practice: ' + (s.lang === 'es' ? l.promptEs : l.prompt));
      if (s.notes[l.id]) lines.push('', 'Notes: ' + s.notes[l.id]);
      if (s.drafts[l.id]) lines.push('', s.drafts[l.id]);
      lines.push('');
    });
    lines.push('## Publishing checklist');
    PUBLISHING.forEach((t, i) => lines.push(`- [${s.publishing[i] ? 'x' : ' '}] ${t}`));
    lines.push('', '## Writing-group critique agreements');
    CRITIQUE.forEach((t, i) => lines.push(`- [${s.critique[i] ? 'x' : ' '}] ${t}`));
    return lines.join('\n');
  }


  // A sprint logs only the words added since it started, never the
  // draft's full count again (repeat sprints must not inflate the goal).
  function logSprint(state, startWords, draftText, lectureId, dateISO) {
    const words = Math.max(0, countWords(draftText) - Math.max(0, Math.floor(Number(startWords) || 0)));
    return { state: words ? logWords(state, words, lectureId, dateISO) : normalizeState(state), words };
  }
  // Legacy plain-text state: corrupt JSON is named, never silently fresh.
  function parseLegacy(raw) {
    let parsed;
    try { parsed = JSON.parse(raw); } catch (e) { return { kind: 'corrupt' }; }
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return { kind: 'corrupt' };
    return { kind: 'ok', state: normalizeState(parsed) };
  }
  // Merge a legacy state into the sealed one preserving every draft and
  // note: on a same-lecture clash both texts are kept (sealed first).
  function mergeLegacy(sealedRaw, legacyRaw) {
    const sealed = normalizeState(sealedRaw), legacy = normalizeState(legacyRaw);
    const out = normalizeState(sealed);
    const join = (a, b, cap, sep) => !b ? a : !a ? b : a.includes(b) ? a : (a + sep + b).slice(0, cap);
    for (const id of IDS) {
      out.drafts[id] = join(sealed.drafts[id] || '', legacy.drafts[id] || '', 20000, '\n\n');
      if (!out.drafts[id]) delete out.drafts[id];
      out.notes[id] = join(sealed.notes[id] || '', legacy.notes[id] || '', 4000, ' · ');
      if (!out.notes[id]) delete out.notes[id];
      if (!out.done[id] && legacy.done[id]) out.done[id] = legacy.done[id];
    }
    const seen = new Set(out.log.map(e => e.date + '|' + e.words + '|' + e.lecture));
    for (const e of legacy.log) if (!seen.has(e.date + '|' + e.words + '|' + e.lecture)) out.log.push(e);
    out.publishing = out.publishing.map((v, i) => v || legacy.publishing[i]);
    out.critique = out.critique.map((v, i) => v || legacy.critique[i]);
    if (!out.start && legacy.start) { out.start = legacy.start; out.pace = legacy.pace; }
    return normalizeState(out);
  }

  /* ---------------- UI (browser only; inert in Node) ---------------- */
  /* Drafts/notes/progress persist ONLY through the app's vault bridge
     (sealed with the library key, owner-partitioned like the syllabus
     plan and share queue): the user's manuscript must never sit in
     plaintext local storage readable while the library is locked, and
     a second library on this device must never see the first writer's
     drafts. Locking resets this panel (DOM cleared, state dropped).
     A corrupt sealed record fails closed with an honest message and
     is never overwritten by a fresh state; a failed save is reported
     in the panel, never swallowed. An earlier plain-text course state
     is not auto-attributed to this library: the user chooses to move
     it into sealed storage (verified by read-back before the plain
     copy is removed) or leave it as found. */
  const KEY = 'anfbooks.writingCourse.v1'; // legacy plain-text key (migration only)
  let mountSeq = 0;
  let activeReset = null;
  let activePendingReopen = null;
  function reset() { mountSeq++; activePendingReopen = null; if (activeReset) activeReset(); }
  function mount(doc, deps) {
    const panel = doc.getElementById('writing-course-panel');
    const dialog = doc.getElementById('writing-course-dialog');
    if (!panel || !dialog) return false;
    const seq = ++mountSeq;
    const alive = () => seq === mountSeq;
    const bridge = (deps && deps.store) || globalThis.ThingsWritingCourseStore || null;
    const legacy = (deps && deps.legacy) || (typeof localStorage !== 'undefined' ? localStorage : null);
    const owner = bridge && typeof bridge.owner === 'function' ? bridge.owner() : null;
    const store = bridge && owner ? { load: () => bridge.load(owner), save: s => bridge.save(s, owner) } : null;
    let state = null; // null until the sealed record is read; no editing before
    let sprintStart = 0, sprintLecture = '', sprintStartWords = 0;
    let saveStatus = null;
    const rejected = { drafts: new Set(), notes: new Set() };
    const el = (tag, text, cls) => { const n = doc.createElement(tag); if (text) n.textContent = text; if (cls) n.className = cls; return n; };
    const link = (href, text) => { const a = el('a', text); a.href = href; a.target = '_blank'; a.rel = 'noopener noreferrer'; return a; };
    const say = msg => { if (alive() && saveStatus) saveStatus.textContent = msg; };

    // Serialized, coalescing saves: typing seals the latest snapshot
    // once, never a queue of stale ones. Failure is a visible receipt.
    let saving = false, dirty = false, saveWaiters = [];
    let reopenAfterFlush = null;
    const sameOpenOwner = d => d === doc && owner && bridge &&
      bridge === globalThis.ThingsWritingCourseStore && bridge.owner() === owner;
    activePendingReopen = (d, resume) => {
      if (!saving || !alive() || !sameOpenOwner(d)) return false;
      reopenAfterFlush = resume;
      return true;
    };
    function save() {
      if (!store || !state) { say('Could NOT save — open your library first. Your writing is only in this panel; export the journal before closing.'); return Promise.reject(new Error('locked')); }
      dirty = true;
      const done = new Promise((res, rej) => saveWaiters.push({ res, rej }));
      if (!saving) flush();
      return done;
    }
    async function flush() {
      saving = true;
      let lastSaveOK = false;
      while (dirty && alive()) {
        dirty = false;
        const snapshot = normalizeState(JSON.parse(JSON.stringify(state)));
        const waiters = saveWaiters; saveWaiters = [];
        try {
          await store.save(snapshot);
          lastSaveOK = true;
          if (!dirty) say('Saved, sealed with your library key.');
          waiters.forEach(w => w.res());
        } catch (e) {
          lastSaveOK = false;
          say('Could NOT save — storage failed or the library locked. Keep this panel open and export the journal; the latest writing is not saved yet.');
          waiters.forEach(w => w.rej(e));
          if (dirty) { /* one more try with the newest snapshot */ }
        }
      }
      saving = false;
      const rest = saveWaiters; saveWaiters = [];
      rest.forEach(w => w.res());
      const reopen = reopenAfterFlush; reopenAfterFlush = null;
      if (reopen && alive() && sameOpenOwner(doc)) reopen(lastSaveOK);
    }
    const persist = () => { save().catch(() => {}); };

    function showTextLimit(field, key, id, cap, feedback, label) {
      const limit = cap.toLocaleString('en-US');
      feedback.textContent = rejected[key].has(id)
        ? label + ' edit not saved: over the ' + limit + ' text-unit limit. Previous accepted text restored. Keep the original and shorten the edit.'
        : label + ': ' + field.value.length.toLocaleString('en-US') + ' / ' + limit + ' text units (some characters count as two).';
    }
    function acceptTextEdit(field, key, id, cap, feedback, label) {
      if (!alive() || !state) return false;
      const previous = state[key][id] || '';
      if (field.value.length > cap) {
        field.value = previous;
        rejected[key].add(id);
        showTextLimit(field, key, id, cap, feedback, label);
        return false;
      }
      if (field.value === previous) return false;
      rejected[key].delete(id);
      state[key][id] = field.value;
      showTextLimit(field, key, id, cap, feedback, label);
      persist();
      return true;
    }

    function legacyState() {
      if (!legacy || typeof legacy.getItem !== 'function') return { kind: 'none' };
      let raw;
      try { raw = legacy.getItem(KEY); } catch (e) { return { kind: 'none' }; }
      if (raw == null) return { kind: 'none' };
      return parseLegacy(raw);
    }

    function renderLegacyBox(leg) {
      if (leg.kind === 'corrupt') {
        const box = el('section', null, 'writing-course-card');
        box.appendChild(el('p', 'An earlier plain-text writing-course state on this device could not be read (it is damaged). It has been left exactly as found — nothing was deleted or overwritten. Your sealed course below is unaffected.', 'fine'));
        panel.appendChild(box);
        return;
      }
      if (leg.kind !== 'ok') return;
      const box = el('section', null, 'writing-course-card');
      box.appendChild(el('p', 'An earlier writing-course state (drafts, notes, progress) was found in plain text on this device. It is not part of this library until you move it into sealed storage here; moving preserves every draft and note, verifies the sealed copy, and only then removes the plain copy.', 'fine'));
      const move = el('button', 'Move into sealed storage', 'primary'); move.type = 'button'; move.id = 'writing-course-migrate';
      const leave = el('button', 'Leave for now', 'secondary'); leave.type = 'button';
      move.addEventListener('click', async () => {
        move.disabled = leave.disabled = true;
        try {
          const merged = mergeLegacy(state, leg.state);
          state = merged;
          await save();
          const back = normalizeState(await store.load());
          for (const id of IDS) {
            if ((merged.drafts[id] || '') !== (back.drafts[id] || '') ||
                (merged.notes[id] || '') !== (back.notes[id] || ''))
              throw new Error('sealed copy could not be verified');
          }
          legacy.removeItem(KEY);
          if (!alive()) return;
          render();
          say('Moved into sealed storage and verified; the plain-text copy was removed. Every draft and note was preserved.');
        } catch (e) {
          if (!alive()) return;
          move.disabled = leave.disabled = false;
          say('Could NOT move the earlier course state — nothing was deleted. Unlock this library, free some space if needed, and try again.');
        }
      });
      leave.addEventListener('click', () => { box.remove(); say('Left as found. It stays plain-text on this device until you move it; it is not shown in this library.'); });
      box.append(move, doc.createTextNode(' '), leave);
      panel.appendChild(box);
    }

    function render() {
      if (!alive() || !state) return;
      const p = progress(state), rows = schedule(state);
      panel.textContent = '';
      panel.appendChild(el('p',
        'A free university writing course, taken like a real class: 16 lectures in order, ' +
        'one original practice exercise after each, and writing sprints that build your manuscript. ' +
        'Lectures play on the lecturer\u2019s own official pages — nothing is copied into this app.', 'fine'));
      const links = el('p', null, 'fine');
      links.append(link(LINKS.playlist2025, 'Watch: official 2025 playlist'), doc.createTextNode(' · '),
        link(LINKS.podcast, 'Listen: audio podcast edition'), doc.createTextNode(' · '),
        link(LINKS.blogWeek1, 'Read: official lecture recaps'), doc.createTextNode(' · '),
        link(LINKS.playlistEarlier, 'Earlier years\u2019 lectures'), doc.createTextNode(' · '),
        link(LINKS.byuInfo, 'About the in-person class'));
      panel.appendChild(links);
      const summary = el('p', null, 'writing-course-summary');
      summary.textContent = p.next
        ? `Progress ${p.doneCount}/${p.total} lectures (${p.pct}%). Next: ${p.next.title}. Manuscript: ${p.words} of ${p.goalWords} words (${p.goalPct}%).${finishDate(state) ? ' Planned finish ' + finishDate(state) + '.' : ''}`
        : `Course complete: ${p.total}/${p.total} lectures. Manuscript: ${p.words} of ${p.goalWords} words (${p.goalPct}%). Start the earlier years or write the next book.`;
      panel.appendChild(summary);
      saveStatus = el('p', '', 'fine'); saveStatus.id = 'writing-course-save-status';
      saveStatus.setAttribute('role', 'status');
      panel.appendChild(saveStatus);
      renderLegacyBox(legacyState());

      const controls = el('div', null, 'writing-course-controls');
      const paceLabel = el('label', 'Pace ');
      const pace = doc.createElement('select'); pace.id = 'writing-course-pace';
      [[1, '1 lecture a week (a semester)'], [2, '2 a week'], [3, '3 a week'], [7, '1 a day']].forEach(([v, t]) => {
        const o = el('option', t); o.value = String(v); o.selected = state.pace === v; pace.appendChild(o);
      });
      pace.addEventListener('change', () => { state.pace = Number(pace.value); if (!state.start) state.start = dayToISO(Math.floor(Date.now() / dayMs)); persist(); render(); });
      paceLabel.appendChild(pace); controls.appendChild(paceLabel);
      const goalLabel = el('label', ' Manuscript goal (words) ');
      const goal = doc.createElement('input'); goal.type = 'number'; goal.min = '1000'; goal.step = '1000'; goal.value = String(state.goalWords); goal.id = 'writing-course-goal';
      goal.addEventListener('change', () => { state = normalizeState({ ...state, goalWords: Number(goal.value) }); persist(); render(); });
      goalLabel.appendChild(goal); controls.appendChild(goalLabel);
      const langBtn = el('button', state.lang === 'es' ? 'Practice prompts: Español' : 'Practice prompts: English', 'secondary');
      langBtn.type = 'button'; langBtn.id = 'writing-course-lang';
      langBtn.addEventListener('click', () => { state.lang = state.lang === 'es' ? 'en' : 'es'; persist(); render(); });
      controls.appendChild(langBtn);
      const exportBtn = el('button', 'Export journal / critique packet (.md)', 'secondary');
      exportBtn.type = 'button'; exportBtn.id = 'writing-course-export';
      exportBtn.addEventListener('click', () => {
        const blob = new Blob([exportMarkdown(state)], { type: 'text/markdown' });
        const a = doc.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'writing-course-journal.md';
        doc.body.appendChild(a); a.click(); a.remove();
        setTimeout(() => URL.revokeObjectURL(a.href), 4000);
      });
      controls.appendChild(exportBtn);
      panel.appendChild(controls);
      panel.appendChild(el('p', 'Course progress, notes and drafts are sealed with your library key, readable only while this library is unlocked, and carried in its encrypted backup. Locking the library clears this panel. Export the journal to share it (for example with a writing group).', 'fine'));

      let unit = '';
      LECTURES.forEach((l, i) => {
        if (l.unit !== unit) { unit = l.unit; panel.appendChild(el('h3', unit)); }
        const card = el('section', null, 'writing-course-card');
        const head = el('label', null, 'writing-course-head');
        const box = doc.createElement('input'); box.type = 'checkbox'; box.style.width = 'auto'; box.checked = !!state.done[l.id];
        box.dataset.lecture = l.id; box.setAttribute('aria-label', 'Mark done: ' + l.title);
        box.addEventListener('change', () => {
          if (box.checked) { state.done[l.id] = dayToISO(Math.floor(Date.now() / dayMs)); if (!state.start) state.start = state.done[l.id]; }
          else delete state.done[l.id];
          persist(); render();
        });
        head.append(box, doc.createTextNode(' ' + l.title + (rows[i].due ? ' — due ' + rows[i].due : '') + (state.done[l.id] ? ' · done ' + state.done[l.id] : '')));
        card.appendChild(head);
        card.appendChild(el('p', (state.lang === 'es' ? 'Práctica: ' : 'Practice: ') + (state.lang === 'es' ? l.promptEs : l.prompt), 'fine'));
        const draft = doc.createElement('textarea');
        draft.rows = 4; draft.placeholder = 'Write the practice here, or draft your manuscript scene…';
        draft.value = state.drafts[l.id] || ''; draft.dataset.draft = l.id;
        draft.setAttribute('aria-label', 'Draft for ' + l.title);
        const status = el('p', '', 'fine'); status.dataset.status = l.id;
        const showWords = () => { status.textContent = countWords(draft.value) + ' words in this draft.'; };
        const draftLimit = el('p', '', 'fine');
        draftLimit.dataset.draftLimit = l.id; draftLimit.setAttribute('role', 'status');
        draft.addEventListener('input', () => {
          if (acceptTextEdit(draft, 'drafts', l.id, 20000, draftLimit, 'Draft')) showWords();
        });
        card.appendChild(draft); card.appendChild(draftLimit);
        showTextLimit(draft, 'drafts', l.id, 20000, draftLimit, 'Draft');
        const row = el('div', null, 'writing-course-controls');
        const sprint = el('button', sprintLecture === l.id && sprintStart ? 'Finish sprint & log words' : 'Start writing sprint', 'secondary');
        sprint.type = 'button'; sprint.dataset.sprint = l.id;
        sprint.addEventListener('click', () => {
          if (sprintLecture === l.id && sprintStart) {
            const mins = Math.max(1, Math.round((Date.now() - sprintStart) / 60000));
            const r = logSprint(state, sprintStartWords, draft.value, l.id);
            state = r.state;
            sprintStart = 0; sprintLecture = ''; sprintStartWords = 0; persist(); render();
            const s2 = panel.querySelector('[data-status="' + l.id + '"]');
            if (s2) s2.textContent = r.words
              ? `Sprint logged: ${r.words} new word(s) in about ${mins} minute(s). Manuscript total ${progress(state).words} words.`
              : `Sprint finished: no new words since it started, so nothing was logged. Manuscript total ${progress(state).words} words.`;
          } else {
            // Update in place: a full re-render would drop the caret.
            sprintStart = Date.now(); sprintLecture = l.id; sprintStartWords = countWords(draft.value);
            sprint.textContent = 'Finish sprint & log words';
            status.textContent = `Sprint started at ${sprintStartWords} words — only words added from here are logged.`;
            draft.focus();
          }
        });
        row.appendChild(sprint);
        const notes = doc.createElement('input');
        notes.type = 'text'; notes.placeholder = 'One-line note from this lecture…'; notes.value = state.notes[l.id] || '';
        notes.dataset.notes = l.id; notes.setAttribute('aria-label', 'Note for ' + l.title);
        const noteLimit = el('p', '', 'fine');
        noteLimit.dataset.noteLimit = l.id; noteLimit.setAttribute('role', 'status');
        const editNote = () => acceptTextEdit(notes, 'notes', l.id, 4000, noteLimit, 'Note');
        notes.addEventListener('input', editNote);
        notes.addEventListener('change', editNote);
        row.appendChild(notes);
        card.appendChild(row); card.appendChild(noteLimit); card.appendChild(status); showWords();
        showTextLimit(notes, 'notes', l.id, 4000, noteLimit, 'Note');
        panel.appendChild(card);
      });

      const checklist = (title, items, key) => {
        panel.appendChild(el('h3', title));
        items.forEach((t, i) => {
          const lab = el('label', null, 'writing-course-head');
          const box = doc.createElement('input'); box.type = 'checkbox'; box.style.width = 'auto'; box.checked = !!state[key][i];
          box.dataset[key] = String(i);
          box.addEventListener('change', () => { state[key][i] = box.checked; persist(); });
          lab.append(box, doc.createTextNode(' ' + t));
          panel.appendChild(lab);
        });
      };
      checklist('Publishing checklist', PUBLISHING, 'publishing');
      checklist('Writing-group critique agreements', CRITIQUE, 'critique');
    }

    function renderError(msg) {
      if (!alive()) return;
      panel.textContent = '';
      saveStatus = el('p', msg, 'fine'); saveStatus.id = 'writing-course-save-status';
      saveStatus.setAttribute('role', 'status');
      panel.appendChild(saveStatus);
    }

    activeReset = () => {
      state = null; sprintStart = 0; sprintLecture = ''; sprintStartWords = 0;
      panel.textContent = '';
      if (dialog.open && dialog.close) dialog.close();
    };

    renderError('Opening your sealed writing course…');
    (async () => {
      if (!store) {
        renderError('Open your library first — your writing-course drafts and notes are sealed with your library key and cannot be read or written while it is locked. Nothing has been changed.');
        return;
      }
      let sealed;
      try { sealed = await store.load(); }
      catch (e) {
        // Fail closed: never replace an unreadable sealed record with
        // a fresh state, and never pretend the drafts are gone.
        renderError('Your sealed writing-course record could not be opened (it may be damaged, or the library changed). Nothing was overwritten and no fresh course was started. Lock and reopen this library, or restore an encrypted backup, then try again.');
        return;
      }
      if (!alive()) return;
      state = normalizeState(sealed);
      render();
    })();
    return render;
  }
  function open(doc) {
    const d = doc || document;
    // Keep an ordinary reopen from invalidating the pending save loop.
    // After it completes, a successful save takes the normal sealed load
    // path. A failed save keeps the current owner's unsaved editor visible.
    if (activePendingReopen && activePendingReopen(d, ok => {
      if (ok) open(d);
      else showDialog(d);
    })) return true;
    const render = mount(d);
    if (!render) return false;
    showDialog(d);
    return true;
  }
  function showDialog(d) {
    const dialog = d.getElementById('writing-course-dialog');
    // app.js owns the sidebar button; this is the single opener, and
    // reopening an already-open dialog must not throw.
    if (dialog && !dialog.open) { if (dialog.showModal) dialog.showModal(); else dialog.setAttribute('open', ''); }
  }
  return { LINKS, LECTURES, PACES, PUBLISHING, CRITIQUE, countWords, normalizeState, progress, schedule, finishDate, logWords, logSprint, parseLegacy, mergeLegacy, exportMarkdown, mount, open, reset, KEY };
});
