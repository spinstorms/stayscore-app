import test from 'node:test';
import assert from 'node:assert/strict';
// @ts-ignore the test loader reads .ts files
import { tripSpan } from '../tripSpan.ts';

const stop = { checkIn: '2026-12-29', checkOut: '2027-01-01', nights: 3 };

test('a hotel of your own after the last one keeps the trip going', () => {
  assert.deepEqual(tripSpan([stop], [{ checkIn: '2027-01-01', checkOut: '2027-01-03' }]), { start: '2026-12-29', end: '2027-01-03', nights: 5 });
});
test('a night booked twice counts once, and one with no dates changes nothing', () => {
  assert.deepEqual(tripSpan([stop], [{ checkIn: '2026-12-30', checkOut: '2027-01-02' }, {}]), { start: '2026-12-29', end: '2027-01-02', nights: 4 });
  assert.deepEqual(tripSpan([stop]), { start: '2026-12-29', end: '2027-01-01', nights: 3 });
});
