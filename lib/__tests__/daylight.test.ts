import assert from 'node:assert/strict';
import { test } from 'node:test';
// @ts-ignore node's test runner needs the .ts extension
import { daylight } from '../daylight.ts';

const near = (a: number, b: number) => assert.ok(Math.abs(a - b) <= 4, `${a} is not near ${b}`);

test('day length matches the almanac', () => {
  near(daylight(51.5, 172), 16 * 60 + 38); // London, 21 June
  near(daylight(51.5, 355), 7 * 60 + 50); // London, 21 December
  near(daylight(-33.9, 355), 14 * 60 + 25); // Sydney, 21 December
  near(daylight(1.3, 80), 12 * 60 + 7); // Singapore
});

test('north of the Arctic Circle the sun stays up in June and down in December', () => {
  assert.equal(daylight(68.4, 172), 1440);
  assert.equal(daylight(68.4, 355), 0);
});
