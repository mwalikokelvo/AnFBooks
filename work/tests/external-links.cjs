'use strict';
// Footer links open in the system browser in the installed shells (user Dec 10:
// fix for the next update). The Ko-fi tip jar and the GitHub issue links are the only
// external pages allowed out; every other navigation stays blocked exactly as before.
// Node only: the desktop allowlist is pure, and the Android handler is asserted on
// source (no JVM test harness in this repo).
const fs = require('node:fs'), path = require('node:path');
const assert = require('node:assert/strict');
const { isExternalLink, EXTERNAL_LINKS, EXACT_EXTERNAL_LINKS } = require('../thingsbook-desktop/external-links.cjs');

// The allowlist is exactly the two footer destinations.
assert.deepEqual(EXTERNAL_LINKS, [
  'https://ko-fi.com/alwaysnforever1',
  'https://github.com/mwalikokelvo/AnFBooks/issues/new',
  'mailto:alwaysnforeverapps@gmail.com',
]);


// Writing-course official pages: pinned EXACTLY, no suffix variants and
// no general host widening (a lecture link must open; nothing else may).
assert.deepEqual(EXACT_EXTERNAL_LINKS, [
  'https://www.youtube.com/playlist?list=PLSH_xM-KC3ZvzkfVo_Dls0B5GiE2oMcLY',
  'https://www.youtube.com/playlist?list=PLSH_xM-KC3Zv-79sVZTTj-YA6IAqh8qeQ',
  'https://www.brandonsanderson.com/blogs/blog/brandon-sandersons-writing-class-2025-week-1',
  'https://www.brandonsanderson.com/pages/byu-class-information',
  'https://podcasts.apple.com/au/podcast/on-writing-with-brandon-sanderson-full-writing/id1798308121',
]);
for (const url of EXACT_EXTERNAL_LINKS) assert.equal(isExternalLink(url), true, `${url} opens externally`);
for (const url of [
  ...EXACT_EXTERNAL_LINKS.map(u => u + '/'),
  ...EXACT_EXTERNAL_LINKS.map(u => u + (u.includes('?') ? '&x=1' : '?x=1')),
  ...EXACT_EXTERNAL_LINKS.map(u => u + '#x'),
  ...EXACT_EXTERNAL_LINKS.map(u => u.replace('https://', 'http://')),
  'https://www.youtube.com/playlist?list=OTHER',
  'https://www.youtube.com/watch?v=abc',
  'https://www.brandonsanderson.com/',
  'https://www.brandonsanderson.com/blogs/blog/other',
  'https://podcasts.apple.com/au/podcast/other/id1',
  'https://www.youtube.com.evil.example/playlist?list=PLSH_xM-KC3ZvzkfVo_Dls0B5GiE2oMcLY',
]) assert.equal(isExternalLink(url), false, `${url} stays blocked`);

// Opens: the two footer links on main, and the bug/suggestion template links
// from staging PR #94 (same destination, ?template= query).
for (const url of [
  'https://ko-fi.com/alwaysnforever1',
  'https://ko-fi.com/alwaysnforever1/',
  'https://github.com/mwalikokelvo/AnFBooks/issues/new',
  'https://github.com/mwalikokelvo/AnFBooks/issues/new?template=bug_report.md',
  'https://github.com/mwalikokelvo/AnFBooks/issues/new?template=feature_request.md',
  'mailto:alwaysnforeverapps@gmail.com',
  'mailto:alwaysnforeverapps@gmail.com?subject=AnF%20Books%20feedback',
  'https://openlibrary.org/works/OL123W', // borrow deep-link
]) assert.equal(isExternalLink(url), true, `${url} opens externally`);

// Stays blocked: anything else, including lookalikes on the same hosts.
for (const url of [
  'https://ko-fi.com/someone-else',
  'https://ko-fi.com/alwaysnforever1x',
  'https://github.com/mwalikokelvo/AnFBooks/issues/newcomer',
  'https://github.com/mwalikokelvo/AnFBooks/issues/123',
  'https://github.com/mwalikokelvo/AnFBooks',
  'https://github.com/mwalikokelvo/AnFBooks/releases/tag/v1.20.1', // update downloads in-app, never a page
  'https://github.com/mwalikokelvo/AnFBooks/releases',
  'https://github.com/mwalikokelvo/AnFBooks/releases/tag/v1.20.1-beta.1',
  'https://github.com/mwalikokelvo/AnFBooks/releases/tag/v1.20.1/extra',
  'https://github.com/mwalikokelvo/AnFBooks/releases/tag/v1.20.1?x=1',
  'https://github.com/mwalikokelvo/AnFBooks/releases/download/v1.20.1/AnF-Books-Android-1.20.1.apk',
  'https://github.com/other/AnFBooks/releases/tag/v1.20.1',
  'https://github.com/other/AnFBooks/issues/new',
  'http://ko-fi.com/alwaysnforever1',
  'mailto:someone-else@example.com',
  'mailto:alwaysnforeverapps@gmail.comx',
  'https://openlibrary.org/works/OL123W?borrow=1',
  'https://openlibrary.org/works/OL123W/extra',
  'https://openlibrary.org/works/OL123M',
  'https://openlibrary.org/account/login',
  'https://openlibrary.org.evil.example/works/OL123W',
  'https://evil.example.com/',
  'thingsbook://library/',
  '',
  null,
  undefined,
  42,
]) assert.equal(isExternalLink(url), false, `${url} stays blocked`);

