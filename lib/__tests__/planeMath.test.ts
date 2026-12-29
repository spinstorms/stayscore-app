import test from 'node:test';
import assert from 'node:assert/strict';
// @ts-ignore run by node, which needs the .ts
import { gpsOnBoard, kmBetween, movedOn } from '../planeMath.ts';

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

test('a phone at home is not on the plane, a phone on a late plane is', () => {
  const here = { lat: 51.5, lng: -0.15, at: T };
  // Bangkok to London, 5 h 49 in, the phone in London (29 Dec 2026: "13 mi" with 7 h 15 to go)
  assert.equal(gpsOnBoard({ flownKm: 9555, dueKm: 4250, minutes: 349, here }), false);
  // an hour before landing, still at home: it hardly moved in half a minute
  assert.equal(gpsOnBoard({ flownKm: 9555, dueKm: 8800, minutes: 725, here, before: { lat: 51.5001, lng: -0.15, at: T - 30_000 } }), false);
  // on the plane: where it should be, two hours behind, and with the same old fix by the window
  const on = { lat: 40, lng: 60, at: T };
  assert.equal(gpsOnBoard({ flownKm: 4250, dueKm: 4250, minutes: 349, here: on, before: { lat: 40, lng: 60.08, at: T - 30_000 } }), true);
  assert.equal(gpsOnBoard({ flownKm: 2500, dueKm: 4250, minutes: 349, here: on }), true);
  assert.equal(gpsOnBoard({ flownKm: 4250, dueKm: 4250, minutes: 349, here: on, before: { lat: 40, lng: 60, at: T - 30_000 } }), true);
  // on the way in, slow: 250 km/h
  assert.equal(gpsOnBoard({ flownKm: 9500, dueKm: 9500, minutes: 770, here, before: { lat: 51.5, lng: -0.12, at: T - 30_000 } }), true);
});
