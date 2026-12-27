'use strict';
const ThingsUpdate = (() => {
  const parse = value => typeof value === 'string' &&
    /^(?:0|[1-9]\d{0,5})\.(?:0|[1-9]\d{0,5})\.(?:0|[1-9]\d{0,5})(?![\s\S])/.test(value) ?
    value.split('.').map(Number) : null;
  function newer(current, latest) {
    const here = parse(current), there = parse(latest);
    return !!here && !!there && (there.map((part, i) => part - here[i]).find(Boolean) || 0) > 0;
  }
  // The one page a prompt may send the user to: this app's own release page
  // for the exact validated version, where the per-platform installers live.
  // Built only from a parsed version, never from response text, and the
  // native shells allowlist exactly this shape before opening a browser.
  function releaseUrl(latest) {
    return parse(latest) ? `https://github.com/mwalikokelvo/AnFBooks/releases/tag/v${latest}` : null;
  }
  function message(current, latest) {
    if (!parse(current) || !parse(latest)) return 'Could not check GitHub. You can try again.';
    return newer(current, latest) ? `GitHub lists a newer stable version, ${latest}. Install it over this app — do not uninstall first, or your on-device library is deleted. No installer was downloaded or run.` :
      'GitHub does not list a newer stable version.';
  }
  // stored: the user's own Later/Skip choice for one version, kept on this
  // device only. A newer version than the stored one always pops again.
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
    action.textContent = 'Check GitHub for a newer release';
    const status = document.createElement('p');
    status.setAttribute('role', 'status');
    let pending = false, timeout;
    function complete(latest) {
      if (!pending) return;
      clearTimeout(timeout);
      pending = false;
      action.removeAttribute('aria-disabled');
      status.textContent = message(current, latest);
      if (newer(current, latest)) {
        const get = document.createElement('a');
        get.href = releaseUrl(latest);
        get.target = '_blank'; get.rel = 'noopener';
        get.textContent = 'Get the update';
        status.append(' ', get);
      }
    }
    if (android) globalThis.ThingsUpdateAndroid = complete;
    // Launch notice: native code makes the one metadata request itself and
    // pushes the version here; the renderer never starts a background check.
    const KEY = 'thingsbook-update-notice';
    let notice;
    function showNotice(latest) {
      let stored = null;
      try { stored = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch {}
      if (!shouldPop(current, latest, stored, Date.now())) return;
      if (!notice) {
        notice = document.createElement('div');
        notice.className = 'release-notice';
        notice.setAttribute('role', 'alertdialog');
        notice.setAttribute('aria-label', 'Update available');
        const text = document.createElement('p');
        const get = document.createElement('a');
        get.className = 'secondary'; get.target = '_blank'; get.rel = 'noopener';
        get.textContent = 'Get the update';
        const later = document.createElement('button');
        later.type = 'button'; later.className = 'secondary'; later.textContent = 'Later';
        const skip = document.createElement('button');
        skip.type = 'button'; skip.className = 'secondary'; skip.textContent = 'Skip this version';
        const save = value => {
          try { localStorage.setItem(KEY, JSON.stringify(value)); } catch {}
          notice.hidden = true;
        };
        later.addEventListener('click', () =>
          save({ version: notice.dataset.version, until: Date.now() + 24 * 60 * 60 * 1000 }));
        skip.addEventListener('click', () =>
          save({ version: notice.dataset.version, skip: true }));
        notice.append(text, get, later, skip);
        document.body.append(notice);
      }
      notice.dataset.version = latest;
      notice.querySelector('a').href = releaseUrl(latest);
      notice.querySelector('p').textContent =
        `AnF Books ${latest} is available on GitHub. Nothing was downloaded. Install it over this app when ready — do not uninstall first, or your on-device library is deleted.`;
      notice.hidden = false;
    }
    if (android) globalThis.ThingsUpdateAndroidAuto = showNotice;
    else if (typeof desktop?.onReleaseNotice === 'function') desktop.onReleaseNotice(showNotice);
    const footer = document.querySelector('#app footer');
    if (!footer) return;
    action.addEventListener('click', event => {
      if (!event.isTrusted || pending || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) {
        event.preventDefault(); return;
      }
      pending = true;
      action.setAttribute('aria-disabled', 'true');
      status.textContent = 'Checking GitHub…';
      if (android) {
        // Leave the plain link's navigation gesture intact; native code
        // consumes it and never navigates the WebView or opens a browser.
        timeout = setTimeout(() => complete(null), 6500);
      } else {
        Promise.resolve().then(() => desktop.checkRelease()).then(complete, () => complete(null));
      }
    });
    action.addEventListener('auxclick', event => event.preventDefault());
    area.append(action, status);
    footer.after(area);
  }
  if (typeof document !== 'undefined' && typeof module === 'undefined') mount();
  return Object.freeze({ message, shouldPop, releaseUrl });
})();
if (typeof module !== 'undefined') module.exports = ThingsUpdate;
