import test from 'node:test';
import assert from 'node:assert/strict';
// @ts-ignore run by node, which needs the .ts
import { dataClockMove } from '../dataClock.ts';

test('AM 8: the trip already held 03:20, the timetable says 04:30', () => {
  assert.equal(dataClockMove('2026-12-30T03:20', '2026-12-30 04:30'), 70);
});
test('a trip on the timetable does not move', () => {
  assert.equal(dataClockMove('2026-12-30T04:30', '2026-12-30T04:30-06:00'), 0);
});
test('over midnight', () => {
  assert.equal(dataClockMove('2026-12-30T23:50', '2026-12-31T00:20'), 30);
  assert.equal(dataClockMove('2026-12-31T00:20', '2026-12-30T23:50'), -30);
});
test('nothing to go by, or another day: left alone', () => {
  assert.equal(dataClockMove(null, '2026-12-30T04:30'), 0);
  assert.equal(dataClockMove('2026-12-30T04:30', undefined), 0);
  assert.equal(dataClockMove('2026-12-30T04:30', '2026-12-31T04:30'), 0);
});
