import assert from 'node:assert/strict';
import { test } from 'node:test';
import { registerHooks } from 'node:module';
registerHooks({ resolve: (s, c, n) => (/^\.{1,2}\//.test(s) && !/\.\w+$/.test(s) ? n(`${s}.ts`, c) : n(s, c)) });
const { airportsInText } = await import('../airports.ts' as string);

const codes = (s: string) => airportsInText(s).map((a: { code: string }) => a.code);

test('the written code wins over the other airport of the same city', () => {
  assert.deepEqual(codes('Depart: London Heathrow (LHR) 21:35 Arrive: Bangkok Suvarnabhumi (BKK) 16:00'), ['LHR', 'BKK']);
  assert.deepEqual(codes('Bangkok Don Mueang (DMK) to Singapore Changi (SIN)'), ['DMK', 'SIN']);
});

test('more of the name wins when there is no code', () => {
  assert.deepEqual(codes('Heathrow to Bangkok Suvarnabhumi'), ['LHR', 'BKK']);
});

test('a city alone gives one airport, never two of the same city', () => {
  assert.deepEqual(codes('Bangkok to Singapore'), ['BKK', 'SIN']);
  assert.deepEqual(codes('Istanbul to Heathrow').length, 2);
});

test('two airports of one city still both count when both are written', () => {
  assert.deepEqual(codes('BKK to DMK'), ['BKK', 'DMK']);
});

test('an email written to freeze the phone is read quickly', async () => {
  const { parseBooking } = await import('../bookingImport.ts' as string);
  const hotels = Array.from({ length: 4500 }, (_, i) => ({ id: `h${i}`, name: `Hotel Name ${i}`, city: `City ${i % 300}`, country: 'X' }));
  const start = performance.now();
  parseBooking('check-in: 14 Jan 2027 '.repeat(5000), hotels, 'x');
  assert.ok(performance.now() - start < 1000);
});

test('a hotel StayOdds does not have keeps its name; near names are not mixed up', async () => {
  const { parseBooking } = await import('../bookingImport.ts' as string);
  const hotels = [{ id: 'siam', name: 'The Siam', location: 'Bangkok' }, { id: 'bank', name: 'Bank Hotel', location: 'Istanbul' }];
  const read = (first: string) => {
    const [i] = parseBooking(`${first}\nCheck-in 18 January 2027\nCheck-out 21 January 2027`, hotels, 'x', new Date('2026-12-31'));
    return [i.hotelName, i.hotelId];
  };
  assert.deepEqual(read('Your reservation at The Siam is confirmed'), ['The Siam', 'siam']);
  assert.deepEqual(read('Your reservation at The Siam Heritage is confirmed'), ['The Siam Heritage', undefined]);
  assert.deepEqual(read('Thank you for choosing Left Bank Hotel'), ['Left Bank Hotel', undefined]);
  assert.deepEqual(read('Your booking with Booking.com is confirmed'), ['Hotel booking', undefined]);
  assert.deepEqual(read('Hotel confirmation number: 12345'), ['Hotel booking', undefined]);
});

test('the address decides which hotel it is', async () => {
  const { matchHotel, knowAddresses } = await import('../bookingImport.ts' as string);
  const hotels = [
    { id: 'savoy-ldn', name: 'The Savoy', location: 'London', country: 'United Kingdom' },
    { id: 'savoy-zrh', name: 'Hotel Savoy', location: 'Zurich', country: 'Switzerland' },
    { id: 'monument', name: 'Monument', location: 'Athens', country: 'Greece' },
    { id: 'wilmina', name: 'Wilmina Garden Hotel', location: 'Berlin', country: 'Germany' },
    { id: 'wilde', name: 'Wilde Aparthotel', location: 'Berlin', country: 'Germany' },
    { id: 'capella', name: 'Capella Bangkok', location: 'Bangkok', country: 'Thailand' },
  ];
  const id = (s: string) => matchHotel(s, hotels as any)?.id;
  assert.equal(id('Your stay at Hotel Savoy\nAddress: Poststrasse 12, 8001 Zurich, Switzerland'), 'savoy-zrh');
  assert.equal(id('Your stay at The Savoy\nAddress: Strand, London WC2R 0EZ, UK'), 'savoy-ldn');
  // the same name in a country where we have none
  assert.equal(id('Your stay at Hotel Savoy\nAddress: Via Roma 1, Athens, Greece'), undefined);
  // an everyday word is not a hotel
  assert.equal(id('Seaview Guesthouse, near the old monument'), undefined);
  assert.equal(id('Your reservation at Monument is confirmed'), 'monument');
  assert.equal(id('Capella Bangkok, booking confirmed'), 'capella');
  // the name written another way, found by its street
  assert.equal(id('Wilmina Berlin Charlottenburg, 79 Kantstrasse, Berlin'), undefined);
  knowAddresses({ wilmina: { address: 'Kantstraße 79, Charlottenburg, Berlin' }, wilde: { address: 'Kantstraße 79, Berlin' } });
  assert.equal(id('Haus Wilmina im Hof\nKantstrasse 79, 10627 Berlin'), 'wilmina');
  assert.equal(id('Some Other House\nKantstrasse 79, 10627 Berlin'), undefined);
  knowAddresses({});
});
