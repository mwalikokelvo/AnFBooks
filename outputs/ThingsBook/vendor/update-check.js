'use strict';
/* Auto-update popup: launch + every 6h, one GET to this repo's latest
   release; no telemetry, failures silent, reading never blocked. Newer
   version pops once: Update now (tap-only, SHA-256 verified vs sums asset),
   Later (24h snooze), Skip. Version truth: preload / app-version meta. */
const ThingsUpdate = (() => {
  const API = 'https://api.github.com/repos/mwalikokelvo/AnFBooks/releases/latest';
  const PREFS_KEY = 'anfbooks-update-prefs';
  const CHECK_MS = 6 * 60 * 60 * 1000, SNOOZE_MS = 24 * 60 * 60 * 1000;
  function parseSemver(value) {
    const m = /^v?(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?(?:\+[0-9A-Za-z.-]+)?$/.exec(String(value || '').trim());
    if (!m) return null;
    return { nums: [Number(m[1]), Number(m[2]), Number(m[3])], pre: m[4] ? m[4].split('.') : null,
             text: `${m[1]}.${m[2]}.${m[3]}${m[4] ? '-' + m[4] : ''}` };
  }
  function compareSemver(a, b) {
    const x = parseSemver(a), y = parseSemver(b);
    if (!x || !y) return null;
    for (let i = 0; i < 3; i++) if (x.nums[i] !== y.nums[i]) return x.nums[i] < y.nums[i] ? -1 : 1;
    if (!x.pre && !y.pre) return 0;
    if (!x.pre) return 1;
    if (!y.pre) return -1;
    for (let i = 0; i < Math.max(x.pre.length, y.pre.length); i++) {
      if (x.pre[i] === undefined) return -1;
      if (y.pre[i] === undefined) return 1;
      const xn = /^\d+$/.test(x.pre[i]), yn = /^\d+$/.test(y.pre[i]);
      if (xn && yn) { if (Number(x.pre[i]) !== Number(y.pre[i])) return Number(x.pre[i]) < Number(y.pre[i]) ? -1 : 1; }
      else if (xn !== yn) return xn ? -1 : 1;
      else if (x.pre[i] !== y.pre[i]) return x.pre[i] < y.pre[i] ? -1 : 1;
    }
    return 0;
  }
  const ASSET_PATTERNS = { android: /Android[^/]*\.apk$/i,
    windows: /(?:Independent[^/]*)?\.exe$/i, linux: /Linux[^/]*\.tar\.gz$/i };
  const ownDownload = url => typeof url === 'string' &&
    url.startsWith('https://github.com/mwalikokelvo/AnFBooks/releases/download/');
  function pickAsset(assets, platform) {
    if (!Array.isArray(assets)) return null;
    const pattern = ASSET_PATTERNS[platform];
    if (!pattern) return null;
    return assets.find(a => a && typeof a.name === 'string' && pattern.test(a.name) && ownDownload(a.browser_download_url)) || null;
  }
  function pickSums(assets) {
    if (!Array.isArray(assets)) return null;
    return assets.find(a => a && /SHA256SUMS\.txt$/i.test(a.name || '') && ownDownload(a.browser_download_url)) || null;
  }
  function truncateNotes(body, limit = 600) {
    const text = String(body || '').replace(/<[^>]*>/g, ' ')
      .replace(/[#>*_`[\]()!]/g, '').replace(/\s+/g, ' ').trim();
    return text.length > limit ? text.slice(0, limit - 1).trimEnd() + '…' : text;
  }
  function parseSums(text) {
    const sums = {};
    for (const line of String(text || '').split(/\r?\n/)) {
      const m = /^([0-9a-fA-F]{64})[ \t]+\*?(.+?)\s*$/.exec(line.trim());
      if (m) sums[m[2].split('/').pop()] = m[1].toLowerCase();
    }
    return sums;
  }
  async function sha256Hex(bytes, subtle) {
    const cryptoApi = subtle || globalThis.crypto?.subtle;
    if (!cryptoApi) throw new Error('checksum-unavailable');
    const digest = await cryptoApi.digest('SHA-256', bytes);
    return [...new Uint8Array(digest)].map(b => b.toString(16).padStart(2, '0')).join('');
  }
  function decide({ current, release, prefs = {}, now = Date.now(), platform = 'web' } = {}) {
    const no = reason => ({ show: false, reason });
    if (!parseSemver(current) || !release || typeof release !== 'object') return no('malformed');
    if (release.draft || release.prerelease) return no('not-a-release');
    const version = parseSemver(release.tag_name);
    if (!version) return no('malformed');
    const cmp = compareSemver(version.text, current);
    if (cmp === null || cmp <= 0) return no(cmp === 0 ? 'equal' : 'older');
    if (prefs.skipped === version.text) return no('skipped');
    if (prefs.snoozeVersion === version.text && Number(prefs.snoozeUntil) > now) return no('snoozed');
    return { show: true, version: version.text, publishedAt: release.published_at || null,
             notes: truncateNotes(release.body), asset: pickAsset(release.assets, platform),
             sums: pickSums(release.assets) };
  }
  async function check({ fetchFn = globalThis.fetch, current, prefs, now, platform } = {}) {
    try {
      const response = await fetchFn(API, { headers: { Accept: 'application/vnd.github+json' } });
      if (!response || !response.ok) return { show: false, reason: 'unavailable' };
      return decide({ current, release: await response.json(), prefs, now, platform });
    } catch { return { show: false, reason: 'offline' }; }
  }
  /* Tap-only download, real-byte progress; SHA-256 must match the sums
     file before bytes return for install/open. Mismatch blocks. */
  async function downloadAndVerify({ fetchFn = globalThis.fetch, asset, sums, onProgress, subtle } = {}) {
    if (!asset || !ownDownload(asset.browser_download_url)) throw new Error('no-asset');
    if (!sums || !ownDownload(sums.browser_download_url)) throw new Error('no-sums');
    const sumsResponse = await fetchFn(sums.browser_download_url);
    if (!sumsResponse || !sumsResponse.ok) throw new Error('no-sums');
    const expected = parseSums(await sumsResponse.text())[asset.name];
    if (!expected) throw new Error('no-sums-entry');
    const response = await fetchFn(asset.browser_download_url);
    if (!response || !response.ok || !response.body) throw new Error('download-failed');
    const total = Number(response.headers?.get?.('content-length')) || Number(asset.size) || 0;
    const chunks = []; let received = 0;
    const reader = response.body.getReader();
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      chunks.push(value); received += value.byteLength;
      if (onProgress) onProgress(received, total);
    }
    const bytes = new Uint8Array(received); let offset = 0;
    for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
    const actual = await sha256Hex(bytes, subtle);
    if (actual !== expected) throw new Error('checksum-mismatch');
    return { bytes, sha256: actual, name: asset.name };
  }
  function currentVersion() {
    return globalThis.ThingsBookDesktop?.version ||
      document.querySelector('meta[name="app-version"]')?.content || '';
  }
  function platform() {
    if (globalThis.ThingsBookAndroid) return 'android';
    const desktop = globalThis.ThingsBookDesktop?.platform;
    if (desktop === 'win32') return 'windows';
    if (desktop === 'linux') return 'linux';
    if (/Android/i.test(navigator.userAgent || '')) return 'android';
    if (/Windows/i.test(navigator.userAgent || '')) return 'windows';
    if (/Linux/i.test(navigator.userAgent || '')) return 'linux';
    return 'web';
  }
  function loadPrefs() { try { return JSON.parse(localStorage.getItem(PREFS_KEY)) || {}; } catch { return {}; } }
  function savePrefs(prefs) {
    try { localStorage.setItem(PREFS_KEY, JSON.stringify(prefs)); } catch { /* popup may repeat; reading unaffected */ }
  }
  const shownThisSession = new Set();
  let panel = null;
  function closePanel() { if (panel) { panel.remove(); panel = null; } }
  function sizeText(bytes) {
    return !bytes ? '' : bytes < 1048576 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1048576).toFixed(1)} MB`;
  }
  function showPanel(result) {
    closePanel();
    const make = (tag, cls, text) => { const n = document.createElement(tag);
      if (cls) n.className = cls; if (text !== undefined) n.textContent = text; return n; };
    panel = make('section', 'update-panel');
    panel.setAttribute('role', 'dialog');
    panel.setAttribute('aria-label', `AnF Books ${result.version} is available`);
    const date = result.publishedAt ? new Date(result.publishedAt) : null;
    const meta = [`Version ${result.version}`,
      date && !Number.isNaN(date) ? date.toLocaleDateString() : '',
      result.asset ? sizeText(result.asset.size) : ''].filter(Boolean).join(' · ');
    panel.append(make('p', 'eyebrow', 'UPDATE AVAILABLE'), make('h2', '', 'A new AnF Books is ready'),
      make('p', 'update-meta', meta));
    if (result.notes) panel.append(make('p', 'update-notes', result.notes));
    const status = make('p', 'update-status'); status.setAttribute('aria-live', 'polite');
    const bar = make('progress', 'update-progress'); bar.max = 100; bar.value = 0; bar.hidden = true;
    const actions = make('div', 'update-actions');
    const update = make('button', 'primary', result.asset ? 'Update now' : 'Reload to update');
    const later = make('button', 'secondary', 'Later');
    const skip = make('button', 'text-button', 'Skip this version');
    update.type = later.type = skip.type = 'button';
    later.onclick = () => { const prefs = loadPrefs();
      savePrefs({ ...prefs, snoozeVersion: result.version, snoozeUntil: Date.now() + SNOOZE_MS }); closePanel(); };
    skip.onclick = () => { savePrefs({ ...loadPrefs(), skipped: result.version }); closePanel(); };
    update.onclick = async () => {
      if (!result.asset) { location.reload(); return; }
      update.disabled = later.disabled = skip.disabled = true;
      bar.hidden = false; status.textContent = 'Downloading…';
      try {
        const { bytes, sha256, name } = await downloadAndVerify({ asset: result.asset, sums: result.sums,
          onProgress: (got, total) => { if (total) { bar.value = Math.round(got / total * 100);
            status.textContent = `Downloading… ${sizeText(got)} of ${sizeText(total)}`; } } });
        status.textContent = 'Checksum verified. Opening the update…';
        await handOff(name, bytes, sha256);
        status.textContent = platform() === 'android'
          ? 'Android will ask you to confirm. It installs over this app — your library stays.'
          : 'Update saved to Downloads and opened. Your library stays where it is.';
        later.disabled = false; later.textContent = 'Close';
        later.onclick = closePanel;
      } catch (error) {
        bar.hidden = true;
        status.textContent = error?.message === 'checksum-mismatch'
          ? 'Checksum mismatch — nothing was installed. Try again later.'
          : 'Download or verification failed — nothing was installed. Check your connection and retry.';
        update.disabled = later.disabled = skip.disabled = false;
      }
    };
    actions.append(update, later, skip);
    panel.append(status, bar, actions);
    document.body.append(panel);
  }
  // Verified bytes only, after the tap: Android installs over the existing
  // app (never uninstall), desktop saves + opens, web downloads the file.
  async function handOff(name, bytes, sha256) {
    if (globalThis.ThingsBookAndroid?.beginUpdateInstall) {
      const bridge = globalThis.ThingsBookAndroid;
      if (!bridge.beginUpdateInstall(name, bytes.byteLength, sha256)) throw new Error('install-refused');
      try {
        for (let i = 0; i < bytes.byteLength; i += 98304) {
          let binary = '';
          const slice = bytes.subarray(i, i + 98304);
          for (let j = 0; j < slice.length; j += 32768)
            binary += String.fromCharCode(...slice.subarray(j, j + 32768));
          if (!bridge.writeUpdateChunk(btoa(binary))) throw new Error('install-refused');
        }
        if (!bridge.finishUpdateInstall()) throw new Error('install-refused');
      } catch (error) { bridge.cancelUpdateInstall?.(); throw error; }
      return;
    }
    if (globalThis.ThingsBookDesktop?.saveUpdate) {
      await globalThis.ThingsBookDesktop.saveUpdate(name, bytes, sha256);
      return;
    }
    const url = URL.createObjectURL(new Blob([bytes], { type: 'application/octet-stream' }));
    const a = document.createElement('a'); a.href = url; a.download = name;
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  }
  async function runCheck() {
    const result = await check({ current: currentVersion(), prefs: loadPrefs(), platform: platform() });
    if (result.show && !shownThisSession.has(result.version)) {
      shownThisSession.add(result.version);
      showPanel(result);
    }
    return result;
  }
  function start() {
    setTimeout(function tick() { runCheck().catch(() => {}); setTimeout(tick, CHECK_MS); }, 3000);
  }
  if (typeof document !== 'undefined' && typeof module === 'undefined') {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
    else start();
  }
  return Object.freeze({ parseSemver, compareSemver, pickAsset, pickSums, truncateNotes, parseSums,
    sha256Hex, decide, check, downloadAndVerify, runCheck, showPanel, API, PREFS_KEY, CHECK_MS, SNOOZE_MS });
})();
if (typeof module !== 'undefined') module.exports = ThingsUpdate;
