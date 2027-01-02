import test from 'node:test';
import assert from 'node:assert/strict';
// @ts-expect-error node runs the test and wants the file's ending
import { nameSpan, roomFor } from '../airportPins.ts';

const P = (code: string, lat: number, lng: number) => ({ code, lat, lng });
const LHR = P('LHR', 51.5, -0.5), CDG = P('CDG', 49, 2.5), DXB = P('DXB', 25.2, 55.4), SYD = P('SYD', -34, 151), AKL = P('AKL', -37, 174.8), HNL = P('HNL', 21.3, -157.9);

test('from far out the busiest keeps its name and its neighbour waits', () => {
  assert.deepEqual(roomFor([LHR, CDG, DXB, SYD], 20).map((p: { code: string }) => p.code), ['LHR', 'DXB', 'SYD']);
  assert.equal(roomFor([LHR, CDG, DXB, SYD], 1).length, 4);
});
test('the one you tapped always has its name', () => assert.deepEqual(roomFor([LHR, CDG], 20, 'CDG').map((p: { code: string }) => p.code), ['CDG']));
test('across the date line they are neighbours', () => assert.equal(roomFor([P('AAA', 0, 179), P('BBB', 0, -179)], 10).length, 1));
test('closer in, names take less of the map', () => {
  for (const apple of [true, false]) assert.ok(nameSpan(apple, 5, 380) < nameSpan(apple, 2, 380));
});
test('on the globe, places squeezed together at its edge share one name, and the far side has none', () => {
  const list = [P('ICN', 37.5, 126.5), P('PVG', 31.1, 121.8), P('LAX', 33.9, -118.4), DXB];
  assert.deepEqual(roomFor(list, 20, null, { lat: 24, lng: 50 }).map((p: { code: string }) => p.code).filter((c: string) => c === 'LAX'), []);
  assert.ok(roomFor(list, 20, null, { lat: 24, lng: 60 }).length <= 2);
});
