import assert from 'node:assert/strict';
import { test } from 'node:test';
// @ts-ignore node --test reads the .ts file directly
import { postcardTown } from '../postcardSights.ts';

test('the postcard is titled with the city, not the district', () => {
  assert.equal(postcardTown('Ratchaprasong, Bangkok', 'Thailand'), 'Bangkok');
  assert.equal(postcardTown('Koh Samui', 'Thailand'), 'Koh Samui');
  assert.equal(postcardTown('Ubud, Bali', 'Indonesia'), 'Ubud');
  assert.equal(postcardTown('Baa Atoll, Maldives', 'Maldives'), 'Baa Atoll');
  assert.equal(postcardTown('Civic District', 'Singapore'), 'Singapore');
  assert.equal(postcardTown('Big Sur, California', 'United States'), 'Big Sur');
  assert.equal(postcardTown('', 'Oman'), 'Oman');
});
