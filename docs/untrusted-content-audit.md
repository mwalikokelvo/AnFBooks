# Untrusted-content (XSS) audit

What a hostile book, feed, catalog entry or backup can and cannot do, sink by
sink. Tests: `work/tests/untrusted-content-xss.cjs` (pure address/CSS rules,
pinned shell defences) and `work/tests/untrusted-content-browser.cjs`
(hostile markup through the real converter, the Kindle/FB2 body cleaner and
the reader in Chromium).

## Already safe, verified by reading the code

- **The reader itself.** EPUB chapters are rebuilt element by element from a
  small allowlist (`ReaderCore.safeChapter`): no attributes are copied except
  a prefixed `id`, images only from bytes inside the book with a raster type
  (never SVG, never remote), links only to a fragment in the book. TXT and
  PDF text, titles, authors, descriptions, file names, notes, quotes, search
  results, dictionary entries and ask-about-this-book answers (local and
  cloud) all render through `textContent` (`el()` sets text, never markup).
  No app code assigns `innerHTML`, `insertAdjacentHTML`, `document.write` or
  `srcdoc` — pinned by test. The two vendored foliate uses are a detached
  textarea entity decode and a description read back as text.
- **Catalogs** (Gutenberg OPDS and Gutendex, Standard Ebooks, Open Library):
  every address is constructed by the app from a checked id or held to the
  catalog's own origin and path shape; metadata is text; covers go through
  the catalog proxy, which answers with a fixed content type and `nosniff`
  on desktop and Android alike. Rust OPDS (`core/src/opds.rs`) resolves
  links to http/https only, without credentials or control characters.
- **Reading sources** (RSS/Atom, OPML, Instapaper CSV, Aeon/Substack feeds):
  https only, no credentials, ports or private hosts; titles and excerpts
  are text; OPML export escapes XML. Safe-links article import keeps only
  paragraph text and an http/https source.
- **Markdown and saved web pages** are rebuilt from an allowlist of reading
  elements and attributes before packaging; RTF, ODT and comic books are
  built element by element with checked links and raster images only.
- **Covers** are re-encoded through a canvas to JPEG and shape-checked
  before display. Notes export escapes Markdown and HTML. The local server
  serves an allowlist with fixed types, `nosniff`, no-referrer and
  frame-deny. Desktop and Android open only an exact external-link
  allowlist, block other navigation, and Android quotes values it passes to
  `evaluateJavascript`. PDF.js runs with eval unsupported and annotations
  only ever drawn on canvas.

## Fixed in this audit

The converters were the weak seam. This app's reader was safe, but a
converted book is stored, backed up and may be opened in another reader,
and Kindle, FB2 and the EPUB writer each carried a short private denylist
(script/iframe/object/embed, `on*`, a plain `javascript:` prefix check).
Through it survived, among others: `<meta http-equiv="refresh">`, `<base>`,
forms (Kindle), body `<style>` and a Kindle head style copied raw, Kindle
stylesheets with `@import` and remote `url()`, SVG/MathML (the mutation-XSS
nesting ground), templates, `srcdoc`/`ping`/`formaction`/`srcset`,
`data:text/html` and `vbscript:` links, protocol-relative and backslash
addresses, and `java<TAB>script:` — browsers strip tabs and newlines from
addresses, so a prefix check waves it through. Word, FB2 and Kindle SVG
images (script-bearing, and unshowable in this reader) were stored too.

Now there is one shared sanitizer in `vendor/epub-writer.js`, used by every
converter, no new dependency:

- `cleanActive(body)` — active elements and comments out (script, frames,
  object/embed, forms and controls, meta, base, link, style, template,
  noscript, SVG, MathML and friends), event handlers and targeting/ping/
  srcdoc/srcset attributes out, every address through `safeUrl`, inline
  CSS through `cleanCss`. Headings, paragraphs, emphasis, lists, tables,
  classes, ids, media and safe images and links stay as they were.
- `safeUrl(value, kind)` — control characters removed before the scheme is
  judged; backslashes and protocol-relative addresses refused; links may be
  a fragment, relative, http/https/mailto; resources relative, http/https,
  or a raster `data:` image.
- `cleanCss(text)` — comments and backslash escapes resolved first (so
  `\75rl(` cannot hide), `@import` out, `url()` only to a file inside the
  book or a raster data image, script-bearing properties out. Ordinary
  book CSS passes through byte for byte.

Also: SVG images are no longer stored by the Word/FB2/Kindle converters
(alt text or nothing, as this reader cannot show one); PDF XFA is off on
every open, not only inspection (the app never rendered it); a restored
book colour must be a colour before it reaches CSS in the detail view, as
it already had to on the shelf; and the page CSP now says
`frame-src 'none'; object-src 'none'` (nothing in the app frames or embeds
anything) instead of allowing `blob:`.

Trade-offs, stated plainly: a converted book loses inline SVG/MathML,
forms, embedded frames and remote CSS/images-in-CSS, and a Kindle
stylesheet keeps only in-book files. Reading content and formatting are
kept; a book that needs script to be a book was never readable here.

## Remaining risk, honestly

- An **original EPUB/PDF/TXT is stored and exported as the file the user
  gave**; only its rendering here is sanitized. Another reader gets the
  original bytes. Rewriting originals would break signatures, DRM-free
  publisher files and byte-range PDF reading, so it is not done silently.
- **Vendored engines** (PDF.js, mammoth, marked, foliate, fflate, tesseract)
  parse hostile files; a parser bug there is outside this audit. Their
  output still passes the allowlists above, and CSP keeps script to `'self'`.
- `style-src 'unsafe-inline'` stays (the reader sets inline layout styles);
  book CSS never reaches the page, so the exposure is app code only.
- Remote http/https images and links inside a converted book are kept as
  addresses (this reader never fetches them; another reader might).
- UNVERIFIED on a real device and against live catalogs/feeds; the payloads
  are fixtures in Chromium and Node, which is where the converters run.
