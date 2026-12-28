import test from 'node:test';
import assert from 'node:assert/strict';
// @ts-ignore node runs the .ts file itself
import { legEnds, rightLeg } from '../flightLeg.ts';

const says = (a: string | null, b: string | null, flightStatus = 'active') => ({ flightStatus, depart: { iata: a }, arrive: { iata: b } });

test('QF1: the answer for Sydney to Singapore is never used for Singapore to London', () => {
  const ends = legEnds({ fromCode: 'SIN', toCode: 'LHR' });
  assert.equal(ends, 'SIN-LHR');
  assert.equal(rightLeg(says('SYD', 'SIN'), ends), null);
  assert.ok(rightLeg(says('SIN', 'LHR'), ends));
});
test('a diversion, an answer with no airports and a flight with no airports are all kept', () => {
  assert.ok(rightLeg(says('SIN', 'LGW', 'diverted'), 'SIN-LHR'));
  assert.ok(rightLeg(says(null, null), 'SIN-LHR'));
  assert.ok(rightLeg(says('SYD', 'SIN'), legEnds({ fromCode: 'SIN' })));
  assert.equal(rightLeg(null, 'SIN-LHR'), null);
});
