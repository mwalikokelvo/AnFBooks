'use strict';
// The only external pages the installed apps may open in the system browser:
// the voluntary Ko-fi tip jar, the GitHub issue links and the dedicated
// apps email fallback (alwaysnforeverapps@gmail.com) from the library footer,
// the five pinned writing-course pages (exact URLs only), plus Open
// Library work pages for borrowable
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
// Free Shelf official sites, pinned EXACTLY (generated from the catalogue
// in outputs/ThingsBook/vendor/free-shelf.js; a test pins the two sets
// equal, so a catalogue edit without regenerating this list fails CI).
// free-shelf-urls:start
const FREE_SHELF_URLS = [
  'https://www.gutenberg.org/',
  'https://standardebooks.org/',
  'https://en.wikisource.org/',
  'https://www.fadedpage.com/',
  'https://www.globalgreyebooks.com/',
  'https://www.loyalbooks.com/',
  'https://archive.org/',
  'https://openlibrary.org/',
  'https://dp.la/',
  'https://publicdomainreview.org/',
  'https://openstax.org/',
  'https://en.wikibooks.org/',
  'https://www.hathitrust.org/',
  'https://librivox.org/',
  'https://freeclassicaudiobooks.com/',
  'https://www.storynory.com/',
  'https://www.openculture.com/freeaudiobooks',
  'https://libbyapp.com/',
  'https://www.hoopladigital.com/',
  'https://www.audiobookshelf.org/',
  'https://www.khanacademy.org/',
  'https://ocw.mit.edu/',
  'https://www.edx.org/',
  'https://www.open.edu/openlearn/',
  'https://www.saylor.org/',
  'https://oyc.yale.edu/',
  'https://thecrashcourse.com/',
  'https://www.classcentral.com/',
  'https://libretexts.org/',
  'https://phet.colorado.edu/',
  'https://www.languagetransfer.org/complete-spanish',
  'https://fsi-languages.yojik.eu/',
  'https://www.dreamingspanish.com/',
  'https://cvc.cervantes.es/',
  'https://www.cervantesvirtual.com/',
  'https://www.bne.es/en',
  'https://www.wordreference.com/',
  'https://calibre-ebook.com/',
  'https://koreader.rocks/',
  'https://readest.com/',
  'https://apps.ankiweb.net/',
  'https://handbrake.fr/',
  'https://chatgpt.com/',
  'https://claude.ai/',
  'https://gemini.google.com/',
  'https://ollama.com/',
  'https://tubitv.com/',
  'https://pluto.tv/',
  'https://www.kanopy.com/',
  'https://www.arte.tv/en/',
  'https://plus.nasa.gov/',
  'https://bandcamp.com/',
  'https://www.jamendo.com/',
  'https://freemusicarchive.org/',
  'https://itch.io/games/free',
  'https://store.epicgames.com/en-US/free-games',
  'https://www.gog.com/',
  'https://github.com/gorhill/uBlock',
  'https://www.privacyguides.org/',
  'https://github.com/ggml-org/llama.cpp',
  'https://ffmpeg.org/',
  'https://obsproject.com/'
];
// free-shelf-urls:end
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
  if (FREE_SHELF_URLS.includes(url)) return true;
  // LibriVox recording-page shape only; no direct media or other routes.
  if (!/\s/.test(url) && /^https:\/\/librivox\.org\/[a-z0-9][a-z0-9-]{0,180}-by-[a-z0-9][a-z0-9-]{0,100}\/?$/.test(url)) return true;
  // Borrow deep-link: exactly a work page, no query/fragment/path beyond it.
  if (/^https:\/\/openlibrary\.org\/works\/OL[1-9]\d{0,12}W$/.test(url)) return true;
  // No release-page link: updates download inside the app (Dec 28 rule).
  return EXTERNAL_LINKS.some((allowed) => {
    if (url === allowed) return true;
    if (!url.startsWith(allowed)) return false;
    const rest = url.slice(allowed.length);
    return rest.startsWith('/') || rest.startsWith('?') || rest.startsWith('#');
  });
}
module.exports = { EXTERNAL_LINKS, EXACT_EXTERNAL_LINKS, FREE_SHELF_URLS, isExternalLink };
