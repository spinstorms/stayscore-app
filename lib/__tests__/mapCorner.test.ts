import test from 'node:test';
import assert from 'node:assert/strict';
// @ts-ignore run by node, which needs the .ts
import { clearCorner, onScreen } from '../mapCorner.ts';

const W = 1000, H = 800, w = 340, h = 200;
const places = [{ id: 'low-left', x: 14, y: H - h - 30 }, { id: 'low-right', x: W - w - 14, y: H - h - 30 }, { id: 'top-right', x: W - w - 14, y: 80 }, { id: 'top-left', x: 14, y: 80 }];
const line = (a: [number, number], b: [number, number]) => Array.from({ length: 21 }, (_, i) => ({ x: a[0] + ((b[0] - a[0]) * i) / 20, y: a[1] + ((b[1] - a[1]) * i) / 20 }));

test('flying up and to the left, the panel sits low on the right', () => {
  const path = line([900, 420], [0, 60]);
  assert.equal(clearCorner({ plane: path[10], path, at: 10 }, places, w, h), 'low-right');
});
test('it never covers the plane', () => {
  const path = line([1000, 700], [600, 700]);
  assert.notEqual(clearCorner({ plane: { x: 800, y: 690 }, path, at: 10 }, places, w, h, 'low-right'), 'low-right');
});
test('it stays put for a small gain', () => {
  const path = line([500, 0], [500, 300]);
  const at = clearCorner({ plane: { x: 500, y: 150 }, path, at: 10 }, places, w, h);
  assert.equal(clearCorner({ plane: { x: 505, y: 152 }, path, at: 10 }, places, w, h, at), at);
});
test('the middle of the map is the middle of the screen, and west is left', () => {
  assert.deepEqual(onScreen({ lat: 50, lng: 0 }, { lat: 50, lng: 0 }, 0.1, 400, 600), { x: 200, y: 300 });
  const p = onScreen({ lat: 55, lng: 179 }, { lat: 50, lng: -179 }, 0.1, 400, 600);
  assert.ok(p.x < 200 && p.y < 300);
});
test('AM 8 leaving Scotland for the west, on an open Duo: the panel is on the right', () => {
  const path = [...line([610, 660], [430, 325]), ...line([430, 325], [0, 213])];
  assert.match(clearCorner({ plane: { x: 430, y: 325 }, path, at: 20 }, [{ id: 'low-left', x: 14, y: 380 }, { id: 'low-right', x: 585, y: 380 }, { id: 'top-right', x: 585, y: 78 }, { id: 'top-left', x: 14, y: 78 }], 340, 222, 'low-left'), /right/);
});
