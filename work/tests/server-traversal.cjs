// outputs/ThingsBook/server.py must serve only the app's static UI. A route such as
// /vendor/../.env (or its percent-encoded forms) used to pass the allowlist on its
// /vendor/ prefix and then be resolved by the file handler, handing out any file
// under the app folder; /vendor/ also produced a directory listing. The server is
// started here against a fixture copy with a planted .env, a dotfile inside vendor/,
// a secret outside the served root and symlinks pointing at both, and every escape
// must 404 without leaking the secret while normal assets still serve.
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const {spawn} = require('node:child_process');
const PORT = 8772;
const SECRET = 'planted-secret-must-not-leak';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'anfbooks-server-'));
const root = path.join(tmp, 'app');
for (const dir of ['vendor', 'cmaps', 'wasm', 'standard_fonts']) fs.mkdirSync(path.join(root, dir), {recursive: true});
fs.copyFileSync(path.resolve(__dirname, '../../outputs/ThingsBook/server.py'), path.join(root, 'server.py'));
for (const file of ['index.html', 'app.js', 'style.css', 'reader.js', 'reader.css', 'pdf.worker.mjs'])
  fs.writeFileSync(path.join(root, file), `fixture ${file}`);
fs.writeFileSync(path.join(root, '.env'), SECRET);
fs.writeFileSync(path.join(root, 'vendor', 'ok.js'), 'fixture vendor/ok.js');
fs.writeFileSync(path.join(root, 'vendor', '.hidden'), SECRET);
fs.writeFileSync(path.join(root, 'cmaps', 'x.bcmap'), 'fixture cmaps/x.bcmap');
fs.writeFileSync(path.join(tmp, 'outside.txt'), SECRET);
let symlinks = true;
try {
  fs.symlinkSync(path.join(tmp, 'outside.txt'), path.join(root, 'vendor', 'escape.txt'));
  fs.symlinkSync(root, path.join(root, 'vendor', 'back'), 'junction');
  fs.symlinkSync('loop.js', path.join(root, 'vendor', 'loop.js'));
} catch { symlinks = false; } // Windows without the symlink privilege: those cases are skipped

const code = `import sys\nsys.path.insert(0, sys.argv[1]); import server\nfrom http.server import ThreadingHTTPServer\nThreadingHTTPServer(('127.0.0.1', ${PORT}), server.Handler).serve_forever()`;
const request = (route, method = 'GET') => new Promise((resolve, reject) => {
  const req = http.request({host: '127.0.0.1', port: PORT, path: route, method, timeout: 3000}, res => {
    let body = ''; res.setEncoding('utf8'); res.on('data', c => body += c);
    res.on('end', () => resolve({status: res.statusCode, body}));
  });
  req.on('error', reject); req.end();
});

(async () => {
  const proc = spawn(process.platform === 'win32' ? 'python' : 'python3', ['-c', code, root], {stdio: 'ignore'});
  try {
    let ready = false;
    for (let i = 0; i < 50 && !ready; i++) { try { await request('/'); ready = true; } catch { await new Promise(r => setTimeout(r, 100)); } }
    assert(ready, 'server started');

    // Normal serving still works, including a query string and an encoded name.
    for (const route of ['/', '/index.html', '/app.js', '/app.js?v=1', '/style.css', '/reader.js',
                         '/pdf.worker.mjs', '/vendor/ok.js', '/vendor/%6fk.js', '/cmaps/x.bcmap']) {
      const res = await request(route);
      assert.equal(res.status, 200, `${route} must still serve`);
      assert(!res.body.includes(SECRET), route);
    }
    assert.equal((await request('/app.js', 'HEAD')).status, 200, 'HEAD on an app file');

    // Traversal, encoded traversal, absolute paths and private files: all refused.
    const blocked = ['/server.py', '/.env', '/vendor/../.env', '/vendor/../server.py',
      '/vendor/%2e%2e/.env', '/vendor/%2E%2E%2F.env', '/vendor/..%2f.env', '/vendor/%2e%2e%5c.env',
      '/vendor/..%5c.env', '/vendor//../.env', '/vendor/./../.env', '//vendor/../.env',
      '/vendor/%252e%252e/.env', '/vendor/../../outside.txt', '/../../etc/passwd', '/etc/passwd',
      '/vendor/.hidden', '/vendor/%2ehidden', '/app.js/../.env', '/vendor/ok.js/../../.env',
      '/vendor/ok.js/', '/vendor/ok.js:$DATA', '/index.html/', '/vendor', '/vendor/', '/cmaps/', '/wasm/', '/standard_fonts/'];
    blocked.push('/vendor/' + 'a'.repeat(300) + '.js'); // overlong name: 404, not a dropped connection
    if (symlinks) blocked.push('/vendor/escape.txt', '/vendor/back', '/vendor/back/.env', '/vendor/back/server.py', '/vendor/loop.js');
    for (const route of blocked) {
      const res = await request(route);
      assert.equal(res.status, 404, `${route} must be refused`);
      assert(!res.body.includes(SECRET), `${route} leaked the secret`);
      assert(!/directory listing/i.test(res.body), `${route} listed a directory`);
    }
    assert.equal((await request('/vendor/../.env', 'HEAD')).status, 404, 'HEAD traversal refused');
    console.log(`PASS server.py blocks traversal/encoded traversal/dotfiles${symlinks ? '/symlink escapes' : ' (symlink cases skipped: no privilege)'} and directory listing, normal assets still serve`);
  } finally { proc.kill(); fs.rmSync(tmp, {recursive: true, force: true}); }
})().catch(e => { console.error(e); process.exitCode = 1; });
