'use strict';
const https = require('node:https');
const ENDPOINT = 'https://api.github.com/repos/mwalikokelvo/AnFBooks/releases/latest';
const LIMIT = 128 * 1024;
const TIMEOUT = 5000;
const TAG = /^v?((?:0|[1-9]\d{0,5})\.(?:0|[1-9]\d{0,5})\.(?:0|[1-9]\d{0,5}))(?![\s\S])/;

function readRelease(request = https.request, timeout = TIMEOUT) {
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
            const value = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(chunks)));
            const tag = typeof value?.tag_name === 'string' && TAG.exec(value.tag_name);
            finish(value?.draft === false && value?.prerelease === false && tag ? tag[1] : null);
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
module.exports = { readRelease, metadataHandler };
