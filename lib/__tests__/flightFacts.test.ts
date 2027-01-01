import test from 'node:test';
import assert from 'node:assert/strict';
// @ts-ignore the test loader is plain JavaScript
import { load } from './helpers/appModules.mjs';
import type { LiveFlight } from '../flightStatus';

const { heardFacts, cardIsOver } = load('flightFacts') as typeof import('../flightFacts');
const M = 60_000, at = (h: number, m: number) => Date.UTC(2027, 0, 1, h, m);
// Rome 18:25 (17:25 UTC) to London 20:10
const dep = at(17, 25), arr = at(20, 10);
const live = (flightStatus: string, seen: number, d: Partial<LiveFlight['depart']> = {}, a: Partial<LiveFlight['arrive']> = {}): LiveFlight => ({
  flightStatus, fetchedAt: new Date(seen).toISOString(),
  depart: { terminal: null, gate: null, delay: null, scheduled: '2027-01-01T18:25', estimated: null, actual: null, ...d },
  arrive: { terminal: null, gate: null, baggage: null, delay: null, scheduled: '2027-01-01T20:10', estimated: null, ...a },
});
const say = (l: LiveFlight | null, now: number) => heardFacts(l, 'FCO', 'LHR', dep, arr, now);

test('the clock alone never says it left or landed', () => {
  assert.deepEqual(say(null, at(21, 0)), {});
  const f = say(live('scheduled', at(16, 0)), at(21, 0));
  assert.deepEqual([f.leftAt, f.landedAt, f.downAt], [undefined, undefined, undefined]);
});
test('on the ground only when looked at after its time', () => {
  assert.equal(say(live('scheduled', at(17, 40)), at(17, 45)).downAt, at(17, 40));
});
test('took off, and only out of its gate', () => {
  assert.equal(say(live('active', at(18, 0), { runway: '2027-01-01T18:41' }), at(18, 0)).leftAt, at(17, 41));
  assert.equal(say(live('scheduled', at(17, 32), { actual: '2027-01-01T18:30' }), at(17, 32)).leftAt, at(17, 40));
});
test('landed at the time heard, never in the future', () => {
  assert.equal(say(live('landed', at(20, 20), {}, { estimated: '2027-01-01T20:08' }), at(20, 20)).landedAt, at(20, 8));
  assert.equal(say(live('landed', at(20, 1)), at(20, 1)).landedAt, at(20, 1));
});
test('diverted, and cancelled', () => {
  const f = say(live('diverted', at(19, 0), {}, { iata: 'MAN' }), at(19, 0));
  assert.deepEqual([f.diverted, f.divertedTo], [true, 'MAN']);
  assert.equal(say(live('cancelled', at(18, 0)), at(18, 0)).downAt, undefined);
});
test('the card makes way an hour after the landing, or after the plane was last heard', () => {
  assert.equal(cardIsOver({ dep, arr }, arr + 29 * M), false);
  assert.equal(cardIsOver({ dep, arr }, arr + 31 * M), true);
  assert.equal(cardIsOver({ dep, arr, landedAt: arr }, arr + 59 * M), false);
  assert.equal(cardIsOver({ dep, arr, planeAt: arr + 30 * M }, arr + 59 * M), false);
  assert.equal(cardIsOver({ dep, arr, landedAt: arr - 20 * M }, arr + 45 * M), true);
});
