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
  assert.ok(Math.abs(facing(a, [a, b]).latitude) <= 45);
});

test('on Apple\'s globe too the longest routes show both their ends, and not another part of the world', async () => {
  const { facing } = await load('globeFace'), { airportByCode } = await load('airports');
  for (const way of [['SIN', 'JFK'], ['PER', 'LHR'], ['AKL', 'DOH'], ['DFW', 'MEL'], ['BLR', 'SFO'], ['SYD', 'SCL'], ['LAX', 'DXB']]) {
    const [a, b] = way.map((code) => ({ code, ...(airportByCode(code) as { lat: number; lng: number }) })), f = facing(a, [a, b]);
    assert.ok(front(f, a) > 0.2 && front(f, b) > 0.2, `${way}: ${front(f, a)} ${front(f, b)}`);
  }
});

test('with too many routes every place still keeps one', async () => {
  const { thin } = await load('globeFace'), pins = Array.from({ length: 60 }, (_, i) => ({ code: `A${i}`, lat: (i % 12) * 10 - 55, lng: i * 6 - 180 }));
  const ways = pins.flatMap((a, i) => pins.slice(i + 1).map((b) => ({ a, b }))), out = thin(ways, 120);
  assert.equal(out.length, 120);
  assert.equal(new Set(out.flatMap((w: { a: { code: string }; b: { code: string } }) => [w.a.code, w.b.code])).size, 60);
});

test('the routes shown first are from the main airport around the phone', async () => {
  const { airportNear } = await load('flightInsights');
  for (const [lat, lng, code] of [[51.5, -0.12, 'LHR'], [40.7, -74, 'JFK'], [48.85, 2.35, 'CDG'], [13.75, 100.5, 'BKK'], [53.48, -2.24, 'MAN'], [35.68, 139.7, 'HND']] as const) assert.equal(airportNear({ lat, lng }), code);
});

test('the globe flies from place to place without a jump, the short way round', async () => {
  const { between, apart } = await load('globeFace');
  const a = { lat: 51.5, lng: -0.5, zoom: 2.5 };
  for (const b of [{ lat: 35.5, lng: 139.8, zoom: 2.5 }, { lat: -23.4, lng: -46.5, zoom: 2.5 }, { lat: 51.5, lng: -0.5, zoom: 1.2 }]) {
    let was = a;
    for (let i = 1; i <= 34; i++) {
      const v = between(a, b, i / 34);
      assert.ok(apart(was, v) < 9 && Math.abs(v.zoom - was.zoom) < 0.2, `step ${i}`);
      was = v;
    }
    assert.ok(apart(was, b) < 0.01 && Math.abs(was.zoom - b.zoom) < 1e-9);
  }
});
