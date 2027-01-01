'use strict';
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const fs = require('node:fs'), path = require('node:path');
const { readRelease, metadataHandler } = require('../thingsbook-desktop/release-metadata.cjs');
const { message, shouldPop, formatSize, briefLines } = require('../../outputs/ThingsBook/vendor/update-check.js');
const { updateAsset, readUpdateInfo } = require('../thingsbook-desktop/release-metadata.cjs');

const stable = { tag_name: 'v1.20.0', draft: false, prerelease: false, body: 'ignored', assets: [{ name: 'ignored.exe' }] };
function mocked({ status = 200, body = JSON.stringify(stable), headers, stall, fail } = {}) {
  let requests = 0, destroyed = 0;
  const request = (url, options, reply) => {
    requests++;
    assert.equal(url, 'https://api.github.com/repos/mwalikokelvo/AnFBooks/releases/latest');
    assert.deepEqual(options, { method: 'GET', agent: false, headers: {
      Accept: 'application/vnd.github+json', 'User-Agent': 'AnF-Books',
      'Accept-Encoding': 'identity', 'Cache-Control': 'no-store'
    } });
    const req = new EventEmitter();
    req.destroy = () => destroyed++;
    req.end = () => queueMicrotask(() => {
      if (stall) return;
      if (fail) return req.emit('error', Error('offline'));
      const res = new EventEmitter();
      res.statusCode = status;
      res.headers = { 'content-type': 'application/json; charset=utf-8', ...headers };
      reply(res);
      res.emit('data', Buffer.from(body));
      res.emit('end');
    });
    return req;
  };
  return { request, calls: () => [requests, destroyed] };
}

