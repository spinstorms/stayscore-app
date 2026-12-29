import assert from 'node:assert/strict';
import test from 'node:test';
// @ts-ignore node --test reads the .ts file directly
import { cameraHeldAt, mx } from '../../components/map/types.ts';

// a phone 411 x 914 whose Google map would not go below zoom 3.04 (measured on 29 Dec 2026)
const W = 411, H = 914, Z = 3.04;
const cover = { top: 120, left: 68, right: 80, bottom: 380 };
const LHR = { lat: 51.47, lng: -0.45 }, BKK = { lat: 13.69, lng: 100.75 }, DUB = { lat: 53.42, lng: -6.27 };
const screenX = (cam: { coordinates: { longitude: number } }, p: { lng: number }) => W / 2 + (mx(p.lng) - mx(cam.coordinates.longitude)) * 256 * 2 ** Z;

test('a long flight keeps the plane inside the open map, with the way ahead in front of it', () => {
  for (const f of [0, 0.05, 0.3, 0.6, 0.95, 1]) {
    const plane = { lat: LHR.lat + (BKK.lat - LHR.lat) * f, lng: LHR.lng + (BKK.lng - LHR.lng) * f };
    const x = screenX(cameraHeldAt([LHR, plane, BKK], plane, BKK, Z, W, H, cover), plane);
    assert.ok(x >= cover.left && x <= W - cover.right, `${f}: ${x}`);
    if (f < 0.5) assert.ok(x < W / 2, `${f}: the way ahead has the room, ${x}`);
  }
});
test('the same flying west', () => {
  const x = screenX(cameraHeldAt([BKK, LHR], BKK, LHR, Z, W, H, cover), BKK);
  assert.ok(x > W / 2 && x <= W - cover.right, `${x}`);
});
test('a short flight that fits shows both ends', () => {
  const cam = cameraHeldAt([LHR, DUB], LHR, DUB, Z, W, H, cover);
  for (const p of [LHR, DUB]) assert.ok(screenX(cam, p) >= cover.left && screenX(cam, p) <= W - cover.right);
});
