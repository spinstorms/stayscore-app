import assert from 'node:assert/strict';
import { test } from 'node:test';
// @ts-ignore loads the app's own files as the phone does
import { load } from './helpers/appModules.mjs';

const { isPastTrip, nextTripFirst, tripEnd, tripLeaves, ownEnds, localDay, plannedStart, tripStart } = load('pastTrips') as typeof import('../pastTrips');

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

test('hotels with days between: open until the last check-out', () => {
  const plan = m({ startDate: '2027-01-02', nightsByHotel: { a: 3, b: 4 }, gapBefore: { b: 5 } });
  assert.equal(tripEnd(trip, plan), '2027-01-14');
  assert.equal(isPastTrip(trip, plan, '2027-01-10'), false);
  assert.equal(nextTripFirst([{ id: 'x', hotelIds: ['a', 'b'] }], { x: plan }, '2027-01-12')[0].id, 'x');
});
test('a hotel we do not have keeps its trip open until its check-out', () => {
  ownEnds.t = '2027-01-09';
  assert.equal(isPastTrip({ id: 't', hotelIds: [] }, m({ startDate: '2027-01-01' }), '2027-01-05'), false);
  assert.equal(isPastTrip({ id: 't', hotelIds: [] }, m({ startDate: '2027-01-01' }), '2027-01-10'), true);
});
test('a hotel taken out of the trip no longer counts', () => assert.equal(tripEnd({ hotelIds: ['a'] }, m({ startDate: '2027-01-01', order: ['a', 'gone'], nightsByHotel: { a: 2, gone: 9 } })), '2027-01-03'));
test('today is the phone\'s own day', () => assert.equal(localDay(new Date(2027, 0, 4, 23, 30)), '2027-01-04'));

test('tonight\'s flight comes before a trip in two weeks (1 Jan 2027)', () => {
  const fly = (date: string) => ({ mode: 'flight', date });
  const all = { thai: m({ startDate: '2027-01-14', arrivalLeg: fly('2027-01-14') }), sing: m({ startDate: '2027-08-10', arrivalLeg: fly('2027-01-01') }), real: m({ startDate: '2027-02-12', departureLeg: fly('2027-01-02') }) };
  assert.deepEqual(nextTripFirst([{ id: 'thai', hotelIds: ['a'] }, { id: 'real', hotelIds: ['c'] }, { id: 'sing', hotelIds: ['b'] }], all, '2027-01-01').map((x: { id: string }) => x.id), ['sing', 'real', 'thai']);
  assert.equal(tripStart(all.sing), '2027-01-01');
});
test('only a stand-in start gives way to the flight', () => {
  const p = (startDate: string, date: string, more = {}) => plannedStart(m({ startDate, arrivalLeg: { mode: 'flight', date }, ...more }));
  assert.equal(p('2027-08-10', '2027-08-09'), '2027-08-10');
  assert.equal(p('2027-08-12', '2027-01-01'), '2027-08-12');
  assert.equal(p('2027-08-10', '2027-01-01', { bookedCheckIn: { a: '2027-08-10' } }), '2027-08-10');
  assert.equal(p('2027-08-10', ''), '2027-08-10');
});

test('a flight that left last night and is still up comes first', () => {
  const all = { thai: m({ startDate: '2027-01-14' }), sing: m({ startDate: '2027-08-07', departureLeg: { mode: 'flight', date: '2026-12-31', departTime: '22:55', arriveTime: '05:05' } }) };
  assert.equal(nextTripFirst([{ id: 'thai', hotelIds: ['a'] }, { id: 'sing', hotelIds: ['b'] }], all, '2027-01-01')[0].id, 'sing');
});

test('a flight in the air comes before a stay under way in another trip', () => {
  const all = { lon: m({ startDate: '2026-12-30', nightsByHotel: { a: 4 } }), sing: m({ startDate: '2027-08-10', arrivalLeg: { mode: 'flight', date: '2026-12-31', departTime: '20:30', arriveTime: '17:25' } }) };
  assert.equal(nextTripFirst([{ id: 'lon', hotelIds: ['a'] }, { id: 'sing', hotelIds: ['b'] }], all, '2027-01-01')[0].id, 'sing');
});

test('a trip that takes a flight date starts the day the flight lands', () => {
  const p = (departTime: string, arriveTime: string) => plannedStart(m({ startDate: '2027-08-10', arrivalLeg: { mode: 'flight', date: '2026-12-31', departTime, arriveTime } }));
  assert.equal(p('20:30', '17:25'), '2027-01-01');
  assert.equal(p('09:25', '12:15'), '2026-12-31');
  assert.equal(p('09:25', '12:15 +1d'), '2027-01-01');
  assert.equal(p('', ''), '2026-12-31');
});
