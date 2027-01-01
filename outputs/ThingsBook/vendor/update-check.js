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
  const PLATFORM_ALIASES = [['android', /\bandroid\b/], ['windows', /\b(?:windows|win32|win)\b/],
    ['linux', /\blinux\b/], ['macos', /\b(?:macos|mac os|mac|osx|os x)\b/],
    ['ios', /\b(?:ios|iphone|ipad)\b/]];
  const NOTE_NOISE = /\b(?:uninstall\w*|checksum\w*|sha-?(?:1|256|512)\w*|md5\w*|smartscreen|gatekeeper|notar\w+|tarball|licen[cs]\w*|copyright|apk|exe|msi|dmg|pkg|appimage|deb|rpm|ipa|installer)\b|\bdownload\w*\s+(?:the\s+|this\s+)?(?:update|app|apk|installer|release|file)(?:\s+(?:from|here|below|now)\b|\s*[.!:]?\s*$)|\bdownload\w*\s+(?:here|below|now|from|at)\b|\binstall\w*\s+(?:the\s+|this\s+)?(?:update|app|apk|over|before|after)\b|\bverif\w+\s+(?:the\s+)?(?:checksum|sha|signature|download|update|file|installer)\b|\bextract\w*\s+(?:the\s+)?(?:tarball|archive|update|file|folder)\b|\.(?:apk|exe|dmg|appimage|tar\.gz|zip|msi|pkg|deb|rpm|ipa)\b|\bdownloads?\s+(?:are|is)\s+available\b|\bget\s+(?:the\s+)?(?:update|app)\s+(?:from|at|here)\b|\b(?:play store|app store|microsoft store|full changelog|third-party (?:notices|licen[cs]es)|release page|release assets)\b|^[a-f0-9]{32,}$/i;
  const HEADING_NOISE = /^(?:downloads?|install(?:er|ation|ing)?|licen[cs]es?|checksums?|sha-?(?:1|256|512)\w*|assets?|changelog|notices|verification|signatures?)\b|\b(?:download|install)\b.*\b(?:update|app|android|windows|linux|macos|ios|apk|exe|dmg)\b|\b(?:changelog|notices)\b/i;
  const WHATS_NEW = /\b(?:what'?s new|what changed|highlights?|new in this (?:version|release))\b/i;
  // What's new, brief and plain: at most 3 bullets / 240 chars for THIS
  // platform. Other-platform and download/checksum/licence sections (nested
  // headings included), markdown/HTML/links/images never reach the popup.
  // The Android and desktop parsers implement this same spec; shared
  // fixtures in the tests pin all three to identical output.
  function briefLines(raw, platform) {
    if (typeof raw !== 'string') return [];
    const ownRaw = (platform || '').toLowerCase();
    const own = { win32: 'windows', win: 'windows', darwin: 'macos', mac: 'macos' }[ownRaw]
      || (PLATFORM_ALIASES.some(([name]) => name === ownRaw) ? ownRaw : '');
    const platformsIn = text => PLATFORM_ALIASES.filter(([, re]) => re.test(text)).map(([name]) => name);
    const cleanOf = line => line
      .replace(/<!--.*?-->/g, '')
      .replace(/!\[[^\]]*\](?:\([^)]*\)|\[[^\]]*\])?/g, '')
      .replace(/\[([^\]]+)\](?:\([^)]*\)|\[[^\]]*\])/g, '$1')
      .replace(/<https?:\/\/[^>\s]+>/g, '').replace(/https?:\/\/\S+/g, '')
      .replace(/\bwww\.\S+/g, '').replace(/\b[\w.+-]+@[\w-]+\.[\w.]+\b/g, '')
      .replace(/<[^>]+>/g, '')
      .replace(/^(?:>\s?)+/, '').replace(/^(?:[-*+•]|\d+[.)])\s+/, '')
      .replace(/^\[[ xX]\]\s+/, '')
      .replace(/(\*\*|__|~~|`)/g, '')
      .replace(/(^|\s)[*_]([^*_]+)[*_](?=\s|$|[.,;:])/g, '$1$2')
      .replace(/:[a-z][a-z0-9_+-]*:/g, '')
      .replace(/&nbsp;/gi, ' ').replace(/&lt;/gi, '<').replace(/&gt;/gi, '>')
      .replace(/&quot;/gi, '"').replace(/&#39;|&apos;/gi, "'").replace(/&amp;/gi, '&')
      .replace(/[<>]/g, '').replace(/\s+/g, ' ').trim();
    const found = [], stack = [];
    let fenced = false, htmlSkip = '';
    const lines = raw.replace(/\r\n?/g, '\n').split('\n');
    const heading = (level, text) => {
      const head = cleanOf(text).toLowerCase(), foundPlatforms = platformsIn(head);
      const keep = !NOTE_NOISE.test(head) && !HEADING_NOISE.test(head)
        && (!foundPlatforms.length || (own !== '' && foundPlatforms.includes(own)));
      while (stack.length && stack[stack.length - 1].level >= level) stack.pop();
      stack.push({ level, keep, whats: WHATS_NEW.test(head), own: own !== '' && foundPlatforms.includes(own) });
    };
    for (let i = 0; i < lines.length; i++) {
      const rawLine = lines[i], line = rawLine.trim();
      if (htmlSkip) { if (line.toLowerCase().includes(htmlSkip)) htmlSkip = ''; continue; }
      if (/^(?:```|~~~)/.test(line)) { fenced = !fenced; continue; }
      if (fenced || !line) continue;
      const lowerLine = line.toLowerCase();
      if (/<(?:script|style)\b/.test(lowerLine)) {
        if (!/<\/(?:script|style)>/.test(lowerLine)) htmlSkip = lowerLine.includes('<script') ? '</script>' : '</style>';
        continue;
      }
      if (/<details\b/.test(lowerLine) || /<summary\b/.test(lowerLine)) {
        const summary = cleanOf(line.replace(/.*<summary[^>]*>/i, '').replace(/<\/summary>.*/i, ''));
        if (summary) {
          const plats = platformsIn(summary.toLowerCase());
          if (NOTE_NOISE.test(summary) || HEADING_NOISE.test(summary)
              || (plats.length && !plats.includes(own))) {
            if (!lowerLine.includes('</details>')) htmlSkip = '</details>';
            continue;
          }
          heading(2, summary);
        }
        continue;
      }
      const unquoted = line.replace(/^(?:>\s?)+/, '');
      const htmlHeading = /^<h([1-6])\b[^>]*>(.*?)(?:<\/h\1>)?\s*$/i.exec(unquoted);
      if (htmlHeading) { heading(Number(htmlHeading[1]), htmlHeading[2]); continue; }
      if (/^#{1,6}(?:\s|[^#\s])/.test(unquoted)) {
        const match = /^(#{1,6})\s*(.+?)\s*#*$/.exec(unquoted);
        if (match) { heading(match[1].length, match[2]); continue; }
      }
      const next = (lines[i + 1] || '').trim();
      if (/^(?:=+|-+)$/.test(next) && !line.includes('|') && !/^(?:[-*+•]|\d+[.)])\s/.test(line)) {
        heading(next.startsWith('=') ? 1 : 2, line); i++; continue;
      }
      // List labels scope like headings, colon inside bold included:
      // '- **Windows:**', '- **Downloads:**', joint '- Windows and Android:'.
      const label = /^(?:\*\*|__)(.+?)(?:\*\*|__):?$/.exec(line)
        || /^([A-Za-z][A-Za-z' ]{1,38}):$/.exec(line)
        || (/^(?:android|windows|linux|macos|mac|ios|downloads?|install|licen[cs]e|what'?s new|changes|fixes)$/i.test(line)
        || /^(?:>\s?)*(?:[-*+•]|\d+[.)])\s+(?:\*\*|__)?(?:for\s+)?(?:\*\*|__)?(?:(?:android|windows|linux|macos|mac os|mac|osx|os x|ios|iphone|ipad)(?:\s*(?:,|&|\/|\band\b)\s*(?:android|windows|linux|macos|mac os|mac|osx|os x|ios|iphone|ipad))*(?:\s+(?:only|users?))?|downloads?|licen[cs]es?|checksums?)(?:(?::(?:\*\*|__))|(?:(?:\*\*|__)?:?))$/i.test(line)
          ? [line, line] : null)
        || (/^(?:for\s+)?(?:android|windows|linux|macos|mac|ios)(?:\s+(?:only|download|install|users?))?$/i.test(line)
          || /^(?:downloads?|install(?:ation)?|licen[cs]es?|checksums?)(?:\s+(?:instructions|information|details|notes|page|links?))?$/i.test(line)
          ? [line, line] : null)
        // Bare multiword heading: every word whitelisted, never a list item,
        // so plain notes ('Download books offline') are never eaten. The
        // gate below still decides skip/platform/what's-new vs plain text.
        || (!/^(?:[-*+•]|\d+[.)])\s/.test(line) && line.split(/\s+/).length <= 5
          && !/[.!]$/.test(line)
          && line.toLowerCase().split(/\s+/).every(word =>
            /^(?:downloads?|installs?|installation|checksums?|sha-?256(?:sums)?|licen[cs]e|assets|windows|android|linux|macos|mac|ios|instructions?|verification|notes?|only|for|changes|fixes|what'?s|new|updates?|guide|steps?|and)$/.test(word))
          ? [line, line] : null);
      if (label) {
        const text = cleanOf(label[1]), low = text.toLowerCase(), plats = platformsIn(low);
        if (line.startsWith('*') || line.startsWith('_') || plats.length
            || NOTE_NOISE.test(text) || HEADING_NOISE.test(text) || WHATS_NEW.test(text)) { heading(2, text); continue; }
      }
      if (/^(?:-{3,}|\*{3,}|_{3,})$/.test(line) || /^\[[^\]]+\]:\s*\S+/.test(line)) continue;
      if (line.includes('|') && (line.startsWith('|') || line.endsWith('|')
          || line.split('|').length > 2 || /^[\s|:-]+$/.test(line))) continue;
      if (/^(?:\t| {4,})/.test(rawLine) && !/^(?:[-*+•]|\d+[.)])\s/.test(line)) continue;
      if (!stack.every(section => section.keep)) continue;
      const bullet = /^(?:>\s?)*(?:[-*+•]|\d+[.)])\s+/.test(line);
      const clean = cleanOf(line), low = clean.toLowerCase();
      if (clean.length < 3 || !/[a-z]/i.test(clean) || NOTE_NOISE.test(clean)) continue;
      if (/^(?:what'?s new|what changed|highlights?|changes|features|fixes|improvements)$/i.test(clean)) continue;
      if (/^anf books v?\d+\.\d+\.\d+\.?$/i.test(clean)) continue;
      const plats = platformsIn(low);
      if (plats.length && !plats.includes(own)) continue;
      const text = clean.replace(new RegExp(`^(?:${own}|mac os|win32):\\s+`, 'i'), '');
      if (!found.some(item => item.text === text))
        found.push({ text, bullet, whats: stack.some(section => section.whats),
          own: plats.includes(own) || stack.some(section => section.own) });
    }
    let pool = found.some(item => item.whats) ? found.filter(item => item.whats) : found;
    if (pool.some(item => item.bullet)) pool = pool.filter(item => item.bullet);
    pool = [...pool.filter(item => item.own), ...pool.filter(item => !item.own)];
    const out = [];
    for (const item of pool) {
      let text = item.text;
      if (text.length > 90) {
        let cut = 89;
        if (/[\uD800-\uDBFF]/.test(text[cut - 1])) cut--;
        text = `${text.slice(0, cut).trimEnd()}…`;
      }
      if (out.join('\n').length + (out.length ? 1 : 0) + text.length > 240) continue;
      out.push(text);
      if (out.length >= 3) break;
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
    // A second load/mount must not create a duplicate footer area, notice
    // or Later/Skip pair, nor overwrite the live handlers with closures
    // bound to a detached area (which would trap the download panel).
    if (document.querySelector('.release-check')) return;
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
    // Resolves true only when the progress panel is mounted in the host and
    // offered this asset; a load failure is reported where the user is
    // looking (inside the popup when it is open), never only behind it.
    function offer(info,host){
      if(!info?.name||!info?.size){if(downloadUi)downloadUi.panel.hidden=true;return Promise.resolve(false);}
      const load=window.ThingsUpdateDownload?Promise.resolve():new Promise((res,rej)=>{const s=document.createElement('script');s.src='vendor/update-download-ui.js';s.onload=res;s.onerror=rej;document.head.append(s);});
      return load.then(()=>{downloadUi??=window.ThingsUpdateDownload.mount({android,desktop});(host||area).append(downloadUi.panel);downloadUi.offer(info);return true;})
        .catch(()=>{const text='The in-app download panel could not load. Nothing was downloaded; tap Download now to retry.';
          const slot=host?.querySelector?.('.release-notice-error');
          if(slot){slot.textContent=text;slot.hidden=false;}else status.textContent=text;
          return false;});
    }
    let pending = false, timeout;
    function complete(info) {
      if (!pending) return;
      clearTimeout(timeout);
      pending = false;
      action.removeAttribute('aria-disabled');
      const version = typeof info === 'string' ? info : info?.version;
      status.textContent = message(current, version, info);
      // A manual check always answers in full: snooze/skip never suppress
      // the popup the user just asked for (auto/close checks still obey).
      if (version && newer(current, version)) showNotice(info, false, true);
    }
    if (android) globalThis.ThingsUpdateAndroid = complete;
    const KEY = 'thingsbook-update-notice';
    let notice;
    function finishClose() {
      if (android) { try { globalThis.ThingsBookAndroid.closeApp(); } catch {} }
      else desktop?.closeReady?.();
    }
    function showNotice(info, closing, force) {
      const version = typeof info === 'string' ? info : info?.version;
      let stored = null;
      try { stored = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch {}
      if (!force && !shouldPop(current, version, stored, Date.now())) { if (closing) finishClose(); return; }
      if (!newer(current, version)) { if (closing) finishClose(); return; }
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
        const error = document.createElement('p');
        error.className = 'release-notice-error'; error.setAttribute('role', 'status'); error.hidden = true;
        const actions = document.createElement('div');
        actions.className = 'release-notice-actions';
        const now = document.createElement('button');
        now.type = 'button'; now.className = 'primary download-now'; now.textContent = 'Download now';
        now.addEventListener('click', async () => {
          const info = notice._info; delete notice.dataset.closing; // staying open to download
          if (!info?.name || !info?.size || now.disabled) return;
          now.disabled = true;
          // Download now yields to the progress panel (pause/resume/install
          // live there); it only comes back if the panel cannot load.
          try {
            if (await offer(info, notice)) { downloadUi.start(); downloadUi.panel.focus?.(); }
            else now.disabled = false;
          } catch { now.disabled = false;
            const slot = notice.querySelector('.release-notice-error');
            slot.textContent = 'The in-app download could not start. Nothing was downloaded; tap Download now to retry.';
            slot.hidden = false; }
        });
        const later = document.createElement('button');
        later.type = 'button'; later.className = 'secondary'; later.textContent = 'Remind me later';
        const skip = document.createElement('button');
        skip.type = 'button'; skip.className = 'secondary'; skip.textContent = 'Skip version';
        const save = value => {
          try { localStorage.setItem(KEY, JSON.stringify(value)); } catch {}
          if (notice.open) notice.close(); notice.hidden = true;
          // The panel (and any download in flight) stays reachable in the
          // footer once the popup is dismissed, never trapped inside it.
          if (downloadUi?.panel.parentElement === notice) area.append(downloadUi.panel);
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
        notice.append(head, text, whatsNew, error, actions);
        document.body.append(notice);
      }
      notice.dataset.version = version;
      notice._info = info;
      if (closing) notice.dataset.closing = '1'; else delete notice.dataset.closing;
      const size = typeof info === 'object' && info?.size ? ` (${formatSize(info.size)} download${/android|iphone|ipad/i.test(navigator.userAgent) ? ' — mind mobile data' : ''})` : '';
      notice.querySelector('.release-notice-title').textContent = `AnF Books ${version}`;
      notice.querySelector('.release-notice-body').textContent = info?.name && info?.size
        ? `Downloads right here in the app${size}. Installs over your current app — do not uninstall first, or your on-device library is deleted.`
        : `AnF Books ${version} is available, but there is no in-app download for this device yet. Nothing was downloaded, and no browser was opened.`;
      const errorSlot = notice.querySelector('.release-notice-error');
      errorSlot.hidden = true; errorSlot.textContent = '';
      const list = notice.querySelector('.release-notice-whatsnew ul');
      list.textContent = '';
      const ownPlatform = android ? 'android' : desktop?.platform
        || (info?.name?.endsWith('.apk') ? 'android'
        : info?.name?.endsWith('.exe') ? 'windows'
        : info?.name?.endsWith('.tar.gz') ? 'linux'
        : info?.name?.endsWith('.dmg') ? 'macos' : '');
      const lines = briefLines(info?.notes, ownPlatform);
      for (const line of lines) {
        const li = document.createElement('li');
        li.textContent = line;
        list.append(li);
      }
      notice.querySelector('.release-notice-whatsnew').hidden = lines.length === 0;
      // No asset for this device: Download now stays visible but honestly
      // disabled, with the reason in the body above — never hidden, never
      // a browser reroute. A stale panel from an earlier offer is hidden.
      const downloadNow = notice.querySelector('.download-now');
      downloadNow.hidden = false;
      downloadNow.disabled = !(info?.name && info?.size);
      downloadNow.title = downloadNow.disabled ? 'No in-app download for this device yet' : '';
      if (downloadNow.disabled) { notice.classList.remove('yield'); if (downloadUi) downloadUi.panel.hidden = true; }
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
