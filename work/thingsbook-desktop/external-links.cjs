'use strict';
// The only external pages the installed apps may open in the system browser:
// the voluntary Ko-fi tip jar and the GitHub issue links from the library footer.
// Everything else stays inside the app (or blocked), exactly as before.
// Pure module (no Electron dependency) so the rule is unit-testable in Node.
const EXTERNAL_LINKS = [
  'https://ko-fi.com/alwaysnforever1',
  'https://github.com/mwalikokelvo/AnFBooks/issues/new',
];
// Exact match, or the same destination with a trailing slash, path, query or
// fragment — so the bug/suggestion issue templates (?template=bug_report.md)
// open too. Anything else, including other pages on the same hosts, is not
// an external link.
function isExternalLink(url) {
  if (typeof url !== 'string') return false;
  return EXTERNAL_LINKS.some((allowed) => {
    if (url === allowed) return true;
    if (!url.startsWith(allowed)) return false;
    const rest = url.slice(allowed.length);
    return rest.startsWith('/') || rest.startsWith('?') || rest.startsWith('#');
  });
}
module.exports = { EXTERNAL_LINKS, isExternalLink };
