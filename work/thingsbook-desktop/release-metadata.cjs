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
const NOTE_NOISE = /\bsha-?256(sums)?\b|\bchecksums?\b|do not uninstall|smartscreen|full changelog|\.(apk|exe|dmg|appimage|tar\.gz|zip|msi)\b|^(download|install|uninstall|verify|extract)\b[^.]*\b(file|installer)\b|^(run|open)\b[^.]*\b(installer|file)\b|^[0-9a-f]{64}$/i;
const SKIP_HEAD = /\b(downloads?|installs?|installation|checksums?|sha-?256(sums)?|sha|verify|assets|licen[cs]e)\b/;

function briefLines(raw, platform) {
  if (typeof raw !== 'string') return [];
  const own = normPlatform((platform || '').toLowerCase());
  const ownNotes = [], genericNotes = [];
  // Section state with heading level: a deeper generic subheading
  // keeps its parent section; a skipped (download) section stays
  // skipped through subheadings until a same/shallower heading.
  let section = null, sectionLevel = 0; // null generic, 'skip', Set
  let fenced = false;
  const lines = raw.replace(/\r\n?/g, '\n').split('\n');
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (/^(```|~~~)/.test(line)) { fenced = !fenced; continue; }
    if (fenced || !line || line.startsWith('|')) continue;
    if (/^([-*_])(\s*\1){2,}$/.test(line)) continue; // rule
    const bare = line.replace(/^(?:>\s?)+/, '');
    let heading = null, level = 2;
    const atx = /^(#{1,6})\s*(.+?)\s*#*$/.exec(bare);
    const bold = /^(?:\*\*|__)(.+?)(?:\*\*|__):?$/.exec(bare);
    const label = /^([A-Za-z][^:]{1,40}):$/.exec(bare);
    const bareLabel = PLATFORMS.includes(bare.toLowerCase())
      || /^(downloads?|installs?|checksums?|sha256sums|licen[cs]e|assets|what'?s new|changes|fixes)$/i.test(bare)
    || (!/^([-*+]|\d+[.)])\s/.test(bare) && bare.split(' ').length <= 5 && !/[.!]$/.test(bare)
        && bare.toLowerCase().split(' ').every(w =>
            /^(downloads?|installs?|installation|checksums?|sha-?256(sums)?|licen[cs]e|assets|windows|android|linux|macos|mac|ios|instructions?|verification|notes?|only|for|changes|fixes|what'?s|new|updates?|guide|steps?|and)$/.test(w))
        && (SKIP_HEAD.test(bare.toLowerCase())
            || platformsIn(bare.toLowerCase()).size > 0))
      ? bare : null;
    if (atx && /[A-Za-z]/.test(atx[2])) { heading = atx[2]; level = atx[1].length; }
    else if (i + 1 < lines.length && /^\s*(=+|-+)\s*$/.test(lines[i + 1])
        && !/^(?:[-*+]|\d+[.)])\s/.test(bare)) {
      heading = bare; level = lines[i + 1].trim().startsWith('=') ? 1 : 2; i++;
    }
    else if (bold && bold[1].length <= 60) heading = bold[1];
    else if (label && label[1].split(/\s+/).length <= 5) heading = label[1];
    else if (bareLabel) heading = bareLabel;
    if (heading !== null) {
      const head = heading.toLowerCase();
      const named = platformsIn(head);
      if (section === 'skip' && level > sectionLevel) continue;
      if (SKIP_HEAD.test(head) && !/\b(improvements?|fixes|changes)\b/.test(head)) {
        section = 'skip'; sectionLevel = level;
      } else if (named.size) { section = named; sectionLevel = level; }
      else if (level <= sectionLevel || section === null) {
        section = null; sectionLevel = level;
      } // deeper generic subheading keeps the parent section
      continue;
    }
    if (section === 'skip') continue;
    const inOwnSection = section instanceof Set && !!own && section.has(own);
    if (section instanceof Set && !inOwnSection) continue;
    let clean = line
      .replace(/<!--.*?-->/g, '')
      .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
      .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
      .replace(/\[([^\]]+)\]\[[^\]]*\]/g, '$1')
      .replace(/https?:\/\/\S+/g, '').replace(/\bwww\.\S+/g, '')
      .replace(/<[^>]+>/g, '')
      .replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'")
      .replace(/^>\s?/, '')
      .replace(/^(?:[-*•]|\d+[.)])\s+/, '')
      .replace(/^\[[ xX]\]\s+/, '')
      .replace(/(\*\*|__|~~|`)/g, '')
      .replace(/(^|\s)[*_]([^*_]+)[*_](?=\s|$|[.,;:])/g, '$1$2')
      .replace(/\s+/g, ' ')
      .trim();
    if (!clean || NOTE_NOISE.test(clean) || /^\[[^\]]+\]:/.test(clean)) continue;
    const labelled = /^(?:for )?([a-z]+)(?: only)?:\s+(.+)$/i.exec(clean);
    let lineOwn = inOwnSection;
    if (labelled && PLATFORMS.includes(labelled[1].toLowerCase())) {
      if (normPlatform(labelled[1].toLowerCase()) !== own) continue;
      clean = labelled[2].trim();
      lineOwn = true;
    } else {
      const named = platformsIn(clean.toLowerCase());
      if (named.size && !named.has(own)) continue;
      if (named.has(own)) lineOwn = true;
    }
    if (clean.length > 90) clean = `${clean.slice(0, 89).trimEnd()}…`;
    const bucket = lineOwn ? ownNotes : genericNotes;
    if (!bucket.includes(clean)) bucket.push(clean);
  }
  const out = [];
  for (const note of [...ownNotes, ...genericNotes]) {
    if (out.length >= 3) break;
    if (out.join(' ').length + note.length > 240) continue; // short later fits
    if (!out.includes(note)) out.push(note);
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
async function readUpdateInfo(platform, request, timeout) {
  const value = await fetchRelease(request, timeout);
  const tag = typeof value?.tag_name === 'string' && TAG.exec(value.tag_name);
  if (value?.draft !== false || value?.prerelease !== false || !tag) return null;
  const asset = updateAsset(value, platform);
  if (asset) return { version: asset.version, size: asset.size,
    name: asset.name, notes: asset.notes };
  // Newer release, no verified file for this platform: named honestly.
  return { version: tag[1], notes: briefNotes(value.body, platform) };
}
module.exports = { readRelease, readUpdateAsset, readUpdateInfo, updateAsset, briefNotes, metadataHandler };
