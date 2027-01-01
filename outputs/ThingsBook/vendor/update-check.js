'use strict';
const ThingsUpdate = (() => {
const parse = value => typeof value === 'string' &&
  /^(?:0|[1-9]\d{0,5})\.(?:0|[1-9]\d{0,5})\.(?:0|[1-9]\d{0,5})(?![\s\S])/.test(value) ?
  value.split('.').map(Number) : null;
function newer(current, latest) {
  const here = parse(current), there = parse(latest);
  return !!here && !!there && (there.map((part, i) => part - here[i]).find(Boolean) || 0) > 0;
}
function formatSize(bytes) {
  if (!Number.isFinite(bytes) || bytes <= 0) return '';
  return bytes >= 1024 * 1024 ? `${Math.ceil(bytes / 1024 / 1024)} MB` : `${Math.max(1, Math.ceil(bytes / 1024))} KB`;
}
function message(current, latest, info) {
  if (!parse(current) || !parse(latest))
    return 'Could not check for an update. Nothing was downloaded; you can try again.';
  if (!newer(current, latest)) return latest === current
    ? `You're up to date — AnF Books ${current} is the latest stable version.`
    : `No newer stable version is available (latest stable is ${latest}; this app is ${current}). Nothing was downloaded.`;
  if (!info?.name || !info?.size)
    return `AnF Books ${latest} is available, but there is no in-app download for this device yet. Nothing was downloaded, and no browser was opened.`;
  return `AnF Books ${latest} is available (${formatSize(info.size)}). Download it here in the app. It installs over this app — do not uninstall first, or your on-device library is deleted.${info.name.endsWith('.tar.gz') ? ' Manual install at the end.' : ''}`;
}
function shouldPop(current, latest, stored, now) {
  return newer(current, latest) && (!stored || stored.version !== latest
    || (!stored.skip && !(Number(stored.until) > now)));
}
function mount() {
  const desktop = globalThis.ThingsBookDesktop, android = !!globalThis.ThingsBookAndroid;
  if (!android && typeof desktop?.checkRelease !== 'function') return;
  if (document.querySelector('.release-check')) return; // no duplicate area/dialog
  const current = desktop?.version || document.querySelector('meta[name="app-version"]')?.content;
  const el = (tag, cls, text) => { const n = document.createElement(tag);
    if (cls) n.className = cls; if (text) n.textContent = text; return n; };
  const area = el('div', 'release-check');
  const action = el(android ? 'a' : 'button', 'secondary', 'Check for a newer release');
  if (android) action.href = '/update-metadata'; else action.type = 'button';
  const status = el('p'); status.setAttribute('role', 'status');
  let dlUi = null, pending = false, timeout, notice, refs;
  function offer(info, host) {
    if(!info?.name||!info?.size){if(dlUi)dlUi.panel.hidden=true;return Promise.resolve(false);}
    const load = window.ThingsUpdateDownload ? Promise.resolve()
      : new Promise((res, rej) => { const s = el('script'); s.src = 'vendor/update-download-ui.js';
          s.onload = res; s.onerror = rej; document.head.append(s); });
    return load.then(() => { dlUi ??= window.ThingsUpdateDownload.mount({ android, desktop });
        (host || area).append(dlUi.panel); dlUi.offer(info); return true; })
      .catch(() => { const text = 'The in-app download panel could not load. Nothing was downloaded; tap Download now to retry.';
        const slot = host?.querySelector?.('.release-notice-error');
        if (slot) { slot.textContent = text; slot.hidden = false; } else status.textContent = text;
        return false; });
  }
  function complete(info) {
    if (!pending) return;
    clearTimeout(timeout); pending = false; action.removeAttribute('aria-disabled');
    const version = typeof info === 'string' ? info : info?.version;
    status.textContent = message(current, version, info);
    if (version && newer(current, version)) showNotice(info, false, true);
  }
  if (android) globalThis.ThingsUpdateAndroid = complete;
  const KEY = 'thingsbook-update-notice';
  const finishClose = () => { if (android) { try { globalThis.ThingsBookAndroid.closeApp(); } catch {} }
    else desktop?.closeReady?.(); };
  const stored = () => { try { return JSON.parse(localStorage.getItem(KEY) || 'null'); } catch { return null; } };
  function showNotice(info, closing, force) {
    const version = typeof info === 'string' ? info : info?.version;
    if (!force && !shouldPop(current, version, stored(), Date.now())) { if (closing) finishClose(); return; }
    if (!newer(current, version)) { if (closing) finishClose(); return; }
    if (!notice) {
      notice = document.createElement('dialog');
      notice.className = 'release-notice';
      notice.setAttribute('role', 'alertdialog');
      notice.setAttribute('aria-label', 'Update available');
      const head = el('div', 'release-notice-head');
      const title = el('h3', 'release-notice-title');
      head.append(el('span', 'release-notice-badge', 'Update available'), title);
      const body = el('p', 'release-notice-body');
      const wn = el('div', 'release-notice-whatsnew');
      const list = el('ul'); wn.append(el('strong', '', "What's new"), list); wn.hidden = true;
      const error = el('p', 'release-notice-error'); error.setAttribute('role', 'status'); error.hidden = true;
      const downloadNow = el('button', 'primary download-now', 'Download now');
      const later = el('button', 'secondary', 'Remind me later');
      const skip = el('button', 'secondary', 'Skip version');
      for (const b of [downloadNow, later, skip]) b.type = 'button';
      const actions = el('div', 'release-notice-actions'); actions.append(downloadNow, later, skip);
      refs = { title, body, wn, list, error, downloadNow };
      downloadNow.addEventListener('click', async () => {
        const info = notice._info; delete notice.dataset.closing;
        if (!info?.name || !info?.size || downloadNow.disabled) return;
        downloadNow.disabled = true;
        try {
          if (await offer(info, notice)) { dlUi.start(); dlUi.panel.focus?.(); }
          else downloadNow.disabled = false;
        } catch { downloadNow.disabled = false;
          error.textContent = 'The in-app download could not start. Nothing was downloaded; tap Download now to retry.';
          error.hidden = false; }
      });
      const save = value => {
        try { localStorage.setItem(KEY, JSON.stringify(value)); } catch {}
        if (notice.open) notice.close(); notice.hidden = true;
        if (dlUi?.panel.parentElement === notice) area.append(dlUi.panel);
        if (notice.dataset.closing) { delete notice.dataset.closing; finishClose(); }
      };
      const snooze = () => save({ version: notice.dataset.version, until: Date.now() + 86400000 });
      later.addEventListener('click', snooze);
      skip.addEventListener('click', () => save({ version: notice.dataset.version, skip: true }));
      notice.addEventListener('cancel', event => { event.preventDefault(); snooze(); });
      notice.append(head, body, wn, error, actions);
      document.body.append(notice);
    }
    notice.dataset.version = version; notice._info = info;
    if (closing) notice.dataset.closing = '1'; else delete notice.dataset.closing;
    const { title, body, wn, list, error, downloadNow } = refs;
    const size = typeof info === 'object' && info?.size
      ? ` (${formatSize(info.size)} download${/android|iphone|ipad/i.test(navigator.userAgent) ? ' — mind mobile data' : ''})` : '';
    title.textContent = `AnF Books ${version}`;
    body.textContent = info?.name && info?.size
      ? `Downloads right here in the app${size}. Installs over your current app — do not uninstall first, or your on-device library is deleted.`
      : `AnF Books ${version} is available, but there is no in-app download for this device yet. Nothing was downloaded, and no browser was opened.`;
    error.hidden = true; error.textContent = ''; list.textContent = '';
    const ownPlat = android ? 'android' : desktop?.platform
      || (info?.name?.endsWith('.apk') ? 'android' : info?.name?.endsWith('.exe') ? 'windows'
      : info?.name?.endsWith('.tar.gz') ? 'linux' : info?.name?.endsWith('.dmg') ? 'macos' : '');
    wn.hidden = true;
    const renderNotes = lines => { if (notice._info !== info) return;
      list.textContent = ''; for (const line of lines) list.append(el('li', '', line));
      wn.hidden = lines.length === 0; };
    if (window.ThingsUpdateNotes) renderNotes(window.ThingsUpdateNotes.briefLines(info?.notes, ownPlat));
    else { const sc = el('script'); sc.src = 'vendor/update-notes.js';
      sc.onload = () => renderNotes(window.ThingsUpdateNotes.briefLines(info?.notes, ownPlat));
      sc.onerror = () => renderNotes((info?.notes || '').split('\n').filter(Boolean).slice(0, 3));
      document.head.append(sc); }
    downloadNow.hidden = false;
    downloadNow.disabled = !(info?.name && info?.size);
    downloadNow.title = downloadNow.disabled ? 'No in-app download for this device yet' : '';
    if (downloadNow.disabled) { notice.classList.remove('yield'); if (dlUi) dlUi.panel.hidden = true; }
    notice.hidden = false;
    if (!notice.open) { try { notice.showModal(); } catch {} }
    offer(info, notice);
  }
  if (android) globalThis.ThingsUpdateAndroidAuto = showNotice;
  else if (typeof desktop?.onReleaseNotice === 'function') desktop.onReleaseNotice(showNotice);
  if (!android && desktop) {
    let closeChecking = false;
    globalThis.ThingsUpdateCloseCheck = () => {
      if (closeChecking) return Promise.resolve(false);
      closeChecking = true;
      return new Promise(resolve => {
        const done = info => { closeChecking = false;
          const version = typeof info === 'string' ? info : info?.version;
          if (shouldPop(current, version, stored(), Date.now())) { showNotice(info, true); resolve(false); }
          else resolve(true); };
        const timer = setTimeout(() => done(null), 4000);
        Promise.resolve().then(() => desktop.checkReleaseAuto?.())
          .then(info => { clearTimeout(timer); done(info); }, () => { clearTimeout(timer); done(null); });
      });
    };
  }
  const footer = document.querySelector('#app footer');
  if (!footer) return;
  action.addEventListener('click', event => {
    if (!event.isTrusted || pending || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) {
      event.preventDefault(); return; }
    pending = true; action.setAttribute('aria-disabled', 'true');
    status.textContent = 'Checking for an update…';
    if (android) timeout = setTimeout(() => complete(null), 6500);
    else Promise.resolve().then(() => desktop.checkRelease()).then(complete, () => complete(null));
  });
  action.addEventListener('auxclick', event => event.preventDefault());
  area.append(action, status);
  footer.after(area);
}
if (typeof document !== 'undefined' && typeof module === 'undefined') mount();
return Object.freeze({ message, shouldPop, formatSize });
})();
if (typeof module !== 'undefined') module.exports = ThingsUpdate;
