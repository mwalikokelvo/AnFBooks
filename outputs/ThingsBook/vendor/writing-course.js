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
    playlistEarlier: 'http://www.youtube.com/playlist?list=PLSH_xM-KC3Zv-79sVZTTj-YA6IAqh8qeQ',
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
      if (s.done && s.done[id]) done[id] = clean(s.done[id], 10);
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

  /* ---------------- UI (browser only; inert in Node) ---------------- */
  const KEY = 'anfbooks.writingCourse.v1';
  function mount(doc, store) {
    const panel = doc.getElementById('writing-course-panel');
    const openBtn = doc.getElementById('writing-course');
    const dialog = doc.getElementById('writing-course-dialog');
    if (!panel || !openBtn || !dialog) return false;
    const storage = store || (typeof localStorage !== 'undefined' ? localStorage : null);
    let state = normalizeState(null);
    try { state = normalizeState(JSON.parse(storage && storage.getItem(KEY) || 'null')); } catch (e) { /* fresh start */ }
    let sprintStart = 0, sprintLecture = '';
    const save = () => { try { storage && storage.setItem(KEY, JSON.stringify(state)); } catch (e) { /* device full: keep working in memory */ } };
    const el = (tag, text, cls) => { const n = doc.createElement(tag); if (text) n.textContent = text; if (cls) n.className = cls; return n; };
    const link = (href, text) => { const a = el('a', text); a.href = href; a.target = '_blank'; a.rel = 'noopener noreferrer'; return a; };

    function render() {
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

      const controls = el('div', null, 'writing-course-controls');
      const paceLabel = el('label', 'Pace ');
      const pace = doc.createElement('select'); pace.id = 'writing-course-pace';
      [[1, '1 lecture a week (a semester)'], [2, '2 a week'], [3, '3 a week'], [7, '1 a day']].forEach(([v, t]) => {
        const o = el('option', t); o.value = String(v); o.selected = state.pace === v; pace.appendChild(o);
      });
      pace.addEventListener('change', () => { state.pace = Number(pace.value); if (!state.start) state.start = dayToISO(Math.floor(Date.now() / dayMs)); save(); render(); });
      paceLabel.appendChild(pace); controls.appendChild(paceLabel);
      const goalLabel = el('label', ' Manuscript goal (words) ');
      const goal = doc.createElement('input'); goal.type = 'number'; goal.min = '1000'; goal.step = '1000'; goal.value = String(state.goalWords); goal.id = 'writing-course-goal';
      goal.addEventListener('change', () => { state = normalizeState({ ...state, goalWords: Number(goal.value) }); save(); render(); });
      goalLabel.appendChild(goal); controls.appendChild(goalLabel);
      const langBtn = el('button', state.lang === 'es' ? 'Practice prompts: Español' : 'Practice prompts: English', 'secondary');
      langBtn.type = 'button'; langBtn.id = 'writing-course-lang';
      langBtn.addEventListener('click', () => { state.lang = state.lang === 'es' ? 'en' : 'es'; save(); render(); });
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
      panel.appendChild(el('p', 'Course progress, notes and drafts are stored on this device only and are not part of the encrypted library backup. Export the journal to keep or share them (for example with a writing group).', 'fine'));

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
          save(); render();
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
        draft.addEventListener('input', () => { state.drafts[l.id] = draft.value.slice(0, 20000); save(); showWords(); });
        card.appendChild(draft);
        const row = el('div', null, 'writing-course-controls');
        const sprint = el('button', sprintLecture === l.id && sprintStart ? 'Finish sprint & log words' : 'Start writing sprint', 'secondary');
        sprint.type = 'button'; sprint.dataset.sprint = l.id;
        sprint.addEventListener('click', () => {
          if (sprintLecture === l.id && sprintStart) {
            const mins = Math.max(1, Math.round((Date.now() - sprintStart) / 60000));
            const words = countWords(draft.value);
            state = logWords(state, words, l.id);
            sprintStart = 0; sprintLecture = ''; save(); render();
            const s2 = panel.querySelector('[data-status="' + l.id + '"]');
            if (s2) s2.textContent = `Sprint logged: ${words} words in about ${mins} minute(s). Manuscript total ${progress(state).words} words.`;
          } else { sprintStart = Date.now(); sprintLecture = l.id; render(); }
        });
        row.appendChild(sprint);
        const notes = doc.createElement('input');
        notes.type = 'text'; notes.placeholder = 'One-line note from this lecture…'; notes.value = state.notes[l.id] || '';
        notes.dataset.notes = l.id; notes.setAttribute('aria-label', 'Note for ' + l.title);
        notes.addEventListener('change', () => { state.notes[l.id] = notes.value.slice(0, 4000); save(); });
        row.appendChild(notes);
        card.appendChild(row); card.appendChild(status); showWords();
        panel.appendChild(card);
      });

      const checklist = (title, items, key) => {
        panel.appendChild(el('h3', title));
        items.forEach((t, i) => {
          const lab = el('label', null, 'writing-course-head');
          const box = doc.createElement('input'); box.type = 'checkbox'; box.style.width = 'auto'; box.checked = !!state[key][i];
          box.dataset[key] = String(i);
          box.addEventListener('change', () => { state[key][i] = box.checked; save(); });
          lab.append(box, doc.createTextNode(' ' + t));
          panel.appendChild(lab);
        });
      };
      checklist('Publishing checklist', PUBLISHING, 'publishing');
      checklist('Writing-group critique agreements', CRITIQUE, 'critique');
    }
    if (!doc.__writingCourseMounted) {
      doc.__writingCourseMounted = true;
      openBtn.addEventListener('click', () => { render(); if (dialog.showModal) dialog.showModal(); else dialog.setAttribute('open', ''); });
    }
    render();
    return render;
  }
  function open(doc) {
    const render = mount(doc || document);
    if (!render) return false;
    const dialog = (doc || document).getElementById('writing-course-dialog');
    if (dialog.showModal) dialog.showModal(); else dialog.setAttribute('open', '');
    return true;
  }
  if (typeof document !== 'undefined' && document.getElementById('writing-course') &&
      document.querySelector('script[src$="vendor/writing-course.js"]')) mount(document);
  return { LINKS, LECTURES, PACES, PUBLISHING, CRITIQUE, countWords, normalizeState, progress, schedule, finishDate, logWords, exportMarkdown, mount, open };
});
