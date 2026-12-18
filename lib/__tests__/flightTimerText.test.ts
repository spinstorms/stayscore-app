// Run: node --experimental-strip-types --test lib/__tests__/flightTimerText.test.ts
import { test } from 'node:test';
import assert from 'node:assert/strict';
// @ts-ignore node's test runner needs the .ts extension
import { readFlightTimer } from '../flightTimerText.ts';

const now = Date.UTC(2026, 11, 18, 10, 0);
const arriveMs = Date.UTC(2026, 11, 18, 13, 55); // the app thinks we land 13:55 local
const local = '13:55';

test('"Time to destination 2h 35m" is 155 minutes from now', () => {
  const r = readFlightTimer('Time to destination 2h 35m', arriveMs, local, now);
  assert.equal(r?.kind, 'remaining');
  assert.equal(r?.kind === 'remaining' && r.minutes, 155);
  assert.equal(r?.landAtMs, now + 155 * 60000);
});

test('"Remaining 01:20" is 80 minutes from now', () => {
  const r = readFlightTimer('Remaining 01:20', arriveMs, local, now);
  assert.equal(r?.kind === 'remaining' && r.minutes, 80);
});

test('"Arrival 14:05" moves landing 10 minutes later', () => {
  const r = readFlightTimer('Arrival 14:05', arriveMs, local, now);
  assert.equal(r?.kind, 'clock');
  assert.equal(r?.kind === 'clock' && r.clock, '14:05');
  assert.equal(r?.landAtMs, arriveMs + 10 * 60000);
});

test('"ETA 2:10 pm" reads as 14:10', () => {
  const r = readFlightTimer('ETA 2:10 pm', arriveMs, local, now);
  assert.equal(r?.kind === 'clock' && r.clock, '14:10');
  assert.equal(r?.landAtMs, arriveMs + 15 * 60000);
});

test('a bare "2:35" is a timer of 155 minutes', () => {
  const r = readFlightTimer('2:35', arriveMs, local, now);
  assert.equal(r?.kind === 'remaining' && r.minutes, 155);
});
