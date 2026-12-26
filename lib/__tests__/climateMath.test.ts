import assert from 'node:assert/strict';
import { test } from 'node:test';
// @ts-ignore node's test runner needs the .ts extension
import { bestTime, goodMonths, hotelClimate, runs } from '../climateMath.ts';

const samui = { high: [29, 29, 30, 32, 33, 32, 32, 32, 32, 31, 29, 29], rain: [116, 58, 105, 74, 121, 119, 104, 93, 105, 262, 397, 223] };

test('Koh Samui: May and June are good for both', () => {
  const good = goodMonths([1, 2, 3, 4, 5, 6, 7, 8], samui);
  assert.deepEqual(good, [0, 1, 2, 3, 4, 5, 6, 7]);
  const b = bestTime(good, [1.46, 1.65, 1.04, 1.03, 0.74, 0.83, 1.28, 1.58, 0.76, 0.63, 0.66, 1.48])!;
  assert.equal(b.kind, 'both');
  assert.deepEqual(b.months, [4, 5]);
  assert.ok(Math.abs(b.diff + 0.215) < 0.001);
});

test('a very wet month is never called good weather, but a snowy ski month is', () => {
  assert.deepEqual(goodMonths([10, 11, 2], samui), [1]);
  const ski = { high: [-2, 0, 4, 9, 14, 18, 20, 20, 16, 11, 4, -1], rain: [260, 250, 90, 80, 90, 100, 100, 100, 90, 90, 120, 270] };
  assert.deepEqual(goodMonths([12, 1, 2], ski), [0, 1, 11]);
});

test('when good weather always costs more, the cheapest of those months; without prices, the weather alone', () => {
  const r = [1.11, 1.15, 1.11, 1.02, 0.79, 0.85, 0.8, 0.95, 0.84, 1.14, 1.04, 1.33];
  assert.deepEqual(bestTime([0, 1, 2, 3, 10, 11], r), { kind: 'least', months: [3, 10], diff: 1.03 - 1 });
  assert.deepEqual(bestTime([3, 4], null), { kind: 'weather', months: [3, 4], diff: 0 });
  assert.equal(bestTime([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11], null), null);
  assert.equal(bestTime([], r), null);
});

test('months in a row are named together, over New Year too', () => {
  assert.deepEqual(runs([3, 4, 5, 9]), [[3, 5], [9, 9]]);
  assert.deepEqual(runs([0, 1, 11], true), [[11, 1]]);
  assert.deepEqual(runs([0, 1, 11]), [[0, 1], [11, 11]]);
});

test('a hotel without weather gets none', () => {
  assert.equal(hotelClimate({ v: 1, h: {} }, 'x'), null);
  assert.equal(hotelClimate(null, 'x'), null);
});
