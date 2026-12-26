import assert from 'node:assert/strict';
import { test } from 'node:test';
// @ts-ignore
import { distKm, flightRoute, smoothFlightPath, throughPlane, flightLine } from '../flightPath.ts';

const HEL = { lat: 60.32, lng: 24.96 }, SIN = { lat: 1.36, lng: 103.99 }, HND = { lat: 35.55, lng: 139.78 }, JFK = { lat: 40.64, lng: -73.78 }, PEK = { lat: 40.08, lng: 116.58 };
const len = (p: { lat: number; lng: number }[]) => p.slice(1).reduce((s, x, i) => s + distKm(p[i], x), 0);

test('Helsinki to Singapore goes south, not by way of Iceland (AY 131)', () => {
  const p = smoothFlightPath(HEL, SIN);
  assert.ok(Math.min(...p.map((x: { lng: number }) => x.lng)) > 15);
  assert.ok(len(p) < distKm(HEL, SIN) * 1.25);
});
test('Tokyo to New York and Beijing stay on their own side of the world', () => {
  assert.ok(len(flightRoute(HND, JFK)) < distKm(HND, JFK) * 1.2);
  assert.ok(len(flightRoute(HND, PEK)) < distKm(HND, PEK) * 1.3);
});
test('flights to a country on the avoid list are not sent round the world', () => {
  const DXB = { lat: 25.25, lng: 55.36 }, IKA = { lat: 35.42, lng: 51.15 }, GYD = { lat: 40.47, lng: 50.05 }, LOS = { lat: 6.58, lng: 3.32 }, ATH = { lat: 37.94, lng: 23.94 }, TIP = { lat: 32.66, lng: 13.16 };
  for (const [a, b, most] of [[DXB, IKA, 1.1], [DXB, GYD, 1.8], [ATH, LOS, 1.4], [LOS, TIP, 1.2]] as const) assert.ok(len(flightRoute(a, b)) < distKm(a, b) * most, `${JSON.stringify(a)} ${JSON.stringify(b)} ${(len(flightRoute(a, b)) / distKm(a, b)).toFixed(2)}`);
});
test('the drawn line runs through where the plane really is, and still ends at both airports', () => {
  const LHR = { lat: 51.47, lng: -0.45 }, plane = { lat: 43.1, lng: 29.6 };
  const p = smoothFlightPath(LHR, SIN), t = throughPlane(p, plane);
  assert.ok(distKm(t.path[t.cut], plane) < 0.1);
  assert.ok(distKm(t.path[0], p[0]) < 0.1 && distKm(t.path[t.path.length - 1], p[p.length - 1]) < 0.1);
  assert.ok(len(t.path) < len(p) * 1.05);
  // over the date line, and a hop of two points
  const q = throughPlane(smoothFlightPath(HND, JFK), { lat: 52, lng: -179.5 });
  assert.ok(distKm(q.path[q.cut], { lat: 52, lng: -179.5 }) < 0.1 && len(q.path) < distKm(HND, JFK) * 1.4);
  assert.equal(throughPlane([LHR, SIN], plane).path.length, 3);
});
test('the flown part is the line it really flew, joined to the airport it left', () => {
  const LHR = { lat: 51.47, lng: -0.45 }, plane = { lat: 43.1, lng: 29.6 };
  const trail: [number, number][] = [[50.2, 8], [48.1, 16.5], [45.5, 24]];
  const l = flightLine(smoothFlightPath(LHR, SIN), plane, trail);
  assert.ok(distKm(l.path[l.cut], plane) < 0.1 && distKm(l.path[0], LHR) < 0.1);
  for (const [lat, lng] of trail) assert.ok(l.path.slice(0, l.cut).some((p: { lat: number; lng: number }) => distKm(p, { lat, lng }) < 0.1));
  assert.ok(len(l.path) < distKm(LHR, SIN) * 1.3);
  assert.deepEqual(flightLine(smoothFlightPath(LHR, SIN), plane, []), throughPlane(smoothFlightPath(LHR, SIN), plane));
});
