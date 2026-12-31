import { airportByCode } from './airports';
import type { ImportTrip } from './importTrip';
import { tripEnd, tripStart } from './pastTrips';
import { legFlights, type TripPlanMeta } from './tripExport';
import type { Hotel } from './types';

/** the trips a booking can go into, with their days and where they go */
export function importTripsOf(trips: { id: string; name: string; hotelIds: string[] }[], meta: Record<string, TripPlanMeta | undefined>, hotels: Map<string, Hotel>): ImportTrip[] {
  return trips.map((x) => {
    const m = meta[x.id];
    const legs = [m?.arrivalLeg, m?.departureLeg, ...Object.values(m?.legsByPair ?? {})].flatMap((l) => legFlights(l));
    const places = [
      ...legs.flatMap((l) => [airportByCode(l.fromCode), airportByCode(l.toCode)]),
      ...x.hotelIds.map((id) => hotels.get(id)),
    ].flatMap((p) => (p && typeof p.lat === 'number' && typeof p.lng === 'number' ? [{ lat: p.lat, lng: p.lng }] : []));
    const out = legFlights(m?.arrivalLeg)[0]?.fromCode;
    const back = legFlights(m?.departureLeg).slice(-1)[0]?.toCode;
    const home = [airportByCode(out), airportByCode(back)].flatMap((p) => (p ? [{ lat: p.lat, lng: p.lng }] : []));
    return { id: x.id, name: x.name, start: tripStart(m) || undefined, end: tripEnd(x, m) || undefined, places, home };
  });
}
