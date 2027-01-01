import assert from 'node:assert/strict';
import { test } from 'node:test';
import { registerHooks } from 'node:module';
// the app's own files are imported without their ending
registerHooks({ resolve: (s, c, n) => (/^\.{1,2}\//.test(s) && !/\.\w+$/.test(s) ? n(`${s}.ts`, c) : n(s, c)) });
const { sameFlight } = await import('../flightChange.ts' as string);

const old = { carrier: 'BA 15', date: '2027-01-08', fromCode: 'LHR', toCode: 'SIN' };
const part = { from: 'LHR', to: 'SIN' };

test('another day is a change, whatever the page still shows', () => {
  assert.equal(sameFlight(old, { flight: 'BA 15', day: '2027-01-09', part }), false);
  assert.equal(sameFlight(old, { flight: 'BA 15', day: null, part }), false);
});
test('the same flight on the same day is no change, however the number is typed', () => {
  assert.equal(sameFlight(old, { flight: 'BA 15', day: '2027-01-08', part }), true);
  assert.equal(sameFlight(old, { flight: 'ba0015', day: '2027-01-08' }), true);
});
test('another number, or the other half of the same number, is a change', () => {
  assert.equal(sameFlight(old, { flight: 'BA 11', day: '2027-01-08', part }), false);
  assert.equal(sameFlight(old, { flight: 'BA 15', day: '2027-01-08', part: { from: 'SIN', to: 'SYD' } }), false);
});
