'use strict';
window.ThingsChromeAutohide = (() => {
  const HIDE_DISTANCE = 120;   // px of downward travel before hiding
  const HIDE_VELOCITY = 0.45;  // px/ms averaged over the gesture window
  const SHOW_DISTANCE = 24;    // px of upward travel that brings chrome back

  function createTracker() {
    let y = null, down = 0, up = 0, downStart = 0, downEvents = 0, lastDown = 0;
    const resetDown = now => { down = 0; downEvents = 0; downStart = now; };
    return {
      reset() { y = null; down = up = downEvents = 0; },
      feed(nextY, now, userScroll = false) {
        if (y === null) { y = nextY; return null; }
        const dy = nextY - y;
        y = nextY;
        if (nextY <= 8) { down = up = downEvents = 0; return 'show'; }
        if (!userScroll && Math.abs(dy) > 2 * (window.innerHeight || 800)) { down = up = downEvents = 0; return null; }
        if (dy > 0) {
          up = 0;
          if (!downEvents || now - lastDown > 700 || now - downStart > 1400) resetDown(now);
          down += dy; downEvents++; lastDown = now;
          const velocity = down / Math.max(30, now - downStart);
          if (down >= HIDE_DISTANCE && velocity >= HIDE_VELOCITY && (downEvents >= 2 || down >= 480)) {
            resetDown(now);
            return 'hide';
          }
        } else if (dy < 0) {
          up -= dy; down = 0; downEvents = 0;
          if (up >= SHOW_DISTANCE) { up = 0; return 'show'; }
        }
        return null;
      }
    };
  }

  const dialog = document.getElementById('reader-dialog');
  const content = document.getElementById('reader-content');
  const heading = dialog.querySelector('.dialog-heading');
  const sidebar = document.querySelector('.sidebar');
  const app = document.getElementById('app');
  let enabled = true;
  try { enabled = localStorage.getItem('thingsbook-chrome-autohide') !== 'off'; } catch { /* storage unavailable: default on */ }

  let keyboardFocus = false;
  window.addEventListener('keydown', () => { keyboardFocus = true; }, {passive: true, capture: true});
  for (const type of ['pointerdown', 'wheel', 'touchstart'])
    window.addEventListener(type, () => { keyboardFocus = false; }, {passive: true, capture: true});
  const dock = () => dialog.querySelector('.reader-dock');
  const sheetOpen = () => { const panel = document.getElementById('reader-dock-panel'); return !!panel && !panel.hidden; };
  const focusInChrome = () => {
    const active = document.activeElement;
    return !!active && (heading.contains(active) || (dock() && dock().contains(active)));
  };
  const editing = () => {
    const active = document.activeElement;
    return !!active && dialog.contains(active) &&
      (active.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(active.tagName));
  };
  const selectionInContent = () => {
    const selection = window.getSelection();
    return !!selection && !selection.isCollapsed && !!selection.anchorNode && content.contains(selection.anchorNode);
  };
  const otherDialogOpen = () => !!document.querySelector('dialog[open]:not(#reader-dialog)');

  function syncChrome() {
    const hidden = dialog.classList.contains('chrome-scroll-hidden');
    if (hidden && dialog.open && ((keyboardFocus && focusInChrome()) || sheetOpen())) {
      dialog.dataset.chrome = 'visible';
      return;
    }
    for (const node of [heading, dock()]) {
      if (!node) continue;
      node.inert = hidden;
      if (hidden) node.setAttribute('aria-hidden', 'true'); else node.removeAttribute('aria-hidden');
    }
  }
  new MutationObserver(syncChrome).observe(dialog, {attributes: true, attributeFilter: ['data-chrome', 'open']});

  function showReader() { dialog.classList.remove('chrome-scroll-hidden'); if (dialog.dataset.chrome !== 'visible') dialog.dataset.chrome = 'visible'; syncChrome(); }
  let suppressHideUntil = 0;
  function hideReader() {
    if (!enabled || !dialog.open || sheetOpen() || (keyboardFocus && focusInChrome()) || editing() ||
        selectionInContent() || otherDialogOpen()) return;
    if (performance.now() < suppressHideUntil) return;
    if (['playing', 'buffering', 'preparing'].includes(dialog.dataset.narration)) return;
    dialog.classList.add('chrome-scroll-hidden');
    dialog.dataset.chrome = 'hidden';
  }

  let lastScrollInput = 0;
  for (const type of ['wheel', 'touchmove'])
    window.addEventListener(type, () => { lastScrollInput = performance.now(); }, {passive: true, capture: true});
  const userScrolling = () => performance.now() - lastScrollInput < 600;
  const readerTracker = createTracker();
  function explicitShowReader() { suppressHideUntil = performance.now() + 1200; readerTracker.reset(); showReader(); }
  dialog.addEventListener('scroll', event => {
    const target = event.target;
    if (!dialog.open || !(target instanceof Element)) return;
    if (target !== content && !target.classList.contains('reader-pane-visual') &&
        !target.classList.contains('reader-pane-text')) return;
    if (target.scrollHeight <= target.clientHeight + 4) return; // paged layout: swipe turns, chrome stays
    const action = readerTracker.feed(target.scrollTop, performance.now(), userScrolling());
    if (action === 'hide') hideReader(); else if (action === 'show') showReader();
  }, {passive: true, capture: true});
  dialog.addEventListener('close', () => { readerTracker.reset(); showReader(); });

  let tap = null;
  content.addEventListener('pointerdown', event => {
    tap = {x: event.clientX, y: event.clientY, time: performance.now()};
  }, {passive: true});
  content.addEventListener('pointerup', event => {
    const start = tap; tap = null;
    if (!start || dialog.dataset.chrome !== 'hidden') return;
    if (performance.now() - start.time > 500) return;
    if (Math.hypot(event.clientX - start.x, event.clientY - start.y) > 10) return;
    if (event.target.closest('a,button,input,textarea,select,[contenteditable]')) return;
    if (selectionInContent()) return;
    explicitShowReader();
  }, {passive: true});
  content.addEventListener('pointercancel', () => { tap = null; }, {passive: true});
  dialog.addEventListener('focusin', event => {
    if (heading.contains(event.target) || (dock() && dock().contains(event.target))) explicitShowReader();
  });
  dialog.addEventListener('keydown', event => {
    if (event.key === 'Tab' && dialog.dataset.chrome === 'hidden') explicitShowReader();
  });

  const libraryTracker = createTracker();
  function showLibrary() {
    document.body.classList.remove('library-chrome-hidden');
    if (sidebar) { sidebar.inert = false; sidebar.removeAttribute('aria-hidden'); }
  }
  function hideLibrary() {
    if (performance.now() < suppressHideUntil) return;
    if (!enabled || !sidebar || app.hidden || window.innerWidth <= 720) return;
    if (document.querySelector('dialog[open]')) return;
    if (keyboardFocus && sidebar.contains(document.activeElement)) return;
    document.body.classList.add('library-chrome-hidden');
    sidebar.inert = true;
    sidebar.setAttribute('aria-hidden', 'true');
  }
  window.addEventListener('scroll', () => {
    if (app.hidden || document.querySelector('dialog[open]')) { libraryTracker.reset(); return; }
    const action = libraryTracker.feed(window.scrollY, performance.now(), userScrolling());
    if (action === 'hide') hideLibrary(); else if (action === 'show') showLibrary();
  }, {passive: true});
  window.addEventListener('pointermove', event => {
    if (event.clientX <= 12 && document.body.classList.contains('library-chrome-hidden')) { suppressHideUntil = performance.now() + 1200; showLibrary(); }
  }, {passive: true});
  document.addEventListener('keydown', event => {
    if (event.key === 'Tab' && document.body.classList.contains('library-chrome-hidden') &&
        !document.querySelector('dialog[open]')) { suppressHideUntil = performance.now() + 1200; showLibrary(); }
  });
  let libraryTap = null;
  app.addEventListener('pointerdown', event => {
    libraryTap = {x: event.clientX, y: event.clientY, time: performance.now()};
  }, {passive: true});
  app.addEventListener('pointerup', event => {
    const start = libraryTap; libraryTap = null;
    if (!start || !document.body.classList.contains('library-chrome-hidden')) return;
    if (performance.now() - start.time > 500) return;
    if (Math.hypot(event.clientX - start.x, event.clientY - start.y) > 10) return;
    if (event.target.closest('a,button,input,textarea,select,[contenteditable]')) return;
    suppressHideUntil = performance.now() + 1200; showLibrary();
  }, {passive: true});

  const options = document.querySelector('.display-options');
  if (options) {
    const label = document.createElement('label');
    label.textContent = 'Hide bars on fast scroll ';
    const box = document.createElement('input');
    box.type = 'checkbox';
    box.id = 'chrome-autohide';
    box.checked = enabled;
    box.setAttribute('aria-label', 'Hide reader and library bars on a fast scroll down');
    label.append(box);
    options.append(label);
    box.addEventListener('change', () => {
      enabled = box.checked;
      try { localStorage.setItem('thingsbook-chrome-autohide', enabled ? 'on' : 'off'); } catch { /* session-only */ }
      if (!enabled) { showReader(); showLibrary(); }
    });
  }

  return {createTracker, showReader, hideReader, showLibrary, hideLibrary,
          readerHidden: () => dialog.dataset.chrome === 'hidden',
          libraryHidden: () => document.body.classList.contains('library-chrome-hidden')};
})();
