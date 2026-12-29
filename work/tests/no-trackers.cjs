'use strict';
// No trackers, analytics, session replay, fingerprinting, remote
// scripts/fonts/CDN, beacons or third-party iframes may load in the
// shipped app, before consent or ever. User-initiated and BYOK
// requests (catalog search/download, Ask with the user's own key,
// KOReader sync to the user's server, the GitHub release-metadata
// check) are features, not trackers, and are not banned here; what
// is banned is any third party observing the reader.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..', '..');
const TRACKERS = [
  /googletagmanager|google-analytics|analytics\.google|\bgtag\s*\(|dataLayer/,
  /connect\.facebook\.net|facebook\.net\/.*fbevents|\bfbq\s*\(/,
  /hotjar|fullstory|clarity\.ms|mixpanel|segment\.(io|com)|amplitude\.com/,
  /@sentry|sentry\.io|posthog|analytics\.tiktok|tiktok.*pixel/i,
  /fingerprintjs|session[- ]?replay|rrweb|logrocket|plausible\.io|matomo/i,
  /fonts\.googleapis|fonts\.gstatic|cdnjs\.cloudflare|unpkg\.com|cdn\.jsdelivr/,
  /sendBeacon/,
  /firebase|crashlytics|\bAD_ID\b|advertising.?id/i,
];
// Bundled OCR library defaults point at a CDN, but the controller
// overrides worker/core/language paths to bundled files (asserted
// below) and the CSP forbids the CDN, so those strings never load.
// Dictionary JSON is word definitions ("sentry", "segment"), not code.
const SKIP = [
  /vendor[/\\]dictionary[/\\]/,
  /vendor[/\\]ocr[/\\](tesseract|worker)\.min\.js$/,
];
const EXT = new Set(['.html', '.css', '.js', '.mjs', '.cjs', '.java', '.json', '.xml']);

function* walk(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) yield* walk(full);
    else if (EXT.has(path.extname(entry.name))) yield full;
  }
}

const shipped = [
  path.join(root, 'outputs', 'ThingsBook'),
  path.join(root, 'work', 'thingsbook-desktop'),
];
let scanned = 0;
for (const dir of shipped) {
  for (const file of walk(dir)) {
    const rel = path.relative(root, file);
    if (SKIP.some(re => re.test(rel))) continue;
    if (/package-lock\.json$|native-licenses/.test(rel)) continue;
    scanned++;
    const text = fs.readFileSync(file, 'utf8');
    for (const re of TRACKERS) {
      assert.doesNotMatch(text, re, `${rel} must not contain ${re}`);
    }
    if (file.endsWith('.html')) {
      assert.doesNotMatch(text,
        /<(script|link|img|iframe)[^>]+(src|href)\s*=\s*["']https?:\/\//i,
        `${rel} must not load remote scripts/styles/images/frames`);
    }
    if (file.endsWith('.css')) {
      assert.doesNotMatch(text, /@import\s+url\(["']?https?:|url\(["']?https?:/i,
        `${rel} must not load remote fonts/styles`);
    }
  }
}
assert.ok(scanned > 50, `expected the shipped bundle, scanned only ${scanned} files`);

const index = fs.readFileSync(
  path.join(root, 'outputs', 'ThingsBook', 'index.html'), 'utf8');
assert.match(index, /script-src 'self'/, 'CSP keeps scripts same-origin');
assert.match(index, /frame-src 'none'/, 'CSP forbids iframes entirely');
assert.match(index, /img-src 'self' blob: data:/, 'CSP keeps images local');

const ocr = fs.readFileSync(path.join(
  root, 'outputs', 'ThingsBook', 'vendor', 'ocr', 'controller.js'), 'utf8');
assert.match(ocr, /workerPath:root\+'worker\.min\.js'/, 'OCR worker is bundled');
assert.match(ocr, /corePath:root/, 'OCR core is bundled');
assert.match(ocr, /langPath:root/, 'OCR language data is bundled');

console.log(`no-trackers: clean (${scanned} shipped files scanned)`);
