import test from 'node:test';
import assert from 'node:assert/strict';
// @ts-ignore the test loader is plain JavaScript
import { load } from './helpers/appModules.mjs';

const { flightNow } = load('flightNow') as typeof import('../flightNow');
const H = 3600000, now = Date.UTC(2027, 0, 1, 2, 19);
const f = (id: string, at: number, lands: number) => ({ id, at: now + at * H, lands: now + lands * H });

test('a flight in the air comes before one that has landed, in any trip', () => {
  assert.equal(flightNow([f('tokyo', -14, -1), f('houston', -4, 5)], now)?.id, 'houston');
});
test('the next flight takes over after landing only when it leaves within 12 hours', () => {
  assert.equal(flightNow([f('a', -4, -1), f('b', 2, 5)], now)?.id, 'b');
  assert.equal(flightNow([f('a', -4, -1), f('b', 200, 210)], now)?.id, 'a');
  assert.equal(flightNow([f('a', -9, -4), f('b', 200, 210)], now)?.id, 'b');
});
test('nothing left gives nothing, and of two in the air the first to leave', () => {
  assert.equal(flightNow([f('a', -9, -4)], now), null);
  assert.equal(flightNow([f('b', -1, 9), f('a', -2, 3)], now)?.id, 'a');
});
