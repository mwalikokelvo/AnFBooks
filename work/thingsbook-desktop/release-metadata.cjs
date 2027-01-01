'use strict';
const https = require('node:https');
const ENDPOINT = 'https://api.github.com/repos/mwalikokelvo/AnFBooks/releases/latest';
const LIMIT = 128 * 1024;
const TIMEOUT = 5000;
const TAG = /^v?((?:0|[1-9]\d{0,5})\.(?:0|[1-9]\d{0,5})\.(?:0|[1-9]\d{0,5}))(?![\s\S])/;

function fetchRelease(request = https.request, timeout = TIMEOUT) {
  return new Promise(resolve => {
    let req, finished = false;
    const finish = version => {
      if (finished) return;
      finished = true;
      clearTimeout(timer);
      req?.destroy();
      resolve(version);
    };
    const timer = setTimeout(() => finish(null), timeout);
    try {
      // No Chromium session, cookies, redirects, app state or caller data.
      req = request(ENDPOINT, { method: 'GET', agent: false, headers: {
        Accept: 'application/vnd.github+json', 'User-Agent': 'AnF-Books',
        'Accept-Encoding': 'identity', 'Cache-Control': 'no-store'
      } }, res => {
        const { headers } = res;
        if (res.statusCode !== 200 || Number(headers['content-length']) > LIMIT ||
            (headers['content-encoding'] && headers['content-encoding'] !== 'identity') ||
            !/^application\/(?:json|vnd\.github\+json)(?:;|$)/i.test(headers['content-type'] || '')) return finish(null);
        let size = 0;
        const chunks = [];
        res.on('data', chunk => {
          if ((size += chunk.length) > LIMIT) finish(null);
          else chunks.push(chunk);
        });
        res.on('error', () => finish(null));
        res.on('close', () => finish(null));
        res.on('end', () => {
          try {
            finish(JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(chunks))));
          } catch { finish(null); }
        });
      });
      req.on('error', () => finish(null));
      req.end();
    } catch { finish(null); }
  });
}

function metadataHandler(isTrusted, check = readRelease) {
  let pending = false;
  return async (event, ...args) => {
    if (args.length || !isTrusted(event) ||
        !['thingsbook://library/', 'thingsbook://library/index.html'].includes(event.senderFrame.url.split('#', 1)[0]) ||
        pending) return null;
    pending = true;
    try { return await check(); } finally { pending = false; }
  };
}
async function readRelease(request, timeout) {
  const value = await fetchRelease(request, timeout);
  const tag = typeof value?.tag_name === 'string' && TAG.exec(value.tag_name);
  return value?.draft === false && value?.prerelease === false && tag ? tag[1] : null;
}
const PLATFORM_ALIASES = [['android', /\bandroid\b/], ['windows', /\b(?:windows|win32|win)\b/],
  ['linux', /\blinux\b/], ['macos', /\b(?:macos|mac os|mac|osx|os x)\b/],
  ['ios', /\b(?:ios|iphone|ipad)\b/]];
