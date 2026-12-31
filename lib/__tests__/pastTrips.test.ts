import assert from 'node:assert/strict';
import { test } from 'node:test';
// @ts-ignore node's test runner needs the .ts extension
import { isPastTrip, nextTripFirst, tripEnd, tripLeaves } from '../pastTrips.ts';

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

test('widgets: under way or coming up first, then undated, then finished', () => {
  const trips = ['syd', 'ice', 'thai', 'nor', 'now'].map((id) => ({ id, hotelIds: ['a'] }));
  const meta = { ice: m({ startDate: '2026-12-11' }), thai: m({ startDate: '2027-01-16' }), nor: m({ startDate: '2026-11-05' }), now: m({ startDate: '2026-12-28' }) };
  assert.deepEqual(nextTripFirst(trips, meta, '2026-12-28').map((t) => t.id), ['now', 'thai', 'syd', 'ice', 'nor']);
  // the one under way is over: the next one leads by itself
  assert.equal(nextTripFirst(trips, meta, '2027-01-02')[0].id, 'thai');
  assert.equal(nextTripFirst(trips, null, '2026-12-28')[0].id, 'syd');
});

test('a flight that lands the next morning keeps its trip open until then', () => {
  const only = { hotelIds: [] as string[] };
  const fly = (departTime: string, arriveTime?: string) => m({ startDate: '2026-12-30', order: [], arrivalLeg: { mode: 'flight', date: '2026-12-30', departTime, arriveTime } });
  assert.equal(isPastTrip(only, fly('22:30', '04:30'), '2026-12-31'), false); // London to Mexico City, over the ocean
  assert.equal(isPastTrip(only, fly('22:30', '04:30'), '2027-01-01'), true);
  assert.equal(isPastTrip(only, fly('21:35', '15:00 +1d'), '2026-12-31'), false);
  assert.equal(isPastTrip(only, fly('10:00'), '2026-12-31'), false); // nobody knows when it lands
  assert.equal(isPastTrip(only, fly('10:00', '12:20'), '2026-12-31'), true); // London to Paris is over
  assert.equal(isPastTrip(only, fly('11:00', '15:30'), '2026-12-31', () => true), false); // Los Angeles to Tokyo, a day later
  const back = m({ startDate: '2026-12-11', nightsByHotel: { a: 2, b: 1 }, departureLeg: { mode: 'flight', date: '2026-12-16', departTime: '22:00', arriveTime: '06:10' } });
  assert.equal(isPastTrip(trip, back, '2026-12-17'), false);
  assert.equal(isPastTrip(trip, back, '2026-12-18'), true);
  const list = [{ id: 'later', ...only }, { id: 'air', ...only }];
  assert.deepEqual(nextTripFirst(list, { air: fly('22:30', '04:30'), later: m({ startDate: '2027-02-01', order: [] }) }, '2026-12-31').map((t) => t.id), ['air', 'later']);
});
