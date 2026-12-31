import assert from 'node:assert/strict';
import { test } from 'node:test';
// @ts-ignore: plain JavaScript, loads the app's files as the phone does
import { load } from './helpers/appModules.mjs';
const { matchTrip } = load('flightTrips');
const trip = (id: string, hotelIds: string[] = []) => ({ id, name: id, hotelIds });
const fly = (carrier: string, fromCode: string, toCode: string, date: string) => ({ mode: 'flight', carrier, fromCode, toCode, date });
const meta = (x: any) => ({ nightsByHotel: {}, rateByHotel: {}, order: [], legsByPair: {}, ...x });
const find = (leg: any, t: any, m: any, placeOf?: any) => matchTrip(leg.date, [t], { [t.id]: m }, (x: string) => x, false, { leg, placeOf })?.tripId ?? null;

test('the same days on the other side of the world is not the same trip', () => {
  const m = meta({ arrivalLeg: fly('AM 8', 'LHR', 'MEX', '2026-12-31') });
  assert.equal(find(fly('JQ 87', 'SIN', 'DPS', '2027-01-01'), trip('mexico'), m), null);
  assert.equal(find(fly('AM 401', 'MEX', 'CUN', '2027-01-01'), trip('mexico'), m), 'mexico');
});
test('Bangkok still belongs to a stay in Phuket, and a picked trip is never questioned', () => {
  const m = meta({ startDate: '2027-01-15', nightsByHotel: { h: 5 } }), at = () => ({ lat: 7.9, lng: 98.3 });
  assert.equal(find(fly('TG 917', 'LHR', 'BKK', '2027-01-14'), trip('phuket', ['h']), m, at), 'phuket');
  const far = fly('JQ 87', 'SYD', 'AKL', '2027-01-16');
  assert.equal(matchTrip(far.date, [trip('phuket', ['h'])], { phuket: m }, (x: string) => x, true, { leg: far, placeOf: at })?.tripId, 'phuket');
});
test('leaving from the same home does not make it the same trip (Oliver, 31 Dec 2026: QF 2 went into Mexico)', () => {
  const m = meta({ arrivalLeg: fly('BA 243', 'LHR', 'MEX', '2026-12-30') });
  assert.equal(find(fly('QF 2', 'LHR', 'SIN', '2026-12-31'), trip('mexico'), m), null);
  assert.equal(find(fly('BA 242', 'MEX', 'LHR', '2026-12-31'), trip('mexico'), m), 'mexico');
});
