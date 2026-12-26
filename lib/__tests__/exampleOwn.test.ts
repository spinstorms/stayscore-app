import assert from 'node:assert/strict';
import { test } from 'node:test';
// @ts-ignore node's test runner needs the .ts extension
import { planChanged } from '../exampleOwn.ts';

const N = 'Demo';
const there = { mode: 'flight' as const, carrier: 'TG917', date: '2027-07-09', notes: N };
const ex = { startDate: '2027-07-10', order: ['a', 'b'], nightsByHotel: { a: 3, b: 3 }, rateByHotel: {}, legsByPair: {}, arrivalLeg: there };
const own = (p: object) => planChanged({ ...ex, ...p }, ex, N);

test('an untouched example trip can be put away', () => {
  assert.equal(own({}), false);
  assert.equal(planChanged(null, ex, N), false);
  assert.equal(planChanged({}, ex, N), false);
});
test('anything a person changed keeps the trip', () => {
  assert.equal(own({ startDate: '2027-08-01' }), true);
  assert.equal(own({ order: ['b', 'a'] }), true);
  assert.equal(own({ nightsByHotel: { a: 4, b: 3 } }), true);
  assert.equal(own({ rateByHotel: { a: 200 } }), true);
  assert.equal(own({ bookedCheckIn: { a: '2027-07-10' } }), true);
  assert.equal(own({ departureLeg: { mode: 'flight', carrier: 'BA16', date: '2027-07-20' } }), true);
  assert.equal(own({ arrivalLeg: { ...there, carrier: 'BA9' } }), true);
  assert.equal(own({ arrivalLeg: { ...there, connections: [there] } }), true);
});
