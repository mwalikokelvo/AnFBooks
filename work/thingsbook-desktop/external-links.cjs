'use strict';
// The only external pages the installed apps may open in the system browser:
// the voluntary Ko-fi tip jar, the GitHub issue links and the dedicated
// apps email fallback (alwaysnforeverapps@gmail.com) from the library footer,
// this app's own release page for one exact version (the update prompt's
// "Get the update" link; the user downloads and installs it themselves,
// over the existing app), the five pinned writing-course pages (exact
// URLs only), plus Open Library work pages for borrowable
// catalog titles (borrowing happens there under the user's own account;
// never a download here).
// Everything else stays inside the app (or blocked), exactly as before.
// Pure module (no Electron dependency) so the rule is unit-testable in Node.
const EXTERNAL_LINKS = [
  'https://ko-fi.com/alwaysnforever1',
  'https://github.com/mwalikokelvo/AnFBooks/issues/new',
  'mailto:alwaysnforeverapps@gmail.com',
];
// Writing-course official pages, pinned EXACTLY (no suffix, query or
// fragment variants): the lectures play on the lecturer's own pages;
// no other page on these hosts may open externally.
const EXACT_EXTERNAL_LINKS = [
  'https://www.youtube.com/playlist?list=PLSH_xM-KC3ZvzkfVo_Dls0B5GiE2oMcLY',
  'https://www.youtube.com/playlist?list=PLSH_xM-KC3Zv-79sVZTTj-YA6IAqh8qeQ',
  'https://www.brandonsanderson.com/blogs/blog/brandon-sandersons-writing-class-2025-week-1',
  'https://www.brandonsanderson.com/pages/byu-class-information',
  'https://podcasts.apple.com/au/podcast/on-writing-with-brandon-sanderson-full-writing/id1798308121',
];
// Exact match, or the same destination with a trailing slash, path, query or
// fragment — so the bug/suggestion issue templates (?template=bug_report.md)
// open too. Anything else, including other pages on the same hosts, is not
// an external link.
// A dot segment ("..", ".", or their %2e spellings) or a backslash lets the
// browser climb out of the allowed page (ko-fi.com/alwaysnforever1/../x is
// ko-fi.com/x), so such a URL is never an allowed external link.
function climbsOut(url) {
  if (url.includes('\\')) return true;
  const path = url.split(/[?#]/)[0];
  return path.split('/').some((seg) => ['.', '..'].includes(seg.replace(/%2e/gi, '.')));
}
function isExternalLink(url) {
  if (typeof url !== 'string') return false;
  if (climbsOut(url)) return false;
  if (EXACT_EXTERNAL_LINKS.includes(url)) return true;
  // LibriVox recording-page shape only; no direct media or other routes.
  if (!/\s/.test(url) && /^https:\/\/librivox\.org\/[a-z0-9][a-z0-9-]{0,180}-by-[a-z0-9][a-z0-9-]{0,100}\/?$/.test(url)) return true;
  // Borrow deep-link: exactly a work page, no query/fragment/path beyond it.
  if (/^https:\/\/openlibrary\.org\/works\/OL[1-9]\d{0,12}W$/.test(url)) return true;
  // Update deep-link: exactly this app's release page for one stable
  // version tag, nothing beyond it (no assets, no other repo, no query).
  if (/^https:\/\/github\.com\/mwalikokelvo\/AnFBooks\/releases\/tag\/v(?:0|[1-9]\d{0,5})\.(?:0|[1-9]\d{0,5})\.(?:0|[1-9]\d{0,5})$/.test(url)) return true;
  return EXTERNAL_LINKS.some((allowed) => {
    if (url === allowed) return true;
    if (!url.startsWith(allowed)) return false;
    const rest = url.slice(allowed.length);
    return rest.startsWith('/') || rest.startsWith('?') || rest.startsWith('#');
  });
}
module.exports = { EXTERNAL_LINKS, EXACT_EXTERNAL_LINKS, isExternalLink };
