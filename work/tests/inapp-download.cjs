'use strict';
// One-tap in-app download engine (Dec 28 rule), hostile-tested against a
// loopback server: redirect, pause mid-stream, Range resume, cancel deletes
// the partial, a wrong SHA-256 is discarded and never activated, unpinned
// or non-HTTPS downloads refuse, Piper pins are exact, and an archive with
// a climbing path refuses to unpack.
const assert = require('node:assert/strict');
const http = require('node:http'), crypto = require('node:crypto');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { InAppDownload, extractArchive, piperFiles, PIPER_LICENCE, sha256File } =
  require('../thingsbook-desktop/inapp-download.cjs');

const data = crypto.randomBytes(300000);
const sha = crypto.createHash('sha256').update(data).digest('hex');
const ranges = [];
let flakyServes = 0;
const server = http.createServer((req, res) => {
  if (req.url === '/redir') { res.writeHead(302, { location: '/file' }); return res.end(); }
  if (req.url === '/evil-redir') { res.writeHead(302, { location: 'http://example.com/file' }); return res.end(); }
  if (req.url === '/flaky') {
    // First full serve is corrupt (same length); the retry serves exact bytes.
    const wrong = Buffer.from(data); wrong[0] ^= 0xff;
    res.writeHead(200, { 'content-length': data.length });
    return res.end(flakyServes++ ? data : wrong);
  }
  const match = /bytes=(\d+)-/.exec(req.headers.range || '');
  const start = match ? Number(match[1]) : 0;
  ranges.push(start);
  if (start >= data.length) { res.writeHead(416); return res.end(); }
  res.writeHead(start ? 206 : 200, {
    'content-length': data.length - start,
    ...(start ? { 'content-range': `bytes ${start}-${data.length - 1}/${data.length}` } : {}),
  });
  let i = start;
  const timer = setInterval(() => {
    const chunk = data.subarray(i, i + 20000); i += chunk.length;
    res.write(chunk);
    if (i >= data.length) { clearInterval(timer); res.end(); }
  }, 10);
  req.on('close', () => clearInterval(timer));
});

