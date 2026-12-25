import assert from 'node:assert/strict';
import test from 'node:test';
// @ts-ignore
import { flightLengths, hoursText, routeWindow } from '../flightLengths.ts';

const H = 3600000;
const leg = (key: string, from: string, to: string, h: number, dep = 0) => ({ key, from, to, dep, arr: dep + h * H });

test('longest first, both ways of a route are one row', () => {
  const l = [leg('a', 'LHR', 'BKK', 11.5), leg('b', 'BKK', 'LHR', 13), leg('c', 'LHR', 'WAW', 2.5), leg('d', 'AAA', 'AAA', 3), leg('e', 'LHR', 'JFK', 40)];
  const long = flightLengths(l);
  assert.deepEqual(long.map((r) => [r.key, r.times]), [['b', 2], ['c', 1]]);
  const short = flightLengths(l, true);
  assert.deepEqual(short.map((r) => r.key), ['c', 'a']);
});
test('time on tiles', () => {
  assert.equal(hoursText(11 * H + 5 * 60000), '11h 05m');
  assert.equal(hoursText(45 * 60000), '0h 45m');
});
test('a route over the date line stays in one piece and fits', () => {
  for (const r of [[{ lat: 35, lng: 140 }, { lat: 50, lng: 179 }, { lat: 45, lng: -150 }, { lat: 34, lng: -118 }], [{ lat: 51, lng: 0 }, { lat: 48, lng: 2 }], [{ lat: -33, lng: 151 }, { lat: 1, lng: 104 }, { lat: 51, lng: 0 }]]) {
    const w = routeWindow(r, 340, 170);
    for (const q of w.points) assert.ok(q.x >= 20 && q.x <= 320 && q.y >= 20 && q.y <= 150, JSON.stringify(w.points));
    for (let i = 1; i < w.points.length; i++) assert.ok(Math.abs(w.points[i].x - w.points[i - 1].x) < 300);
  }
});
