/**
 * Tests for the library voice helpers.
 */
import {
  whatWasIReading,
  voiceSearchLibrary,
  formatSearchResults,
  readingStreak,
  spokenProgress,
  type Book,
} from '../../outputs/ThingsBook/library-voice-helpers';

const sample: Book[] = [
  {
    id: '1',
    title: 'The Private Library',
    author: 'Kelvo',
    status: 'reading',
    progress: 42,
    lastOpened: Date.now() - 3600_000,
    notes: 'Loved the chapter on encryption',
    tags: ['privacy', 'non-fiction'],
  },
  {
    id: '2',
    title: 'Old Tales',
    author: 'Anon',
    status: 'finished',
    progress: 100,
    lastOpened: Date.now() - 5 * 24 * 3600_000,
    tags: ['fiction'],
  },
];

function assert(cond: boolean, msg: string) {
  if (!cond) throw new Error(msg);
}

assert(whatWasIReading(sample).includes('The Private Library'), 'whatWasIReading');
const found = voiceSearchLibrary(sample, 'encryption');
assert(found.length === 1, 'search notes');
assert(formatSearchResults(found).includes('Private Library'), 'format');
const streak = readingStreak(sample);
assert(streak.days >= 1, 'streak');
assert(spokenProgress(sample[0]).includes('42'), 'progress');

console.log('All library voice helper tests passed.');