const NOTE_NOISE = /\b(?:uninstall\w*|checksum\w*|sha-?(?:1|256|512)\w*|md5\w*|smartscreen|gatekeeper|notar\w+|tarball|licen[cs]\w*|copyright|apk|exe|msi|dmg|pkg|appimage|deb|rpm|ipa|installer)\b|\bdownload\w*\s+(?:the\s+|this\s+)?(?:update|app|apk|installer|release|file)(?:\s+(?:from|here|below|now)\b|\s*[.!:]?\s*$)|\bdownload\w*\s+(?:here|below|now|from|at)\b|\binstall\w*\s+(?:the\s+|this\s+)?(?:update|app|apk|over|before|after)\b|\bverif\w+\s+(?:the\s+)?(?:checksum|sha|signature|download|update|file|installer)\b|\bextract\w*\s+(?:the\s+)?(?:tarball|archive|update|file|folder)\b|\.(?:apk|exe|dmg|appimage|tar\.gz|zip|msi|pkg|deb|rpm|ipa)\b|\bdownloads?\s+(?:are|is)\s+available\b|\bget\s+(?:the\s+)?(?:update|app)\s+(?:from|at|here)\b|\b(?:play store|app store|microsoft store|full changelog|third-party (?:notices|licen[cs]es)|release page|release assets)\b|^[a-f0-9]{32,}$/i;
const HEADING_NOISE = /^(?:downloads?|install(?:er|ation|ing)?|licen[cs]es?|checksums?|sha-?(?:1|256|512)\w*|assets?|changelog|notices|verification|signatures?)\b|\b(?:download|install)\b.*\b(?:update|app|android|windows|linux|macos|ios|apk|exe|dmg)\b|\b(?:changelog|notices)\b/i;
const WHATS_NEW = /\b(?:what'?s new|what changed|highlights?|new in this (?:version|release))\b/i;
// Section labels in every written form: platform labels (joint, app/only/
// version/users/download suffixes, for-prefixes, aliases), download/
// checksum/licence labels and what's-new labels, plain or as list items.
const PLAT = '(?:android|windows|win32|win|linux|macos|mac os|mac|osx|os x|ios|iphone|ipad)';
const PLATS = PLAT + '(?:\\s*(?:,|&|\\/)\\s*' + PLAT + '|\\s+and\\s+' + PLAT + ')*';
const PLAT_LABEL = '(?:(?:only\\s+for|for)\\s+)?' + PLATS
  + '(?:\\s+(?:only|users?|app|version|updates?|notes?|downloads?|install(?:ing|ation)?|instructions?|guide|steps?|\\d+(?:\\.\\d+)*))*'
  + '|(?:app|version|updates?|notes?|downloads?|install(?:ing|ation)?)'
  + '(?:\\s+(?:app|version|updates?|notes?|instructions?|guide))*\\s+for\\s+' + PLATS
  + '(?:\\s+(?:only|users?))*';
const NOISE_CORE = '(?:downloads?|install(?:ing|ation|er)?|licen[cs]es?|checksums?|sha-?(?:1|256|512)\\w*|assets?|changelog|verification|signatures?|notices?)';
const NOISE_LABEL = NOISE_CORE + '(?:\\s+(?:instructions?|information|details|notes?|page|links?|guide|steps?))?'
  + '(?:\\s+(?:and|&)\\s+' + NOISE_CORE + '(?:\\s+(?:instructions?|information|details|notes?|page|links?|guide|steps?))?)?';
const SECTION_LABEL = "(?:what'?s new|what changed|highlights?|changes|features|fixes|improvements"
  + '|version\\s+v?\\d+(?:\\.\\d+)+|v?\\d+\\.\\d+(?:\\.\\d+)*)';
const CORE_LABEL = new RegExp('^(?:' + PLAT_LABEL + '|' + NOISE_LABEL + '|' + SECTION_LABEL + '):?$', 'i');
const NOISE_LABEL_RE = new RegExp('^(?:' + NOISE_LABEL + '):?$', 'i');
// 'Download and install' as a list item is a feature note (pinned fixture),
// never a section label; as a plain line it scopes only structured content.
const COMBO_PAIR = /^(?:downloads?\s+(?:and|&)\s+install(?:ing|ation)?|install(?:ing|ation)?\s+(?:and|&)\s+downloads?):?$/i;
const WHITELIST_WORD = /^(?:downloads?|installs?|installation|installing|checksums?|sha-?256(?:sums)?|licen[cs]e|assets|windows|android|linux|macos|mac|ios|instructions?|verification|notes?|only|for|changes|fixes|features|improvements|highlights?|what'?s|new|updates?|guide|steps?|and)$/;
// What's new, brief and plain: at most 3 bullets / 240 chars for THIS
// platform. Other-platform and download/checksum/licence sections (nested
// headings included), markdown/HTML/links/images never reach the popup.
// The Android and desktop parsers implement this same spec; shared
// fixtures in the tests pin all three to identical output.
function briefLines(raw, platform) {
  if (typeof raw !== 'string') return [];
  const ownRaw = (platform || '').toLowerCase();
  const own = { win32: 'windows', win: 'windows', darwin: 'macos', mac: 'macos' }[ownRaw]
    || (PLATFORM_ALIASES.some(([name]) => name === ownRaw) ? ownRaw : '');
  const platformsIn = text => PLATFORM_ALIASES.filter(([, re]) => re.test(text)).map(([name]) => name);
  // Span bounds are identical in all three parsers: unbounded comment/
  // image/link/autolink/tag spans rescan to end-of-line from every
  // repeated opener ('[' or '<' filling a near-cap line froze the
  // popup for tens of seconds; a closing-char guard does not help
  // when the closer sits at the end). Bounds stay generous against
  // the 90-char brief; an over-bound span is left as plain text.
  const cleanOf = line => line
    .replace(/<!--.{0,1024}?-->/g, '')
    .replace(/!\[[^\]]{0,256}\](?:\([^)]{0,1024}\)|\[[^\]]{0,512}\])?/g, '')
    .replace(/\[([^\]]{1,256})\](?:\([^)]{0,1024}\)|\[[^\]]{0,512}\])/g, '$1')
    .replace(/<https?:\/\/[^>\s]{1,1024}>/g, '').replace(/https?:\/\/\S+/g, '')
    .replace(/\bwww\.\S+/g, '').replace(/\b[\w.+-]+@[\w-]+\.[\w.]+\b/g, '')
    .replace(/<[^>]{1,256}>/g, '')
    .replace(/^(?:>\s?)+/, '').replace(/^(?:[-*+•]|\d+[.)])\s+/, '')
    .replace(/^\[[ xX]\]\s+/, '')
    .replace(/(\*\*|__|~~|`)/g, '')
    .replace(/(^|\s)[*_]([^*_]+)[*_](?=\s|$|[.,;:])/g, '$1$2')
    .replace(/:[a-z][a-z0-9_+-]*:/g, '')
    .replace(/&nbsp;/gi, ' ').replace(/&lt;/gi, '<').replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"').replace(/&#39;|&apos;/gi, "'").replace(/&amp;/gi, '&')
    .replace(/[<>]/g, '').replace(/\s+/g, ' ').trim();
  // Summary text after the last <summary...> tag, as the old
  // /.*<summary[^>]*>/i replace took it, but scanned once: that
  // pattern (even span-bounded) rescans from every repeated
  // '<summary' opener and froze on a near-cap line of them. The
  // first line-terminator segment holding a closed summary tag
  // wins, matching where the old match could start.
  const summaryOf = line => {
    const lastGt = line.lastIndexOf('>');
    let from = 0, at = -1;
    for (let i = 0; i <= line.length; i++) {
      if (i === line.length || '\n\r\u2028\u2029'.includes(line[i])) {
        if (at >= 0) return line.slice(0, from) + line.slice(line.indexOf('>', at + 8) + 1);
        from = i + 1;
      } else if (line[i] === '<' && i <= lastGt - 8
          && /^<summary/i.test(line.slice(i, i + 8))) at = i;
    }
    return line;
  };
  const found = [], seen = new Set(), stack = [];
  let structured = false;
  let fenced = false, htmlSkip = '';
  const lines = raw.replace(/\r\n?/g, '\n').split('\n');
  const heading = (level, text, meta = {}) => {
    const head = cleanOf(text).toLowerCase(), foundPlatforms = platformsIn(head);
    const keep = !NOTE_NOISE.test(head) && !HEADING_NOISE.test(head)
      && (!foundPlatforms.length || (own !== '' && foundPlatforms.includes(own)));
    if (!meta.label) structured = true;
    while (stack.length && stack[stack.length - 1].level >= level) stack.pop();
    stack.push({ level, keep, whats: WHATS_NEW.test(head),
      own: own !== '' && foundPlatforms.includes(own), plats: foundPlatforms,
      noise: NOTE_NOISE.test(head) || HEADING_NOISE.test(head),
      label: !!meta.label, indent: meta.indent || 0 });
  };
  // A section label is subordinate to the enclosing real heading: it
  // pushes one level deeper, so it inherits that heading's keep/whats/
  // own scope instead of popping it (a generic label under a Windows
  // or Downloads heading must not resurrect its bullets). Sibling
  // labels at that tier replace each other; an indented label nests
  // under the nearest shallower label and inherits it too. The one
  // switch: an unindented own-platform label under an other-platform
  // heading starts this platform's section at the heading's level.
  const labelHeading = (text, indent, summary = false) => {
    structured = true;
    const head = cleanOf(text).toLowerCase(), fps = platformsIn(head);
    let hi = -1;
    stack.forEach((entry, index) => { if (!entry.label) hi = index; });
    const enclosing = hi >= 0 ? stack[hi] : null;
    const chain = stack.slice(hi + 1);
    let level;
    const sameIndent = indent > 0
      ? [...chain].reverse().find(entry => entry.indent === indent) : null;
    const parent = indent > 0
      ? [...chain].reverse().find(entry => entry.indent < indent) : null;
    if (sameIndent) level = sameIndent.level;
    else if (parent) level = parent.level + 1;
    else if (!summary && indent === 0 && enclosing && fps.includes(own)
        && enclosing.plats.length && !enclosing.plats.includes(own)
        && !enclosing.noise && !enclosing.whats) level = enclosing.level;
    else level = enclosing ? enclosing.level + 1 : 2;
    heading(level, text, { label: true, indent });
  };
  const indentOf = raw => {
    let width = 0;
    for (const ch of (/^[ \t]*/.exec(raw) || [''])[0])
      width = ch === '\t' ? width + 4 - width % 4 : width + 1;
    return width;
  };
  // A plain label line that could itself be a brief note (the native brief
  // is plain lines, reparsed for the popup) must not scope the notes after
  // it: it is a heading only when structured section content follows.
  // Platform/section core labels can never be brief notes, and
  // other-platform lines can never be this platform's brief notes, so
  // those always scope. A plain download/install core label can be a
  // brief note when only plain lines follow (structuredAhead still
  // scopes it over bullets/headings). Marked labels are never brief.
  const possibleBrief = text => {
    const plats = platformsIn(text.toLowerCase());
    return (!CORE_LABEL.test(text) || COMBO_PAIR.test(text) || NOISE_LABEL_RE.test(text))
      && !NOTE_NOISE.test(text) && (!plats.length || plats.includes(own))
      && !/^anf books v?\d+\.\d+\.\d+\.?$/i.test(text);
  };
  const labelOf = line => {
    const bold = /^(?:\*\*|__)(.+?)(?:\*\*|__):?$/.exec(line);
    if (bold) return { text: cleanOf(bold[1]), marked: true, gate: true };
    const stripped = line.replace(/(\*\*|__)/g, '');
    // Label detection on cleaned text: single-asterisk/code emphasis
    // ('- *Installing*', '- `Installing`') must not defeat the label
    // that cleanOf would otherwise turn into a brief note. List form
    // and any markup around a bare core label are marked; a bare
    // plain core label stays unmarked (possibleBrief decides).
    const cleaned = cleanOf(line);
    if (CORE_LABEL.test(cleaned)) {
      const list = /^(?:>\s?)*(?:[-*+•]|\d+[.)])\s+/.test(line);
      if (COMBO_PAIR.test(cleaned))
        return list ? null : { text: cleaned, marked: false, gate: true };
      return { text: cleaned, marked: list || cleaned !== line, gate: true };
    }
    // Generic colon descriptors ('Details:', '- Details:', '- `Details:`')
    // scope like core labels; a bare plain one is still possibleBrief,
    // so a flattened brief line ending in a colon survives reparse.
    const generic = /^([A-Za-z][A-Za-z' ]{1,38}):$/.exec(cleaned);
    if (generic && generic[1].split(/\s+/).length <= 4) {
      const list = /^(?:>\s?)*(?:[-*+•]|\d+[.)])\s+/.test(line);
      return { text: cleanOf(generic[1]), marked: list || cleaned !== line, gate: true };
    }
    const colon = /^([A-Za-z][A-Za-z' ]{1,38}):$/.exec(stripped);
    const white = !/^(?:[-*+•]|\d+[.)])\s/.test(stripped) && stripped.split(/\s+/).length <= 5
      && !/[.!]$/.test(stripped)
      && stripped.toLowerCase().split(/\s+/).every(word => WHITELIST_WORD.test(word));
    if (!colon && !white) return null;
    const text = cleanOf(colon ? colon[1] : stripped);
    return { text, marked: false, gate: platformsIn(text.toLowerCase()).length > 0
      || NOTE_NOISE.test(text) || HEADING_NOISE.test(text) || WHATS_NEW.test(text) };
  };
  // structuredAhead(start): does structured content follow, skipping
  // blank lines and plain possible-brief labels? The first decisive
  // line after start decides, so classify each line once and fold the
  // verdicts into a suffix table (ahead[start]) instead of rescanning
  // the rest of the notes for every plain label — that rescan was
  // quadratic and froze the popup on label-heavy notes near the size
  // cap. Label verdicts are cached for the main loop below.
  const labelCache = new Array(lines.length), labelKnown = new Array(lines.length).fill(false);
  const ahead = new Array(lines.length).fill(false);
  let decisive = false;
  for (let j = lines.length - 1; j >= 0; j--) {
    ahead[j] = decisive;
    const t = lines[j].trim();
    if (!t) continue;
    const unq = t.replace(/^(?:>\s?)+/, '');
    if (/^(?:```|~~~)/.test(t) || /^#{1,6}(?:\s|[^#\s])/.test(unq)
        || /^<h[1-6]\b/i.test(unq) || /<(?:details|summary|script|style)\b/i.test(t)
        || /^(?:-{3,}|\*{3,}|_{3,})$/.test(t) || /^\[[^\]]+\]:\s*\S+/.test(t)
        || (t.includes('|') && (t.startsWith('|') || t.endsWith('|') || t.split('|').length > 2))
        || /^(?:\t| {4,})/.test(lines[j])
        || /^(?:=+|-+)$/.test((lines[j + 1] || '').trim())
        || /^(?:>\s?)*(?:[-*+•]|\d+[.)])\s+/.test(t)) { decisive = true; continue; }
    const info = labelOf(t);
    labelCache[j] = info; labelKnown[j] = true;
    if (info && (info.marked || !possibleBrief(info.text))) decisive = true;
    else if (!info) decisive = false;
  }
  const structuredAhead = start => ahead[start];
  for (let i = 0; i < lines.length; i++) {
    const rawLine = lines[i], line = rawLine.trim();
    if (htmlSkip) { if (line.toLowerCase().includes(htmlSkip)) htmlSkip = ''; continue; }
    if (/^(?:```|~~~)/.test(line)) { fenced = !fenced; continue; }
    if (fenced || !line) continue;
    const lowerLine = line.toLowerCase();
    if (/<(?:script|style)\b/.test(lowerLine)) {
      if (!/<\/(?:script|style)>/.test(lowerLine)) htmlSkip = lowerLine.includes('<script') ? '</script>' : '</style>';
      continue;
    }
    if (/<details\b/.test(lowerLine) || /<summary\b/.test(lowerLine)) {
      const summary = cleanOf(summaryOf(line).replace(/<\/summary>.*/i, ''));
      if (summary) {
        const plats = platformsIn(summary.toLowerCase());
        if (NOTE_NOISE.test(summary) || HEADING_NOISE.test(summary)
            || (plats.length && !plats.includes(own))) {
          if (!lowerLine.includes('</details>')) htmlSkip = '</details>';
          continue;
        }
        labelHeading(summary, indentOf(rawLine), true);
      }
      continue;
    }
    const unquoted = line.replace(/^(?:>\s?)+/, '');
    const htmlHeading = /^<h([1-6])\b[^>]*>(.*?)(?:<\/h\1>)?\s*$/i.exec(unquoted);
    if (htmlHeading) { heading(Number(htmlHeading[1]), htmlHeading[2]); continue; }
    if (/^#{1,6}(?:\s|[^#\s])/.test(unquoted)) {
      const match = /^(#{1,6})\s*(.+?)\s*#*$/.exec(unquoted);
      if (match) { heading(match[1].length, match[2]); continue; }
    }
    const next = (lines[i + 1] || '').trim();
    if (/^(?:=+|-+)$/.test(next) && !line.includes('|') && !/^(?:[-*+•]|\d+[.)])\s/.test(line)) {
      heading(next.startsWith('=') ? 1 : 2, line); i++; continue;
    }
    // Labels scope like headings (colon inside bold, joint and app/only/
    // version forms included); a plain possible-brief note scopes only
    // when structured section content follows it (see possibleBrief).
    const label = labelKnown[i] ? labelCache[i] : labelOf(line);
    if (label && label.gate
        && (label.marked || !possibleBrief(label.text) || structuredAhead(i))) {
      labelHeading(label.text, indentOf(rawLine)); continue;
    }
    if (/^(?:-{3,}|\*{3,}|_{3,})$/.test(line) || /^\[[^\]]+\]:\s*\S+/.test(line)) continue;
    if (line.includes('|') && (line.startsWith('|') || line.endsWith('|')
        || line.split('|').length > 2 || /^[\s|:-]+$/.test(line))) continue;
    if (/^(?:\t| {4,})/.test(rawLine) && !/^(?:[-*+•]|\d+[.)])\s/.test(line)) continue;
    const bullet = /^(?:>\s?)*(?:[-*+•]|\d+[.)])\s+/.test(line);
    if (bullet) structured = true;
    if (!stack.every(section => section.keep)) continue;
    const clean = cleanOf(line), low = clean.toLowerCase();
    if (clean.length < 3 || !/[a-z]/i.test(clean) || NOTE_NOISE.test(clean)) continue;
    if (/^(?:what'?s new|what changed|highlights?|changes|features|fixes|improvements)$/i.test(clean)) continue;
    if (/^anf books v?\d+\.\d+\.\d+\.?$/i.test(clean)) continue;
    const plats = platformsIn(low);
    if (plats.length && !plats.includes(own)) continue;
    const text = clean.replace(new RegExp(`^(?:${own}|mac os|win32):\\s+`, 'i'), '');
    if (!seen.has(text)) {
      seen.add(text);
      found.push({ text, bullet, whats: stack.some(section => section.whats),
        own: plats.includes(own) || stack.some(section => section.own) });
    }
  }
  let pool = found.some(item => item.whats) ? found.filter(item => item.whats) : found;
  // Own-platform first whenever the notes are heading/label/list
  // structured, plain prose included; a flattened brief (plain lines
  // only, reparsed for the popup) keeps its written order.
  if (pool.some(item => item.bullet)) pool = pool.filter(item => item.bullet);
  if (structured) pool = [...pool.filter(item => item.own), ...pool.filter(item => !item.own)];
  const out = [];
  for (const item of pool) {
    let text = item.text;
    if (text.length > 90) {
      let cut = 89;
      if (/[\uD800-\uDBFF]/.test(text[cut - 1])) cut--;
      text = `${text.slice(0, cut).trimEnd()}…`;
    }
    if (out.join('\n').length + (out.length ? 1 : 0) + text.length > 240) continue;
    out.push(text);
    if (out.length >= 3) break;
  }
  return out;
}
function briefNotes(raw, platform) {
  return briefLines(raw, platform).join('\n');
}
// The exact installer asset for this platform from the same latest-release
// metadata: name, size and SHA-256 digest are pinned from the response only
// after every field matches this app's own release shape. Anything else is
// no download at all, never a guessed address.
function updateAsset(value, platform) {
  const tag = typeof value?.tag_name === 'string' && TAG.exec(value.tag_name);
  if (value?.draft !== false || value?.prerelease !== false || !tag || !Array.isArray(value.assets)) return null;
  const version = tag[1];
  const name = platform === 'win32' ? `AnF-Books-Independent-${version}.exe`
    : platform === 'linux' ? `AnF-Books-Linux-${version}.tar.gz` : null;
  if (!name) return null;
  const asset = value.assets.find(item => item?.name === name);
  const digest = typeof asset?.digest === 'string' && /^sha256:([0-9a-f]{64})$/.exec(asset.digest);
  const url = `https://github.com/mwalikokelvo/AnFBooks/releases/download/v${version}/${name}`;
  if (!asset || !digest || asset.browser_download_url !== url ||
      !Number.isSafeInteger(asset.size) || asset.size <= 0 || asset.size > 512 * 1024 * 1024) return null;
  return { version, name, size: asset.size, sha256: digest[1], url, notes: briefNotes(value.body, platform) };
}
async function readUpdateAsset(platform, request, timeout) {
  return updateAsset(await fetchRelease(request, timeout), platform);
}
// One fetch answers a manual/auto check honestly in every outcome: a newer
// version with its pinned asset, a newer version with no asset for this
// device (notes still filtered for this platform, no name/size promised),
// or null when the check itself failed. Never a second fetch that could
// turn "no asset here" into a false "could not check".
function updateInfo(value, platform) {
  const tag = typeof value?.tag_name === 'string' && TAG.exec(value.tag_name);
  if (value?.draft !== false || value?.prerelease !== false || !tag) return null;
  const asset = updateAsset(value, platform);
  const info = { version: tag[1], notes: briefNotes(value.body, platform) };
  if (asset) { info.name = asset.name; info.size = asset.size; }
  return info;
}
async function readUpdateInfo(platform, request, timeout) {
  return updateInfo(await fetchRelease(request, timeout), platform);
}
module.exports = { readRelease, readUpdateAsset, updateAsset, briefNotes, briefLines,
  updateInfo, readUpdateInfo, metadataHandler };
