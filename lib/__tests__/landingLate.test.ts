import test from 'node:test';
import assert from 'node:assert/strict';
// @ts-ignore the test loader is plain JavaScript
import { load } from './helpers/appModules.mjs';
// @ts-ignore node --test reads the .ts file directly
import { pushedLanding } from '../pushedClock.ts';
import type { LiveFlight } from '../flightStatus';

const { landingLate } = load('landingLate') as typeof import('../landingLate');
const { applyLiveTimes } = load('flightStatus') as typeof import('../flightStatus');

// UA 607 on Oliver's phone, 2 Jan 2027: Los Cabos 13:26 to Newark 20:42 in the trip. The saved answer held only the plane: no timetable
// landing (the screen that asked had not said one), and the landing worked out from where the plane was
const ua607 = (estimated: string | null, scheduled: string | null = null): LiveFlight => ({
  flightStatus: 'active', fetchedAt: '2027-01-02T01:10:06Z',
  depart: { iata: 'SJD', terminal: null, gate: null, delay: 0, scheduled: '2027-01-01T13:26', estimated: null, actual: null, runway: null },
  arrive: { iata: 'EWR', terminal: null, gate: null, baggage: null, delay: scheduled && estimated ? 14 : null, scheduled, estimated, by: 'plane' },
});
const trip = { depart: new Date('2027-01-01T20:26:00Z'), arrive: new Date('2027-01-02T01:42:00Z'), departLocal: '13:26', departHome: '20:26', arriveLocal: '20:42', arriveHome: '01:42', estimated: false } as never;
/** the landing the card is sent: the trip's own landing plus what landingLate says, as liveFlightChanges in lib/widgetSync.ts does */
const card = (l: LiveFlight) => {
  const { arrDelay, moved } = landingLate(l, '2027-01-01T20:42');
  return new Date(Date.parse('2027-01-01T20:42Z') + (moved ? arrDelay : 0) * 60_000).toISOString().slice(11, 16);
};
const watch = (l: LiveFlight) => applyLiveTimes(trip, l).arriveLocal!.split(' ')[0];

test('UA 607: the card and the watch both show the landing worked out from the plane, 20:56', () => {
  const l = ua607('2027-01-01T20:56');
  assert.equal(watch(l), '20:56');
  assert.equal(card(l), '20:56'); // it was the timetable's 20:42
  assert.deepEqual(landingLate(l, '2027-01-01T20:42'), { delay: 0, arrDelay: 14, yours: false, moved: true });
});
test('the same when the answer does hold the timetable landing', () => {
  const l = ua607('2027-01-01T20:56', '2027-01-01T20:42');
  assert.equal(watch(l), '20:56');
  assert.equal(card(l), '20:56');
});
test('no trip landing to go by, or another day\'s time: nothing is made up', () => {
  assert.equal(landingLate(ua607('2027-01-01T20:56')).arrDelay, 0);
  assert.equal(landingLate(ua607('2027-01-03T20:56'), '2027-01-01T20:42').arrDelay, 0);
});
test('a time worked out from the plane is not held back after a late take-off, on the card as on the watch', () => {
  // left 30 minutes late, and the plane will still be at the gate 4 minutes early
  const l: LiveFlight = { ...ua607('2027-01-01T20:38', '2027-01-01T20:42'), depart: { ...ua607(null).depart, delay: 30, actual: '2027-01-01T13:56' } };
  l.arrive.delay = -4;
  assert.equal(landingLate(l).arrDelay, -4);
  // the airline's own early estimate after leaving late is still held to the timetable plus ten (LO 1285, 19 Dec)
  assert.equal(landingLate({ ...l, arrive: { ...l.arrive, by: undefined } }).arrDelay, 10);
});

test('a landing time pushed to the card never wipes the one the app holds', () => {
  // no timetable landing in the saved answer: dated by the estimate it holds (it was wiped to nothing)
  assert.equal(pushedLanding(null, '2027-01-01T20:44', '20:56'), '2027-01-01T20:56');
  assert.equal(pushedLanding(null, '2027-01-01T23:50', '00:05'), '2027-01-02T00:05');
  // nothing to date it by: what is held stays
  assert.equal(pushedLanding(null, null, '20:56'), null);
  // no new time in the push: what is held stays
  assert.equal(pushedLanding('2027-01-01T20:42', '2027-01-01T20:56', ''), '2027-01-01T20:56');
  // as before with a timetable landing
  assert.equal(pushedLanding('2027-01-01T20:42', null, '20:56', 14), '2027-01-01T20:56');
  assert.equal(pushedLanding('2026-12-31T23:50', null, '00:20', 30), '2027-01-01T00:20');
});
