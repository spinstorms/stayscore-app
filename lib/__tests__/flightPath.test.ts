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
