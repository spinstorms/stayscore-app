import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
// @ts-ignore node's test runner needs the .ts extension
import { plainFact, saysNothing, tileLine, whyMonths } from '../plainFacts.ts';

test('facts read like a person wrote them, and say nothing new', () => {
  const is = (l: string, v: string, label: string, value: string, code?: string) => assert.deepEqual({ code: undefined, ...plainFact(l, v) }, { label, value, code });
  is('Transfers', 'Airport transfers available (nearest code: MLE)', 'Transfers', 'From {0} airport', 'MLE');
  is('Transfers', 'Airport transfers listed (DPS)', 'Transfers', 'From {0} airport', 'DPS');
  is('Transfers', 'Nearest airport code: HND', 'Nearest airport', 'HND');
  is('Pool & Heating', 'Outdoor pool (heating not listed)', 'Pool', 'Outdoor pool');
  is('Pool & Heating', 'Infinity pool on property', 'Pool', 'Infinity pool');
  is('Pool & Heating', 'Full-service spa & wellness', 'Spa', 'Spa');
  is('Beach & Reef', 'House reef off the jetty', 'Beach & Reef', 'House reef off the jetty');
  is('Transfers', '45 minutes by seaplane', 'Transfers', '45 minutes by seaplane');
});

test('every best months note has short words', () => {
  const rules = JSON.parse(readFileSync(new URL('../climate-rules.json', import.meta.url), 'utf8')) as [string, string, string][];
  for (const [, , note] of rules) assert.ok(whyMonths(note).length <= 34, note);
});

test('the Overview tile says one whole thing', () => {
  const is = (a: string, b: string) => assert.equal(tileLine(a), b);
  is('Stunning views • Exceptional service', 'Stunning views\nExceptional service');
  is('Monolithic concrete pool wrapped around a 165-million-year-old sandstone escarpment in the desert', 'Monolithic concrete pool');
  is('Iconic retractable bedroom roofs for stargazing and curved water slides straight into the lagoon', 'Iconic retractable bedroom roofs for stargazing');
  is('Very friendly, professional and cooperative staff • Beautiful, private resort atmosphere with waterways', 'Very friendly, professional and cooperative staff\nBeautiful, private resort atmosphere');
  is('Luxurious stay with exceptional service • Pristine location adjacent to historical sites', 'Luxurious stay with exceptional service\nPristine location');
});

test('a line that says nothing about the hotel is left off', () => {
  for (const x of ['None mentioned', 'None noted • Had to leave', 'No negative points mentioned', 'Loyal Marriott member • Regular visitor of bars and restaurants', 'None']) assert.equal(saysNothing(x), true);
  for (const x of ['No spa on site', 'Nonna\'s kitchen is the best table', 'Loyal staff who remember you']) assert.equal(saysNothing(x), false);
});
