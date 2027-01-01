'use strict';
// Update check + one-tap in-app download (Dec 28): never a browser.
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
    return bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(0)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;
  }
  function message(current, latest, info) {
    if (!parse(current) || !parse(latest)) return 'Could not check for an update. You can try again.';
    if (!newer(current, latest)) return 'No newer stable version is available.';
    if (!info?.name || !info?.size) return `AnF Books ${latest} is available, but its pinned in-app download is not ready here yet. Nothing was downloaded.`;
    return `AnF Books ${latest} is available. Download it here in the app — no browser, no download page. It installs over this app; do not uninstall first, or your on-device library is deleted. ${info.name.endsWith('.tar.gz') ? 'Then extract the Linux tarball over your previous folder (manual install).' : 'Your system will show its own installer screen to confirm at the end.'}`;
  }
  function briefLines(raw) {
    if (typeof raw !== 'string') return [];
    const out = [];
    let total = 0;
    for (const line of raw.replace(/\r\n/g, '\n').split('\n')) {
      let clean = line.trim();
      if (!clean || clean.startsWith('#') || clean.startsWith('```') || clean.startsWith('|')) continue;
      clean = clean.replace(/^[-*•]\s+/, '').replace(/\*\*|`/g, '').trim();
      const lower = clean.toLowerCase();
      if (!clean || lower.startsWith('sha256') || lower.startsWith('checksum') ||
          lower.startsWith('install over') || lower.startsWith('verify the sha')) continue;
      if (clean.length > 140) clean = `${clean.slice(0, 139).trim()}…`;
      if (total + clean.length + (out.length ? 1 : 0) > 320) break;
      out.push(clean);
      total += clean.length + (out.length > 1 ? 1 : 0);
      if (out.length >= 4) break;
    }
    return out;
  }
  function shouldPop(current, latest, stored, now) {
    if (!newer(current, latest)) return false;
    if (!stored || stored.version !== latest) return true;
    if (stored.skip) return false;
    return !(Number(stored.until) > now);
  }

  function mount() {
    const desktop = globalThis.ThingsBookDesktop;
    const android = !!globalThis.ThingsBookAndroid;
    if (!android && typeof desktop?.checkRelease !== 'function') return;
    const current = desktop?.version || document.querySelector('meta[name="app-version"]')?.content;
    const area = document.createElement('div');
    area.className = 'release-check';
    const action = document.createElement(android ? 'a' : 'button');
    if (android) action.href = '/update-metadata';
    else action.type = 'button';
    action.className = 'secondary';
    action.textContent = 'Check for a newer release';
    const status = document.createElement('p');
    status.setAttribute('role', 'status');
    let downloadUi=null;
    function offer(info,host){
      if(!info?.name||!info?.size)return;
      const load=window.ThingsUpdateDownload?Promise.resolve():new Promise((res,rej)=>{const s=document.createElement('script');s.src='vendor/update-download-ui.js';s.onload=res;s.onerror=rej;document.head.append(s);});
      return load.then(()=>{downloadUi??=window.ThingsUpdateDownload.mount({android,desktop});(host||area).append(downloadUi.panel);downloadUi.offer(info);})
        .catch(()=>{status.textContent='The in-app download panel could not load. Retry the check; nothing was downloaded.';});
    }
    let pending = false, timeout;
    function complete(info) {
      if (!pending) return;
      clearTimeout(timeout);
      pending = false;
      action.removeAttribute('aria-disabled');
      const version = typeof info === 'string' ? info : info?.version;
      status.textContent = message(current, version, info);
      if (version && newer(current, version)) { showNotice(info); offer(info); }
    }
    if (android) globalThis.ThingsUpdateAndroid = complete;
    const KEY = 'thingsbook-update-notice';
    let notice;
    function finishClose() {
      if (android) { try { globalThis.ThingsBookAndroid.closeApp(); } catch {} }
      else desktop?.closeReady?.();
    }
    function showNotice(info, closing) {
      const version = typeof info === 'string' ? info : info?.version;
      let stored = null;
      try { stored = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch {}
      if (!shouldPop(current, version, stored, Date.now())) { if (closing) finishClose(); return; }
      if (!notice) {
        notice = document.createElement('dialog');
        notice.className = 'release-notice';
        notice.setAttribute('role', 'alertdialog');
        notice.setAttribute('aria-label', 'Update available');
        const head = document.createElement('div');
        head.className = 'release-notice-head';
        const badge = document.createElement('span');
        badge.className = 'release-notice-badge';
        badge.textContent = 'Update available';
        const title = document.createElement('h3');
        title.className = 'release-notice-title';
        head.append(badge, title);
        const text = document.createElement('p');
        text.className = 'release-notice-body';
        const whatsNew = document.createElement('div');
        whatsNew.className = 'release-notice-whatsnew';
        const whatsNewLabel = document.createElement('strong');
        whatsNewLabel.textContent = "What's new";
        const whatsNewList = document.createElement('ul');
        whatsNew.append(whatsNewLabel, whatsNewList);
        whatsNew.hidden = true;
        const actions = document.createElement('div');
        actions.className = 'release-notice-actions';
        const now = document.createElement('button');
        now.type = 'button'; now.className = 'primary download-now'; now.textContent = 'Download now';
        now.addEventListener('click', () => {
          const info = notice._info; delete notice.dataset.closing; // staying open to download
          if (info?.name && info?.size) Promise.resolve(offer(info, notice)).then(() => downloadUi?.start?.());
        });
        const later = document.createElement('button');
        later.type = 'button'; later.className = 'secondary'; later.textContent = 'Remind me later';
        const skip = document.createElement('button');
        skip.type = 'button'; skip.className = 'secondary'; skip.textContent = 'Skip version';
        const save = value => {
          try { localStorage.setItem(KEY, JSON.stringify(value)); } catch {}
          if (notice.open) notice.close(); notice.hidden = true;
          if (notice.dataset.closing) { delete notice.dataset.closing; finishClose(); }
        };
        later.addEventListener('click', () =>
          save({ version: notice.dataset.version, until: Date.now() + 24 * 60 * 60 * 1000 }));
        skip.addEventListener('click', () =>
          save({ version: notice.dataset.version, skip: true }));
        // Esc on the native dialog = Remind me later, so keyboard dismissal
        // persists the snooze and completes a pending save-and-close.
        notice.addEventListener('cancel', event => { event.preventDefault();
          save({ version: notice.dataset.version, until: Date.now() + 24 * 60 * 60 * 1000 }); });
        actions.append(now, later, skip);
        notice.append(head, text, whatsNew, actions);
        document.body.append(notice);
      }
      notice.dataset.version = version;
      notice._info = info;
      if (closing) notice.dataset.closing = '1'; else delete notice.dataset.closing;
      const size = typeof info === 'object' && info?.size ? ` (${formatSize(info.size)} download — mind mobile data)` : '';
      notice.querySelector('.release-notice-title').textContent = `AnF Books ${version}`;
      notice.querySelector('.release-notice-body').textContent = info?.name && info?.size
        ? `Ready to download right here in the app${size} — no browser needed. Installs over your current app without deleting your library.`
        : `AnF Books ${version} is available, but its pinned in-app download is not ready here yet. Nothing was downloaded.`;
      const list = notice.querySelector('.release-notice-whatsnew ul');
      list.textContent = '';
      const lines = briefLines(info?.notes);
      for (const line of lines) {
        const li = document.createElement('li');
        li.textContent = line;
        list.append(li);
      }
      notice.querySelector('.release-notice-whatsnew').hidden = lines.length === 0;
      notice.querySelector('.download-now').hidden = !(info?.name && info?.size);
      notice.hidden = false;
      // Native modal dialog: enters the top layer above any open reader or
      // other modal, whose outside controls would otherwise be inert and
      // trap the save-and-close flow behind an unclickable notice.
      if (!notice.open) { try { notice.showModal(); } catch { /* already modal / unsupported: shown non-modally */ } }
      offer(info,notice);
    }
    if (android) globalThis.ThingsUpdateAndroidAuto = showNotice;
    else if (typeof desktop?.onReleaseNotice === 'function') desktop.onReleaseNotice(showNotice);
    // Automatic check on close (desktop), integrated into the existing
    // save-and-close handshake (work/prepare-independent.py): the saver
    // awaits this after pending saves finish and only then closes. Returns
    // true when closing may proceed; false while the popup is up, where
    // Remind me later / Skip version persist then close, and Download now
    // stays open. Neither path closes independently of the save.
    if (!android && desktop) {
      let closeChecking = false;
      globalThis.ThingsUpdateCloseCheck = () => {
        if (closeChecking) return Promise.resolve(false);
        closeChecking = true;
        return new Promise(resolve => {
          const done = info => {
            closeChecking = false;
            const version = typeof info === 'string' ? info : info?.version;
            let stored = null;
            try { stored = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch {}
            if (shouldPop(current, version, stored, Date.now())) { showNotice(info, true); resolve(false); }
            else resolve(true);
          };
          const timer = setTimeout(() => done(null), 4000);
          Promise.resolve().then(() => desktop.checkReleaseAuto?.())
            .then(info => { clearTimeout(timer); done(info); },
                  () => { clearTimeout(timer); done(null); });
        });
      };
    }
    const footer = document.querySelector('#app footer');
    if (!footer) return;
    action.addEventListener('click', event => {
      if (!event.isTrusted || pending || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) {
        event.preventDefault(); return;
      }
      pending = true;
      action.setAttribute('aria-disabled', 'true');
      status.textContent = 'Checking for an update…';
      if (android) {
        timeout = setTimeout(() => complete(null), 6500);
      } else {
        Promise.resolve().then(() => desktop.checkRelease()).then(version =>
          complete(version), () => complete(null));
      }
    });
    action.addEventListener('auxclick', event => event.preventDefault());
    area.append(action, status);
    footer.after(area);
  }
  if (typeof document !== 'undefined' && typeof module === 'undefined') mount();
  return Object.freeze({ message, shouldPop, formatSize, briefLines });
})();
if (typeof module !== 'undefined') module.exports = ThingsUpdate;
