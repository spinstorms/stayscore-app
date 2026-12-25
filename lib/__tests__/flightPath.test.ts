import assert from 'node:assert/strict';
import { test } from 'node:test';
// @ts-ignore
import { distKm, flightRoute, smoothFlightPath } from '../flightPath.ts';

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
