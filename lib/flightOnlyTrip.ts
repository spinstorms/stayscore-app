import type { TransportLeg, TripPlanMeta } from './tripExport';

/**
 * A trip that adding one flight made by itself ("Sydney to Singapore") and that holds nothing but that flight. Deleting the
 * flight deletes it too: left behind it was an empty trip with a black picture, which the widgets went on following
 * (28 Dec 2026). A trip with a hotel, another journey, or a name somebody typed is never touched.
 */
export function isOnlyThisFlight(trip: { name: string; hotelIds: string[] } | undefined, meta: TripPlanMeta | undefined, key: string, from: string, to: string, /** the flights inside a journey, by flightLegKey */ keysIn: (leg: TransportLeg) => string[]): boolean {
  if (!trip || !meta || !from || !to) return false;
  if (trip.hotelIds.length || meta.order?.length || Object.keys(meta.nightsByHotel || {}).length || Object.keys(meta.bookedCheckIn || {}).length) return false;
  if (!(trip.name.startsWith(`${from} `) && trip.name.endsWith(` ${to}`))) return false;
  const keys = [meta.arrivalLeg, meta.departureLeg, ...Object.values(meta.legsByPair || {})].flatMap((l) => (l ? [keysIn(l)] : []));
  return keys.length === 1 && keys[0].length === 1 && keys[0][0] === key;
}
