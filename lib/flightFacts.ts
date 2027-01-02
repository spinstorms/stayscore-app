import type { LiveFlight } from './flightStatus';
import { airportTimeZone, localTimeToDate } from './airports';

const MIN = 60_000;
/** what was HEARD of a flight and when (ms), never what the clock says: FlightFacts in targets/widgets/StayOddsSnapshot.swift */
export type HeardFacts = {
  /** last known on the ground where it leaves from */
  downAt?: number;
  /** when it took off (ten minutes after leaving the gate when only that is known) */
  leftAt?: number;
  landedAt?: number;
  diverted?: true;
  /** "MAN", when it is known where it is going instead */
  divertedTo?: string;
  /** when these times, gate and belt were heard */
  heardAt?: number;
};

/** "2027-01-01T18:25" on the clock at that airport */
function moment(iso: string | null | undefined, airport: string | null | undefined): number | undefined {
  const zone = iso && iso.length >= 16 ? airportTimeZone(airport ?? undefined) : null;
  return zone ? localTimeToDate(iso!.slice(0, 10), iso!.slice(11, 16), zone)?.getTime() : undefined;
}

/** `dep` and `arr` are the flight's own times as they are now */
export function heardFacts(l: LiveFlight | null | undefined, fromCode: string | undefined, toCode: string | undefined, dep: number, arr: number | undefined, now = Date.now()): HeardFacts {
  if (!l) return {};
  const out: HeardFacts = {}, seen = Date.parse(l.fetchedAt), landed = l.flightStatus === 'landed';
  if (Number.isFinite(seen)) out.heardAt = Math.min(seen, now);
  if (l.flightStatus === 'cancelled') return out;
  const off = moment(l.depart.runway, fromCode), gate = moment(l.depart.actual, fromCode);
  if (off != null) out.leftAt = off;
  else if (l.flightStatus === 'active' || landed || (gate != null && gate <= now)) out.leftAt = (gate ?? dep) + 10 * MIN;
  // looked at after its time, and it had not left
  else if (l.flightStatus === 'scheduled' && out.heardAt != null && out.heardAt > dep) out.downAt = out.heardAt;
  const to = l.arrive.iata?.toUpperCase();
  if (l.flightStatus === 'diverted') {
    out.diverted = true;
    if (to && to !== toCode?.toUpperCase()) out.divertedTo = to;
  }
  if (landed) out.landedAt = Math.min(moment(l.arrive.estimated, out.divertedTo ?? toCode) ?? arr ?? now, now);
  return out;
}

/** when a flight's card makes way: 60 minutes after a landing that was heard, 30 after the last that is known when nobody heard it (1 Jan 2027) */
export function cardIsOver(f: { dep: number; arr?: number; landedAt?: number; planeAt?: number; cancelled?: boolean }, now = Date.now()): boolean {
  if (f.cancelled) return now > f.dep + 180 * MIN;
  const last = f.landedAt ?? Math.max(f.arr ?? f.dep + 5 * 60 * MIN, f.planeAt && f.planeAt > f.dep ? f.planeAt : 0);
  return now > last + (f.landedAt ? 60 : 30) * MIN;
}

/**
 * Past its leaving time with no news: nobody has heard it leave, and the plane itself has not been heard in the air. The Lock Screen card,
 * the widgets and the watches then say "Due to land 20:40", never "In the air" or "Lands in" (FlightStage.due in
 * targets/widgets/StayOddsSnapshot.swift); the app's own pages said "In the air" by the clock alone (2 Jan 2027). A time you set by hand
 * is not news that it left. `said` is planeSays (lib/planePosition.ts). At its landing time it is "Landed", as everywhere.
 */
export function onlyDue(l: LiveFlight | null | undefined, fromCode: string | undefined, toCode: string | undefined, dep: number, arr: number | undefined, now: number, said: 'ground' | 'up' | null): boolean {
  if (now < dep || (arr != null && now >= arr) || said === 'up') return false;
  if (l?.flightStatus === 'cancelled' || l?.flightStatus === 'diverted' || l?.flightStatus === 'landed') return false;
  return heardFacts(l, fromCode, toCode, dep, arr, now).leftAt == null;
}
