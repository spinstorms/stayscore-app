import test from 'node:test';
import assert from 'node:assert/strict';
// @ts-ignore node --test reads the .ts file directly
import { pushedClock } from '../pushedClock.ts';

test('due at 23:50, lands at 00:20: the next day, not 23 and a half hours before', () => {
  assert.equal(pushedClock('2026-12-31T23:50:00+00:00', '00:20', 30), '2027-01-01T00:20');
  assert.equal(pushedClock('2026-12-31T23:50', '00:20'), '2027-01-01T00:20'); // it left on time
});
test('due at 00:10, lands at 23:55: the day before, not almost a day late', () => {
  assert.equal(pushedClock('2027-01-01T00:10:00+00:00', '23:55'), '2026-12-31T23:55');
});
test('the same day stays the same day', () => {
  assert.equal(pushedClock('2027-01-01T13:30', '13:55', 20), '2027-01-01T13:55');
  assert.equal(pushedClock('2027-01-01T13:30', '13:05'), '2027-01-01T13:05');
  assert.equal(pushedClock('2027-01-01T06:00', '15:30', 570), '2027-01-01T15:30');
});
test('fourteen hours late is the next day', () => {
  assert.equal(pushedClock('2027-01-01T12:00', '02:00', 840), '2027-01-02T02:00');
});
test('nothing to go by: nothing is made up', () => {
  for (const [due, clock] of [[null, '00:20'], ['2027-01-01', '00:20'], ['2027-01-01T13:30', ''], ['2027-01-01T13:30', undefined], ['2027-01-01T13:30', 'soon']] as const) assert.equal(pushedClock(due, clock), null);
});
