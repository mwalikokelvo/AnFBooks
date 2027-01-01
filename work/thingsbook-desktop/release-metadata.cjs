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
function briefNotes(raw) {
  if (typeof raw !== 'string') return '';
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
  return out.join('\n');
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
  return { version, name, size: asset.size, sha256: digest[1], url, notes: briefNotes(value.body) };
}
async function readUpdateAsset(platform, request, timeout) {
  return updateAsset(await fetchRelease(request, timeout), platform);
}
module.exports = { readRelease, readUpdateAsset, updateAsset, briefNotes, metadataHandler };