// A ".." step climbs out of the allowed page: the browser resolves
// ko-fi.com/alwaysnforever1/../someone to ko-fi.com/someone, so it stays blocked.
// Same for encoded dots (%2e) and backslashes, which browsers also read as "/".
for (const url of [
  'https://ko-fi.com/alwaysnforever1/../someone-else',
  'https://ko-fi.com/alwaysnforever1/..',
  'https://github.com/mwalikokelvo/AnFBooks/issues/new/../../../other/repo',
  'https://github.com/mwalikokelvo/AnFBooks/issues/new/%2e%2e/%2e%2e/other',
  'https://github.com/mwalikokelvo/AnFBooks/issues/new/.%2e/x',
  'https://github.com/mwalikokelvo/AnFBooks/issues/new\\..\\other',
]) assert.equal(isExternalLink(url), false, url + ' stays blocked');

// Every footer link on main is an allowed destination.
const html = fs.readFileSync(path.join(__dirname, '../../outputs/ThingsBook/index.html'), 'utf8');
const footer = (html.match(/<footer>[\s\S]*?<\/footer>/) || [])[0] || '';
const hrefs = [...footer.matchAll(/<a[^>]+href="([^"]*)"/g)].map((m) => m[1]); // anchors only: svg <use href="#i-..."> is an icon, not a link
assert(hrefs.length > 0, 'footer has links');
for (const href of hrefs) assert.equal(isExternalLink(href), true, `footer link ${href} opens externally`);

// Desktop shell wires the allowlist into both navigation paths, and denies
// everything else.
const main = fs.readFileSync(path.join(__dirname, '../thingsbook-desktop/main.cjs'), 'utf8');
assert.match(main, /\{[^}]*\bshell\b[^}]*\}=require\(/, 'main.cjs imports shell from electron');
assert.match(main, /require\('\.\/external-links\.cjs'\)/, 'main.cjs uses the shared allowlist');
assert.match(main, /setWindowOpenHandler\(\(\{url\}\)=>\{if\(isExternalLink\(url\)\)shell\.openExternal\(url\)\.catch\(\(\)=>\{\}\);return \{action:'deny'\};\}\)/, 'new windows open allowed links externally and deny the rest');
assert.match(main, /will-navigate',\(event,url\)=>\{if\(isExternalLink\(url\)\)\{event\.preventDefault\(\);shell\.openExternal\(url\)/, 'same-window navigation opens allowed links externally');
assert.match(main, /else if\(!ownUrl\(url\)\)event\.preventDefault\(\);\}\);/, 'same-window navigation still blocks everything else');

// Android shell carries the same allowlist, with multiple-windows support so
// target=_blank taps reach onCreateWindow at all.
const java = fs.readFileSync(path.join(__dirname, '../../outputs/ThingsBook/android/java/com/thingsbook/library/MainActivity.java'), 'utf8');
for (const url of EXTERNAL_LINKS) assert(java.includes(`"${url}"`), `MainActivity allowlists ${url}`);
for (const url of EXACT_EXTERNAL_LINKS) assert(java.includes(`"${url}"`), `MainActivity pins exact writing-course link ${url}`);
assert(java.includes('for(String exact:EXACT_EXTERNAL_LINKS)if(url.equals(exact))return true;'), 'Android exact links match by equality only, no suffix widening');
assert(java.includes('url.matches("https://openlibrary\\\\.org/works/OL[1-9][0-9]{0,12}W")'), 'Android allowlists borrow work pages only');
assert(!java.includes('releases/tag'), 'Android never opens a release page; updates download in-app');
assert(java.includes('s.setSupportMultipleWindows(true);'), 'multiple windows enabled for target=_blank links');
assert.match(java, /onCreateWindow\(WebView w,boolean dialog,boolean userGesture,android\.os\.Message resultMsg\)/, 'onCreateWindow handles new windows');
// Android applies the same dot-segment / backslash block as the desktop allowlist.
assert(java.includes("if(url.indexOf('\\\\')>=0)return false;"), 'Android blocks backslashes');
assert(java.includes("seg.replace(\"%2e\",\".\").replace(\"%2E\",\".\")") && java.includes('d.equals(".")||d.equals("..")'), 'Android blocks dot segments');
assert(java.includes('Intent.ACTION_VIEW'), 'external links open with an ACTION_VIEW intent');
// The local release-metadata action runs before this fallback. Verify the
// external-link and local-origin guards inside the primary WebView callback.
const sameWindow = java.match(/@Override public boolean shouldOverrideUrlLoading\(WebView w,WebResourceRequest r\)\s*\{([\s\S]*?)^      \}/m)?.[1] || '';
assert.match(sameWindow, /if\s*\(isExternalLink\(url\)\)\s*\{\s*openExternal\(url\);\s*return true;\s*\}\s*return !url\.startsWith\(origin\);\s*$/, 'same-window navigation opens allowed links externally and still blocks non-local destinations');

console.log('external-links: all checks passed');
