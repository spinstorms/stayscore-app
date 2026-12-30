import assert from 'node:assert/strict';
import { test } from 'node:test';
// @ts-ignore node --test reads the .ts file directly
import { townName } from '../townName.ts';

test('a town of two words is never cut in half', () => {
  const is = (a: string, b: string) => assert.equal(townName(a), b);
  is('Los Angeles', 'Los Angeles');
  is('London Heathrow', 'London');
  is('Bangkok Suvarnabhumi', 'Bangkok');
  is('New York JFK', 'New York');
  is('Chiang Rai', 'Chiang Rai');
  is('Los Cabos', 'Los Cabos');
  is('San José, Costa Rica', 'San José');
  is('Rio de Janeiro', 'Rio de Janeiro');
  is('São Paulo', 'São Paulo');
  is('Ho Chi Minh City', 'Ho Chi Minh');
  is('Bora Bora', 'Bora Bora');
  is('Nakhon Si Thammarat', 'Nakhon Si Thammarat');
  is('Washington Dulles', 'Washington');
  is('Paris Orly', 'Paris');
  is('Milan Malpensa', 'Milan');
  is('Sydney', 'Sydney');
});
