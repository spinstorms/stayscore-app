import assert from 'node:assert/strict';
import { test } from 'node:test';
// @ts-ignore node --test reads the .ts file directly
import { tabUnder } from '../mapFromHotel.ts';

const under = (index: number) => [{ name: '(tabs)', state: { index, routes: [{ name: '(trip)' }, { name: '(compare)' }, { name: '(watch)' }] } }, { name: 'hotel/[id]' }];
test('the map of a hotel opens in the tab the hotel came from', () => {
  assert.equal(tabUnder(under(1)), '(compare)');
  assert.equal(tabUnder(under(0)), '(trip)');
});
test('no tab with a map of its own: Explore is used instead', () => {
  assert.equal(tabUnder(under(2)), null);
  assert.equal(tabUnder([{ name: 'hotel/[id]' }]), null);
  assert.equal(tabUnder(undefined), null);
});