async function main() {
  for (const [fixture, expected] of [
    [{}, '1.20.0'],
    [{ status: 302, headers: { location: 'https://example.invalid' } }, null],
    [{ status: 404 }, null], [{ status: 429 }, null], [{ fail: true }, null], [{ stall: true }, null],
    [{ body: '{' }, null], [{ body: '[]' }, null],
    [{ body: JSON.stringify({ ...stable, tag_name: 'v1.20.0\n' }) }, null],
    [{ body: JSON.stringify({ ...stable, tag_name: 'v1.20.0-beta.1' }) }, null],
    [{ body: JSON.stringify({ ...stable, draft: true }) }, null],
    [{ body: JSON.stringify({ ...stable, prerelease: true }) }, null],
    [{ body: JSON.stringify({ ...stable, prerelease: undefined }) }, null],
    [{ body: JSON.stringify({ ...stable, tag_name: 1200 }) }, null],
    [{ body: JSON.stringify({ ...stable, body: 'x'.repeat(128 * 1024) }) }, null],
    [{ headers: { 'content-length': '131073' } }, null],
    [{ headers: { 'content-encoding': 'gzip' } }, null],
    [{ headers: { 'content-type': 'text/html' } }, null],
  ]) {
    const tx = mocked(fixture);
    assert.equal(await readRelease(tx.request, fixture.stall ? 10 : 1000), expected, JSON.stringify(fixture).slice(0,120));
    assert.deepEqual(tx.calls(), [1, 1], 'one request only, closed on every outcome');
  }

  let calls = 0, settle;
  const handle = metadataHandler(e => e.trusted, () => { calls++; return new Promise(resolve => { settle = resolve; }); });
  const event = { trusted: true, senderFrame: { url: 'thingsbook://library/' } };
  assert.equal(await handle({ ...event, trusted: false }), null);
  assert.equal(await handle({ ...event, senderFrame: { url: 'thingsbook://library/vendor/readme.html' } }), null);
  assert.equal(await handle(event, 'https://example.invalid'), null);
  assert.equal(await handle({ ...event, senderFrame: { url: 'thingsbook://library/?page=other#shelf' } }), null);
  assert.equal(calls, 0);
  const first = handle(event);
  assert.equal(await handle(event), null);
  assert.equal(calls, 1);
  settle('1.20.0');
  assert.equal(await first, '1.20.0');
  const next = handle({ ...event, senderFrame: { url: 'thingsbook://library/index.html#shelf' } }); settle(null);
  assert.equal(await next, null);
  assert.equal(calls, 2);
  assert.match(message('1.19.0', '1.20.0', { name: 'AnF-Books-Independent-1.20.0.exe', size: 123 }),
    /1\.20\.0 is available \(1 KB\)\. Download it here in the app\. It installs over this app — do not uninstall first, or your on-device library is deleted\./);
  // No pinned asset (name+size): no download is promised, honestly.
  for (const info of [undefined, '1.20.0', { version: '1.20.0' },
      { name: 'AnF-Books-Independent-1.20.0.exe' }, { size: 123 }]) {
    assert.match(message('1.19.0', '1.20.0', info), /pinned in-app download is not ready/);
    assert.doesNotMatch(message('1.19.0', '1.20.0', info), /Download it here/);
  }
  // Linux tarball: manual extract copy, never an installer-screen promise.
  const linux = message('1.19.0', '1.20.0', { name: 'AnF-Books-Linux-1.20.0.tar.gz', size: 123 });
  assert.match(linux, /Manual install at the end\./);
  assert.doesNotMatch(linux, /installer screen/);
  assert.equal(formatSize(41162252), '39 MB');
  // The in-app download asset is pinned exactly: name, size, SHA-256 digest
  // and address must all match this app's own release shape.
  const asset = { name: 'AnF-Books-Independent-1.20.1.exe', size: 178889728,
    digest: 'sha256:' + 'a'.repeat(64),
    browser_download_url: 'https://github.com/mwalikokelvo/AnFBooks/releases/download/v1.20.1/AnF-Books-Independent-1.20.1.exe' };
  const release = { tag_name: 'v1.20.1', draft: false, prerelease: false, assets: [asset] };
  assert.deepEqual(updateAsset(release, 'win32'),
    { version: '1.20.1', name: asset.name, size: asset.size, sha256: 'a'.repeat(64), url: asset.browser_download_url, notes: '' });
  const noted = { ...release, body: '## Download\n- Android: install the APK\n## What changed\n- Faster playback resume\n- **Clearer** update dialog\nSHA256SUMS below\n- Fixed highlight jump\n- A fourth change' };
  assert.equal(updateAsset(noted, 'win32').notes, 'Faster playback resume\nClearer update dialog\nFixed highlight jump',
    'max 3 brief bullets; other-platform and checksum lines dropped');
  const joint = ['## Windows and Android', '- Shared sync fix',
    '## Shared improvements', '- Faster downloads for everyone',
    'Machine learning notes:', '- Smarter suggestions',
    'Android:', '- Android-only polish', 'Windows:', '- Windows-only polish', '- SHA256SUMS'].join('\n');
  assert.deepEqual(briefLines(joint, 'android'),
    ['Shared sync fix', 'Android-only polish', 'Faster downloads for everyone'],
    'vendor parser: joint heading, plain labels, substring traps');
  assert.deepEqual(briefLines(joint, 'windows'),
    ['Shared sync fix', 'Windows-only polish', 'Faster downloads for everyone']);
  const walls = ['## Downloads', '- Run the setup wizard', '## Checksums',
    '- abc', '## SHA256SUMS', '- def', '## What changed', '- Faster sync'].join('\n');
  assert.deepEqual(briefLines(walls, 'windows'), ['Faster sync'],
    'plural download/checksum headings stay skipped');
  for (const bad of [
    { ...release, assets: [{ ...asset, browser_download_url: 'https://evil.example/x.exe' }] },
    { ...release, assets: [{ ...asset, digest: 'sha256:xyz' }] },
    { ...release, assets: [{ ...asset, size: 0 }] },
    { ...release, assets: [{ ...asset, name: 'AnF-Books-Android-1.20.1.apk' }] },
    { ...release, draft: true }, { ...release, assets: null },
  ]) assert.equal(updateAsset(bad, 'win32'), null, JSON.stringify(bad).slice(0, 120));
  assert.equal(updateAsset(release, 'darwin'), null, 'no asset, no download');
  const infoAsset = await readUpdateInfo('win32', mocked({ body: JSON.stringify(noted) }).request);
  assert.equal(infoAsset.name, asset.name);
  const infoNone = await readUpdateInfo('darwin', mocked({ body: JSON.stringify(noted) }).request);
  assert.equal(infoNone.version, '1.20.1');
  assert.equal(infoNone.name, undefined, 'no-asset info named honestly');
  const walls2 = ['Downloads', '- Run the setup wizard', 'Licence',
    '- MIT text', '## What changed', '- Faster sync'].join('\n');
  assert.deepEqual(briefLines(walls2, 'windows'), ['Faster sync'],
    'bare plural/licence headings stay skipped');
  const multi = ['Download instructions', '- Run setup now', 'Windows download',
    '- Windows-only thing', '## What changed', '- Faster sync',
    '- Download the app update faster'].join('\n');
  assert.deepEqual(briefLines(multi, 'windows'),
    ['Faster sync', 'Download the app update faster'],
    'bare multiword headings skipped, legit download bullet kept');
  for (const latest of ['1.19.0','1.18.9']) assert.match(message('1.19.0', latest), /No newer stable version/);
  for (const latest of [null,'0.9.0-rc', '1.20.0\n', {}, '9999999.0.0']) assert.match(message('1.19.0',latest), /Could not check/);

  // Launch notice pops only for a newer version the user has not snoozed/skipped.
  const now = 1_800_000_000_000;
  assert.equal(shouldPop('1.19.0','1.20.0',null,now), true);
  assert.equal(shouldPop('1.19.0','1.19.0',null,now), false);
  assert.equal(shouldPop('1.19.0','1.18.9',null,now), false);
  assert.equal(shouldPop('1.19.0',null,null,now), false);
  assert.equal(shouldPop('1.19.0','1.20.0',{version:'1.20.0',until:now+1},now), false, 'Later snoozes');
  assert.equal(shouldPop('1.19.0','1.20.0',{version:'1.20.0',until:now-1},now), true, 'snooze expires');
  assert.equal(shouldPop('1.19.0','1.20.0',{version:'1.20.0',skip:true},now), false, 'Skip hides that version');
  assert.equal(shouldPop('1.19.0','1.21.0',{version:'1.20.0',skip:true},now), true, 'a newer version pops again');
  assert.equal(shouldPop('1.19.0','1.20.0',{version:'1.20.0',until:'soon'},now), true, 'malformed snooze never hides');

  const src = f => fs.readFileSync(path.resolve(__dirname, '../..', f), 'utf8');
  const main = src('work/thingsbook-desktop/main.cjs'), preload = src('work/thingsbook-desktop/preload.cjs');
  const android = src('outputs/ThingsBook/android/java/com/thingsbook/library/MainActivity.java');
  const html = src('outputs/ThingsBook/index.html'), manifest = src('outputs/ThingsBook/android/AndroidManifest.xml');
  assert.match(main, /thingsbook:check-release',metadataHandler\(trusted,async\(\)=>\{const asset=await readUpdateAsset\(process\.platform\)/);
  assert.match(preload, /navigator\.userActivation\.isActive \? ipcRenderer\.invoke\('thingsbook:check-release'\)/);
  assert.match(main, /cancel:!\(ownUrl\(details\.url\)\|\|details\.url\.startsWith\('blob:'/);
  assert.match(android, /ReleaseMetadata\.allows\(w\.getUrl\(\),url,r\.getMethod\(\),r\.isForMainFrame\(\),r\.hasGesture\(\)\)\)checkRelease/);
  assert.match(android, /https"\.equals\(u\.getScheme\(\)\)\|\|!"appassets\.androidplatform\.net"\.equals\(u\.getHost\(\)\)\)return blocked\(\)/);
  assert.match(android, /ReleaseMetadata\.stableVersion\(release\.opt\("draft"\),release\.opt\("prerelease"\),release\.opt\("tag_name"\)\)/);
  assert.match(main, /thingsbook:download/);
  assert.match(manifest, /REQUEST_INSTALL_PACKAGES/);
  assert.doesNotMatch(main+preload+android+html, /releases\/tag|Get the update|api\.github\.com/);
  // Launch notice: native starts it once, renderer only receives; no polling.
  const renderer = src('outputs/ThingsBook/vendor/update-check.js');
  assert.match(main, /readUpdateAsset\(process\.platform\)\.then\(asset=>\{[\s\S]*?thingsbook:release-notice/);
  // A long-running app rechecks on return, throttled, never by polling:
  // desktop window focus and Android resume, at most every 6 hours.
  assert.match(main, /window\.on\('focus',\(\)=>releaseNoticeCheck\(false\)\)/);
  assert.match(main, /Date\.now\(\)-lastReleaseCheck<6\*60\*60\*1000/);
  assert.match(android, /onResume[\s\S]*?launchReleaseChecked[\s\S]*?6L\*60\*60\*1000\)checkRelease\(true\)/);
  // The notice handler registers even if the footer is missing, and the
  // prompt copy carries the install-over-existing rule with a real link.
  assert.ok(renderer.indexOf('ThingsUpdateAndroidAuto = showNotice') < renderer.indexOf("querySelector('#app footer')"),
    'notice handler registered before footer-dependent UI');
  assert.match(renderer, /do not uninstall first, or your on-device library is deleted/);
  // Notice is a native modal dialog (top layer above an open reader modal,
  // whose outside controls are inert), Esc snoozes like Remind me later.
  assert.match(renderer, /createElement\('dialog'\)/);
  assert.match(renderer, /now\.hidden = true/, 'Download now yields to the panel');
  assert.match(renderer, /notice\.showModal\(\)/);
  assert.match(renderer, /addEventListener\('cancel'/);
  // Linux tarball cannot self-install: download stays in-app, install is
  // labelled manual in the lazy panel; desktop bridge refuses non-newer
  // downloads and Android clears a stale asset pin on every fresh check.
  const panel = src('outputs/ThingsBook/vendor/update-download-ui.js');
  assert.match(panel, /manual install/); assert.match(panel, /Manual install: extract it over your previous AnF Books folder/);
  assert.match(main, /app\.getVersion\(\)/); assert.match(android, /pendingUpdate=null;/);
  assert.doesNotMatch(panel+renderer, /releases\/tag/, 'no release-page link in the update UI');
  assert.match(panel, /Download update in app/);
  // The offer itself is gated on a pinned asset (name+size) in both the
  // eager checker and the lazy panel, so version-only info offers nothing.
  assert.match(renderer, /if\(!info\?\.name\|\|!info\?\.size\)return;/);
  assert.match(panel, /if \(!info\?\.name \|\| !info\?\.size\) \{ panel\.hidden = true; return; \}/);
  assert.doesNotMatch(renderer, /target = '_blank'|releaseUrl|github\.com/);
  assert.match(preload, /onReleaseNotice:handler=>ipcRenderer\.on\('thingsbook:release-notice'/);
  assert.match(android, /onPageFinished[\s\S]*?!launchReleaseChecked[\s\S]*?checkRelease\(true\)/);
  assert.match(android, /ThingsUpdateAndroidAuto/);
  assert.doesNotMatch(main+renderer, /setInterval/, 'launch check must not poll');
  assert.doesNotMatch(renderer, /fetch\(|XMLHttpRequest/, 'renderer never requests the release itself');
  console.log('Windows/Linux mocked native GET, pinned in-app update asset, caller binding; Android wire and launch notice: OK');
}
main().catch(error=>{console.error(error);process.exitCode=1;});
