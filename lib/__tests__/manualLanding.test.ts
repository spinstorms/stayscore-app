import test from 'node:test';
import assert from 'node:assert/strict';
// @ts-ignore the test loader is plain JavaScript
import { load } from './helpers/appModules.mjs';
import type { LiveFlight } from '../flightStatus';

const { applyLiveTimes } = load('flightStatus') as typeof import('../flightStatus');
// Amsterdam 20:25 to London 20:40, saved and never looked up
const lt = { depart: new Date(Date.UTC(2027, 0, 1, 19, 25)), arrive: new Date(Date.UTC(2027, 0, 1, 20, 40)), departLocal: '20:25', departHome: '19:25', arriveLocal: '20:40', arriveHome: '20:40', estimated: false } as never;
const yours = (land: number, min: number | null = null): LiveFlight => ({
  flightStatus: null, fetchedAt: '2027-01-01T20:00:00Z',
  depart: { terminal: null, gate: null, delay: min, scheduled: null, estimated: null, actual: null },
  arrive: { terminal: null, gate: null, baggage: null, delay: land, scheduled: null, estimated: null, by: 'you' },
});
const arr = (l: LiveFlight) => applyLiveTimes(lt, l).arrive!.toISOString().slice(11, 16);

test('a landing time you set counts with no answer ever heard, to the minute, later or earlier', () => {
  assert.equal(arr(yours(18)), '20:58');
  assert.equal(arr(yours(-3)), '20:37');
  assert.equal(arr(yours(0)), '20:40');
});
test('it never claims the flight data said so', () => {
  const out = applyLiveTimes(lt, yours(18));
  assert.equal(out.liveKnown, undefined);
  assert.equal(out.tookOff, false);
  assert.equal(out.arriveWas, '20:40');
});
test('a delay before leaving moves the whole flight', () => {
  const out = applyLiveTimes(lt, yours(30, 30));
  assert.equal(out.departLocal, '20:55');
  assert.equal(out.arrive!.toISOString().slice(11, 16), '21:10');
});
