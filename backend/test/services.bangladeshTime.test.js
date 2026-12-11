import test from 'node:test';
import assert from 'node:assert/strict';
import {
  bangladeshDateKey, previousBangladeshMonthToDate, startOfBangladeshDay,
  startOfBangladeshMonth, startOfBangladeshWeek,
} from '../src/services/bangladeshTime.js';

test('Bangladesh calendar boundaries use UTC+6 and start weeks on Monday', () => {
  const now = new Date('2025-03-01T01:00:00.000Z');

  assert.equal(bangladeshDateKey(now), '2025-03-01');
  assert.equal(startOfBangladeshDay(now).toISOString(), '2025-02-28T18:00:00.000Z');
  assert.equal(startOfBangladeshWeek(now).toISOString(), '2025-02-23T18:00:00.000Z');
  assert.equal(startOfBangladeshMonth(now).toISOString(), '2025-02-28T18:00:00.000Z');
});

test('previous-month comparison ends at the same Bangladesh calendar day', () => {
  const { start, end } = previousBangladeshMonthToDate(new Date('2025-03-31T12:00:00.000Z'));

  assert.equal(start.toISOString(), '2025-01-31T18:00:00.000Z');
  assert.equal(end.toISOString(), '2025-02-28T18:00:00.000Z');
});
