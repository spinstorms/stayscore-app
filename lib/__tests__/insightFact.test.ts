import assert from 'node:assert/strict';
import { test } from 'node:test';
// @ts-ignore node --test reads the .ts file directly
import { factFor } from '../pickFact.ts';

const f = (key: string, place: string, country: string, tab: 'prices' | 'weather') => ({ key, id: place, place, country, text: key, tab });
const all = [f('snow:oberstdorf', 'Oberstdorf', 'Germany', 'weather'), f('dip:porto', 'Porto', 'Portugal', 'prices'), f('sea:bali', 'Bali', 'Indonesia', 'weather')];
const turns = [0, 1, 2, 3, 4, 5];

test('a hotel with no fact about its own country gets a price, never the snow somewhere else', () => {
  for (const n of turns) assert.equal(factFor(all, n, { location: 'North Ari Atoll', country: 'Maldives' })?.key, 'dip:porto');
});
test("the hotel's own place still comes first, and Home still turns through them all", () => {
  for (const n of turns) assert.equal(factFor(all, n, { location: 'Ubud, Bali', country: 'Indonesia' })?.key, 'sea:bali');
  assert.equal(new Set(turns.map((n) => factFor(all, n)?.key)).size, 3);
  assert.equal(factFor(all, 0, { location: 'North Ari Atoll', country: 'Maldives' }, true), null);
});
