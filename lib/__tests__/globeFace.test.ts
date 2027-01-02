import test from 'node:test';
import assert from 'node:assert/strict';
// @ts-ignore the test loader is plain JavaScript
import { load } from './helpers/appModules.mjs';

const R = Math.PI / 180;
/** how squarely a place faces us: 1 in the middle of the globe, 0 on its edge */
const front = (f: { latitude: number; longitude: number }, p: { lat: number; lng: number }) => Math.sin(f.latitude * R) * Math.sin(p.lat * R) + Math.cos(f.latitude * R) * Math.cos(p.lat * R) * Math.cos((f.longitude - p.lng) * R);

test('on our own globe both ends of the longest routes are on the side we see', async () => {
  const { facing } = await load('globeFace'), { airportByCode } = await load('airports');
  for (const way of [['SIN', 'JFK'], ['PER', 'LHR'], ['AKL', 'DOH'], ['DXB', 'LAX'], ['KRK', 'TFS']]) {
    const [a, b] = way.map((code) => ({ code, ...(airportByCode(code) as { lat: number; lng: number }) })), f = facing(a, [a, b], true);
    assert.ok(front(f, a) > 0.25 && front(f, b) > 0.25, `${way}: ${front(f, a)} ${front(f, b)}`);
  }
});

test("Apple's globe is never turned to a pole", async () => {
  const { facing } = await load('globeFace'), { airportByCode } = await load('airports');
  const [a, b] = ['SIN', 'JFK'].map((code) => ({ code, ...(airportByCode(code) as { lat: number; lng: number }) }));
  assert.ok(Math.abs(facing(a, [a, b]).latitude) < 40);
});
