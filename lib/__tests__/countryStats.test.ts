import assert from 'node:assert/strict';
import test from 'node:test';
// @ts-ignore node's test runner needs the .ts extension
import { countryStats, homeCountry, type StatLeg } from '../countryStats.ts';

const C: Record<string, string> = { LHR: 'GB', MAN: 'GB', JFK: 'US', LAX: 'US', DOH: 'QA', MLE: 'MV' };
const at = (s: string) => Date.parse(`${s}Z`);
const leg = (from: string, to: string, dep: string, arr: string, x: Partial<StatLeg> = {}): StatLeg => ({ from, to, dep: at(dep), arr: at(arr), airline: 'BA', miles: 100, ...x });
const cc = (c: string) => C[c] ?? null;
const legs = [
  leg('LHR', 'JFK', '2023-05-01T10:00', '2023-05-01T18:00', { lateMin: 10 }),
  leg('JFK', 'LAX', '2023-05-04T10:00', '2023-05-04T16:00', { airline: 'AA' }),
  leg('LAX', 'LHR', '2023-05-11T18:00', '2023-05-12T04:00'),
  leg('LHR', 'DOH', '2025-01-01T08:00', '2025-01-01T15:00', { airline: 'QR' }),
  leg('DOH', 'MLE', '2025-01-01T18:00', '2025-01-01T23:00', { airline: 'QR' }),
  leg('MLE', 'DOH', '2025-01-09T08:00', '2025-01-09T12:00', { airline: 'QR' }),
  leg('DOH', 'LHR', '2025-01-09T14:00', '2025-01-09T21:00', { airline: 'QR' }),
  leg('LHR', 'JFK', '2025-06-01T10:00', '2025-06-01T18:00', { lateMin: -4 }),
  leg('MAN', 'JFK', '2027-06-01T10:00', '2027-06-01T18:00'),
];
const now = at('2026-01-01T00:00');

test('a visit runs from landing to the flight out, across flights inside the country', () => {
  const s = countryStats('US', legs, now, cc, 'GB');
  assert.equal(s.visits, 2);
  assert.equal(s.days, 10);
  assert.equal(s.longest?.days, 10);
  assert.equal(s.domestic, 1);
  assert.deepEqual(s.airports, [{ key: 'JFK', n: 3 }, { key: 'LAX', n: 2 }]);
  assert.deepEqual(s.years, [{ year: 2023, n: 1 }, { year: 2024, n: 0 }, { year: 2025, n: 1 }]);
  assert.equal(s.next, at('2027-06-01T10:00'));
  assert.equal(s.late, null);
});
test('changing planes is a stopover, not a visit', () => {
  const s = countryStats('QA', legs, now, cc, 'GB');
  assert.equal(s.visits, 0);
  assert.equal(s.stopovers, 2);
  assert.equal(s.days, 0);
});
test('home is where you land most, and has no days away', () => {
  const l = [...legs, leg('JFK', 'LHR', '2025-06-09T10:00', '2025-06-09T18:00'), leg('JFK', 'MAN', '2025-07-09T10:00', '2025-07-09T18:00'), leg('DOH', 'LHR', '2025-08-09T10:00', '2025-08-09T18:00')];
  assert.equal(homeCountry(l, cc), 'GB');
  assert.equal(countryStats('GB', l, now, cc, 'GB').days, 0);
});
test('the same flight logged twice is one visit', () => {
  const s = countryStats('US', [legs[0], { ...legs[0], dep: legs[0].dep + 3_600_000 }, ...legs.slice(1)], now, cc, 'GB');
  assert.equal(s.visits, 2);
  assert.equal(s.flights, 4);
});
