'use strict';
/* First-run onboarding, free-forever edition. Lazy-loaded: only for an
 * empty library that has not finished or skipped it, or on explicit
 * replay from the sidebar. Pattern adopted Dec 28, 2026 from studying
 * onboarding videos (tell us the problem -> honest cost -> personal
 * plan -> real taste before any ask); the paywall ending is deliberately
 * NOT adopted: nothing here is locked, ever, and Skip is always visible.
 * Answers are sealed with the library key via ThingsOnboardingStore;
 * this module never writes to the books store and makes no requests. */
(function () {
  const PROBLEMS = [
    { id: 'finish', label: 'I start books and rarely finish them' },
    { id: 'listen', label: 'I have no time to sit and read' },
    { id: 'remember', label: 'I forget what I read' },
    { id: 'spanish', label: 'I want to read in Spanish' },
    { id: 'explore', label: 'I am just exploring' },
  ];
  /* Short public-domain openings (1813 and 1605), bundled so the taste
   * works offline with no account and no download. */
  const SAMPLES = {
    en: { title: 'Pride and Prejudice — Jane Austen (1813, public domain)',
      text: 'It is a truth universally acknowledged, that a single man in possession of a good fortune, must be in want of a wife. However little known the feelings or views of such a man may be on his first entering a neighbourhood, this truth is so well fixed in the minds of the surrounding families, that he is considered the rightful property of some one or other of their daughters.' },
    es: { title: 'Don Quijote — Miguel de Cervantes (1605, public domain)',
      text: 'En un lugar de la Mancha, de cuyo nombre no quiero acordarme, no ha mucho tiempo que vivía un hidalgo de los de lanza en astillero, adarga antigua, rocín flaco y galgo corredor.' },
  };
  const MINUTES = [5, 10, 15, 20, 30];
  const clampInt = (v, lo, hi, dflt) => {
    const n = Math.round(Number(v));
    return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : dflt;
  };
  /* Honest arithmetic from the user's own numbers. Assumptions are
   * returned too so the screen can show them, never hide them. */
  function math(input) {
    const unfinished = clampInt(input && input.unfinished, 0, 999, 0);
    const minutes = clampInt(input && input.minutes, 1, 600, 10);
    const pages = clampInt(input && input.pages, 20, 5000, 300);
    const minPerPage = 1.5; // the library's own reading estimate
    const minutesPerBook = pages * minPerPage;
    return {
      unfinished, minutes, pages, minPerPage, minutesPerBook,
      minutesPerYear: minutes * 365,
      hoursPerYear: Math.round(minutes * 365 / 60),
      booksPerYear: Math.floor(minutes * 365 / minutesPerBook),
      daysPerBook: Math.ceil(minutesPerBook / minutes),
      unfinishedPages: unfinished * pages,
      daysToClearUnfinished: unfinished ? Math.ceil(unfinished * minutesPerBook / minutes) : 0,
    };
  }
  function planFor(problem, m) {
    const base = [
      'Read or listen ' + m.minutes + ' minutes a day — about ' + m.hoursPerYear +
        ' hours a year, roughly ' + Math.max(1, m.booksPerYear) + ' book' +
        (m.booksPerYear === 1 ? '' : 's') + ' of ' + m.pages + ' pages at ' +
        m.minPerPage + ' minutes a page.',
    ];
    const byProblem = {
      finish: ['Keep one book in Continue reading and finish it before starting another.',
        'At your pace one book takes about ' + m.daysPerBook + ' days. Small, finished, repeat.'],
      listen: ['Use Read aloud with the sleep timer while you walk, cook or drive.',
        'Your place is kept, so listening and reading pick up from each other.'],
      remember: ['Highlight as you go, then revisit Highlight of the day.',
        'Add a one-line note at the end of each chapter, in your own words.'],
      spanish: ['Start with short Spanish texts and read aloud to hear the rhythm.',
        'Keep a Spanish shelf so your progress is visible at a glance.'],
      explore: ['Add one book you own, or start with the free sample on the next screen.',
        'Browse at your own pace — nothing here expires or locks.'],
    };
    return base.concat(byProblem[problem] || byProblem.explore);
  }
  /* Existing libraries are never forced through this: only an empty
   * library with no finished/skipped record sees it automatically. */
  function shouldShow(bookCount, saved) {
    return bookCount === 0 && !(saved && (saved.done || saved.skipped));
  }
  function sanitize(saved) {
    if (!saved || typeof saved !== 'object') return null;
    const problem = PROBLEMS.some(p => p.id === saved.problem) ? saved.problem : 'explore';
    const m = math(saved);
    return { problem, unfinished: m.unfinished, minutes: m.minutes, pages: m.pages,
      step: clampInt(saved.step, 0, 4, 0), done: !!saved.done, skipped: !!saved.skipped,
      tasted: !!saved.tasted, goalSet: !!saved.goalSet };
  }

  let state = null, owner = null, panel = null, body = null, status = null;
  const el = (tag, cls, text) => {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  };
  function save() {
    const store = window.ThingsOnboardingStore;
    if (!store || !state) return Promise.resolve();
    return store.save({ ...state }, owner).catch(() => {
      if (status) status.textContent = 'Could not save on this device. Your library is unchanged.';
    });
  }
  /* A panel in the page, never a modal: the library behind it stays
   * usable at every step, so nothing is ever locked by onboarding. */
  function close() {
    closeVoice();
    if (panel) panel.hidden = true;
  }
  function skip() { state.skipped = true; save(); close(); }
  function finish() { state.done = true; state.step = 4; save(); close(); }
  function go(step) { state.step = step; save(); render(true); }

  function chrome(title, stepLabel) {
    body.replaceChildren();
    const head = el('div', 'ob-head');
    const titles = el('div', 'ob-titles');
    titles.append(el('p', 'eyebrow', stepLabel), el('h2', null, title));
    head.append(titles);
    const skipBtn = el('button', 'ob-skip', 'Skip — go to my library');
    skipBtn.type = 'button';
    skipBtn.addEventListener('click', skip);
    head.append(skipBtn);
    body.append(head);
    status = el('p', 'fine ob-status'); status.setAttribute('role', 'status');
  }
  function nav(backStep, nextLabel, onNext) {
    const row = el('div', 'ob-nav');
    if (backStep != null) {
      const back = el('button', 'secondary ob-btn', 'Back'); back.type = 'button';
      back.addEventListener('click', () => go(backStep)); row.append(back);
    }
    const next = el('button', 'primary ob-btn', nextLabel); next.type = 'button';
    next.addEventListener('click', onNext); row.append(next);
    body.append(status, row);
    return next;
  }

  function renderProblem() {
    chrome('What gets in the way of your reading?', 'STEP 1 OF 5 · YOUR PROBLEM, YOUR WORDS');
    body.append(el('p', 'ob-lede',
      'Commit to fixing the problem, not to this app. Your answers shape the next screens and stay on this device.'));
    const list = el('div', 'ob-options');
    for (const p of PROBLEMS) {
      const b = el('button', 'ob-option' + (state.problem === p.id ? ' selected' : ''), p.label);
      b.type = 'button'; b.setAttribute('aria-pressed', String(state.problem === p.id));
      b.addEventListener('click', () => { state.problem = p.id; save(); render(); });
      list.append(b);
    }
    body.append(list);
    nav(null, 'Continue', () => go(1));
  }
  function numberField(label, value, min, max, onChange) {
    const wrap = el('label', 'ob-field', label);
    const input = el('input'); input.type = 'number'; input.min = min; input.max = max;
    input.value = value; input.inputMode = 'numeric';
    input.addEventListener('change', () => { onChange(clampInt(input.value, min, max, value)); render(); });
    wrap.append(input); return wrap;
  }
  function renderCost() {
    chrome('What it costs if nothing changes', 'STEP 2 OF 5 · YOUR NUMBERS, SHOWN PLAINLY');
    const m = math(state);
    body.append(
      numberField('Books you have started but not finished', state.unfinished, 0, 999,
        v => { state.unfinished = v; }),
      numberField('Typical book length (pages)', state.pages, 20, 5000, v => { state.pages = v; }));
    const mins = el('div', 'ob-minutes');
    mins.append(el('span', null, 'Minutes a day you could give it'));
    const seg = el('div', 'ob-seg');
    for (const v of MINUTES) {
      const b = el('button', 'ob-seg-btn' + (state.minutes === v ? ' selected' : ''), v + ' min');
      b.type = 'button'; b.setAttribute('aria-pressed', String(state.minutes === v));
      b.addEventListener('click', () => { state.minutes = v; save(); render(); });
      seg.append(b);
    }
    mins.append(seg); body.append(mins);
    const lines = [
      state.unfinished
        ? 'If nothing changes, those ' + state.unfinished + ' unfinished books (' +
          m.unfinishedPages.toLocaleString() + ' pages) simply stay unfinished. That is arithmetic, not a prediction about you.'
        : 'No unfinished books — a clean shelf. The question is only what you add next.',
      'At ' + state.minutes + ' minutes a day: ' + m.minutesPerYear.toLocaleString() +
        ' minutes a year (' + m.hoursPerYear + ' hours), about ' + m.booksPerYear +
        ' books of ' + state.pages + ' pages, one book every ' + m.daysPerBook + ' days.',
    ];
    if (state.unfinished) lines.push('Clearing the unfinished pile at that pace: about ' +
      m.daysToClearUnfinished + ' days.');
    lines.push('Assumption shown, not hidden: ' + m.minPerPage + ' minutes a page, the estimate this library already uses.');
    const box = el('div', 'ob-math');
    for (const line of lines) box.append(el('p', null, line));
    body.append(box);
    nav(0, 'Show my plan', () => go(2));
  }
  function renderPlan() {
    chrome('A plan shaped by your answer', 'STEP 3 OF 5 · PERSONAL, NOT GENERIC');
    const m = math(state);
    const list = el('ul', 'ob-plan');
    for (const line of planFor(state.problem, m)) list.append(el('li', null, line));
    body.append(list);
    const goal = Math.max(1, m.booksPerYear);
    const setGoal = el('button', 'secondary ob-btn',
      state.goalSet ? 'Reading goal set: ' + goal + ' books this year' :
        'Set my first goal: ' + goal + ' books this year');
    setGoal.type = 'button';
    setGoal.addEventListener('click', () => {
      if (typeof window.setReadingGoal === 'function') {
        status.textContent = window.setReadingGoal(goal);
        state.goalSet = true; save(); render();
      } else status.textContent = 'Open your library first, then set a goal there.';
    });
    body.append(setGoal);
    nav(1, 'Try it now', () => go(3));
  }
  function renderTaste() {
    chrome('Try it now — a real taste', 'STEP 4 OF 5 · BEFORE ANY ASK');
    body.append(el('p', 'ob-lede',
      'No account, no download. Read this bundled public-domain opening, or hear it in your device voice.'));
    const sample = state.problem === 'spanish' ? SAMPLES.es : SAMPLES.en;
    const card = el('div', 'ob-sample');
    card.append(el('h3', null, sample.title), el('p', 'ob-sample-text', sample.text));
    body.append(card);
    const row = el('div', 'ob-nav');
    const listen = el('button', 'secondary ob-btn', 'Listen (device voice)'); listen.type = 'button';
    listen.addEventListener('click', () => {
      if (!window.speechSynthesis || typeof SpeechSynthesisUtterance === 'undefined') {
        status.textContent = 'No device voice is available here — the text above still works.';
        return;
      }
      window.speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(sample.text);
      u.lang = state.problem === 'spanish' ? 'es' : 'en';
      window.speechSynthesis.speak(u);
      state.tasted = true; save();
      status.textContent = 'Reading aloud with your device voice. Stop any time.';
    });
    const stop = el('button', 'secondary ob-btn', 'Stop'); stop.type = 'button';
    stop.addEventListener('click', () => {
      try { window.speechSynthesis && window.speechSynthesis.cancel(); } catch (e) { /* no voice */ }
      status.textContent = 'Stopped.';
    });
    const read = el('button', 'secondary ob-btn', 'I read it'); read.type = 'button';
    read.addEventListener('click', () => { state.tasted = true; save(); status.textContent = 'That is the whole idea: one real page, kept on your shelf.'; });
    row.append(listen, stop, read); body.append(row);
    nav(2, 'Continue', () => { closeVoice(); go(4); });
  }
  function closeVoice() {
    try { window.speechSynthesis && window.speechSynthesis.cancel(); } catch (e) { /* no voice */ }
  }
  function renderFree() {
    chrome('Free forever. Nothing locked.', 'STEP 5 OF 5 · NO PAYWALL, EVER');
    const lines = [
      'Every feature in this app is free, for good. There is no paywall, no trial that expires, and no account to create.',
      'Your books and answers stay encrypted on this device. Nothing was uploaded to set this up.',
      'If the app earns it one day, an optional tip jar lives in the footer — labelled optional, and skipping it locks nothing.',
    ];
    const box = el('div', 'ob-math');
    for (const line of lines) box.append(el('p', null, line));
    body.append(box);
    const tip = el('a', 'ob-tip', 'Optional tip jar (opens Ko-fi)');
    tip.href = 'https://ko-fi.com/alwaysnforever1'; tip.target = '_blank'; tip.rel = 'noopener';
    body.append(tip);
    nav(3, 'Go to my library', finish);
  }
  function render(focus) {
    if (!body || !state) return;
    [renderProblem, renderCost, renderPlan, renderTaste, renderFree][state.step]();
    if (focus) {
      const first = body.querySelector('.ob-option.selected, .ob-btn, input');
      if (first) first.focus({ preventScroll: true });
    }
  }
  function ensurePanel() {
    if (panel) return;
    if (!document.querySelector('link[data-onboarding-css]')) {
      const link = document.createElement('link');
      link.rel = 'stylesheet'; link.href = 'vendor/onboarding.css';
      link.dataset.onboardingCss = '1'; document.head.append(link);
    }
    panel = el('section', 'ob-panel'); panel.id = 'onboarding-panel';
    panel.setAttribute('aria-label', 'Getting started');
    body = el('div', 'ob-body'); panel.append(body);
    const main = document.querySelector('main');
    const intro = main && main.querySelector('.intro');
    if (main && intro) main.insertBefore(panel, intro);
    else if (main) main.prepend(panel);
    else document.body.prepend(panel);
  }
  async function open(replay) {
    const store = window.ThingsOnboardingStore;
    owner = store && store.owner ? store.owner() : null;
    let saved = null;
    if (store) { try { saved = sanitize(await store.load(owner)); } catch (e) { saved = null; } }
    const bookCount = typeof window.ThingsOnboardingBookCount === 'function'
      ? window.ThingsOnboardingBookCount() : 0;
    if (!replay && !shouldShow(bookCount, saved)) return false;
    state = saved || sanitize({});
    if (replay && (state.done || state.skipped)) { state.done = false; state.skipped = false; state.step = 0; }
    ensurePanel(); panel.hidden = false; render(!!replay);
    if (replay) panel.scrollIntoView({ block: 'start' });
    return true;
  }
  function reset() { close(); if (body) body.replaceChildren(); state = null; owner = null; }

  const api = { PROBLEMS, SAMPLES, MINUTES, math, planFor, shouldShow, sanitize, open, reset,
    _state: () => state };
  if (typeof window !== 'undefined') window.ThingsOnboarding = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})();
