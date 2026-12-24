// A due date is a local calendar day, not an instant. UTC is an ordinal:
// a short or long DST day cannot change the number of reading days.
export function bookDueDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith('0000')) return null;
  const day = new Date(value + 'T00:00:00Z');
  return Number.isFinite(+day) && day.toISOString().slice(0, 10) === value ? day : null;
}
export function readingDueNote(book, minutes, now = new Date()) {
  const due = bookDueDate(book.dueDate);
  if (!due || book.status === 'finished' || book.progress?.percent >= 100) return '';
  const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  const offset = (+due - today) / 86400000;
  const label = offset === 0 ? 'Due today' : (offset < 0 ? 'Overdue · ' : 'Due ') +
    due.toLocaleDateString(undefined, {dateStyle:'medium', timeZone:'UTC'});
  return offset < 0 || !minutes ? label : label + ' · about ' + Math.ceil(minutes / (offset + 1)) + ' min/day to finish';
}
