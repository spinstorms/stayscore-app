import test from 'node:test';
import assert from 'node:assert/strict';
// @ts-ignore node --test reads the .ts file directly
import { appleCameraForView, applePart, appleZoomFor, mx, tileZoomOfApple, tileZoomOfSpan } from '../../components/map/types.ts';

const safe = { top: 62, right: 0, bottom: 34, left: 0 };
const cover = { top: 150, right: 68, bottom: 260, left: 100 };
const BKK = { lat: 13.7, lng: 100.75 };
const LHR = { lat: 51.47, lng: -0.45 };
const plane = { lat: 17, lng: 96 };
const box = { minLat: 13.7, maxLat: 51.47, minLng: -0.45, maxLng: 100.75 };

test('an Apple zoom turns back into the tile zoom it came from', () => {
  for (const z of [2.2, 3, 4, 9]) assert.ok(Math.abs(tileZoomOfApple(appleZoomFor(z, 402, 778, 10), 402, 778, 10) - z) < 0.01);
});

test('Bangkok to London on an iPhone: the plane and Bangkok stay inside the map Apple really shows', () => {
  const zoom = tileZoomOfSpan(88.736, 402); // what MapKit reported on an iPhone 17
  const cam = appleCameraForView(box, 402, 874, cover, 9, safe, { zoom, pts: [BKK, plane, LHR], keep: plane, to: LHR });
  const { w } = applePart(402, 874, safe);
  const x = (p: { lng: number }) => w / 2 + (mx(p.lng) - mx(cam.coordinates.longitude)) * 256 * 2 ** zoom;
  assert.ok(x(BKK) < w - 40, `Bangkok at ${x(BKK)}`);
  assert.ok(x(plane) > w / 2, 'the way ahead is in front of the plane');
});
