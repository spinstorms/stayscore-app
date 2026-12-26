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
