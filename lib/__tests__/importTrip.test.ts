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
