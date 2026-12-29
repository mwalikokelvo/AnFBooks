'use strict';
// One-tap in-app downloads (user rule, Dec 28): a download starts inside the
// app and stays there — progress, pause, resume, cancel, retry, size and
// SHA-256 verification, then activation. The source host may be a CDN under
// the hood; the user is never sent to a browser or a download page.
// Pure Node (no Electron) so the engine is unit-testable against a local
// server. Callers pin the exact URL, size and SHA-256; this module refuses
// anything else, follows only HTTPS redirects (plain HTTP is accepted only
// for a loopback test server), resumes with Range, and never activates a
// file whose hash does not match.
const fs = require('node:fs');
const path = require('node:path');
const https = require('node:https');
const http = require('node:http');
const crypto = require('node:crypto');
const { spawn } = require('node:child_process');

const MAX_REDIRECTS = 5;

function isLoopback(hostname) {
  return hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '::1';
}
function allowedUrl(value) {
  let url;
  try { url = new URL(value); } catch { return null; }
  if (url.username || url.password) return null;
  if (url.protocol === 'https:') return url;
  if (url.protocol === 'http:' && isLoopback(url.hostname)) return url;
  return null;
}
function sha256File(file) {
  return new Promise((resolve, reject) => {
    const hash = crypto.createHash('sha256');
    const stream = fs.createReadStream(file);
    stream.on('data', chunk => hash.update(chunk));
    stream.on('error', reject);
    stream.on('end', () => resolve(hash.digest('hex')));
  });
}
function fileSize(file) {
  try { const stat = fs.statSync(file); return stat.isFile() ? stat.size : 0; } catch { return 0; }
}

class InAppDownload {
  constructor({ url, dest, sha256, size, label, onProgress } = {}) {
    if (!allowedUrl(url)) throw new Error('Download address is not an allowed HTTPS address.');
    if (typeof dest !== 'string' || !dest) throw new Error('Download destination is missing.');
    if (!/^[0-9a-f]{64}$/.test(sha256 || '')) throw new Error('Download has no pinned SHA-256; refusing to fetch it unverified.');
    if (!Number.isSafeInteger(size) || size <= 0) throw new Error('Download has no pinned size; refusing to fetch it unverified.');
    this.url = url; this.dest = dest; this.part = dest + '.part';
    this.sha256 = sha256; this.size = size; this.label = label || path.basename(dest);
    this.onProgress = typeof onProgress === 'function' ? onProgress : () => {};
    this.state = 'idle'; this.received = 0; this.error = null;
    this.req = null; this.generation = 0;
  }
  snapshot() {
    return { state: this.state, label: this.label, received: this.received, total: this.size,
      percent: this.size ? Math.min(100, Math.floor(this.received * 100 / this.size)) : 0,
      error: this.error };
  }
  emit() { try { this.onProgress(this.snapshot()); } catch { /* listener gone */ } }
  setState(state, error) { this.state = state; this.error = error || null; this.emit(); }

  async start() {
    if (this.state === 'downloading' || this.state === 'verifying') return this.snapshot();
    const generation = ++this.generation;
    this.error = null;
    fs.mkdirSync(path.dirname(this.dest), { recursive: true });
    // Already downloaded and verified in an earlier session: activate as-is.
    if (fileSize(this.dest) === this.size && await sha256File(this.dest).catch(() => '') === this.sha256) {
      this.received = this.size; this.setState('done'); return this.snapshot();
    }
    this.received = Math.min(fileSize(this.part), this.size);
    if (this.received === this.size) return this.verify(generation);
    this.setState('downloading');
    try {
      await this.fetchFrom(this.url, 0, generation);
    } catch (error) {
      if (generation !== this.generation) return this.snapshot(); // paused/cancelled
      this.setState('error', error.message || 'Download failed. Check the connection and retry.');
      return this.snapshot();
    }
    if (generation !== this.generation) return this.snapshot();
    return this.verify(generation);
  }
  fetchFrom(url, redirects, generation) {
    return new Promise((resolve, reject) => {
      const parsed = allowedUrl(url);
      if (!parsed) return reject(new Error('Download was redirected somewhere not allowed; nothing was installed.'));
      const offset = this.received;
      const headers = { 'User-Agent': 'AnF-Books', 'Accept-Encoding': 'identity' };
      if (offset > 0) headers.Range = `bytes=${offset}-`;
      const transport = parsed.protocol === 'https:' ? https : http;
      const req = transport.request(parsed, { method: 'GET', agent: false, headers }, res => {
        if ([301, 302, 303, 307, 308].includes(res.statusCode)) {
          res.resume();
          if (redirects >= MAX_REDIRECTS || !res.headers.location)
            return reject(new Error('Download redirected too many times; nothing was installed.'));
          const next = new URL(res.headers.location, parsed).toString();
          return resolve(this.fetchFrom(next, redirects + 1, generation));
        }
        if (res.statusCode === 416 && offset === this.size) { res.resume(); return resolve(); }
        if (res.statusCode !== 200 && res.statusCode !== 206) {
          res.resume();
          return reject(new Error(res.statusCode === 401 || res.statusCode === 403
            ? 'The source refused this download (sign-in or licence acceptance may be required there). Nothing was installed.'
            : `Download failed (HTTP ${res.statusCode}). Retry when the connection is back.`));
        }
        let append = offset > 0 && res.statusCode === 206;
        if (append) {
          const range = /^bytes (\d+)-(\d+)\/(\d+)$/.exec(res.headers['content-range'] || '');
          if (!range || Number(range[1]) !== offset || Number(range[3]) !== this.size) append = false;
        }
        if (!append) this.received = 0;
        // Synchronous writes: a pause must leave a .part file whose size is
        // exactly the resume offset, with nothing buffered in memory.
        const fd = fs.openSync(this.part, append ? 'a' : 'w');
        let failed = null, closed = false;
        const close = () => { if (!closed) { closed = true; try { fs.closeSync(fd); } catch { /* gone */ } } };
        res.on('data', chunk => {
          if (this.received + chunk.length > this.size) { failed = new Error('Download was larger than its pinned size; discarded.'); req.destroy(); return; }
          try { fs.writeSync(fd, chunk); } catch (error) { failed = error; req.destroy(); return; }
          this.received += chunk.length;
          this.emit();
        });
        res.on('error', error => { close(); reject(failed || error); });
        res.on('close', close);
        res.on('end', () => { close();
          if (failed) return reject(failed);
          if (this.received !== this.size)
            return reject(new Error('Download stopped early. Resume to continue from where it stopped.'));
          resolve();
        });
      });
      this.req = req;
      req.on('error', error => {
        if (generation !== this.generation) return resolve(); // pause/cancel destroys the socket
        reject(error);
      });
      req.end();
    });
  }
  async verify(generation) {
    this.setState('verifying');
    const digest = await sha256File(this.part).catch(() => '');
    if (generation !== this.generation) return this.snapshot();
    if (digest !== this.sha256 || fileSize(this.part) !== this.size) {
      try { fs.rmSync(this.part, { force: true }); } catch { /* already gone */ }
      this.received = 0;
      this.setState('error', 'Downloaded file did not match its pinned SHA-256, so it was discarded and nothing was installed. Retry the download.');
      return this.snapshot();
    }
    fs.renameSync(this.part, this.dest);
    this.received = this.size;
    this.setState('done');
    return this.snapshot();
  }
  pause() {
    if (this.state !== 'downloading') return this.snapshot();
    this.generation++;
    if (this.req) this.req.destroy();
    this.received = Math.min(fileSize(this.part), this.size);
    this.setState('paused');
    return this.snapshot();
  }
  cancel() {
    this.generation++;
    if (this.req) this.req.destroy();
    try { fs.rmSync(this.part, { force: true }); } catch { /* already gone */ }
    this.received = 0;
    this.setState('cancelled');
    return this.snapshot();
  }
}

