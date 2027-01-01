'use strict';
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const fs = require('node:fs'), path = require('node:path');
const { readRelease, metadataHandler } = require('../thingsbook-desktop/release-metadata.cjs');
const { message, shouldPop, formatSize } = require('../../outputs/ThingsBook/vendor/update-check.js');
const { briefLines } = require('../../outputs/ThingsBook/vendor/update-notes.js');
const { updateAsset, briefNotes, updateInfo, briefLines: briefLinesDesktop } =
  require('../thingsbook-desktop/release-metadata.cjs');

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
    assert.match(message('1.19.0', '1.20.0', info), /no in-app download for this device yet/);
    assert.doesNotMatch(message('1.19.0', '1.20.0', info), /Download it here/);
  }
  // Linux tarball: manual extract copy, never an installer-screen promise.
  const linux = message('1.19.0', '1.20.0', { name: 'AnF-Books-Linux-1.20.0.tar.gz', size: 123 });
  assert.match(linux, /Manual install at the end\./);
  assert.doesNotMatch(linux, /installer screen/);
  // Size rounds up, never understates the download.
  assert.equal(formatSize(41162252), '40 MB');
  assert.equal(formatSize(39 * 1024 * 1024), '39 MB');
  assert.equal(formatSize(39 * 1024 * 1024 + 1), '40 MB');
  assert.equal(formatSize(1025), '2 KB');
  // Footer/popup and download panel use one size rule (ceil, never
  // understate): both formatters must agree on the same bytes.
  global.window = {};
  require('../../outputs/ThingsBook/vendor/update-download-ui.js');
  const panelFormatSize = global.window.ThingsUpdateDownload.formatSize;
  for (const bytes of [1, 512, 1023, 1024, 1536, 1024 * 1024 - 1,
      1024 * 1024, 41162252, 178889728])
    assert.equal(panelFormatSize(bytes), formatSize(bytes),
      `size formatters agree for ${bytes} bytes`);
  assert.equal(panelFormatSize(41162252), '40 MB');
  delete global.window;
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
  // Shared What's-new fixtures: vendor and desktop parsers must agree
  // exactly (the Android fixture test pins the same cases for Java).
  const noteCases = [
    ["## What's new\n### Windows\n#### Fixes\n- Windows sync fix\n### Android\n- Android resume fix\n- Shared shelf fix",
      'android', ['Android resume fix', 'Shared shelf fix']],
    ["## What's new\n### Windows\n#### Fixes\n- Windows sync fix\n### Android\n- Android resume fix",
      'windows', ['Windows sync fix']],
    ['## Windows\n- Faster sync\n## Highlights\n- Clearer shelves', '', ['Clearer shelves']],
    ['## Machine learning\n- Smarter shelves\n## Sharing\n- Easier lending',
      'android', ['Smarter shelves', 'Easier lending']],
    ['## Licence\n- MIT terms apply here\n<details><summary>Licence</summary>\n- GPL terms wall\n</details>\n'
      + "## What's new\n- Faster resume\nLicensed under the MIT licence\n"
      + 'Download the update from the release page\nSHA256SUMS and checksums below\n- Clearer dialog',
      'windows', ['Faster resume', 'Clearer dialog']],
    ["## What's new\n- ![shot](https://x.example/y.png) **Faster** [resume](https://example.com) &amp; _clearer_ shelves <b>today</b>\n"
      + '- [x] Fixed `highlight` jump https://example.com/x\n1. Numbered **shelf** fix',
      'android', ['Faster resume & clearer shelves today', 'Fixed highlight jump', 'Numbered shelf fix']],
    ["## What's new\n- iPhone layout fix\n- Mac OS window fix\n- Win32 tray fix\n"
      + '- Android Auto resume\n- Sync between Android and Windows shelves',
      'android', ['Android Auto resume', 'Sync between Android and Windows shelves']],
    ["## What's new\n- iPhone layout fix\n- Win32 tray fix\n- Sync between Android and Windows shelves",
      'windows', ['Win32 tray fix', 'Sync between Android and Windows shelves']],
    ['Intro paragraph here\n- Bullet one\n- Bullet two', 'linux', ['Bullet one', 'Bullet two']],
    ['Faster resume\nClearer shelves', 'linux', ['Faster resume', 'Clearer shelves']],
    ["What's new\n===\n**Windows**\n- Windows only fix\n**Android**\n- Android only fix",
      'android', ['Android only fix']],
    ["## What's new\n```\n- code line\n```\n| Windows | file.exe |\n---\n- Real fix",
      'android', ['Real fix']],
    ["<script>\n- evil line\n</script>\n## What's new\n- Real fix", 'android', ['Real fix']],
    ['- See [the guide][g] and ![pic][p] <https://x.example>\n[g]: https://example.com',
      'android', ['See the guide and']],
    ["## What's new\n- Download books for offline reading\n- Install voice packs in one tap\n"
      + '- Verify your library backup\n- Extract text from scanned pages',
      'android', ['Download books for offline reading', 'Install voice packs in one tap',
        'Verify your library backup']],
    ["## What's new\n- Downloads are available below\n- Get the update from the release page\n"
      + '- Install the update over this app\n- Real fix', 'android', ['Real fix']],
    [['## Windows and Android', '- Shared sync fix', '## Shared improvements',
      '- Faster downloads for everyone', 'Machine learning notes:', '- Smarter suggestions',
      'Android:', '- Android-only polish', 'Windows:', '- Windows-only polish',
      '- SHA256SUMS'].join('\n'), 'android',
      ['Shared sync fix', 'Android-only polish', 'Faster downloads for everyone']],
    [['## Windows and Android', '- Shared sync fix', '## Shared improvements',
      '- Faster downloads for everyone', 'Machine learning notes:', '- Smarter suggestions',
      'Android:', '- Android-only polish', 'Windows:', '- Windows-only polish',
      '- SHA256SUMS'].join('\n'), 'windows',
      ['Shared sync fix', 'Windows-only polish', 'Faster downloads for everyone']],
    ['- Android: faster resume\n- Windows: tray fix', 'android', ['faster resume']],
    ['## Downloads\n- Get it here\n## SHA256SUMS\n- abc123\n## Licences\n- MIT terms\n'
      + "## What's new\n- Real fix", 'android', ['Real fix']],
    [['Download instructions', '- Run setup now', 'Windows download',
      '- Windows-only thing', '## What changed', '- Faster sync',
      '- Download the app update faster'].join('\n'), 'windows',
      ['Faster sync', 'Download the app update faster']],
    // Bare multiword headings: every word whitelisted, sections skipped
    // or platform-scoped exactly like marked-up headings.
    [['Download and install', '- Run setup now', 'Licence and verification',
      '- MIT terms wall', 'SHA256SUMS and checksums', '- abc123',
      "What's new", '- Real fix'].join('\n'), 'android', ['Real fix']],
    [['Download and install', '- Run setup now', 'Licence and verification',
      '- MIT terms wall', 'SHA256SUMS and checksums', '- abc123',
      "What's new", '- Real fix'].join('\n'), 'windows', ['Real fix']],
    [['Windows and Android', '- Shared sync fix',
      'Windows update instructions', '- Windows-only polish',
      'Android update notes', '- Android-only polish',
      '## Improvements', '- Faster sync'].join('\n'), 'android',
      ['Shared sync fix', 'Android-only polish', 'Faster sync']],
    [['Windows and Android', '- Shared sync fix',
      'Windows update instructions', '- Windows-only polish',
      'Android update notes', '- Android-only polish',
      '## Improvements', '- Faster sync'].join('\n'), 'windows',
      ['Shared sync fix', 'Windows-only polish', 'Faster sync']],
    [['Install steps for Windows', '- Run setup now',
      '## What changed', '- Faster sync'].join('\n'), 'windows', ['Faster sync']],
    // Whitelist words in a list item are a note, never a heading.
    ["## What's new\n- Download and install\n- Install voice packs in one tap\n- Clearer shelves",
      'android', ['Download and install', 'Install voice packs in one tap', 'Clearer shelves']],
    // HTML, block-quoted and list-label headings scope their sections
    // exactly like ATX headings; other-platform bullets never leak.
    ['<h2>Windows</h2>\n- Tray fix\n<h2>Android</h2>\n- Resume fix',
      'android', ['Resume fix']],
    ['> ## Windows\n- Tray fix\n> ## Android\n- Resume fix',
      'android', ['Resume fix']],
    ['- Windows\n  - Tray fix\n- Android\n  - Resume fix',
      'android', ['Resume fix']],
    ["<h2>What's new</h2>\n- Resume fix", 'android', ['Resume fix']],
    ['- Windows:\n  - Tray fix\n- Android:\n  - Resume fix',
      'android', ['Resume fix']],
    ['- **Windows**\n  - Tray fix\n- **Android**\n  - Resume fix',
      'android', ['Resume fix']],
    // Colon inside bold in a list label scopes like a heading: nested
    // other-platform/download bullets never leak, and the label itself
    // never takes a brief slot (all 3 nested own bullets survive).
    ['- **Windows:**\n  - Tray fix\n- **Android:**\n  - Resume fix\n'
      + '  - Clearer shelves\n  - Faster sync',
      'android', ['Resume fix', 'Clearer shelves', 'Faster sync']],
    ['- **Windows:**\n  - Tray fix\n- **Android:**\n  - Resume fix',
      'windows', ['Tray fix']],
    ['- **Downloads:**\n  - Get it here\n- **Android:**\n  - Resume fix\n'
      + '  - Clearer shelves\n  - Faster sync',
      'android', ['Resume fix', 'Clearer shelves', 'Faster sync']],
    ['- __Windows:__\n  - Tray fix\n- __Android:__\n  - Resume fix',
      'android', ['Resume fix']],
    // Joint list label scopes to exactly the named platforms: included
    // for Android and Windows, excluded for Linux, label takes no slot.
    [['- Windows and Android:', '  - Shared sync fix', '  - Clearer shelves',
      '  - Faster resume', '- Linux:', '  - Linux polish'].join('\n'), 'android',
      ['Shared sync fix', 'Clearer shelves', 'Faster resume']],
    [['- Windows and Android:', '  - Shared sync fix', '  - Clearer shelves',
      '  - Faster resume', '- Linux:', '  - Linux polish'].join('\n'), 'windows',
      ['Shared sync fix', 'Clearer shelves', 'Faster resume']],
    [['- Windows and Android:', '  - Shared sync fix', '  - Clearer shelves',
      '  - Faster resume', '- Linux:', '  - Linux polish'].join('\n'), 'linux',
      ['Linux polish']],
    ['- **Windows and Android:**\n  - Shared sync fix', 'linux', []],
    ['- **Windows and Android:**\n  - Shared sync fix\n  - Clearer shelves\n'
      + '  - Faster resume', 'android',
      ['Shared sync fix', 'Clearer shelves', 'Faster resume']],
    // Native brief reparsed for the popup: a whitelist note line must not
    // become a non-keep heading scoping the notes after it.
    ['Download and install\nClearer shelves', 'android',
      ['Download and install', 'Clearer shelves']],
    ['Install steps for Windows\nClearer shelves', 'windows',
      ['Install steps for Windows', 'Clearer shelves']],
    ["## What's new\n- Download and install\n- Clearer shelves", 'android',
      ['Download and install', 'Clearer shelves']],
    ["## What's new\n- Install steps for Windows\n- Clearer shelves", 'windows',
      ['Install steps for Windows', 'Clearer shelves']],
    // Download noise needs its trailing word/end: feature notes that
    // merely start with download + update/app survive in every parser.
    ["## What's new\n- Download update packs for offline shelves\n"
      + '- Download the app update faster\n- Clearer shelves', 'android',
      ['Download update packs for offline shelves',
        'Download the app update faster', 'Clearer shelves']],
    // Installing is a download heading in ATX, plain and list form.
    ['## Installing\n- Run setup now\n## What changed\n- Faster sync',
      'android', ['Faster sync']],
    ['Installing\n- Run setup now\n## What changed\n- Faster sync',
      'android', ['Faster sync']],
    ['- Installing\n  - Run setup now\n- Android:\n  - Resume fix',
      'android', ['Resume fix']],
    // Emphasis/code must not defeat a list label (cleaned-text label
    // detection): '*Installing*'/'`Installing`' scope exactly like the
    // bare list label, never become a brief note that the popup
    // reparse then wipes. The plain brief form survives reparse when
    // only plain lines follow; structured content still scopes it.
    ['- *Installing*\n- Clearer shelves', 'android', []],
    ['- `Installing`\n- Clearer shelves', 'android', []],
    ['- *Installing*\n  - Run setup now\n- Android:\n  - Resume fix',
      'android', ['Resume fix']],
    ['- `Installing`\n  - Run setup now\n- Android:\n  - Resume fix',
      'android', ['Resume fix']],
    ['Installing\nClearer shelves', 'android',
      ['Installing', 'Clearer shelves']],
    ['- *Windows*\n  - Tray fix\n- *Android*\n  - Resume fix',
      'android', ['Resume fix']],
    ['- `Windows`\n  - Tray fix\n- `Android`\n  - Resume fix',
      'android', ['Resume fix']],
    // Joint plain labels scope to exactly the named platforms, every
    // separator form; the label itself never takes a brief slot.
    ['Android & Windows:\n- Shared fix\n- Clearer shelves\n- Faster sync',
      'linux', []],
    ['Android & Windows:\n- Shared fix\n- Clearer shelves\n- Faster sync',
      'android', ['Shared fix', 'Clearer shelves', 'Faster sync']],
    ['Windows, Android\n- Shared fix', 'linux', []],
    ['Windows/Android\n- Shared fix', 'linux', []],
    // Platform labels with app/only/version/users and aliases, plain,
    // list, numbered and __bold__ forms, scope like headings.
    ['Windows app\n- Tray fix\nAndroid:\n- Resume fix',
      'android', ['Resume fix']],
    ['- Windows app only:\n  - Tray fix\n- Android:\n  - Resume fix',
      'android', ['Resume fix']],
    ['1. __Windows app:__\n   - Tray fix\n2. __Android:__\n   - Resume fix',
      'android', ['Resume fix']],
    ['App for Windows\n- Tray fix\nAndroid:\n- Resume fix',
      'android', ['Resume fix']],
    ['Windows users only\n- Tray fix\nAndroid:\n- Resume fix',
      'android', ['Resume fix']],
    ['- Only for Windows:\n  - Tray fix\n- Android:\n  - Resume fix',
      'android', ['Resume fix']],
    ['Windows 11\n- Tray fix\nAndroid 14\n- Resume fix',
      'android', ['Resume fix']],
    ['Win32\n- Tray fix\nAndroid:\n- Resume fix', 'android', ['Resume fix']],
    ['Mac OS\n- Plat fix\nAndroid:\n- Resume fix', 'android', ['Resume fix']],
    ['iPhone\n- Plat fix\nAndroid:\n- Resume fix', 'android', ['Resume fix']],
    ['- Android app:\n  - Resume fix\n  - Clearer shelves\n  - Faster sync',
      'android', ['Resume fix', 'Clearer shelves', 'Faster sync']],
    // Download/checksum and what's-new list labels scope nested bullets
    // and reset the section; labels never take a brief slot.
    ['- Downloads and checksums:\n  - Get it here\n- Android:\n  - Resume fix\n'
      + '  - Clearer shelves\n  - Faster sync', 'android',
      ['Resume fix', 'Clearer shelves', 'Faster sync']],
    ['- Verification notes:\n  - abc123\n- Android:\n  - Resume fix',
      'android', ['Resume fix']],
    ['- Changelog:\n  - Old stuff\n- Android:\n  - Resume fix',
      'android', ['Resume fix']],
    ["- Windows:\n  - Tray fix\n- What's new:\n  - Real fix\n"
      + '  - Clearer shelves\n  - Faster sync', 'android',
      ['Real fix', 'Clearer shelves', 'Faster sync']],
    ['- Windows:\n  - Tray fix\n- Changes:\n  - Real fix',
      'android', ['Real fix']],
    // Nested section labels inherit the enclosing heading's scope:
    // a generic/platform/noise label under a Windows or Downloads
    // heading pushes deeper instead of popping it, in plain, bold,
    // list, code, emphasis, indented and summary forms, so its
    // bullets never leak; the following own heading still lands.
    ['## Windows\n- Features:\n  - Better tray\n## Android\n- Faster resume',
      'android', ['Faster resume']],
    ['## Downloads\n- Changes:\n  - Run setup\n## Android\n- Faster resume',
      'android', ['Faster resume']],
    ['## Windows\nFeatures:\n- Better tray\n## Android\n- Faster resume',
      'android', ['Faster resume']],
    ['## Windows\n**Features:**\n- Better tray\n## Android\n- Faster resume',
      'android', ['Faster resume']],
    ['## Windows\n- Improvements:\n  - Better tray\n## Android\n- Faster resume',
      'android', ['Faster resume']],
    ['## Windows\n- **Features:**\n  - Better tray\n## Android\n- Faster resume',
      'android', ['Faster resume']],
    ['## Windows\n- *Features:*\n  - Better tray\n## Android\n- Faster resume',
      'android', ['Faster resume']],
    ['## Windows\n- `Features:`\n  - Better tray\n## Android\n- Faster resume',
      'android', ['Faster resume']],
    ['## Windows\n  - Features:\n    - Better tray\n## Android\n- Faster resume',
      'android', ['Faster resume']],
    ['## Windows\n  Features:\n  - Better tray\n## Android\n- Faster resume',
      'android', ['Faster resume']],
    ['## Windows\n- Details:\n  - Better tray\n## Android\n- Faster resume',
      'android', ['Faster resume']],
    ['## Windows\nDetails:\n- Better tray\n## Android\n- Faster resume',
      'android', ['Faster resume']],
    ['## Windows\n**Details:**\n- Better tray\n## Android\n- Faster resume',
      'android', ['Faster resume']],
    ['## Downloads\n- Windows:\n  - Run setup\n## Windows\n- Tray fix',
      'windows', ['Tray fix']],
    ['## Downloads\n- Android:\n  - Run setup\n## Android\n- Resume fix',
      'android', ['Resume fix']],
    ['## Windows\n<details><summary>Features</summary>\n- Better tray\n</details>\n'
      + '## Android\n- Faster resume', 'android', ['Faster resume']],
    ['## Downloads\n<details><summary>Android</summary>\n- Run setup\n</details>\n'
      + '## Android\n- Resume fix', 'android', ['Resume fix']],
    // Label inside a label: an indented label inherits the outer
    // label's scope; sibling indented labels replace each other and
    // still inherit the outer own-platform scope.
    ['- Windows:\n  - Features:\n    - Better tray\n- Android:\n  - Resume fix',
      'android', ['Resume fix']],
    ['- Windows:\n  - **Features:**\n    - Better tray\n- Android:\n  - Resume fix',
      'android', ['Resume fix']],
    ['- Downloads:\n  - Android:\n    - Run setup\n- What\'s new:\n  - Real fix',
      'android', ['Real fix']],
    ['## What\'s new\n- Windows:\n  - Features:\n    - Better tray\n'
      + '- Android:\n  - Resume fix', 'android', ['Resume fix']],
    ['- Android:\n  - Features:\n    - Resume fix\n  - Fixes:\n    - Clearer shelves\n'
      + '- Windows:\n  - Tray fix', 'android', ['Resume fix', 'Clearer shelves']],
    ['## Windows\n- Features:\n  - Details:\n    - Better tray\n'
      + '## Android\n- Faster resume', 'android', ['Faster resume']],
    // Following own notes are not wiped by a nested noise/other
    // label: a sibling label under the own heading scopes them again.
    ['## Android\n- Installing:\n  - Run setup\n- Features:\n  - Resume fix',
      'android', ['Resume fix']],
    ['## Android\n- Windows:\n  - Tray fix\n- Features:\n  - Resume fix',
      'android', ['Resume fix']],
    // An unindented own-platform label under an other-platform
    // heading switches section; indented, it is nested and inherits.
    ['## Windows\n- Tray fix\n- Android:\n  - Resume fix',
      'android', ['Resume fix']],
    ['## Windows\n- Tray fix\nAndroid:\n- Resume fix',
      'android', ['Resume fix']],
    ['## Windows\n- Tray fix\n**Android**\n- Resume fix',
      'android', ['Resume fix']],
    ['## Android\n- Resume fix\n- Windows:\n  - Tray fix',
      'windows', ['Tray fix']],
    ['## Windows\n  - Android:\n    - Resume fix\n## Android\n- Faster resume',
      'android', ['Faster resume']],
    ["## What's new\n### Windows\n- Tray fix\n- Android:\n  - Resume fix",
      'android', ['Resume fix']],
    ['## Downloads\n### Windows\n- Android:\n  - Resume fix\n'
      + '## Android\n- Faster resume', 'android', ['Faster resume']],
    // Own-platform priority is keyed on structure, not bullets:
    // heading-structured plain prose puts the own section first,
    // while a flattened brief keeps its written order on reparse.
    ['## Shared improvements\nPlain one\nPlain two\nPlain three\n'
      + '## Windows\nTray fix', 'windows', ['Tray fix', 'Plain one', 'Plain two']],
    ['## Shared improvements\nPlain one\nPlain two\nPlain three\n'
      + '## Android\nResume fix', 'android', ['Resume fix', 'Plain one', 'Plain two']],
    ['## Shared improvements\nPlain one\nPlain two\nPlain three\n'
      + 'Android:\nResume fix', 'android', ['Resume fix', 'Plain one', 'Plain two']],
    ['Tray fix\nSyncs with Android desktop\nClearer shelves',
      'android', ['Tray fix', 'Syncs with Android desktop', 'Clearer shelves']],
    ['- Shared one\n- Android tray fix\n- Clearer shelves',
      'android', ['Android tray fix', 'Shared one', 'Clearer shelves']],
    ['Details:\nClearer shelves', 'android', ['Details:', 'Clearer shelves']],
    [null, 'android', []], [42, 'windows', []], ['', 'linux', []],
  ];
  for (const [body, platform, expected] of noteCases) {
    assert.deepEqual(briefLines(body, platform), expected,
      `vendor notes ${platform}: ${JSON.stringify(body).slice(0, 80)}`);
    assert.equal(briefNotes(body, platform), expected.join('\n'),
      `desktop notes ${platform}: ${JSON.stringify(body).slice(0, 80)}`);
    // End to end native -> popup: reparsing the native brief (plain
    // lines) in the vendor parser returns the same brief, never wipes it.
    assert.deepEqual(briefLines(briefNotes(body, platform), platform), expected,
      `native->popup ${platform}: ${JSON.stringify(body).slice(0, 80)}`);
  }
  // Cap: 3 bullets / 240 chars total; an over-long bullet is skipped for a
  // later short one that fits, never truncated into the cap breach.
  const long = n => `- ${'word '.repeat(30).trim()} ${n}`;
  const capped = briefLines([long(1), long(2), long(3), '- Short fix'].join('\n'), 'android');
  assert.equal(capped.length, 3);
  assert.ok(capped.join('\n').length <= 240, capped.join('\n').length);
  assert.equal(capped[2], 'Short fix');
  // Large notes stay linear: thousands of plain possible-brief labels
  // (near the 128 KB cap) and 20k plain lines must parse in bounded
  // time in both JS parsers, with the same verdicts as small notes.
  // The old per-label rescan took ~11 s for 2000 labels + a bullet.
  const plain20k = Array.from({ length: 20000 },
    (_, i) => `Plain note number ${i} here`).join('\n');
  for (const [body, expected] of [
    ['Details:\n'.repeat(14000), ['Details:']],
    ['Details:\n'.repeat(2000) + '- Real fix', ['Real fix']],
    ['Installing\n'.repeat(2000), ['Installing']],
    ['Installing\n'.repeat(2000) + '- Real fix', []],
    [plain20k, ['Plain note number 0 here', 'Plain note number 1 here',
      'Plain note number 2 here']],
    // One near-cap line of repeated markup openers: unbounded
    // comment/image/link/tag spans in cleanOf (and the old summary
    // extraction) rescanned to end-of-line from every opener and
    // froze for tens of seconds; span bounds keep it linear and
    // the real note after the line still lands.
    ['['.repeat(128000) + '\n- Real fix', ['Real fix']],
    ['!['.repeat(64000) + '\n- Real fix', ['Real fix']],
    ['<'.repeat(128000) + '\n- Real fix', ['Real fix']],
    ['<!--'.repeat(32000) + '\n- Real fix', ['Real fix']],
    ['<summary'.repeat(16000) + '\n- Real fix', ['Real fix']],
  ]) {
    for (const [name, parse] of [
      ['vendor', () => briefLines(body, 'android')],
      ['desktop', () => briefLinesDesktop(body, 'win32')],
    ]) {
      const started = Date.now();
      assert.deepEqual(parse(), expected, `${name} large notes verdict`);
      assert.ok(Date.now() - started < 2000,
        `${name} large notes (${body.length} chars) parse bounded, took ${Date.now() - started}ms`);
    }
  }
  // No asset for this device still answers with version + filtered notes
  // from the same fetch; a pinned asset adds name/size only.
  assert.deepEqual(updateInfo({ ...noted, assets: [] }, 'darwin'),
    { version: '1.20.1', notes: 'Faster playback resume\nClearer update dialog\nFixed highlight jump' });
  assert.deepEqual(updateInfo(noted, 'win32'),
    { version: '1.20.1', notes: 'Faster playback resume\nClearer update dialog\nFixed highlight jump',
      name: asset.name, size: asset.size });
  assert.equal(updateInfo({ ...noted, draft: true }, 'win32'), null);
  for (const bad of [
    { ...release, assets: [{ ...asset, browser_download_url: 'https://evil.example/x.exe' }] },
    { ...release, assets: [{ ...asset, digest: 'sha256:xyz' }] },
    { ...release, assets: [{ ...asset, size: 0 }] },
    { ...release, assets: [{ ...asset, name: 'AnF-Books-Android-1.20.1.apk' }] },
    { ...release, draft: true }, { ...release, assets: null },
  ]) assert.equal(updateAsset(bad, 'win32'), null, JSON.stringify(bad).slice(0, 120));
  assert.equal(updateAsset(release, 'darwin'), null, 'no asset, no download');
  assert.match(message('1.19.0', '1.19.0'), /You're up to date/);
  assert.match(message('1.19.0', '1.18.9'), /No newer stable version.*latest stable is 1\.18\.9; this app is 1\.19\.0/);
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
  assert.match(main, /thingsbook:check-release',metadataHandler\(trusted,\(\)=>readUpdateInfo\(process\.platform\)\)/);
  assert.doesNotMatch(main, /readRelease/, 'one fetch per check: no-asset never becomes a false error');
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
  assert.match(main, /readUpdateInfo\(process\.platform\)\.then\(info=>\{[\s\S]*?thingsbook:release-notice/);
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
  assert.match(renderer, /if\(!info\?\.name\|\|!info\?\.size\)\{if\(dlUi\)dlUi\.panel\.hidden=true;/);
  assert.match(panel, /if \(!info\?\.name \|\| !info\?\.size\) \{ panel\.hidden = true; return; \}/);
  // Manual check bypasses snooze/skip; no-asset Download now is visible
  // but disabled; Download now yields to the progress panel, whose
  // licence stays a collapsed labelled disclosure (never display:none)
  // and whose duplicate start button hides only while idle in the popup.
  assert.match(renderer, /showNotice\(info, false, true\)/);
  assert.match(renderer, /downloadNow\.disabled = !\(info\?\.name && info\?\.size\)/);
  assert.match(renderer, /release-notice-error/);
  assert.match(panel, /classList\.toggle\('yield'/);
  assert.match(panel, /Licence and verification/);
  assert.match(panel, /lastState && !\['idle', 'cancelled'\]/,
    're-offer preserves an in-flight/paused/done/error panel, Retry included');
  // Android notes are wired from the release body into the popup info,
  // and a duplicate mount returns before creating a second footer area.
  assert.match(android, /\.put\("notes",ReleaseMetadata\.briefNotes\(release\.optString\("body",""\)\)\)/,
    'Android briefNotes wired from release body');
  assert.match(renderer, /if \(document\.querySelector\('\.release-check'\)\) return;/,
    'duplicate mount is a real early return, not a detached no-op');
  const css = src('outputs/ThingsBook/style.css');
  assert.doesNotMatch(css, /\.inapp-download details\{display:none\}/,
    'licence disclosure must not be hidden forever');
  assert.match(css, /\[data-state="idle"\]>\:is\(progress,\.fine,\[data-action="start"\]\)\{display:none\}/,
    'only the idle duplicate note/start/progress hide inside the popup');
  assert.match(css, /\.release-notice\.yield \.download-now\{display:none\}/);
  assert.match(css, /\.inapp-download summary\{[^}]*min-height:48px/);
  assert.doesNotMatch(renderer, /target = '_blank'|releaseUrl|github\.com/);
  assert.match(preload, /onReleaseNotice:handler=>ipcRenderer\.on\('thingsbook:release-notice'/);
  assert.match(android, /onPageFinished[\s\S]*?!launchReleaseChecked[\s\S]*?checkRelease\(true\)/);
  assert.match(android, /ThingsUpdateAndroidAuto/);
  assert.doesNotMatch(main+renderer, /setInterval/, 'launch check must not poll');
  assert.doesNotMatch(renderer, /fetch\(|XMLHttpRequest/, 'renderer never requests the release itself');
  console.log('Windows/Linux mocked native GET, pinned in-app update asset, caller binding; Android wire and launch notice: OK');
}
main().catch(error=>{console.error(error);process.exitCode=1;});
