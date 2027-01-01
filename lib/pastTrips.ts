import { tripDays } from './tripGaps';
import type { TripPlanMeta } from './tripExport';

/** When a trip starts and ends, from its plan ('' when nothing is dated). Shared by every list of trips. */
const ISO = /^\d{4}-\d{2}-\d{2}$/;
const isoDay = (v: unknown) => (typeof v === 'string' && ISO.test(v) ? v : '');
const addDays = (iso: string, n: number) => new Date(Date.parse(`${iso}T12:00:00Z`) + n * 86400000).toISOString().slice(0, 10);

type Trip = { hotelIds: string[]; id?: string };
/** today on the phone's own calendar. In America the world's clock is a day ahead by the evening: a trip went to Past trips on its last day (1 Jan 2027) */
const pad = (n: number) => String(n).padStart(2, '0');
export const localDay = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
/** the hotels a trip has now, in its own order (a hotel taken out can stay behind in the saved order) */
const stopsOf = (trip: Trip, m: TripPlanMeta) => {
  const has = new Set(trip.hotelIds);
  const own = (m.order || []).filter((id) => has.has(id.split('~r')[0]));
  return [...own, ...trip.hotelIds.filter((id) => !own.includes(id))];
};
/** last check-out of hotels StayOdds does not have, by trip: only this phone knows them (lib/ownStays.ts fills it) */
export const ownEnds: Record<string, string> = {};

/**
 * The trip's start date, when somebody chose it. A trip with only a month gets the 10th of that month as a stand-in; once its
 * flight there has another date, it starts the day that flight lands. Tonight's flight to Singapore sat in a trip "from 10 August", so the widgets
 * and the watch showed the Thailand trip two weeks later as the next one (Oliver, 1 Jan 2027).
 */
export function plannedStart(m: Partial<TripPlanMeta> | null | undefined): string {
  const start = isoDay(m?.startDate);
  const out = m?.arrivalLeg?.mode === 'flight' ? isoDay(m.arrivalLeg.date) : '';
  if (!start || !out || !start.endsWith('-10') || Object.values(m?.bookedCheckIn || {}).some(Boolean)) return start;
  return out > start || out < addDays(start, -3) ? (nextMorning(m!.arrivalLeg!) ? addDays(out, 1) : out) : start;
}
const clock = (v?: string) => /^\d{1,2}:\d{2}/.exec(v ?? '')?.[0].padStart(5, '0') ?? '';
/** a flight that lands the day after it leaves: the first night at the hotel is then the day after too, not "Night 2" while still up */
function nextMorning(l: { departTime?: string; arriveTime?: string }): boolean {
  return /\+\d/.test(l.arriveTime ?? '') || (!!clock(l.arriveTime) && !!clock(l.departTime) && clock(l.arriveTime) <= clock(l.departTime));
}

/** the next day something happens in a trip: its first day, or the first flight still to come. Last night's flight that lands today counts:
 *  QF 2, hours into its flight, was missing from the widgets (Oliver, 1 Jan 2027) */
export function nextDay(m: TripPlanMeta | null | undefined, today: string): string {
  return [isoDay(tripStart(m)) >= today ? isoDay(tripStart(m)) : '', ...flightDays(m, today)].filter(Boolean).sort()[0] || '';
}
function flightDays(m: TripPlanMeta | null | undefined, today: string): string[] {
  const lastNight = addDays(today, -1);
  return [m?.arrivalLeg, m?.departureLeg, ...Object.values(m?.legsByPair || {})]
    .flatMap((l) => (l ? [l, ...(l.connections ?? [])] : []))
    .filter((l) => isoDay(l.date) >= today || (l.date === lastNight && l.mode === 'flight' && (!clock(l.arriveTime) || !clock(l.departTime) || nextMorning(l))))
    .map((l) => l.date as string);
}

/** a trip with no start date set still has a date when its flight or a booking does (Iceland: only BA800 on 11 Dec was
 *  dated, so it sorted after Japan in Oct 2027; Oliver 10 Dec) */
export function tripStart(m: TripPlanMeta | null | undefined): string {
  if (!m) return '';
  if (m.startDate) return plannedStart(m) || m.startDate;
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
  const own = (trip.id && isoDay(ownEnds[trip.id])) || '';
  return [addDays(start, tripDays(m, stopsOf(trip, m))), isoDay(m.departureLeg?.date), own].sort()[2];
}

type Leg = NonNullable<TripPlanMeta['arrivalLeg']>;
/** The trip's last day once its last flight is down. One that lands the next morning keeps the trip open that day too: at midnight a
 *  trip with only its flight went to Past trips with the plane still over the ocean (31 Dec 2026). `far`: a flight so long that a
 *  later clock time can still be the next day (Los Angeles 11:00, Tokyo 15:30). */
function overAfter(trip: Trip, m: TripPlanMeta | null | undefined, far?: (l: Leg) => boolean): string {
  const end = tripEnd(trip, m);
  if (!end || !m) return end;
  const clock = (v?: string) => /^\d{1,2}:\d{2}/.exec(v ?? '')?.[0].padStart(5, '0') ?? '';
  const night = [m.arrivalLeg, m.departureLeg]
    .flatMap((l) => (l ? [l, ...(l.connections ?? [])] : []))
    .some((l) => l.mode === 'flight' && l.date === end && (!clock(l.arriveTime) || /\+\d/.test(l.arriveTime ?? '') || clock(l.arriveTime) <= clock(l.departTime) || !!far?.(l)));
  return night ? addDays(end, 1) : end;
}

/** Over since yesterday or before. A trip with no dates is never past: it may still be an idea. The app asks lib/tripOver.ts,
 *  which knows how far each flight goes. */
export function isPastTrip(trip: Trip, m: TripPlanMeta | null | undefined, today = localDay(), far?: (l: Leg) => boolean): boolean {
  const end = overAfter(trip, m, far);
  return end !== '' && end < today;
}

/**
 * Trips in the order widgets, the Watch and Siri show them: under way or coming up first (soonest first), then trips with
 * no dates yet, then finished ones (latest first).
 */
export function nextTripFirst<T extends Trip & { id: string }>(trips: T[], metaAll: Record<string, TripPlanMeta | undefined> | null | undefined, today: string, far?: (l: Leg) => boolean): T[] {
  // a trip dated only by its flight or a booking counts too, as everywhere else
  const start = (t: T) => isoDay(tripStart(metaAll?.[t.id]));
  const end = (t: T) => {
    const m = metaAll?.[t.id];
    const s = start(t);
    if (!m || !s) return '';
    return addDays(s, tripDays(m, stopsOf(t, m)));
  };
  const rank = (t: T) => (!start(t) ? 1 : end(t) >= today || overAfter(t, metaAll?.[t.id], far) >= today ? 0 : 2);
  return [...trips].sort((a, b) => {
    const ra = rank(a);
    const rb = rank(b);
    if (ra !== rb) return ra - rb;
    // by the next thing that happens: a flight tonight comes before a trip in two weeks, whatever its trip's first day says
    // one in the air, or leaving today, comes before a stay that has begun in another trip
    const when = (t: T) => (flightDays(metaAll?.[t.id], today).some((d) => d <= today) ? '0' : start(t) < today ? start(t) : nextDay(metaAll?.[t.id], today) || start(t));
    return ra === 0 ? when(a).localeCompare(when(b)) || start(a).localeCompare(start(b)) : ra === 2 ? start(b).localeCompare(start(a)) : 0;
  });
}
