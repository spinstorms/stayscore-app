import assert from 'node:assert/strict';
import test from 'node:test';
// @ts-ignore node runs the .ts file as it is
import { compareFlight } from '../flightCheckRules.ts';

const mine = { fromCode: 'LHR', toCode: 'BKK', departTime: '21:25', arriveTime: '15:30' };

test('the same timetable is a match', () => {
  assert.equal(compareFlight(mine, { ...mine }).kind, 'same');
  assert.equal(compareFlight(mine, { ...mine, arriveTime: '15:30 +1d' }).kind, 'same');
  assert.equal(compareFlight({ ...mine, arriveTime: undefined }, mine).kind, 'same');
});
test('new times are offered, never the wrong airports', () => {
  assert.deepEqual(compareFlight(mine, { ...mine, departTime: '9:05' }), { kind: 'times', dep: '09:05', arr: '15:30' });
  assert.deepEqual(compareFlight(mine, { ...mine, toCode: 'SIN' }), { kind: 'route', from: 'LHR', to: 'SIN' });
});
test('one number with two flights uses the right one', () => {
  const qf1 = { fromCode: 'SYD', toCode: 'SIN', departTime: '16:30', arriveTime: '21:40', legs: [{ fromCode: 'SYD', toCode: 'SIN', departTime: '16:30', arriveTime: '21:40' }, { fromCode: 'SIN', toCode: 'LHR', departTime: '23:30', arriveTime: '05:20' }] };
  assert.equal(compareFlight({ fromCode: 'SIN', toCode: 'LHR', departTime: '23:30', arriveTime: '05:20' }, qf1).kind, 'same');
});
test('no answer is said as no answer', () => {
  assert.equal(compareFlight(mine, null).kind, 'none');
  assert.equal(compareFlight(mine, { ...mine, departTime: null }).kind, 'none');
});
