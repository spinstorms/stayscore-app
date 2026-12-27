import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

// lib/countdown imports the translator, so the one pure function is read out of the file
const src = readFileSync(new URL('../countdown.ts', import.meta.url), 'utf8');
const body = src.match(/export function farOff\([^]*?\n}\n/)![0].replace(/export function farOff\([^)]*\)[^{]*\{ unit[^]*?\} \{/, 'function farOff(days, today) {');
const farOff = new Function(`${body}; return farOff;`)() as (d: number, today: Date) => { unit: string; n: number };
const from = (a: string, b: string) => {
  const [x, y] = [new Date(`${a}T12:00:00`), new Date(`${b}T12:00:00`)];
  return farOff(Math.round((+y - +x) / 86400000), x);
};

test('far flights count in months and years, near ones in days', () => {
  assert.deepEqual(from('2026-12-27', '2027-07-09'), { unit: 'months', n: 6 });
  assert.deepEqual(from('2026-12-27', '2027-02-26'), { unit: 'days', n: 61 });
  assert.deepEqual(from('2026-12-27', '2027-02-27'), { unit: 'months', n: 2 });
  assert.deepEqual(from('2026-12-27', '2027-12-26'), { unit: 'months', n: 11 });
  assert.deepEqual(from('2026-12-27', '2027-12-27'), { unit: 'year', n: 1 });
  assert.deepEqual(from('2026-12-27', '2028-03-01'), { unit: 'months', n: 14 });
  assert.deepEqual(from('2026-12-27', '2029-01-05'), { unit: 'years', n: 2 });
});
