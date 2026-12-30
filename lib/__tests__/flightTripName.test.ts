import assert from 'node:assert/strict';
import { test } from 'node:test';
// @ts-ignore node --test reads the .ts file directly
import { flightTripName } from '../flightTripName.ts';

const mex: [string, string] = ['London', 'Mexico City'];
const isTown = (x: string) => ['London', 'Mexico City', 'Helsinki', 'Bangkok', 'New York', 'Bali'].includes(x);
test('a trip named by another flight shows this flight', () => {
  assert.equal(flightTripName('Helsinki to Bangkok', mex, isTown), 'London to Mexico City');
  assert.equal(flightTripName('London to New York', mex, isTown), 'London to Mexico City');
  assert.equal(flightTripName('London to Mexico City', mex, isTown), 'London to Mexico City');
});
test("a name somebody gave their trip stays", () => {
  for (const n of ['Thailand', 'Our honeymoon', 'Road to Hana', 'UK to Thailand', 'Back to Bangkok', 'London to Bangkok to Bali']) assert.equal(flightTripName(n, mex, isTown), n);
  assert.equal(flightTripName('Helsinki to Bangkok', null, isTown), 'Helsinki to Bangkok');
});
