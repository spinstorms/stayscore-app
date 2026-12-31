import assert from 'node:assert/strict';
import { test } from 'node:test';
// @ts-ignore node --test reads the .ts file directly
import { NEW_TRIP, tripForBooking, tripsToOffer } from '../importTrip.ts';

const stay = (checkIn?: string, checkOut?: string) => [{ kind: 'stay', hotelName: 'X', checkIn, checkOut }] as any;
const fly = (date: string) => [{ kind: 'transport', mode: 'flight', date }] as any;
const trips = [
  { id: 'jan', name: 'Bangkok', start: '2027-01-14', end: '2027-01-28' },
  { id: 'jul', name: 'Bali', start: '2027-07-10', end: '2027-07-26' },
  { id: 'empty', name: 'Someday' },
];

test('the trip whose dates fit wins, whichever is open', () => {
  assert.equal(tripForBooking(stay('2027-01-18', '2027-01-21'), trips, 'jul', false), 'jan');
  assert.equal(tripForBooking(stay('2027-07-12', '2027-07-14'), trips, 'jan', true), 'jul');
  assert.equal(tripForBooking(fly('2027-01-13'), trips, 'jul', false), 'jan');
  assert.equal(tripForBooking(fly('2027-01-29'), trips, 'jan', false), 'jan');
});
test('months away from every trip: a new one, unless opened from that trip', () => {
  assert.equal(tripForBooking(stay('2027-04-01', '2027-04-05'), trips, 'jan', false), NEW_TRIP);
  assert.equal(tripForBooking(stay('2027-04-01', '2027-04-05'), trips, 'jan', true), 'jan');
});
test('an open trip with no dates takes it; no dates in the booking stays put', () => {
  assert.equal(tripForBooking(stay('2027-04-01'), trips, 'empty', false), 'empty');
  assert.equal(tripForBooking(stay(), trips, 'jul', false), 'jul');
  assert.equal(tripForBooking(stay('2027-04-01'), [], null, false), NEW_TRIP);
});
test('the chosen trip is offered first, then the nearest', () => {
  assert.deepEqual(tripsToOffer(stay('2027-01-18'), trips, 'jul').map((x: any) => x.id), ['jul', 'jan', 'empty']);
});
test('close in time but on the other side of the world is another trip (Oliver, 31 Dec 2026)', async () => {
  // @ts-ignore node --test reads the .ts file directly
  const { sameWay } = await import('../importTrip.ts');
  const at: Record<string, { lat: number; lng: number }> = { LHR: { lat: 51.5, lng: -0.45 }, MEX: { lat: 19.4, lng: -99 }, SIN: { lat: 1.36, lng: 104 }, DPS: { lat: -8.7, lng: 115 }, NAN: { lat: -17.7, lng: 179.5 } };
  const where = (c: string) => at[c] ?? null;
  const leg = (fromCode?: string, toCode?: string) => [{ kind: 'transport', mode: 'flight', date: '2027-01-01', fromCode, toCode }] as any;
  const mexico = { id: 'm', name: 'London to Mexico City', places: [at.LHR, at.MEX] };
  const singapore = { id: 's', name: 'London to Singapore', places: [at.LHR, at.SIN] };
  assert.equal(sameWay(leg('SIN', 'DPS'), mexico, where), false);
  assert.equal(sameWay(leg('SIN', 'DPS'), singapore, where), true);
  assert.equal(sameWay(leg('LHR', 'BKK'), { id: 'p', name: 'Phuket', places: [{ lat: 8.1, lng: 98.3 }] }, (c) => (c === 'BKK' ? { lat: 13.7, lng: 100.75 } : where(c))), true);
  assert.equal(sameWay(leg(), mexico, where), true);
  // both trips leave from London: that alone doesn't make Singapore part of Mexico (Oliver's own email, 31 Dec 2026)
  const fromLondon = { ...mexico, home: [at.LHR] };
  assert.equal(sameWay(leg('LHR', 'SIN'), fromLondon, where), false);
  assert.equal(sameWay(leg('SIN', 'LHR'), fromLondon, where), false);
  assert.equal(sameWay(leg('LHR', 'MEX'), fromLondon, where), true);
  assert.equal(sameWay(leg('MEX', 'LHR'), fromLondon, where), true);
  // a change of planes on the way there still belongs
  const doha = (c: string) => (c === 'DOH' ? { lat: 25.27, lng: 51.6 } : where(c));
  assert.equal(sameWay(leg('LHR', 'DOH'), { ...singapore, home: [at.LHR] }, doha), true);
  assert.equal(sameWay(leg('LHR', 'DOH'), fromLondon, doha), false);
  // London lies between Cameroon and Maine, but a flight from London has nothing to do with that trip
  const far = { id: 'b', name: 'Batouri to Augusta', home: [{ lat: 4.47, lng: 14.36 }], places: [{ lat: 4.47, lng: 14.36 }, { lat: 44.3, lng: -69.8 }] };
  assert.equal(sameWay(leg('LHR', 'SIN'), far, where), false);
  assert.equal(sameWay(leg('SIN', 'DPS'), { id: 'x', name: 'Someday' }, where), true);
});
