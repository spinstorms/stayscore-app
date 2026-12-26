import assert from 'node:assert/strict';
import test from 'node:test';
// @ts-ignore node runs the .ts file as it is
import { groupNumbers } from '../routeNumbers.ts';

test('flight numbers are grouped by airline, with their stops', () => {
  assert.deepEqual(groupNumbers('BA11 BA15 QF2/SIN U28063'), [
    ['BA', [{ flight: 'BA11', via: null }, { flight: 'BA15', via: null }]],
    ['QF', [{ flight: 'QF2', via: 'SIN' }]],
    ['U2', [{ flight: 'U28063', via: null }]],
  ]);
  assert.deepEqual(groupNumbers(undefined), []);
  assert.deepEqual(groupNumbers('rubbish'), []);
});
