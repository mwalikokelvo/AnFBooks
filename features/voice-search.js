/**
 * ThingsBook Voice Search of Library (style feature).
 * Stub for speech recognition integration: "find books about history" or "search my library for Austen".
 * Uses Web Speech API when available; falls back to typed.
 */

export function parseLibrarySearch(utterance) {
  const lower = utterance.toLowerCase().trim();
  const m = /(?:search|find|look for)(?: my | the )?library(?: for | of )?(.+)/.exec(lower)
    || /(?:books? about|titles? by) (.+)/.exec(lower);
  return m ? m[1].trim() : null;
}

export function searchLibrary(query, books = []) {
  if (!query) return [];
  const q = query.toLowerCase();
  return books.filter(b =>
    (b.title && b.title.toLowerCase().includes(q)) ||
    (b.author && b.author.toLowerCase().includes(q)) ||
    (b.tags && b.tags.some(t => t.toLowerCase().includes(q)))
  );
}
