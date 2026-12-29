// Run: node --experimental-strip-types --test lib/__tests__/swapFlight.test.ts
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { stripTypeScriptTypes } from 'node:module';

// tripExport.ts pulls in React Native, so only the function itself is read
const src = readFileSync(new URL('../tripExport.ts', import.meta.url), 'utf8');
const at = src.indexOf('export function swapFlight');
const code = stripTypeScriptTypes(src.slice(at, src.indexOf('\n}\n', at) + 2).replace('export ', ''));
const swapFlight = new Function(`${code}; return swapFlight;`)() as (a: any, b: any) => any;

const old = { mode: 'flight', carrier: 'TG 911', date: '2026-12-29', cost: 600, notes: 'aisle', seat: '14A', bookingRef: 'ABC123', terminal: '2', gate: 'B36', departTime: '11:50' };
test('another flight with the same airline keeps the booking code, cost and notes, not the seat', () => {
  assert.deepEqual(swapFlight(old, { mode: 'flight', carrier: 'TG917', date: '2026-12-29', departTime: '21:35' }), { mode: 'flight', carrier: 'TG917', date: '2026-12-29', departTime: '21:35', cost: 600, notes: 'aisle', bookingRef: 'ABC123' });
});
test('the same flight on another day keeps its seat and terminal; another airline keeps neither code nor seat', () => {
  const same = swapFlight(old, { mode: 'flight', carrier: 'TG 911', date: '2027-01-05' });
  assert.equal(same.seat, '14A');
  assert.equal(same.terminal, '2');
  assert.equal(same.gate, undefined);
  const other = swapFlight(old, { mode: 'flight', carrier: 'BA 9', date: '2026-12-29' });
  assert.equal(other.bookingRef, undefined);
  assert.equal(other.seat, undefined);
  assert.equal(other.cost, 600);
});
