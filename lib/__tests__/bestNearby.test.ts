import assert from 'node:assert/strict';
import { test } from 'node:test';
// @ts-ignore node's test runner needs the .ts extension
import { bestNearby } from '../bestNearby.ts';

const h = (id: string, location: string, country: string, lat: number, lng: number, s: number | null, n = 0) => ({ id, name: id, location, country, lat, lng, s, n });
const all = [
  h('fs', 'Whistler, British Columbia', 'Canada', 50.12, -122.94, 93),
  h('fairmont', 'Whistler, British Columbia', 'Canada', 50.11, -122.93, 90),
  h('nita', 'Whistler', 'Canada', 50.09, -122.99, 91, 5),
  h('unrated', 'Whistler', 'Canada', 50.1, -122.9, null),
  h('vancouver', 'Vancouver', 'Canada', 49.28, -123.12, 97),
  h('lone', 'Tofino', 'Canada', 49.15, -125.9, 95),
  h('lone2', 'Ucluelet', 'Canada', 48.94, -125.55, 88),
  h('twin1', 'Seville', 'Spain', 37.38, -5.99, 90, 10),
  h('twin2', 'Seville', 'Spain', 37.38, -5.98, 90, 900),
  h('cadiz', 'Cadiz', 'Spain', 36.5, -6.3, 80),
];
const at = (...ids: string[]) => bestNearby(all, ids.map((i) => all.find((x) => x.id === i)!), (x) => x.s, (x) => x.n);

test('the third hotel is the best rated in the same place', () => {
  assert.deepEqual([at('fairmont', 'nita')?.hotel.id, at('fairmont', 'nita')?.next], ['fs', false]);
  assert.equal(at('fairmont', 'nita')?.place, 'Whistler');
});
test('when the best is already compared, the next best is offered and said so', () => {
  assert.deepEqual([at('fs', 'vancouver')?.hotel.id, at('fs', 'vancouver')?.next, at('fs', 'vancouver')?.near], ['nita', true, false]);
});
test('a place with one hotel looks a little further', () => {
  assert.deepEqual([at('lone', 'fs')?.hotel.id, at('lone', 'fs')?.near], ['lone2', true]);
});
test('a tie goes to the one with more reviews', () => assert.equal(at('cadiz', 'fs')?.hotel.id, 'twin2'));
test('hotels compared in two places: the first one with something nearby', () => assert.equal(at('twin1')?.hotel.id, 'twin2'));
