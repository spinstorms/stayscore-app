import test from 'node:test';
import assert from 'node:assert/strict';
// @ts-ignore run by node, which needs the .ts
import { chartColumns, gapDots, nearestColumn } from '../flightChart.ts';

const heard = (m: number, h = 10000, s = 850) => [m, h, s] as [number, number, number];

test('a straight way up between two moments', () => {
  const c = chartColumns([heard(0, 0), heard(10, 10000)], 200);
  assert.equal(c.length, 100);
  assert.equal(Math.round(c[50].heard[1]), 5050);
});
test('hours at sea are a gap, with nothing made up in it', () => {
  const c = chartColumns([heard(0), heard(10), heard(200), heard(210)], 210);
  assert.equal(c.filter((x) => x.heard[0] > 15 && x.heard[0] < 195).length, 0);
  assert.ok(c.some((x) => x.heard[0] < 10) && c.some((x) => x.heard[0] > 200));
});
test('nothing to draw', () => {
  assert.deepEqual(chartColumns([heard(5)], 300), []);
  assert.deepEqual(chartColumns([heard(5), heard(5)], 300), []);
  assert.deepEqual(chartColumns([heard(0), heard(5)], 0), []);
});
test('a finger finds the nearest moment', () => {
  const c = chartColumns([heard(0), heard(10), heard(20)], 200);
  assert.ok(Math.abs((nearestColumn(c, 100)?.heard[0] ?? 0) - 10) < 0.3);
  assert.ok((nearestColumn(c, 999)?.heard[0] ?? 0) > 19);
  assert.equal(nearestColumn([], 10), null);
});
test('a gap has dots from the last moment heard to the next, and a way heard all along has none', () => {
  const c = chartColumns([heard(0), heard(20), heard(40), heard(60), heard(80), heard(110, 11000)], 214), d = gapDots(c, (h) => h[1]);
  assert.ok(d.length >= 3);
  assert.ok(d.every((x, i) => x.b > 10000 && x.b < 11000 && x.x > 155 && x.x < 214 && (!i || x.b > d[i - 1].b)));
  assert.deepEqual(gapDots(chartColumns([heard(0), heard(10), heard(20)], 200), (h) => h[1]), []);
});
