import assert from 'node:assert/strict';
import { test } from 'node:test';
// @ts-ignore node's test runner needs the .ts extension
import { bestTime, goodMonths, hotelClimate, runs, sameWeather, sharedMonths } from '../climateMath.ts';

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

test('Compare: the months that suit every hotel', () => {
  const b = (kind: 'both' | 'least' | 'weather', months: number[]) => ({ kind, months, diff: 0 });
  // price and weather together, where every hotel has some
  assert.deepEqual(sharedMonths([{ good: [3, 4, 5], best: b('both', [4, 5]) }, { good: [4, 5, 6], best: b('both', [5]) }]), { kind: 'both', months: [5] });
  // none in common on price: the weather alone
  assert.deepEqual(sharedMonths([{ good: [3, 4, 5], best: b('both', [3]) }, { good: [4, 5, 6], best: b('both', [6]) }]), { kind: 'weather', months: [4, 5] });
  // one hotel without prices: never claimed as good for price
  assert.deepEqual(sharedMonths([{ good: [4, 5], best: b('both', [4, 5]) }, { good: [4, 5], best: b('weather', [4, 5]) }]), { kind: 'weather', months: [4, 5] });
  // opposite seasons, or only one hotel: nothing is said
  assert.equal(sharedMonths([{ good: [0, 1], best: b('weather', [0, 1]) }, { good: [6], best: b('weather', [6]) }]), null);
  assert.equal(sharedMonths([{ good: [1], best: null }]), null);
});

test('hotels on one island share one weather; far apart, or up a mountain, they keep their own', () => {
  const a = { lat: 9.57, lng: 100.02, w: samui }, b = { lat: 9.45, lng: 100.06, w: { high: samui.high.map((x) => x + 1), rain: samui.rain.map((x) => x - 10) } };
  const one = sameWeather([a, b]);
  assert.equal(one.length, 1);
  assert.equal(one[0].w!.rain[0], 111);
  const phuket = { ...b, lat: 7.9, lng: 98.3 }, hill = { ...b, w: { ...samui, high: samui.high.map((x) => x - 6) } };
  assert.deepEqual(sameWeather([a, phuket, b]).map((g) => g.rows.length), [2, 1]);
  assert.equal(sameWeather([a, hill]).length, 2);
  assert.equal(sameWeather([a, { ...b, w: null }]).length, 2);
});

test('the sea is there for hotels that have it, and left out for the rest', () => {
  const y = (n: number) => Array(12).fill(n);
  const f = { v: 1, h: { beach: [y(30), y(80), y(28)], town: [y(30), y(80)] } } as never;
  assert.deepEqual(hotelClimate(f, 'beach')?.sea, y(28));
  assert.equal(hotelClimate(f, 'town')?.sea, undefined);
  const near = (sea?: number[]) => ({ lat: 9.5, lng: 100, w: { high: y(30), rain: y(80), sea } });
  assert.deepEqual(sameWeather([near(y(28)), near(y(30))])[0].w?.sea, y(29));
  assert.deepEqual(sameWeather([near(y(28)), near()])[0].w?.sea, y(28));
  assert.equal(sameWeather([near(), near()])[0].w?.sea, undefined);
});

test('a rainy month is never good weather where there are drier ones', () => {
  const bangkok = { high: Array(12).fill(32), rain: [10, 20, 40, 90, 200, 180, 170, 200, 300, 220, 50, 12] };
  assert.deepEqual(goodMonths([11, 12, 1, 2, 3, 4], bangkok), [0, 1, 2, 10, 11]);
  // nothing drier to offer: the months stay
  assert.deepEqual(goodMonths([4, 5], { ...bangkok, rain: Array(12).fill(120) }), [3, 4]);
});
