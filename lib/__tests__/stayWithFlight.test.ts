import assert from 'node:assert/strict';
import { test } from 'node:test';
import { registerHooks } from 'node:module';
registerHooks({ resolve: (s, c, n) => (/^\.{1,2}\//.test(s) && !/\.\w+$/.test(s) ? n(`${s}.ts`, c) : n(s, c)) });
const { parseBooking } = await import('../bookingImport.ts' as string);
const hotels = [{ id: 'raffles-singapore', name: 'Raffles Singapore', location: 'Singapore', country: 'Singapore', brand: 'Raffles' }];
const stays = (x: string) => parseBooking(x, hotels, 'test', new Date('2026-12-31T12:00:00Z')).filter((i: any) => i.kind === 'stay').map((i: any) => `${i.checkIn} ${i.checkOut}`);
const flight = 'Flight SQ 317 London Heathrow (LHR) to Singapore (SIN)\nDeparts 11 March 2027 11:25\nArrives 12 March 2027 08:05';
const stay = 'Raffles Singapore\nCheck-in: Fri 12 March 2027\nCheck-out: Mon 15 March 2027\n3 nights, 2 adults';

test('a hotel and a flight on one page: the flight is not a night at the hotel', () => {
  assert.deepEqual(stays(`Booking confirmed\n${stay}\n${flight}`), ['2027-03-12 2027-03-15']);
  assert.deepEqual(stays(`Booking confirmed\n${flight}\n${stay}`), ['2027-03-12 2027-03-15']);
  assert.deepEqual(stays(`${flight}\nRaffles Singapore, 3 nights\n12 March 2027 - 15 March 2027`), ['2027-03-12 2027-03-15']);
});
test('a list of stays is still one stay each', () => {
  assert.deepEqual(stays('Raffles Singapore\n9 Jan 2027 - 12 Jan 2027, 3 nights\nRaffles Singapore\n20 Feb 2027 - 22 Feb 2027, 2 nights'), ['2027-01-09 2027-01-12', '2027-02-20 2027-02-22']);
});
