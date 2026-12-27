import assert from 'node:assert/strict';
import { test } from 'node:test';
// @ts-ignore node's test runner needs the .ts ending
import { yearFacts } from '../yearFacts.ts';

const climate = { v: 1, h: { a: [[31, 31, 32, 33, 32, 31, 31, 31, 30, 30, 30, 30], [60, 30, 30, 80, 200, 180, 190, 180, 170, 200, 180, 130]] } } as never;
// weeks at '00' cost £20, 'zz' £50,000
const prices = { v: 1, from: '2026-12-28', updatedAt: '', h: { a: 'i0'.repeat(20) + 'k0' + 'i0'.repeat(30) + 'h0' } } as never;
const money = (g: number) => `£${g}`;

test('weather and prices both reach the AI, with the honest note', () => {
  const x = yearFacts('a', [1, 2, 3], climate, prices, '2026-12-27', money);
  assert.match(x[0], /February 31°C 30 mm/);
  assert.match(x[1], /^Usual price a night: £/);
  assert.match(x[2], /Most expensive week starts 2027-05-17/);
  assert.match(x.join('\n'), /not a forecast/);
  assert.ok(x.join('\n').length < 1500);
});
test('nothing known, nothing said', () => assert.deepEqual(yearFacts('b', [1], climate, prices, '2026-12-27', money), []));
test('weather alone makes no price claim', () => assert.ok(!yearFacts('a', [1, 2], climate, null, '2026-12-27', money).join('\n').includes('£')));
