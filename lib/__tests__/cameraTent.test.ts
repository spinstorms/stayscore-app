import assert from 'node:assert/strict';
import { test } from 'node:test';
// @ts-ignore node --test reads the .ts file directly
import { cameraHeldAt } from '../../components/map/types.ts';

const my = (lat: number) => (1 - Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360)) / Math.PI) / 2;
const LHR = { lat: 51.47, lng: -0.45 }, MEX = { lat: 19.44, lng: -99.07 };
// AM 8 over Newfoundland on a Pixel Fold stood like a tent: 970 x 443 dp, Google's map held at 2.93
const way = [LHR, { lat: 57, lng: -25 }, { lat: 55, lng: -42 }, { lat: 49, lng: -57 }, { lat: 42, lng: -72 }, { lat: 33, lng: -85 }, MEX];
const where = (keep: { lat: number; lng: number }, w: number, h: number, zoom: number, cover: { top: number; right: number; bottom: number; left: number }) => {
  const cam = cameraHeldAt(way, keep, MEX, zoom, w, h, cover);
  return h / 2 + (my(keep.lat) - my(cam.coordinates.latitude)) * 256 * 2 ** zoom;
};

test('a tent: the plane is never under the title pill, wherever it is on the way', () => {
  const cover = { top: 110, right: 68, bottom: 160, left: 60 };
  for (const p of way) {
    const y = where(p, 970, 443, 2.93, cover);
    assert.ok(y >= cover.top - 0.5 && y <= 443 - cover.bottom + 0.5, `${p.lat},${p.lng} at ${y}`);
  }
});

test('a tall board, where the whole way fits, stays centred on it', () => {
  const cover = { top: 120, right: 20, bottom: 300, left: 60 };
  const a = cameraHeldAt(way, way[3], MEX, 2, 700, 1000, cover);
  const b = cameraHeldAt(way, way[2], MEX, 2, 700, 1000, cover);
  assert.ok(Math.abs(a.coordinates.latitude - b.coordinates.latitude) < 0.01);
});
