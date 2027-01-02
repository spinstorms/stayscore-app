import { strict as assert } from 'node:assert';
import { test } from 'node:test';
// @ts-expect-error node runs the test and wants the file's ending
import { flyingNumbers } from '../flyingNumbers.ts';
const H = 3600000;
test('only flights that have landed count', () => {
  const n = flyingNumbers([{ dep: 0, arr: 11.5 * H, from: 'LHR', to: 'BKK', miles: 5950 }, { dep: 20 * H, arr: 33 * H, from: 'BKK', to: 'LHR', miles: 5950 }, { dep: 90 * H, arr: 92 * H, from: 'LHR', to: 'CDG', miles: 216 }], 91 * H);
  assert.deepEqual(n, { flights: 2, miles: 11900, air: '1d 0h', airports: 2 });
});
test('nothing flown yet', () => assert.deepEqual(flyingNumbers([], 0), { flights: 0, miles: 0, air: '0h 00m', airports: 0 }));
