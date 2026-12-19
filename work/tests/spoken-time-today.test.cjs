'use strict';
const test = require('node:test');
const assert = require('node:assert');

function spokenTimeToday(pagesReply) {
  const match = pagesReply.match(/You read (\d+) pages? today/);
  if (!match) return pagesReply.includes('not read any') ? 'You have not read today yet.' : pagesReply;
  const pages = Number(match[1]);
  const minutes = Math.round(pages * 1.5);
  return minutes ? 'You have read for about ' + minutes + ' minutes today.' : 'You have not read today yet.';
}

test('time from 20 pages', () => {
  assert.strictEqual(spokenTimeToday('You read 20 pages today: ...'), 'You have read for about 30 minutes today.');
});

test('no reading', () => {
  assert.strictEqual(spokenTimeToday('You have not read any pages today yet.'), 'You have not read today yet.');
});
