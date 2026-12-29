import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
// @ts-ignore node's test runner needs the .ts extension
import { plainFact, whyMonths } from '../plainFacts.ts';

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
