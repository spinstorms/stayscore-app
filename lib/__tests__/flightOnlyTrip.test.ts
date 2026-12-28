import assert from 'node:assert/strict';
import { test } from 'node:test';
// @ts-ignore node's test runner needs the .ts extension
import { isOnlyThisFlight } from '../flightOnlyTrip.ts';
import type { TransportLeg, TripPlanMeta } from '../tripExport';

const flightLegKey = (l: TransportLeg) => `${l.carrier}|${l.date}`;
const leg: TransportLeg = { mode: 'flight', carrier: 'QF 1', date: '2026-12-28', fromCode: 'SYD', toCode: 'SIN' };
const back: TransportLeg = { mode: 'flight', carrier: 'QF 2', date: '2027-01-05', fromCode: 'SIN', toCode: 'SYD' };
const key = flightLegKey(leg);
const meta = (m: Partial<TripPlanMeta> = {}): TripPlanMeta => ({ nightsByHotel: {}, rateByHotel: {}, order: [], legsByPair: {}, arrivalLeg: leg, ...m });
const trip = { name: 'Sydney to Singapore', hotelIds: [] as string[] };
const only = (t: typeof trip | undefined, m: TripPlanMeta | undefined, k = key) => isOnlyThisFlight(t, m, k, 'Sydney', 'Singapore', (l: TransportLeg) => [flightLegKey(l)]);

test('a trip made by its one flight goes with the flight', () => assert.equal(only(trip, meta()), true));
test('a trip with anything else in it always stays', () => {
  assert.equal(only({ ...trip, hotelIds: ['raffles-singapore'] }, meta()), false);
  assert.equal(only(trip, meta({ departureLeg: back })), false);
  assert.equal(only(trip, meta({ order: ['raffles-singapore'] })), false);
  assert.equal(only({ ...trip, name: 'Our honeymoon' }, meta()), false);
  assert.equal(only(trip, meta(), flightLegKey(back)), false);
  assert.equal(only(undefined, meta()), false);
  assert.equal(only(trip, undefined), false);
});
