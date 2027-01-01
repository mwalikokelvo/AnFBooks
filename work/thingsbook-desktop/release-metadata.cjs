'use strict';
const https = require('node:https');
const ENDPOINT = 'https://api.github.com/repos/mwalikokelvo/AnFBooks/releases/latest';
const LIMIT = 128 * 1024;
const TIMEOUT = 5000;
const TAG = /^v?((?:0|[1-9]\d{0,5})\.(?:0|[1-9]\d{0,5})\.(?:0|[1-9]\d{0,5}))(?![\s\S])/;

function fetchRelease(request = https.request, timeout = TIMEOUT) {
  return new Promise(resolve => {
    let req, finished = false;
    const finish = version => {
      if (finished) return;
      finished = true;
      clearTimeout(timer);
      req?.destroy();
      resolve(version);
    };
    const timer = setTimeout(() => finish(null), timeout);
    try {
      // No Chromium session, cookies, redirects, app state or caller data.
      req = request(ENDPOINT, { method: 'GET', agent: false, headers: {
        Accept: 'application/vnd.github+json', 'User-Agent': 'AnF-Books',
        'Accept-Encoding': 'identity', 'Cache-Control': 'no-store'
      } }, res => {
        const { headers } = res;
        if (res.statusCode !== 200 || Number(headers['content-length']) > LIMIT ||
            (headers['content-encoding'] && headers['content-encoding'] !== 'identity') ||
            !/^application\/(?:json|vnd\.github\+json)(?:;|$)/i.test(headers['content-type'] || '')) return finish(null);
        let size = 0;
        const chunks = [];
        res.on('data', chunk => {
          if ((size += chunk.length) > LIMIT) finish(null);
          else chunks.push(chunk);
        });
        res.on('error', () => finish(null));
        res.on('close', () => finish(null));
        res.on('end', () => {
          try {
            finish(JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(chunks))));
          } catch { finish(null); }
        });
      });
      req.on('error', () => finish(null));
      req.end();
    } catch { finish(null); }
  });
}

function metadataHandler(isTrusted, check = readRelease) {
  let pending = false;
  return async (event, ...args) => {
    if (args.length || !isTrusted(event) ||
        !['thingsbook://library/', 'thingsbook://library/index.html'].includes(event.senderFrame.url.split('#', 1)[0]) ||
        pending) return null;
    pending = true;
    try { return await check(); } finally { pending = false; }
  };
}
async function readRelease(request, timeout) {
  const value = await fetchRelease(request, timeout);
  const tag = typeof value?.tag_name === 'string' && TAG.exec(value.tag_name);
  return value?.draft === false && value?.prerelease === false && tag ? tag[1] : null;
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
function briefNotes(raw, platform) {
  return briefLines(raw, platform).join('\n');
}
// The exact installer asset for this platform from the same latest-release
// metadata: name, size and SHA-256 digest are pinned from the response only
// after every field matches this app's own release shape. Anything else is
// no download at all, never a guessed address.
function updateAsset(value, platform) {
  const tag = typeof value?.tag_name === 'string' && TAG.exec(value.tag_name);
  if (value?.draft !== false || value?.prerelease !== false || !tag || !Array.isArray(value.assets)) return null;
  const version = tag[1];
  const name = platform === 'win32' ? `AnF-Books-Independent-${version}.exe`
    : platform === 'linux' ? `AnF-Books-Linux-${version}.tar.gz` : null;
  if (!name) return null;
  const asset = value.assets.find(item => item?.name === name);
  const digest = typeof asset?.digest === 'string' && /^sha256:([0-9a-f]{64})$/.exec(asset.digest);
  const url = `https://github.com/mwalikokelvo/AnFBooks/releases/download/v${version}/${name}`;
  if (!asset || !digest || asset.browser_download_url !== url ||
      !Number.isSafeInteger(asset.size) || asset.size <= 0 || asset.size > 512 * 1024 * 1024) return null;
  return { version, name, size: asset.size, sha256: digest[1], url, notes: briefNotes(value.body, platform) };
}
async function readUpdateAsset(platform, request, timeout) {
  return updateAsset(await fetchRelease(request, timeout), platform);
}
// One fetch answers a manual/auto check honestly in every outcome: a newer
// version with its pinned asset, a newer version with no asset for this
// device (notes still filtered for this platform, no name/size promised),
// or null when the check itself failed. Never a second fetch that could
// turn "no asset here" into a false "could not check".
function updateInfo(value, platform) {
  const tag = typeof value?.tag_name === 'string' && TAG.exec(value.tag_name);
  if (value?.draft !== false || value?.prerelease !== false || !tag) return null;
  const asset = updateAsset(value, platform);
  const info = { version: tag[1], notes: briefNotes(value.body, platform) };
  if (asset) { info.name = asset.name; info.size = asset.size; }
  return info;
}
async function readUpdateInfo(platform, request, timeout) {
  return updateInfo(await fetchRelease(request, timeout), platform);
}
module.exports = { readRelease, readUpdateAsset, updateAsset, briefNotes, briefLines,
  updateInfo, readUpdateInfo, metadataHandler };
