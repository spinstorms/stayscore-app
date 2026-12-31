import test from 'node:test';
import assert from 'node:assert/strict';
// @ts-ignore node --test reads the .ts file directly
import { BOARD_AIRPORTS, dayThere, flightNo, hasBoard, lateBy, matches, readBoard } from '../airportBoard.ts';
const row = { f: 'BA771', to: 'LHR', s: '2026-12-31T23:50', n: ['IB7374'] };
test('late by the newest time, over midnight too, and early is minus', () => {
  assert.equal(lateBy(row), 0); assert.equal(lateBy({ ...row, e: '2027-01-01T00:30' }), 40); assert.equal(lateBy({ ...row, e: '2027-01-01T00:30', d: '2026-12-31T23:45' }), -5);
});
test('flight numbers are written with a space, letters and figures in the airline too', () => {
  assert.deepEqual(['BA771', 'D85325', '6H565', 'EJU2990', 'X31', '3K522'].map(flightNo), ['BA 771', 'D8 5325', '6H 565', 'EJU 2990', 'X3 1', '3K 522']);
});
test('search finds a town without its accents, a code, a number and a partner number', () => {
  assert.ok(matches(row, 'tromso', 'Tromsø')); assert.ok(matches(row, 'lhr', 'London')); assert.ok(matches(row, 'ba 771', 'London')); assert.ok(matches(row, 'IB7374', 'London')); assert.ok(!matches(row, 'paris', 'London')); assert.ok(matches(row, ' ', 'London'));
});
test('a broken answer is no board, and a broken row is left out', () => {
  for (const v of [null, {}, [], { code: 'OSL' }, { code: 'OSL', by: 'A', url: 'http://a', D: [], A: [] }]) assert.equal(readBoard(v), null);
  const b = readBoard({ code: 'OSL', by: 'Avinor', url: 'https://avinor.no', zone: 'Europe/Oslo', at: 1, D: [row, null, {}, { f: 'X', s: 'soon' }], A: [], left: [3, 3] })!;
  assert.equal(b.D.length, 1); assert.equal(b.left, undefined);
});
test('airports with a board, and the day there', () => {
  assert.ok(hasBoard('osl') && hasBoard('AMS')); assert.ok(!hasBoard('LHR') && !hasBoard(null)); assert.equal(dayThere('Asia/Taipei', Date.parse('2026-12-31T17:00:00Z')), '2027-01-01');
  const all = Object.values(BOARD_AIRPORTS).join(' ').split(' '); assert.equal(new Set(all).size, all.length);
});
