'use strict';
// Linux desktop port v1 (#101): the platform guards that run without a desktop.
// (1) Device access: on Linux the library key stays in the profile like the browser build
//     (no OS protection in v1); Windows still needs its OS-protected record.
// (2) The provider session helper is Windows-only: with no helper, no session is read,
//     saving one fails with a clear message, and nothing is written or spawned.
// (3) The shell launcher runs the Electron next to it from any folder, spaces included,
//     and passes arguments through.
// (Grok, Test Writer, Dec 11 PM)
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), vm = require('node:vm');
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const { webcrypto } = require('node:crypto');

const root = path.resolve(__dirname, '../..');
const vaultSource = fs.readFileSync(path.join(root, 'outputs/ThingsBook/vendor/vault.js'), 'utf8');

function deviceAccess(window) {
  const context = vm.createContext({ window, crypto: webcrypto, TextEncoder, TextDecoder, Uint8Array });
  vm.runInContext(`${vaultSource}\nthis.ThingsDeviceAccess = ThingsDeviceAccess;`, context);
  return context.ThingsDeviceAccess;
}

async function deviceAccessChecks() {
  const config = { check: { iv: new Uint8Array([1, 2, 3]) }, salt: new Uint8Array(16) };
  const fingerprint = '1,2,3';
  const key = await webcrypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  const exportable = await webcrypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, true, ['encrypt', 'decrypt']);

  // Linux desktop: the key is kept like the browser build, never sent to an OS helper.
  let asked = 0;
  const linux = deviceAccess({ ThingsBookDesktop: { platform: 'linux', protectAccess: async () => { asked++; return 'x'; } } });
  const record = await linux.remember('secret', key, fingerprint);
  assert.equal(record.kind, 'browser');
  assert.equal(record.key, key);
  assert.equal(record.wrapped, undefined);
  assert.equal(asked, 0, 'Linux does not call a Windows protection helper');
  assert.equal(await linux.open(record, config), key);
  // Only a non-exportable key is accepted, as in the browser build.
  await assert.rejects(linux.open({ ...record, key: exportable }, config), /Device access is unavailable/);
  // Another library's record is refused.
  await assert.rejects(linux.open({ ...record, fingerprint: '9,9,9' }, config), /Device access is unavailable/);
  // A Windows record copied to Linux has no helper to open it: refused, not crashed.
  await assert.rejects(linux.open({ version: 1, fingerprint, kind: 'windows', wrapped: 'w' }, config), /Device access is unavailable/);

  // Windows desktop: still the OS-protected record, and a profile-key record is refused.
  const windows = deviceAccess({ ThingsBookDesktop: { platform: 'win32', protectAccess: async s => `w:${s}`, revealAccess: async w => w.slice(2) } });
  const winRecord = await windows.remember('secret', key, fingerprint);
  assert.equal(winRecord.kind, 'windows');
  assert.equal(winRecord.key, undefined, 'the key itself is never stored on Windows');
  await assert.rejects(windows.open(record, config), /Device access is unavailable/);
  // An older desktop build that sends no platform is treated as Windows, not Linux.
  const older = deviceAccess({ ThingsBookDesktop: {} });
  await assert.rejects(older.remember('secret', key, fingerprint), /Update the desktop app/);
  await assert.rejects(older.open(record, config), /Device access is unavailable/);
  // Android is unchanged by the Linux path.
  const android = deviceAccess({ ThingsBookAndroid: { revealAccess: () => '' } });
  await assert.rejects(android.open(record, config), /Device access is unavailable/);
}

async function providerChecks() {
  const { Provider, device } = require('../thingsbook-desktop/zlibrary.cjs');
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'anf-linux-provider-'));
  try {
    await assert.rejects(device(null, 'seal', Buffer.from('x')), /Device protection is unavailable on this system/);
    const provider = new Provider(profile, null, async () => { throw new Error('no network in this test'); });
    // A session file left by a Windows profile is not read without the helper.
    fs.mkdirSync(path.join(profile, 'Providers'), { recursive: true });
    fs.writeFileSync(path.join(profile, 'Providers/zlibrary-session.dpapi'), 'sealed elsewhere');
    assert.equal(await provider.session(), null);
    fs.rmSync(path.join(profile, 'Providers'), { recursive: true });
    const session = { version: 1, domain: 'https://z-lib.gd', cookies: { remix_userid: '12', remix_userkey: 'abc' } };
    await assert.rejects(provider.save(session, provider.epoch), /Device protection is unavailable on this system/);
    assert.equal(fs.existsSync(path.join(profile, 'Providers')), false, 'nothing written when the session cannot be sealed');
  } finally {
    fs.rmSync(profile, { recursive: true, force: true });
  }
}

function launcherChecks() {
  if (process.platform === 'win32') { console.log('SKIP launcher check: needs a POSIX shell'); return; }
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'anf books linux '));
  try {
    const launcher = path.join(dir, 'anf-books');
    fs.copyFileSync(path.join(root, 'work/thingsbook-desktop/linux/anf-books.sh'), launcher);
    fs.chmodSync(launcher, 0o755);
    // A stand-in for the Electron runtime that prints what it was given.
    fs.writeFileSync(path.join(dir, 'electron'), '#!/bin/sh\nfor a in "$@"; do printf "%s\\n" "$a"; done\n');
    fs.chmodSync(path.join(dir, 'electron'), 0o755);
    const run = spawnSync(launcher, ['--open', 'My Book.epub'], { cwd: os.tmpdir(), encoding: 'utf8' });
    assert.equal(run.status, 0, run.stderr);
    // No chrome-sandbox helper next to the launcher (a user-extracted tarball
    // never has a root-owned 4755 one), so it must fall back to --no-sandbox
    // instead of Electron aborting before opening.
    assert.deepEqual(run.stdout.trimEnd().split('\n'), ['--no-sandbox', path.join(fs.realpathSync(dir), 'resources/app'), '--open', 'My Book.epub']);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

(async () => {
  await deviceAccessChecks();
  await providerChecks();
  launcherChecks();
  console.log('linux-port-guards: ok');
})().catch(error => { console.error(error); process.exit(1); });
