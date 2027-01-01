'use strict';
// What's-new parser, lazy-loaded on first update notice so startup stays
// inside the eager-JS budget. Same spec/fixtures as desktop + Android.
globalThis.ThingsUpdateNotes = (() => {
const ALIASES = [['android', /\bandroid\b/], ['windows', /\b(?:windows|win32|win)\b/],
  ['linux', /\blinux\b/], ['macos', /\b(?:macos|mac os|mac|osx|os x)\b/], ['ios', /\b(?:ios|iphone|ipad)\b/]];
const NOISE = /\b(?:uninstall\w*|checksum\w*|sha-?(?:1|256|512)\w*|md5\w*|smartscreen|gatekeeper|notar\w+|tarball|licen[cs]\w*|copyright|apk|exe|msi|dmg|pkg|appimage|deb|rpm|ipa|installer)\b|\bdownload\w*\s+(?:the\s+|this\s+)?(?:update|app|apk|installer|release|file)(?:\s+(?:from|here|below|now)\b|\s*[.!:]?\s*$)|\bdownload\w*\s+(?:here|below|now|from|at)\b|\binstall\w*\s+(?:the\s+|this\s+)?(?:update|app|apk|over|before|after)\b|\bverif\w+\s+(?:the\s+)?(?:checksum|sha|signature|download|update|file|installer)\b|\bextract\w*\s+(?:the\s+)?(?:tarball|archive|update|file|folder)\b|\.(?:apk|exe|dmg|appimage|tar\.gz|zip|msi|pkg|deb|rpm|ipa)\b|\bdownloads?\s+(?:are|is)\s+available\b|\bget\s+(?:the\s+)?(?:update|app)\s+(?:from|at|here)\b|\b(?:play store|app store|microsoft store|full changelog|third-party (?:notices|licen[cs]es)|release page|release assets)\b|^[a-f0-9]{32,}$/i;
const HNOISE = /^(?:downloads?|install(?:er|ation|ing)?|licen[cs]es?|checksums?|sha-?(?:1|256|512)\w*|assets?|changelog|notices|verification|signatures?)\b|\b(?:download|install)\b.*\b(?:update|app|android|windows|linux|macos|ios|apk|exe|dmg)\b|\b(?:changelog|notices)\b/i;
const WHATS_NEW = /\b(?:what'?s new|what changed|highlights?|new in this (?:version|release))\b/i;
function briefLines(raw, platform) {
  if (typeof raw !== 'string') return [];
  const ownRaw = (platform || '').toLowerCase();
  const own = { win32: 'windows', win: 'windows', darwin: 'macos', mac: 'macos' }[ownRaw] || (ALIASES.some(([n]) => n === ownRaw) ? ownRaw : '');
  const platsIn = text => ALIASES.filter(([, re]) => re.test(text)).map(([name]) => name);
  const cleanOf = line => line
    .replace(/<!--.*?-->/g, '')
    .replace(/!\[[^\]]*\](?:\([^)]*\)|\[[^\]]*\])?/g, '')
    .replace(/\[([^\]]+)\](?:\([^)]*\)|\[[^\]]*\])/g, '$1')
    .replace(/<https?:\/\/[^>\s]+>/g, '').replace(/https?:\/\/\S+/g, '').replace(/\bwww\.\S+/g, '')
    .replace(/\b[\w.+-]+@[\w-]+\.[\w.]+\b/g, '').replace(/<[^>]+>/g, '')
    .replace(/^(?:>\s?)+/, '').replace(/^(?:[-*+•]|\d+[.)])\s+/, '').replace(/^\[[ xX]\]\s+/, '')
    .replace(/(\*\*|__|~~|`)/g, '')
    .replace(/(^|\s)[*_]([^*_]+)[*_](?=\s|$|[.,;:])/g, '$1$2')
    .replace(/:[a-z][a-z0-9_+-]*:/g, '')
    .replace(/&nbsp;/gi, ' ').replace(/&lt;/gi, '<').replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"').replace(/&#39;|&apos;/gi, "'").replace(/&amp;/gi, '&')
    .replace(/[<>]/g, '').replace(/\s+/g, ' ').trim();
  const found = [], stack = [];
  let fenced = false, htmlSkip = '';
  const lines = raw.replace(/\r\n?/g, '\n').split('\n');
  const heading = (level, text) => {
    const head = cleanOf(text).toLowerCase(), fps = platsIn(head);
    const keep = !NOISE.test(head) && !HNOISE.test(head)
      && (!fps.length || (own !== '' && fps.includes(own)));
    while (stack.length && stack[stack.length - 1].level >= level) stack.pop();
    stack.push({ level, keep, whats: WHATS_NEW.test(head), own: own !== '' && fps.includes(own) });
  };
  for (let i = 0; i < lines.length; i++) {
    const rawLine = lines[i], line = rawLine.trim();
    if (htmlSkip) { if (line.toLowerCase().includes(htmlSkip)) htmlSkip = ''; continue; }
    if (/^(?:```|~~~)/.test(line)) { fenced = !fenced; continue; }
    if (fenced || !line) continue;
    const lowLine = line.toLowerCase();
    if (/<(?:script|style)\b/.test(lowLine)) {
      if (!/<\/(?:script|style)>/.test(lowLine)) htmlSkip = lowLine.includes('<script') ? '</script>' : '</style>';
      continue;
    }
    if (/<details\b/.test(lowLine) || /<summary\b/.test(lowLine)) {
      const summary = cleanOf(line.replace(/.*<summary[^>]*>/i, '').replace(/<\/summary>.*/i, ''));
      if (summary) {
        const plats = platsIn(summary.toLowerCase());
        if (NOISE.test(summary) || HNOISE.test(summary)
            || (plats.length && !plats.includes(own))) {
          if (!lowLine.includes('</details>')) htmlSkip = '</details>';
          continue;
        }
        heading(2, summary);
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
    const label = /^(?:\*\*|__)(.+?)(?:\*\*|__):?$/.exec(line)
      || /^([A-Za-z][A-Za-z' ]{1,38}):$/.exec(line)
      || (/^(?:android|windows|linux|macos|mac|ios|downloads?|install|licen[cs]e|what'?s new|changes|fixes)$/i.test(line)
      || /^(?:>\s?)*(?:[-*+•]|\d+[.)])\s+(?:\*\*|__)?(?:for\s+)?(?:\*\*|__)?(?:(?:android|windows|linux|macos|mac os|mac|osx|os x|ios|iphone|ipad)(?:\s*(?:,|&|\/|\band\b)\s*(?:android|windows|linux|macos|mac os|mac|osx|os x|ios|iphone|ipad))*(?:\s+(?:only|users?))?|downloads?|licen[cs]es?|checksums?)(?:(?::(?:\*\*|__))|(?:(?:\*\*|__)?:?))$/i.test(line)
        ? [line, line] : null)
      || (/^(?:for\s+)?(?:android|windows|linux|macos|mac|ios)(?:\s+(?:only|download|install|users?))?$/i.test(line)
        || /^(?:downloads?|install(?:ation)?|licen[cs]es?|checksums?)(?:\s+(?:instructions|information|details|notes|page|links?))?$/i.test(line)
        ? [line, line] : null)
      || (!/^(?:[-*+•]|\d+[.)])\s/.test(line) && line.split(/\s+/).length <= 5
        && !/[.!]$/.test(line)
        && line.toLowerCase().split(/\s+/).every(word =>
          /^(?:downloads?|installs?|installation|checksums?|sha-?256(?:sums)?|licen[cs]e|assets|windows|android|linux|macos|mac|ios|instructions?|verification|notes?|only|for|changes|fixes|what'?s|new|updates?|guide|steps?|and)$/.test(word))
        ? [line, line] : null);
    if (label) {
      const text = cleanOf(label[1]), low = text.toLowerCase(), plats = platsIn(low);
      if (line.startsWith('*') || line.startsWith('_') || plats.length
          || NOISE.test(text) || HNOISE.test(text) || WHATS_NEW.test(text)) { heading(2, text); continue; }
    }
    if (/^(?:-{3,}|\*{3,}|_{3,})$/.test(line) || /^\[[^\]]+\]:\s*\S+/.test(line)) continue;
    if (line.includes('|') && (line.startsWith('|') || line.endsWith('|')
        || line.split('|').length > 2 || /^[\s|:-]+$/.test(line))) continue;
    if (/^(?:\t| {4,})/.test(rawLine) && !/^(?:[-*+•]|\d+[.)])\s/.test(line)) continue;
    if (!stack.every(x => x.keep)) continue;
    const bullet = /^(?:>\s?)*(?:[-*+•]|\d+[.)])\s+/.test(line);
    const clean = cleanOf(line), low = clean.toLowerCase();
    if (clean.length < 3 || !/[a-z]/i.test(clean) || NOISE.test(clean)) continue;
    if (/^(?:what'?s new|what changed|highlights?|changes|features|fixes|improvements)$/i.test(clean)) continue;
    if (/^anf books v?\d+\.\d+\.\d+\.?$/i.test(clean)) continue;
    const plats = platsIn(low);
    if (plats.length && !plats.includes(own)) continue;
    const text = clean.replace(new RegExp(`^(?:${own}|mac os|win32):\\s+`, 'i'), '');
    if (!found.some(item => item.text === text))
      found.push({ text, bullet, whats: stack.some(x => x.whats),
        own: plats.includes(own) || stack.some(x => x.own) });
  }
  let pool = found.some(i => i.whats) ? found.filter(i => i.whats) : found;
  if (pool.some(i => i.bullet)) pool = pool.filter(i => i.bullet);
  pool = [...pool.filter(i => i.own), ...pool.filter(i => !i.own)];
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
return Object.freeze({ briefLines });
})();
if (typeof module !== 'undefined') module.exports = globalThis.ThingsUpdateNotes;
