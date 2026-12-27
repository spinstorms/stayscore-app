import assert from 'node:assert/strict';
import { test } from 'node:test';
// @ts-ignore node's test runner needs the .ts extension
import { isPastTrip, tripEnd, tripLeaves } from '../pastTrips.ts';

const trip = { hotelIds: ['a', 'b'] };
const m = (x: object) => x as never;
test('ends at the last check-out', () => assert.equal(tripEnd(trip, m({ startDate: '2026-12-11', nightsByHotel: { a: 2, b: 1 } })), '2026-12-14'));
test('a later flight home keeps the trip open', () => {
  const plan = m({ startDate: '2026-12-11', nightsByHotel: { a: 2, b: 1 }, departureLeg: { date: '2026-12-16' } });
  assert.equal(isPastTrip(trip, plan, '2026-12-16'), false);
  assert.equal(isPastTrip(trip, plan, '2026-12-17'), true);
});
test('not past on the day it ends', () => assert.equal(isPastTrip(trip, m({ startDate: '2026-12-11', nightsByHotel: { a: 2, b: 1 } }), '2026-12-14'), false));
test('dated only by its flight there', () => assert.equal(isPastTrip({ hotelIds: ['a'] }, m({ arrivalLeg: { date: '2026-12-11' }, nightsByHotel: { a: 2 } }), '2026-12-26'), true));
test('no dates is never past', () => {
  for (const p of [undefined, null, m({}), m({ arrivalLeg: { date: '11 Dec' } })]) assert.equal(isPastTrip(trip, p, '2030-01-01'), false);
});
test('a night flight out is the day the trip starts', () => {
  assert.equal(tripLeaves(m({ startDate: '2027-01-16', arrivalLeg: { date: '2027-01-15' } })), '2027-01-15');
  assert.equal(tripLeaves(m({ startDate: '2027-01-16', arrivalLeg: { date: '2027-01-16' } })), '2027-01-16');
  assert.equal(tripLeaves(m({ startDate: '2027-01-16', arrivalLeg: { date: '2026-11-02' } })), '2027-01-16');
  assert.equal(tripLeaves(m({ startDate: '2027-01-16' })), '2027-01-16');
  assert.equal(tripLeaves(null), '');
});
