import { airportByCode } from './airports';
import { isPastTrip as past } from './pastTrips';
import { kmBetween } from './planeMath';
import type { TripPlanMeta } from './tripExport';

/** over 6,000 km: it can land the next day at a later time on the clock */
export function farFlight(l: { fromCode?: string; toCode?: string }): boolean {
  const a = airportByCode(l.fromCode);
  const b = airportByCode(l.toCode);
  return !!a && !!b && kmBetween(a, b) > 6000;
}

/** Is this trip over? A trip whose last flight is still on its way is not. */
export const isPastTrip = (trip: { hotelIds: string[]; id?: string }, m: TripPlanMeta | null | undefined, today?: string) => past(trip, m, today, farFlight);
