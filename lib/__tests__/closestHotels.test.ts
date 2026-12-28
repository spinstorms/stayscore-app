import { test } from 'node:test';
import assert from 'node:assert/strict';
// @ts-ignore node's test runner needs the .ts extension
import { closestHotels } from '../closestHotels.ts';

const H = [
  { id: 'four-seasons-koh-samui', name: 'Four Seasons Resort Koh Samui', location: 'Koh Samui' },
  { id: 'vana-belle-a-luxury-collection-resort', name: 'Vana Belle, a Luxury Collection Resort', location: 'Koh Samui' },
  { id: 'the-emory-london', name: 'The Emory', location: 'London' },
  { id: 'kimpton-kitalay-samui', name: 'Kimpton Kitalay Samui', location: 'Koh Samui' },
];
test('an old link finds the hotel it was for', () => {
  assert.equal(closestHotels('vana-belle-koh-samui', H, () => 0)[0].id, 'vana-belle-a-luxury-collection-resort');
});
test('no word in common: the best scores', () => {
  assert.equal(closestHotels('xyz', H, (h) => (h.id === 'the-emory-london' ? 99 : 1), 1)[0].id, 'the-emory-london');
});