async function main() {
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tb-inapp-dl-'));
  try {
    // Pause mid-download, then resume with Range and verify.
    let pausedOnce = false;
    const download = new InAppDownload({ url: base + '/redir', dest: path.join(dir, 'f.bin'),
      sha256: sha, size: data.length,
      onProgress: state => {
        if (!pausedOnce && state.state === 'downloading' && state.received >= 60000) {
          pausedOnce = true; download.pause();
        }
      } });
    await download.start();
    assert.equal(download.state, 'paused');
    assert.ok(download.received > 0 && download.received < data.length, 'partial kept: ' + download.received);
    const done = await download.start();
    assert.equal(done.state, 'done');
    assert.ok(fs.readFileSync(path.join(dir, 'f.bin')).equals(data), 'bytes exact after resume');
    assert.ok(ranges.some(range => range > 0), 'resumed with Range: ' + ranges.join(','));
    // Already verified on disk: no refetch.
    const before = ranges.length;
    assert.equal((await download.start()).state, 'done');
    assert.equal(ranges.length, before, 'verified file is not downloaded again');

    // Cancel deletes the partial and installs nothing.
    let cancelledOnce = false;
    const cancelled = new InAppDownload({ url: base + '/file', dest: path.join(dir, 'c.bin'),
      sha256: sha, size: data.length,
      onProgress: state => {
        if (!cancelledOnce && state.state === 'downloading' && state.received >= 40000) {
          cancelledOnce = true; cancelled.cancel();
        }
      } });
    await cancelled.start();
    assert.equal(cancelled.state, 'cancelled');
    assert.ok(!fs.existsSync(path.join(dir, 'c.bin.part')), 'partial deleted on cancel');
    assert.ok(!fs.existsSync(path.join(dir, 'c.bin')), 'nothing activated on cancel');
    // Restart after cancel: a fresh full fetch (Range from 0), exact bytes.
    const rangesBeforeRestart = ranges.length;
    assert.equal((await cancelled.start()).state, 'done', 'restart after cancel completes');
    assert.ok(fs.readFileSync(path.join(dir, 'c.bin')).equals(data), 'bytes exact after cancel/restart');
    assert.equal(ranges[rangesBeforeRestart], 0, 'restart after cancel fetches from the start');

    // Wrong pinned hash: discarded, error is retryable, nothing activated.
    const bad = new InAppDownload({ url: base + '/file', dest: path.join(dir, 'g.bin'),
      sha256: '0'.repeat(64), size: data.length });
    const badResult = await bad.start();
    assert.equal(badResult.state, 'error');
    assert.match(badResult.error, /SHA-256/);
    assert.ok(!fs.existsSync(path.join(dir, 'g.bin')) && !fs.existsSync(path.join(dir, 'g.bin.part')));

    // SHA error is retryable on the same object: corrupt serve discarded,
    // restart fetches again and only the verified bytes activate.
    const flaky = new InAppDownload({ url: base + '/flaky', dest: path.join(dir, 'h.bin'),
      sha256: sha, size: data.length });
    assert.equal((await flaky.start()).state, 'error', 'corrupt serve fails the SHA-256 gate');
    assert.ok(!fs.existsSync(path.join(dir, 'h.bin')), 'corrupt bytes never activated');
    assert.equal((await flaky.start()).state, 'done', 'restart after SHA error completes');
    assert.ok(fs.readFileSync(path.join(dir, 'h.bin')).equals(data), 'bytes exact after SHA retry');
    // Streaming SHA-256 over a multi-megabyte file matches the one-shot hash.
    const big = crypto.randomBytes(9 * 1024 * 1024 + 123);
    fs.writeFileSync(path.join(dir, 'big.bin'), big);
    assert.equal(await sha256File(path.join(dir, 'big.bin')),
      crypto.createHash('sha256').update(big).digest('hex'), 'streamed SHA-256 exact');

    // Redirect out of HTTPS refuses; unpinned downloads refuse up front.
    const evil = new InAppDownload({ url: base + '/evil-redir', dest: path.join(dir, 'e.bin'),
      sha256: sha, size: data.length });
    assert.equal((await evil.start()).state, 'error');
    assert.throws(() => new InAppDownload({ url: 'http://example.com/x', dest: path.join(dir, 'x'),
      sha256: sha, size: 1 }), /HTTPS/);
    assert.throws(() => new InAppDownload({ url: base + '/file', dest: path.join(dir, 'x'),
      sha256: '', size: data.length }), /SHA-256/);
    assert.throws(() => new InAppDownload({ url: base + '/file', dest: path.join(dir, 'x'),
      sha256: sha, size: 0 }), /pinned size/);

    // Piper pins: exact files, sizes and hashes; licence shown in-app.
    for (const platform of ['win32', 'linux']) {
      const files = piperFiles(platform);
      assert.equal(files.length, 3);
      for (const file of files) {
        assert.match(file.sha256, /^[0-9a-f]{64}$/);
        assert.ok(file.size > 0 && file.url.startsWith('https://'));
      }
    }
    assert.equal(piperFiles('win32').reduce((sum, f) => sum + f.size, 0), 85683415);
    assert.match(PIPER_LICENCE, /MIT-licensed/);

    // Archive extraction refuses climbing paths.
    const { spawnSync } = require('node:child_process');
    const evilDir = path.join(dir, 'evil'); fs.mkdirSync(evilDir);
    fs.writeFileSync(path.join(evilDir, 'x.txt'), 'x');
    const archive = path.join(dir, 'evil.tar');
    const made = spawnSync('tar', ['-cf', archive, '-C', dir, 'evil/x.txt', '--transform', 's|evil/x.txt|../x.txt|'],
      { encoding: 'utf8' });
    if (made.status === 0) {
      await assert.rejects(extractArchive(archive, path.join(dir, 'out')), /unsafe path/);
      assert.ok(!fs.existsSync(path.join(dir, 'x.txt')), 'nothing climbed out');
    }
    console.log('inapp-download: redirect, pause, Range resume, cancel/restart, SHA-256 gate + retry, streamed hash, pins, archive guard OK');
  } finally {
    server.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
