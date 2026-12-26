import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { StayHotel } from '../hotelPassport';
// @ts-ignore node's test runner needs the .ts extension
import { hotelPassport, joinStays } from '../hotelPassport.ts';

const H: Record<string, StayHotel> = {
  a: { id: 'a', brand: 'Aman', iso: 'TH', score: 97 },
  b: { id: 'b', brand: 'Aman', iso: 'ID', score: 91 },
  c: { id: 'c', brand: 'Independent', iso: 'TH', score: 80 },
};
const of = (id: string) => H[id];
const s = (hotelId: string, from: string, to: string, trip = 'x') => ({ hotelId, from, to, trip });

test('two hotels on one photo trip: its nights count once', () => {
  const p = hotelPassport(joinStays([s('a', '2025-03-01', '2025-03-08'), s('c', '2025-03-01', '2025-03-08')]), of, 'all');
  assert.equal(p.hotels, 2);
  assert.equal(p.nights, 7);
  assert.deepEqual(p.countries, ['TH']);
  assert.deepEqual(p.brands, [{ brand: 'Aman', n: 1 }]);
  assert.deepEqual(p.best, { id: 'a', score: 97 });
  assert.equal(p.again, null);
});
test('the same stay from photos and from a planned trip is one stay', () => {
  assert.deepEqual(joinStays([s('a', '2025-03-01', '2025-03-08', 'photos'), s('a', '2025-03-02', '2025-03-05', 'plan')]), [s('a', '2025-03-02', '2025-03-05', 'plan')]);
});
test('going back counts twice; a year only counts its own nights', () => {
  const all = joinStays([s('b', '2024-12-30', '2025-01-02'), s('b', '2025-06-01', '2025-06-04'), s('gone', '2025-01-01', '2025-01-09')]);
  assert.deepEqual(hotelPassport(all, of, 'all').again, { id: 'b', n: 2 });
  assert.equal(hotelPassport(all, of, 'all').nights, 6);
  assert.equal(hotelPassport(all, of, 2025).nights, 4);
  assert.equal(hotelPassport(all, of, 2024).nights, 2);
  assert.equal(hotelPassport(all, of, 2023).hotels, 0);
});
test('bad dates are left out', () => {
  assert.deepEqual(joinStays([s('a', '', ''), s('a', '2025-02-05', '2025-02-01')]), []);
});

test('two spellings of one brand are one line', () => {
  const h: Record<string, { id: string; brand: string }> = { x: { id: 'x', brand: 'Marriott / EDITION' }, y: { id: 'y', brand: 'EDITION' } };
  const two = [
    { hotelId: 'x', from: '2026-01-01', to: '2026-01-03', trip: '1' },
    { hotelId: 'y', from: '2026-02-01', to: '2026-02-03', trip: '2' },
  ];
  assert.deepEqual(hotelPassport(two, (id) => h[id], 2026, (b) => b.toLowerCase().split('/').pop()!.trim()).brands, [{ brand: 'EDITION', n: 2 }]);
});