// Extract a pinned, hash-verified archive with the system tar (present on
// Windows 10+ and Linux). Entry names are listed first and anything that
// could climb out of the destination refuses the whole archive.
function extractArchive(archive, destDir) {
  const run = args => new Promise((resolve, reject) => {
    const child = spawn('tar', args, { windowsHide: true });
    let out = '', err = '';
    child.stdout.on('data', chunk => { out += chunk; if (out.length > 4 * 1024 * 1024) child.kill(); });
    child.stderr.on('data', chunk => { err += chunk; });
    child.on('error', () => reject(new Error('The system archive tool (tar) is not available, so the download cannot be unpacked here.')));
    child.on('close', code => code === 0 ? resolve(out) : reject(new Error('Unpacking the verified download failed. ' + err.trim().slice(0, 200))));
  });
  return (async () => {
    const listing = await run(['-tf', archive]);
    for (const entry of listing.split(/\r?\n/).filter(Boolean)) {
      const name = entry.replace(/\\/g, '/');
      if (name.startsWith('/') || /^[A-Za-z]:/.test(name) || name.split('/').includes('..'))
        throw new Error('The verified archive contains an unsafe path; nothing was unpacked.');
    }
    fs.mkdirSync(destDir, { recursive: true });
    await run(['-xf', archive, '-C', destDir]);
  })();
}

// The free Piper voice, pinned: engine archive per platform plus the default
// voice model. Hashes measured from the official releases on 2026-12-28
// (rhasspy/piper 2023.11.14-2; rhasspy/piper-voices en_US-lessac-medium).
// Engine and voices are MIT-licensed; the licence is shown in the app.
const PIPER_VERSION = '2023.11.14-2';
function piperFiles(platform) {
  const engine = platform === 'win32'
    ? { name: 'piper_windows_amd64.zip', size: 22477236,
        sha256: 'f3c58906402b24f3a96d92145f58acba6d86c9b5db896d207f78dc80811efcea' }
    : { name: 'piper_linux_x86_64.tar.gz', size: 26460462,
        sha256: 'a50cb45f355b7af1f6d758c1b360717877ba0a398cc8cbe6d2a7a3a26e225992' };
  return [
    { ...engine, label: 'Piper voice engine', archive: true,
      url: `https://github.com/rhasspy/piper/releases/download/${PIPER_VERSION}/${engine.name}` },
    { name: 'en_US-lessac-medium.onnx', label: 'Lessac voice model', size: 63201294,
      sha256: '5efe09e69902187827af646e1a6e9d269dee769f9877d17b16b1b46eeaaf019f',
      url: 'https://huggingface.co/rhasspy/piper-voices/resolve/main/en/en_US/lessac/medium/en_US-lessac-medium.onnx' },
    { name: 'en_US-lessac-medium.onnx.json', label: 'Lessac voice settings', size: 4885,
      sha256: 'efe19c417bed055f2d69908248c6ba650fa135bc868b0e6abb3da181dab690a0',
      url: 'https://huggingface.co/rhasspy/piper-voices/resolve/main/en/en_US/lessac/medium/en_US-lessac-medium.onnx.json' },
  ];
}
const PIPER_LICENCE = 'Piper engine and the Lessac voice are MIT-licensed (rhasspy/piper, rhasspy/piper-voices). '
  + 'They download into this app only, work offline, and send nothing anywhere.';

module.exports = { InAppDownload, extractArchive, piperFiles, PIPER_LICENCE, PIPER_VERSION, sha256File, allowedUrl };
