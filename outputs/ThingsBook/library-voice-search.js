/**
 * Voice search for the library (ThingsBook / AnF Books).
 * Matches title, author, shelf, notes. Returns ranked books.
 * Style feature for spoken "find books about..." or "search library for".
 */
export function voiceSearchLibrary(query, books, shelves) {
  if (!query || !books) return [];
  const q = query.toLowerCase().trim();
  const scored = books.map(b => {
    let score = 0;
    const title = (b.title || '').toLowerCase();
    const author = (b.author || '').toLowerCase();
    const shelf = shelves?.find(s => s.id === b.shelfId)?.name?.toLowerCase() || '';
    const notes = (b.notes || '').toLowerCase();
    if (title.includes(q)) score += 10;
    if (author.includes(q)) score += 8;
    if (shelf.includes(q)) score += 5;
    if (notes.includes(q)) score += 3;
    if (title.startsWith(q)) score += 5;
    return { book: b, score };
  }).filter(s => s.score > 0).sort((a, b) => b.score - a.score);
  return scored.slice(0, 10).map(s => s.book);
}

export function formatVoiceSearchResults(results) {
  if (!results.length) return 'I found no matching books.';
  if (results.length === 1) return `I found ${results[0].title} by ${results[0].author || 'unknown author'}.`;
  return `I found ${results.length} books. Top ones: ${results.slice(0, 3).map(b => b.title).join(', ')}.`;
}
