'use strict';
// Catalog in-app fetch (Dec 28): pause/resume reads the stream in-app, and
// Cancel/timeout while paused stops at once (the pause loop observes the
// caller's AbortSignal) instead of hanging until Resume. The pause button
// is removed on every path: both catalog callers run done() in finally.
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');

const app = path.resolve(__dirname, '../../outputs/ThingsBook');
const source = fs.readFileSync(path.join(app, 'vendor/inapp-fetch.js'), 'utf8');
const sandbox = { window: {}, document: { createElement: () => ({ remove() { this.removed = true; } }) },
  setTimeout, clearTimeout };
vm.runInNewContext(source, sandbox);
const { read, pauseButton } = sandbox.window.ThingsInAppFetch;
assert.equal(typeof read, 'function');

function fakeResponse(chunks) {
  let i = 0;
  return {
    headers: { get: name => name === 'content-length'
      ? String(chunks.reduce((sum, chunk) => sum + chunk.length, 0)) : null },
    body: { getReader: () => ({
      read: async () => i < chunks.length
        ? { done: false, value: chunks[i++] } : { done: true },
      cancel: async () => { i = chunks.length; },
    }) },
  };
}
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));

async function main() {
  // Pause mid-stream, then resume: bytes exact, progress reported.
  const control = { paused: false };
  const seen = [];
  const reading = read(fakeResponse([new Uint8Array([1, 2]), new Uint8Array([3])]),
    { maxBytes: 10, control, onProgress: (received, total) => {
      seen.push([received, total]);
      if (received === 2) { control.paused = true; setTimeout(() => { control.paused = false; }, 60); }
    } });
  assert.deepEqual([...await reading], [1, 2, 3]);
  assert.deepEqual(seen, [[2, 3], [3, 3]]);

  // Cancel while paused: rejects promptly with AbortError, no Resume tap.
  const canceller = new AbortController();
  const pausedControl = { paused: true };
  const hung = read(fakeResponse([new Uint8Array([9])]),
    { maxBytes: 10, control: pausedControl, signal: canceller.signal });
  const verdict = Promise.race([
    hung.then(() => 'resolved', error => error.name),
    delay(1500).then(() => 'still hanging'),
  ]);
  await delay(80);
  canceller.abort();
  assert.equal(await verdict, 'AbortError', 'cancel while paused must not hang');

  // Already-aborted signal refuses before reading anything.
  const dead = new AbortController(); dead.abort();
  await assert.rejects(
    read(fakeResponse([new Uint8Array([1])]), { signal: dead.signal }),
    error => error.name === 'AbortError');

  // Pause button toggles the control and done() removes it (idempotently).
  const host = { child: null, append(button) { this.child = button; } };
  const status = { textContent: '' };
  const buttonControl = pauseButton(host, status);
  assert.equal(host.child.textContent, 'Pause download');
  host.child.onclick();
  assert.equal(buttonControl.paused, true);
  assert.equal(host.child.textContent, 'Resume download');
  buttonControl.done(); buttonControl.done();
  assert.equal(host.child.removed, true);

  // Both catalog callers pass the signal in and clean the button up in
  // finally, so an error/cancel cannot leak it into the next download.
  for (const name of ['vendor/discovery.js', 'vendor/providers.js']) {
    const caller = fs.readFileSync(path.join(app, name), 'utf8');
    assert.match(caller, /control:dlControl,signal,/, `${name} passes the AbortSignal to read()`);
    assert.match(caller, /\}finally\{bytes\?\.fill\(0\);dlControl\.done\(\);\}/,
      `${name} removes the pause button in finally`);
    assert.doesNotMatch(caller, /dlControl\.done\(\);if\(!fresh/,
      `${name} must not clean up only on the success path`);
  }
  console.log('inapp-fetch: pause/resume, cancel-while-paused, button cleanup OK');
}
main().catch(error => { console.error(error); process.exitCode = 1; });
