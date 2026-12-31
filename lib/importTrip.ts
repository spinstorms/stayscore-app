import type { ImportedItem } from './bookingImport';

/** a trip a booking can go into, with its first and last day (either may be missing) */
export interface ImportTrip {
  id: string;
  name: string;
  start?: string;
  end?: string;
  /** the airports of its flights and its hotels */
  places?: { lat: number; lng: number }[];
}
export const NEW_TRIP = 'new';

const day = (iso: string) => Date.parse(`${iso.slice(0, 10)}T00:00:00Z`) / 864e5;
/** the days a booking takes up */
export function bookingDays(items: ImportedItem[]): { from: string; to: string } | null {
  const all = items.flatMap((i) => (i.kind === 'stay' ? [i.checkIn, i.checkOut] : [i.date])).filter((d): d is string => Boolean(d)).sort();
  return all.length ? { from: all[0], to: all[all.length - 1] } : null;
}

/** days between the booking and the trip: 0 when they touch; no dates on the trip = Infinity */
export function daysApart(b: { from: string; to: string }, trip: ImportTrip): number {
  if (!trip.start) return Infinity;
  const end = trip.end && trip.end >= trip.start ? trip.end : trip.start;
  return Math.max(0, day(b.from) - day(end), day(trip.start) - day(b.to));
}

/** a day or two before or after is still the same holiday: the flight out, a night at the airport */
const NEAR = 3;

/**
 * The trip a booking belongs in. A forwarded booking used to join whichever trip was open, months apart or not (31 Dec 2026).
 * The trip it falls in wins, the open one first; then the open trip if it has no dates yet; then a new trip.
 * `openedHere`: the person opened Import from this trip themself, so it stays unless another trip has those very dates.
 */
export function tripForBooking(items: ImportedItem[], trips: ImportTrip[], openId: string | null, openedHere: boolean): string {
  const open = trips.find((x) => x.id === openId) ?? null;
  const b = bookingDays(items);
  if (!b) return open?.id ?? NEW_TRIP;
  if (open && daysApart(b, open) <= NEAR) return open.id;
  const near = trips.map((x) => ({ id: x.id, d: daysApart(b, x) })).filter((x) => x.d <= NEAR).sort((p, q) => p.d - q.d)[0];
  if (near) return near.id;
  return open && (openedHere || !open.start) ? open.id : NEW_TRIP;
}

/**
 * Do the booking's flights touch the trip at all? Singapore to Bali two days after London to Mexico City is another trip, close
 * in time or not (31 Dec 2026). A long way round on purpose: London to Bangkok belongs to a stay in Phuket, 700 km on. Not known on either side = yes, as before.
 */
export function sameWay(items: ImportedItem[], trip: ImportTrip, where: (code: string) => { lat: number; lng: number } | null): boolean {
  if (!trip.places?.length || items.some((i) => i.kind === 'stay')) return true;
  const ends = items.flatMap((i) => (i.kind === 'transport' ? [i.fromCode, i.toCode] : [])).flatMap((c) => (c ? [where(c)] : [])).filter((x): x is { lat: number; lng: number } => !!x);
  if (!ends.length) return true;
  const rad = Math.PI / 180;
  const near = (a: { lat: number; lng: number }, b: { lat: number; lng: number }) =>
    Math.hypot((a.lat - b.lat) * 111, (((a.lng - b.lng + 540) % 360) - 180) * 111 * Math.cos(((a.lat + b.lat) / 2) * rad)) < 1500;
  return ends.some((e) => trip.places!.some((x) => near(e, x)));
}

/** the trips worth offering: the chosen one, then the nearest in time */
export function tripsToOffer(items: ImportedItem[], trips: ImportTrip[], chosen: string, max = 3): ImportTrip[] {
  const b = bookingDays(items);
  const far = (x: ImportTrip) => (x.id === chosen ? -1 : b ? daysApart(b, x) : 0);
  return [...trips].sort((p, q) => { const x = far(p), y = far(q); return x === y ? 0 : x - y; }).slice(0, max);
}
