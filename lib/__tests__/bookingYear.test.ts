import assert from 'node:assert/strict';
import { test } from 'node:test';
// @ts-ignore loads the app's own files as the phone does
import { load } from './helpers/appModules.mjs';

const { findDates, isCancelled, parseBooking } = load('bookingImport') as typeof import('../bookingImport');
const { flightYear } = load('flightYear') as typeof import('../flightYear');
const jan1 = new Date(2027, 0, 1, 1);
const iso = (s: string, now = jan1) => findDates(s, now).map((d) => d.iso);

test('New Year stays read on 1 January', () => {
  assert.deepEqual(iso('Wed 30 Dec to Sun 3 Jan'), ['2026-12-30', '2027-01-03']);
  assert.deepEqual(iso('30 Dec to 3 Jan'), ['2026-12-30', '2027-01-03']);
  const s = parseBooking('Hotel: Test Lodge\nCheck-in: 30 Dec\nCheck-out: 3 Jan\n4 nights', [], '', jan1)[0];
  assert.deepEqual([s.kind === 'stay' && s.checkIn, s.kind === 'stay' && s.checkOut], ['2026-12-30', '2027-01-03']);
});
test('next winter stays next winter', () => {
  assert.deepEqual(iso('30 Dec to 3 Jan', new Date(2027, 5, 1)), ['2027-12-30', '2028-01-03']);
  assert.deepEqual(iso('Thu 30 Dec 2027 to Mon 3 Jan 2028'), ['2027-12-30', '2028-01-03']);
  assert.deepEqual(iso('10 March to 14 March'), ['2027-03-10', '2027-03-14']);
});
test('a time after the date is not a year', () => {
  assert.deepEqual(['10 Jan 14.30', '10 Jan 14h30', '10 Jan 14:30', '10 Jan 27.', '10JAN27'].map((x) => iso(x)[0]), Array(5).fill('2027-01-10'));
});
test('a cancelled booking is not offered', () => {
  for (const s of ['Your booking has been cancelled.\nCheck-in: 10 March 2027', 'Flight SQ 938\nStatus Cancelled', 'Cancellation confirmed\nHotel: Test Lodge', 'Booking cancelled: Test Lodge', "You've cancelled your reservation"]) assert.equal(isCancelled(s), true, s);
  for (const s of ['Free cancellation until 1 March', 'If your booking has been cancelled you will get an email', 'Your flight has been cancelled. We have rebooked you on SQ 940', 'This booking can be cancelled free of charge', 'Cancellation policy: non-refundable']) assert.equal(isCancelled(s), false, s);
});
test('a flight belongs to the year it leaves where it leaves', () => {
  assert.equal(flightYear({ dep: Date.parse('2026-12-31T19:00:00Z'), leg: { date: '2027-01-01' } }), 2027);
  assert.equal(flightYear({ dep: Date.UTC(2026, 5, 1) }), 2026);
});

test('two hotels in one email keep their own names', () => {
  const hotels = [{ id: 'cb', name: 'Capella Bangkok', location: 'Bangkok', country: 'Thailand' }, { id: 'cs', name: 'Capella Singapore', location: 'Sentosa', country: 'Singapore' }] as never;
  const mail = (a: string, b: string) => `Your reservation is confirmed\n${a}\nCheck-in: 2 Feb 2027\nCheck-out: 5 Feb 2027\n3 nights\n\nYour next reservation is confirmed too\n${b}\nCheck-in: 10 Feb 2027\nCheck-out: 14 Feb 2027`;
  const names = (t: string) => parseBooking(t, hotels, '', jan1).flatMap((x) => (x.kind === 'stay' ? [`${x.hotelName} ${x.checkIn} ${x.nights}`] : []));
  assert.deepEqual(names(mail('Capella Bangkok', 'Capella Singapore')), ['Capella Bangkok 2027-02-02 3', 'Capella Singapore 2027-02-10 4']);
  assert.deepEqual(names(mail('Seaview Guest House', 'Capella Singapore')), ['Seaview Guest House 2027-02-02 3', 'Capella Singapore 2027-02-10 4']);
  const below = 'Check-in: 2 Feb 2027\nCheck-out: 5 Feb 2027\nHotel: Capella Bangkok\n\nCheck-in: 10 Feb 2027\nCheck-out: 14 Feb 2027\nHotel: Capella Singapore';
  assert.deepEqual(names(below).map((x) => x.slice(-12)), ['2027-02-02 3', '2027-02-10 4']);
});
