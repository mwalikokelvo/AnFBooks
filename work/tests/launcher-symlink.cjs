'use strict';
// Linux launcher started through a symlink (for example ~/.local/bin/anf-books pointing into the
// extracted folder) failed with "electron: not found", because the launcher looked for Electron next
// to the symlink instead of next to the real script. Kelvin approved the fix, Dec 13 2026.
// A stand-in "electron" prints its arguments, so no desktop or Electron runtime is needed.
// (Grok, Test Writer)
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');

if (process.platform === 'win32') { console.log('SKIP: needs a POSIX shell'); process.exit(0); }

const root = path.resolve(__dirname, '../..');
const base = fs.mkdtempSync(path.join(os.tmpdir(), 'anf books symlink '));
try {
  const app = path.join(base, 'AnF-Books-Linux');
  const bin = path.join(base, 'bin');
  fs.mkdirSync(app); fs.mkdirSync(bin);
  const launcher = path.join(app, 'anf-books');
  fs.copyFileSync(path.join(root, 'work/thingsbook-desktop/linux/anf-books.sh'), launcher);
  fs.chmodSync(launcher, 0o755);
  fs.writeFileSync(path.join(app, 'electron'), '#!/bin/sh\nfor a in "$@"; do printf "%s\\n" "$a"; done\n');
  fs.chmodSync(path.join(app, 'electron'), 0o755);
  const real = fs.realpathSync(app);
  const expected = ['--no-sandbox', path.join(real, 'resources/app'), '--open', 'My Book.epub'];

  // In place, as before.
  const direct = spawnSync(launcher, ['--open', 'My Book.epub'], { cwd: os.tmpdir(), encoding: 'utf8' });
  assert.equal(direct.status, 0, direct.stderr);
  assert.deepEqual(direct.stdout.trimEnd().split('\n'), expected, 'running the launcher in place');

  // Through an absolute symlink in another folder.
  const link = path.join(bin, 'anf-books');
  fs.symlinkSync(launcher, link);
  const viaLink = spawnSync(link, ['--open', 'My Book.epub'], { cwd: os.tmpdir(), encoding: 'utf8' });
  assert.equal(viaLink.status, 0, 'symlink launch failed: ' + viaLink.stderr);
  assert.deepEqual(viaLink.stdout.trimEnd().split('\n'), expected, 'running through a symlink');

  // Through a relative symlink, and a symlink to a symlink.
  const rel = path.join(bin, 'anf-books-rel');
  fs.symlinkSync(path.relative(bin, launcher), rel);
  const viaRel = spawnSync(rel, ['--open', 'My Book.epub'], { cwd: base, encoding: 'utf8' });
  assert.equal(viaRel.status, 0, 'relative symlink launch failed: ' + viaRel.stderr);
  assert.deepEqual(viaRel.stdout.trimEnd().split('\n'), expected, 'running through a relative symlink');
  const chain = path.join(base, 'anf-books-chain');
  fs.symlinkSync(link, chain);
  const viaChain = spawnSync(chain, ['--open', 'My Book.epub'], { cwd: os.tmpdir(), encoding: 'utf8' });
  assert.equal(viaChain.status, 0, 'symlink chain launch failed: ' + viaChain.stderr);
  assert.deepEqual(viaChain.stdout.trimEnd().split('\n'), expected, 'running through a symlink to a symlink');

  // Found on PATH by name, as a shortcut in ~/.local/bin would be.
  const viaPath = spawnSync('anf-books', ['--open', 'My Book.epub'], { cwd: os.tmpdir(), encoding: 'utf8', env: { ...process.env, PATH: bin + path.delimiter + process.env.PATH } });
  assert.equal(viaPath.status, 0, 'PATH launch failed: ' + viaPath.stderr);
  assert.deepEqual(viaPath.stdout.trimEnd().split('\n'), expected, 'running by name from PATH');

  console.log('PASS: the Linux launcher finds Electron beside the real script, in place or through symlinks.');
} finally {
  fs.rmSync(base, { recursive: true, force: true });
}
