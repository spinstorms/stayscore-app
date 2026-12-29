import assert from 'node:assert/strict';
import test from 'node:test';
// @ts-ignore node's test runner needs the .ts extension
import { allSights, sightFor } from '../postcardSights.ts';

test('a place gets its own sights, never a namesake or a word that only looks like it', () => {
  const is = (where: string, place: string | null) => assert.equal(sightFor(where)?.place ?? null, place, where);
  is('Mexico City, Mexico', 'Mexico City');
  is('Venice, Italy', 'Venice');
  is('Venice, Los Angeles, United States', 'Los Angeles');
  is('Nice, France', 'the French Riviera');
  is('Koh Phangan, Thailand', 'Koh Samui');
  is('Phang Nga, Thailand', 'southern Thailand');
  is('Moroni, Comoros', null);
  is('Tetiaroa Atoll, French Polynesia', null);
  is('San Francisco, Nayarit, Mexico', null);
  is('Ubud, Bali, Indonesia', 'Ubud');
  is('Soufrière, Saint Lucia', 'Saint Lucia');
});

test('no words that Image Playground writes on the picture', () => {
  for (const [, place, scene] of allSights) assert.ok(!/poster|postcard|holiday|memory|hotel|resort/i.test(`${place} ${scene}`), place);
});
