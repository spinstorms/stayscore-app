import assert from 'node:assert/strict';
import test from 'node:test';
// @ts-ignore: node runs the .ts file itself
// @ts-ignore: node runs the .ts file itself
import { isWhereYouAre } from '../whereYouAre.ts';

const cocana = { name: 'Cocana Resort & Beach Club', location: 'Gili Trawangan', country: 'Indonesia' };
test('a place the hotel is in is not nearby', () => {
  assert.equal(isWhereYouAre('Gili Islands', cocana), true);
  assert.equal(isWhereYouAre('Gili Trawangan', cocana), true);
  assert.equal(isWhereYouAre('Senggigi', { name: 'Kila', location: 'Senggigi, Lombok', country: 'Indonesia' }), true);
  assert.equal(isWhereYouAre('Málaga', { name: 'Gran Hotel', location: 'Malaga', country: 'Spain' }), true);
});
test('real sights stay', () => {
  assert.equal(isWhereYouAre('Gili Meno', cocana), false);
  assert.equal(isWhereYouAre('London Eye', { name: 'Hotel 41', location: 'London', country: 'United Kingdom' }), false);
  assert.equal(isWhereYouAre('Kuta Beach', { name: 'The Anvaya', location: 'Kuta, Bali', country: 'Indonesia' }), false);
  assert.equal(isWhereYouAre('Old Town', { name: 'X', location: 'Y', country: 'Z' }), false);
});
