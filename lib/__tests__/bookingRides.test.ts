import assert from 'node:assert/strict';
import { test } from 'node:test';
import { registerHooks } from 'node:module';
registerHooks({ resolve: (s, c, n) => (/^\.{1,2}\//.test(s) && !/\.\w+$/.test(s) ? n(`${s}.ts`, c) : n(s, c)) });
const { parseBooking, rideLinkOnly } = await import('../bookingImport.ts' as string);
const now = new Date('2026-12-28T12:00:00Z');
const legs = (x: string) => parseBooking(x, [], 'test', now).filter((i: any) => i.kind === 'transport');
const one = (x: string) => { const l = legs(x); assert.equal(l.length, 1, JSON.stringify(l)); return l[0]; };

test('a Grab receipt', () => {
  const l = one('Your Grab E-Receipt\nPicked up on 15 January 2027\nBooking code: A8XK2P\nVehicle type: GrabCar Premium\n14:05\nSamui Airport (USM)\n14:32\nFour Seasons Resort Koh Samui\nTotal \u0e3f 850');
  assert.equal(l.mode, 'transfer'); assert.equal(l.carrier, 'Grab'); assert.equal(l.date, '2027-01-15');
  assert.equal(l.departTime, '14:05'); assert.equal(l.arriveTime, '14:32');
  assert.equal(l.fromName, 'Samui Airport (USM)'); assert.equal(l.toName, 'Four Seasons Resort Koh Samui'); assert.equal(l.bookingRef, 'A8XK2P');
});
test('an Uber Reserve screenshot', () => {
  const l = one('Uber Reserve\nYour ride is scheduled\nFri, 15 January 2027\nPick-up time: 9:30 am\nPick-up: 10 Downing Street, London\nDrop-off: Heathrow Terminal 3');
  assert.equal(l.carrier, 'Uber'); assert.equal(l.departTime, '09:30'); assert.equal(l.fromName, '10 Downing Street, London'); assert.equal(l.toName, 'Heathrow Terminal 3');
});
test('a Seatran ferry', () => {
  const l = one('Seatran Discovery\nBooking reference: SD48213\nDeparture date: 16 January 2027\nDeparture time: 08:00\nFrom: Bangrak Pier, Koh Samui\nTo: Thong Sala Pier, Koh Phangan\nArrival time: 08:30');
  assert.equal(l.mode, 'boat'); assert.equal(l.carrier, 'Seatran'); assert.equal(l.departTime, '08:00'); assert.equal(l.arriveTime, '08:30');
  assert.equal(l.fromName, 'Bangrak Pier, Koh Samui'); assert.equal(l.toName, 'Thong Sala Pier, Koh Phangan'); assert.equal(l.bookingRef, 'SD48213');
});
test('ordinary words are not a ride', () => {
  assert.equal(legs('Grab a towel and enjoy the pool. Breakfast is at 07:00 on 15 January 2027.').length, 0);
  assert.equal(legs('Bolt the door at 22:00').length, 0);
});
test('a live ride link has nothing to read', () => {
  assert.equal(rideLinkOnly('Follow my ride with Uber: https://trip.uber.com/abc123'), true);
  assert.equal(rideLinkOnly('hello'), false);
});
