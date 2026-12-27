import assert from 'node:assert/strict';
import test from 'node:test';
// @ts-ignore node's test runner needs the .ts ending
import { compassWords, countriesUnder, planeOver, windOnNose } from '../planeOver.ts';

const at = (lat: number, lng: number) => { const p = planeOver(lat, lng); return 'iso' in p ? p.iso : p.sea; };
test('what a plane is over', () => {
  assert.equal(at(39.2, 59.5), 'TM');
  assert.equal(at(28.6, 77.2), 'IN');
  assert.equal(at(-25, 134), 'AU');
  assert.equal(at(41.5, 50.9), 'the Caspian Sea');
  assert.equal(at(43.2, 34.5), 'the Black Sea');
  assert.equal(at(26.8, 51.8), 'the Gulf');
  assert.equal(at(14, 88), 'the Bay of Bengal');
  assert.equal(at(52, -30), 'the Atlantic');
  assert.equal(at(35, 18), 'the Mediterranean');
  assert.equal(at(-20, 75), 'the Indian Ocean');
  assert.equal(at(20, 200), 'the Pacific');
  assert.equal(at(45, -4.5), 'the sea');
});
test('countries flown over, wind and direction', () => {
  const line = Array.from({ length: 30 }, (_, i) => [51.4 - i * 0.45, 0 + i * 1.1] as [number, number]);
  const c = countriesUnder(line);
  assert.equal(c[0], 'GB');
  assert.ok(c.includes('DE') && new Set(c).size === c.length, c.join());
  assert.equal(windOnNose(90, 100, 90), 100);
  assert.equal(windOnNose(270, 100, 90), -100);
  assert.equal(compassWords(128), 'South east');
  assert.equal(compassWords(350), 'North');
});
