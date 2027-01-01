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
const PLATFORMS = ['android', 'windows', 'linux', 'macos', 'mac', 'ios'];
const normPlatform = p => p === 'mac' ? 'macos' : p;
const platformsIn = text => new Set(PLATFORMS
  .filter(p => new RegExp(`\\b${p}\\b`).test(text)).map(normPlatform));
const NOTE_NOISE = /\bsha-?256\b|\bchecksum\b|do not uninstall|smartscreen|full changelog|\.(apk|exe|dmg|appimage|tar\.gz|zip|msi)\b|^(download|install|uninstall|verify|extract|run|open)\b[^.]*\b(file|installer|app|update|folder|image)\b/i;

function briefLines(raw, platform) {
  if (typeof raw !== 'string') return [];
  const own = normPlatform((platform || '').toLowerCase());
  const ownNotes = [], genericNotes = [];
  let section = null; // null generic, 'skip', or a Set of platforms
  let fenced = false;
  for (const rawLine of raw.replace(/\r\n?/g, '\n').split('\n')) {
    const line = rawLine.trim();
    if (line.startsWith('```')) { fenced = !fenced; continue; }
    if (fenced || !line || line.startsWith('|')) continue;
    const heading = /^#{1,6}\s+(.*)$/.exec(line)?.[1]
      ?? (/^[^:]{1,40}:$/.test(line) ? line.slice(0, -1) : null);
    if (heading !== null && heading !== undefined) {
      const head = heading.toLowerCase();
      const named = platformsIn(head);
      section = /\b(download|install|checksum|sha|verify|assets)\b/.test(head)
        ? 'skip' : named.size ? named : null;
      continue;
    }
    if (section === 'skip') continue;
    const inOwnSection = section instanceof Set && own && section.has(own);
    if (section instanceof Set && !inOwnSection) continue;
    let clean = line
      .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
      .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
      .replace(/\[([^\]]+)\]\[[^\]]*\]/g, '$1')
      .replace(/https?:\/\/\S+/g, '')
      .replace(/<[^>]+>/g, '')
      .replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'")
      .replace(/^>\s?/, '')
      .replace(/^(?:[-*•]|\d+[.)])\s+/, '')
      .replace(/(\*\*|__|~~|`)/g, '')
      .replace(/(^|\s)[*_]([^*_]+)[*_](?=\s|$|[.,;:])/g, '$1$2')
      .replace(/\s+/g, ' ')
      .trim();
    if (!clean || NOTE_NOISE.test(clean)) continue;
    // "Android: faster sync" is that platform's line; strip its label.
    const labelled = /^([a-z]+):\s+(.+)$/i.exec(clean);
    let lineOwn = inOwnSection;
    if (labelled && PLATFORMS.includes(labelled[1].toLowerCase())) {
      if (normPlatform(labelled[1].toLowerCase()) !== own) continue;
      clean = labelled[2].trim();
      lineOwn = true;
    } else {
      const named = platformsIn(clean.toLowerCase());
      if (named.size && own && !named.has(own)) continue;
      if (named.size && !own) continue; // server: never guess a platform
      if (named.has(own)) lineOwn = true;
    }
    if (clean.length > 90) clean = `${clean.slice(0, 89).trimEnd()}…`;
    (lineOwn ? ownNotes : genericNotes).push(clean);
  }
  const out = [];
  for (const note of [...ownNotes, ...genericNotes]) {
    if (out.join(' ').length + note.length > 240) break;
    out.push(note);
    if (out.length >= 3) break;
  }
  return out;
}
function briefNotes(raw, platform) {
  const own = platform === 'win32' ? 'windows'
    : platform === 'darwin' ? 'macos' : platform;
  return briefLines(raw, own).join('\n');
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
module.exports = { readRelease, readUpdateAsset, updateAsset, briefNotes, metadataHandler };
