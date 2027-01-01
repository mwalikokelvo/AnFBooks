'use strict';
/* Chapter map from real book structure only.
 * Chapters come from the book's own table of contents; a chapter with no
 * title is labelled missing, never given an invented one. Progress comes
 * from the reader's real position; unknown position stays unknown.
 * Engine only until wired into the reader; device UNVERIFIED. */

function chapterMap(book, position) {
  const toc = book && Array.isArray(book.toc) ? book.toc : [];
  if (toc.length === 0) {
    return { chapters: [], empty: true, label: 'No table of contents in this book.' };
  }
  const pos = position && Number.isFinite(position.chapterIndex) ? position.chapterIndex : null;
  const chapters = toc.map((entry, index) => {
    const title = entry && typeof entry.title === 'string' && entry.title.trim()
      ? entry.title.trim()
      : null;
    let state = 'unknown';
    if (pos !== null) state = index < pos ? 'read' : index === pos ? 'current' : 'ahead';
    return {
      index,
      title,
      label: title || `Chapter ${index + 1} (title missing)`,
      missingTitle: title === null,
      state,
      jumpable: Boolean(entry && (entry.href || entry.id)),
    };
  });
  return { chapters, empty: false, label: `${chapters.length} chapter(s) from the book's contents.` };
}

module.exports = { chapterMap };
