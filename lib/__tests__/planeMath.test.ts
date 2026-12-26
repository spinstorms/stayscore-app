import test from 'node:test';
import assert from 'node:assert/strict';
// @ts-ignore run by node, which needs the .ts
import { kmBetween, movedOn } from '../planeMath.ts';

const LHR = { lat: 51.47, lng: -0.45 }, DXB = { lat: 25.25, lng: 55.36 }, T = 1_798_320_000_000;
const seen = { lat: 50.99, lng: 3.23, altM: 9449, kmh: 900, track: 90, ground: false, at: T };

test('London to Dubai is about 5,500 km', () => assert.ok(Math.abs(kmBetween(LHR, DXB) - 5500) < 60));
test('the plane moves on by its speed, and what is flown and left add up', () => {
  const a = movedOn(seen, LHR, DXB, T)!, b = movedOn(seen, LHR, DXB, T + 6 * 60_000)!;
  assert.ok(Math.abs(kmBetween(a, b) - 90) < 1);
  assert.ok(b.done > a.done && b.left < a.left && b.part > a.part);
});
test('old news and a plane on the ground say nothing', () => {
  assert.equal(movedOn(seen, LHR, DXB, T + 13 * 60_000), null);
  assert.equal(movedOn({ ...seen, ground: true }, LHR, DXB, T), null);
  assert.equal(movedOn(null, LHR, DXB, T), null);
});
