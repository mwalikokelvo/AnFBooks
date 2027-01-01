'use strict';
// One-tap in-app update download panel (Dec 28 rule), lazy-loaded on first
// offer so startup stays inside the eager-JS budget. Progress, pause,
// resume, cancel, retry; native code pins size+SHA-256 and verifies before
// activation. Only the final install confirmation is the system's own
// screen, labelled as such. Install over the app, never uninstall first.
window.ThingsUpdateDownload = (() => {
  // Same size rule as update-check.js: ceil, never understate.
  const formatSize = bytes => !Number.isFinite(bytes) || bytes <= 0 ? ''
    : bytes >= 1024 * 1024 ? `${Math.ceil(bytes / 1024 / 1024)} MB` : `${Math.max(1, Math.ceil(bytes / 1024))} KB`;
  const LICENCE = 'This update is AnF Books itself, checked before it installs. '
    + 'Third-party licences are listed in the app.';
  function mount({ android, desktop }) {
    const panel = document.createElement('div');
    panel.className = 'inapp-download'; panel.hidden = true;
    const bar = document.createElement('progress');
    bar.max = 100; bar.value = 0; bar.setAttribute('aria-label', 'Update download progress');
    const note = document.createElement('p'); note.className = 'fine'; note.setAttribute('role', 'status');
    const licence = document.createElement('details');
    const licenceSummary = document.createElement('summary'); licenceSummary.textContent = 'Licence and verification';
    const licenceText = document.createElement('p'); licenceText.className = 'fine'; licenceText.textContent = LICENCE;
    licence.append(licenceSummary, licenceText);
    const buttons = {};
    for (const [id, label] of [['start', 'Download update in app'], ['pause', 'Pause'], ['resume', 'Resume'],
        ['cancel', 'Cancel download'], ['retry', 'Retry download'],
        ['install', 'Install update (your system will ask you to confirm)']]) {
      const button = document.createElement('button');
      button.type = 'button'; button.className = id === 'start' || id === 'install' ? 'primary' : 'secondary';
      button.dataset.action = id;
      button.textContent = label; button.hidden = true;
      button.addEventListener('click', () => send(id === 'retry' ? 'start' : id));
      buttons[id] = button; panel.append(button);
    }
    panel.prepend(bar, note); panel.append(licence);
    panel.tabIndex = -1;
    let latestInfo = null, lastState = null;
    function show(state) {
      if (!state) return;
      lastState = state;
      panel.hidden = false;
      panel.dataset.state = state.state || 'idle';
      bar.hidden = panel.dataset.state === 'idle';
      // The popup's Download now yields to this panel while a download is
      // in flight, paused, done or failed (retry/start/install live here).
      const notice = panel.closest?.('.release-notice');
      if (notice) notice.classList.toggle('yield', panel.dataset.state !== 'idle');
      const total = state.total || latestInfo?.size || 0;
      const manual = !!latestInfo?.name?.endsWith('.tar.gz'); // Linux tarball: download is in-app, install is honestly manual
      buttons.install.textContent = manual ? 'Open downloaded update (manual install)' : 'Install update (your system will ask you to confirm)';
      bar.value = state.percent || (total && state.received ? Math.floor(state.received * 100 / total) : 0);
      const sizeText = total ? ` of ${formatSize(total)}` : '';
      note.textContent =
        state.state === 'downloading' ? `Downloading in the app… ${formatSize(state.received || 0)}${sizeText} (${bar.value}%). Keep the app open; you can pause and resume.`
        : state.state === 'paused' ? `Paused at ${formatSize(state.received || 0)}${sizeText}. Resume continues from there.`
        : state.state === 'verifying' ? 'Download finished. Checking it before install…'
        : state.state === 'done' && manual ? `Downloaded and checked${sizeText}. Manual install: extract it over your previous AnF Books folder — do not uninstall first.`
        : state.state === 'done' ? `Downloaded and checked${sizeText}. Install over this app — do not uninstall first, or your on-device library is deleted. Your system will ask you to confirm.`
        : state.state === 'installer-opened' && manual ? 'Manual install: extract it over your previous folder. Your library stays.'
        : state.state === 'installer-opened' ? 'Your system installer is open. Confirm there to finish installing over this app; do not uninstall first.'
        : state.state === 'cancelled' ? 'Download cancelled. Nothing was installed.'
        : state.state === 'error' ? (state.error || 'Download failed. Nothing was installed; retry when the connection is back.')
        : latestInfo ? `AnF Books ${latestInfo.version}${latestInfo.size ? ` (${formatSize(latestInfo.size)})` : ''} downloads here in the app.`
        : '';
      buttons.start.hidden = !(state.state === 'idle' || state.state === 'cancelled');
      buttons.pause.hidden = state.state !== 'downloading';
      buttons.resume.hidden = state.state !== 'paused';
      buttons.cancel.hidden = !['downloading', 'paused'].includes(state.state);
      buttons.retry.hidden = state.state !== 'error';
      buttons.install.hidden = state.state !== 'done';
    }
    function send(actionName) {
      if (android) { try { globalThis.ThingsBookAndroid.updateDownload(actionName); } catch { show({ state: 'error' }); } return; }
      try {
        Promise.resolve(desktop.download?.('update', actionName)).then(show, error =>
          show({ state: 'error', error: error?.message }));
      } catch (error) { show({ state: 'error', error: error?.message }); }
    }
    if (android) globalThis.ThingsUpdateProgress = json => { try { show(JSON.parse(json)); } catch { /* malformed native note */ } };
    else desktop.onDownloadProgress?.(value => { if (value?.kind === 'update') show(value); });
    function offer(info) {
      if (!info?.name || !info?.size) { panel.hidden = true; return; } // unpinned: no download offer
      const same = latestInfo?.name === info.name && latestInfo?.size === info.size;
      latestInfo = info;
      // Re-offering the same asset (popup reopened, manual recheck) must
      // not reset a download in flight, paused, done or failed (Retry) to idle and
      // hide its pause/resume/install controls.
      if (same && lastState && !['idle', 'cancelled'].includes(lastState.state)) show(lastState);
      else show({ state: 'idle', total: latestInfo?.size || 0, received: 0, percent: 0 });
    }
    function start() {
      const state = lastState?.state;
      if (['downloading', 'verifying', 'done', 'installer-opened'].includes(state)) { show(lastState); return; }
      send(state === 'paused' ? 'resume' : 'start');
    }
    return { panel, offer, start };
  }
  return Object.freeze({ mount, formatSize, LICENCE });
})();
