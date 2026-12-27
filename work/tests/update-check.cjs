'use strict';
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const fs = require('node:fs'), path = require('node:path');
const { readRelease, metadataHandler } = require('../thingsbook-desktop/release-metadata.cjs');
const { message, shouldPop, releaseUrl } = require('../../outputs/ThingsBook/vendor/update-check.js');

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
  assert.match(message('1.19.0', '1.20.0'), /1\.20\.0.*Install it over this app — do not uninstall first, or your on-device library is deleted\. No installer was downloaded or run/);
  // The prompt's only destination is this app's release page for the exact
  // validated version; anything unparsed builds no link at all.
  assert.equal(releaseUrl('1.20.1'), 'https://github.com/mwalikokelvo/AnFBooks/releases/tag/v1.20.1');
  for (const bad of [null, '1.20.1-beta.1', '1.20.1/../issues', 'v1.20.1', '1.20', {}, 1201])
    assert.equal(releaseUrl(bad), null, JSON.stringify(bad));
  for (const latest of ['1.19.0','1.18.9']) assert.match(message('1.19.0', latest), /does not list/);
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
  assert.match(main, /thingsbook:check-release',metadataHandler\(trusted\)/);
  assert.match(preload, /navigator\.userActivation\.isActive \? ipcRenderer\.invoke\('thingsbook:check-release'\)/);
  assert.match(main, /cancel:!\(ownUrl\(details\.url\)\|\|details\.url\.startsWith\('blob:'/);
  assert.match(android, /ReleaseMetadata\.allows\(w\.getUrl\(\),url,r\.getMethod\(\),r\.isForMainFrame\(\),r\.hasGesture\(\)\)\)checkRelease/);
  assert.match(android, /https"\.equals\(u\.getScheme\(\)\)\|\|!"appassets\.androidplatform\.net"\.equals\(u\.getHost\(\)\)\)return blocked\(\)/);
  assert.match(android, /ReleaseMetadata\.stableVersion\(release\.opt\("draft"\),release\.opt\("prerelease"\),release\.opt\("tag_name"\)\)/);
  assert.doesNotMatch(main+preload+android+manifest+html, /thingsbook:save-update|REQUEST_INSTALL_PACKAGES|beginUpdateInstall|api\.github\.com|release-assets\.githubusercontent\.com/);
  // Launch notice: native starts it once, renderer only receives; no polling.
  const renderer = src('outputs/ThingsBook/vendor/update-check.js');
  assert.match(main, /readRelease\(\)\.then\(version=>\{[\s\S]*?thingsbook:release-notice/);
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
  assert.match(renderer, /Get the update/);
  assert.match(preload, /onReleaseNotice:handler=>ipcRenderer\.on\('thingsbook:release-notice'/);
  assert.match(android, /onPageFinished[\s\S]*?!launchReleaseChecked[\s\S]*?checkRelease\(true\)/);
  assert.match(android, /ThingsUpdateAndroidAuto/);
  assert.doesNotMatch(main+renderer, /setInterval/, 'launch check must not poll');
  assert.doesNotMatch(renderer, /fetch\(|XMLHttpRequest/, 'renderer never requests the release itself');
  console.log('Windows/Linux mocked native GET, caller binding and bounded failures; Android wire, launch notice and installer removal: OK');
}
main().catch(error=>{console.error(error);process.exitCode=1;});
