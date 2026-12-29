import type { TripPlanMeta } from './tripExport';

/** When a trip starts and ends, from its plan ('' when nothing is dated). Shared by every list of trips. */
const ISO = /^\d{4}-\d{2}-\d{2}$/;
const isoDay = (v: unknown) => (typeof v === 'string' && ISO.test(v) ? v : '');
const addDays = (iso: string, n: number) => new Date(Date.parse(`${iso}T12:00:00Z`) + n * 86400000).toISOString().slice(0, 10);

type Trip = { hotelIds: string[] };

/** a trip with no start date set still has a date when its flight or a booking does (Iceland: only BA800 on 11 Dec was
 *  dated, so it sorted after Japan in Oct 2027; Oliver 10 Dec) */
export function tripStart(m: TripPlanMeta | null | undefined): string {
  if (!m) return '';
  if (m.startDate) return m.startDate;
  const booked = Object.values(m.bookedCheckIn || {}).filter(Boolean).sort()[0];
  return [booked, isoDay(m.arrivalLeg?.date)].filter(Boolean).sort()[0] || '';
}

/** The day you leave home: the flight out when it goes up to three days before the first check-in, else the trip's first
 *  day. Every "In 19 days" for a trip counts to this, so it agrees with its flight (Oliver 27 Dec 2026: a night flight
 *  said 19 days and its trip 20). Check-in dates still come from tripStart. */
export function tripLeaves(m: TripPlanMeta | null | undefined): string {
  const start = tripStart(m);
  const out = isoDay(m?.arrivalLeg?.date);
  return isoDay(start) && out && out < start && out >= addDays(start, -3) ? out : start;
}

/** the last check-out, or the flight home when that is later */
export function tripEnd(trip: Trip, m: TripPlanMeta | null | undefined): string {
  const start = tripStart(m);
  if (!m || !isoDay(start)) return '';
  const nights = (m.order?.length ? m.order : trip.hotelIds).reduce((n, id) => n + (m.nightsByHotel?.[id] ?? 3), 0);
  const out = addDays(start, nights);
  const home = isoDay(m.departureLeg?.date);
  return home > out ? home : out;
}

/** Over since yesterday or before. A trip with no dates is never past: it may still be an idea. */
export function isPastTrip(trip: Trip, m: TripPlanMeta | null | undefined, today = new Date().toISOString().slice(0, 10)): boolean {
  const end = tripEnd(trip, m);
  return end !== '' && end < today;
}

/**
 * Trips in the order widgets, the Watch and Siri show them: under way or coming up first (soonest first), then trips with
 * no dates yet, then finished ones (latest first).
 */
export function nextTripFirst<T extends Trip & { id: string }>(trips: T[], metaAll: Record<string, TripPlanMeta | undefined> | null | undefined, today: string): T[] {
  // a trip dated only by its flight or a booking counts too, as everywhere else
  const start = (t: T) => isoDay(tripStart(metaAll?.[t.id]));
  const end = (t: T) => {
    const m = metaAll?.[t.id];
    const s = start(t);
    if (!m || !s) return '';
    return addDays(s, (m.order?.length ? m.order : t.hotelIds).reduce((n, id) => n + (m.nightsByHotel?.[id] ?? 3), 0));
  };
  const rank = (t: T) => (!start(t) ? 1 : end(t) >= today ? 0 : 2);
  return [...trips].sort((a, b) => {
    const ra = rank(a);
    const rb = rank(b);
    if (ra !== rb) return ra - rb;
    return ra === 0 ? start(a).localeCompare(start(b)) : ra === 2 ? start(b).localeCompare(start(a)) : 0;
  });
}
