'use strict';
/* Chapter map from real book structure only.
 * Chapters come from the book's own table of contents; a chapter with no
 * title is labelled missing, never given an invented one. Progress comes
 * from the reader's real position; unknown position stays unknown.
 * Engine only until wired into the reader; device UNVERIFIED. */

function safeJumpTarget(entry) {
  for (const key of ['href', 'id']) {
    const value = entry[key];
    if (typeof value !== 'string') continue;
    const trimmed = value.trim();
    if (!trimmed) continue;
    if (/[\u0000-\u001f\u007f]/.test(trimmed)) continue;
    // Allowlist: relative path or fragment only, no scheme at all.
    if (/^[a-z][a-z0-9+.-]*:/i.test(trimmed)) continue;
    if (trimmed.startsWith('//') || trimmed.includes('\\')) continue;
    return true;
  }
  return false;
}

function chapterMap(book, position) {
  const rawToc = book && Array.isArray(book.toc) ? book.toc : [];
  const toc = rawToc.filter(
    (entry) => entry && typeof entry === 'object' && !Array.isArray(entry)
  );
  const invalidCount = rawToc.length - toc.length;
  if (toc.length === 0) {
    return { chapters: [], empty: true, invalidCount, label: 'No table of contents in this book.' };
  }
  let pos = null;
  if (position && Number.isInteger(position.chapterIndex)
      && position.chapterIndex >= 0 && position.chapterIndex < toc.length) {
    pos = position.chapterIndex;
  }
  const chapters = toc.map((entry, index) => {
    const title = typeof entry.title === 'string' && entry.title.trim()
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
      jumpable: safeJumpTarget(entry),
    };
  });
  return {
    chapters,
    empty: false,
    invalidCount,
    label: `${chapters.length} chapter(s) from the book's contents.`,
  };
}

module.exports = { chapterMap };
