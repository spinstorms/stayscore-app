import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import test from 'node:test';
// @ts-ignore
import { planeBelongs } from '../watchPlaces.ts';

test('the plane stands on trip and hotel pages only', () => {
  const pages = readdirSync('app').filter((f) => f.endsWith('.tsx') && !/^[_+]/.test(f)).map((f) => f.replace('.tsx', ''));
  assert.deepEqual(pages.filter(planeBelongs).sort(), ['trip-bags', 'trip-weather', 'trips']);
  assert.ok(planeBelongs('hotel/[id]'));
});
