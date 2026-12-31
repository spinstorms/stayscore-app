import assert from 'node:assert/strict';
import { test } from 'node:test';
// @ts-ignore node --test reads the .ts file directly
import { lngSpan } from '../lngSpan.ts';

test('a trip that stays on one side of the date line is untouched', () => {
  assert.deepEqual(lngSpan([-0.45, 103.99]), { min: -0.45, max: 103.99 });
  assert.deepEqual(lngSpan([-99, -0.45, 78.4]), { min: -99, max: 78.4 });
  assert.deepEqual(lngSpan([12]), { min: 12, max: 12 });
});
test('Los Angeles to Tokyo and to Sydney go over the Pacific', () => {
  assert.deepEqual(lngSpan([-118.4, 140.4]), { min: 140.4 - 360, max: -118.4 });
  const s = lngSpan([151.2, -118.4]);
  assert.ok(s.max - s.min < 100);
});
