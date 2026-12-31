/**
 * Where a trip's flights belong: "Getting there" or "Going home". One rule for every trip, not one flight (Oliver 19 Dec
 * 2026, Tromsø: "this is for every flight... don't make a change just for this journey"). LO 492 + LO 1285 (TOS to WAW
 * to LHR, the day after the Norway trip started) sat in "Getting there" with "+ Going home" still empty.
 *
 * The rules, in order:
 * 1. Airports: a journey that leaves from by the trip's stays is the way home; one that lands by them is the way there.
 * 2. Dates: once a trip has started you are already there, so a flight after its first day is not the flight there.
 * A journey in the wrong place moves to the right one (joining a journey already there when they connect) and is never
 * dropped. Pure functions: no storage, so readTripMeta, the planner and the Add a flight sheet all share them.
 */
import { townName } from './townName';
import { airportByCode, airportCodes } from './airports';
import { flightTripName, nameAfterChange } from './flightTripName';
import { addDaysIso, chainLegs, legFlights, type TransportLeg, type TripPlanMeta } from './tripExport';

export type LatLng = { lat: number; lng: number };

export function kmBetween(a: LatLng, b: LatLng): number {
  const r = Math.PI / 180;
  const h = Math.sin(((b.lat - a.lat) * r) / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(((b.lng - a.lng) * r) / 2) ** 2;
  return 12742 * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** 'leaving' when the flight leaves from by the trip's stays, 'coming' when it lands there, else null */
export function directionOf(leg: TransportLeg, pts: LatLng[]): 'leaving' | 'coming' | null {
  if (!pts.length) return null;
  const km = (c?: string) => {
    const a = airportByCode(c);
    return a ? Math.min(...pts.map((q) => kmBetween(a, q))) : Infinity;
  };
  const dFrom = km(leg.fromCode);
  const dTo = km(leg.toCode);
  if (dFrom < 400 && dFrom < dTo / 2) return 'leaving';
  if (dTo < 400 && dTo < dFrom / 2) return 'coming';
  return null;
}

const iso = (d?: string) => (d && /^\d{4}-\d{2}-\d{2}$/.test(d) ? d : '');
const air = (l?: TransportLeg) => !!l && (l.mode === 'flight' || l.mode === 'seaplane');

/** One journey from two, in time order (same flight twice is kept once). */
export function mergeJourneys(a: TransportLeg, b: TransportLeg): TransportLeg {
  const all = [...legFlights(a), ...legFlights(b)];
  const seen = new Set<string>();
  const uniq = all.filter((x) => {
    const k = `${(x.carrier || '').replace(/\s+/g, '').toUpperCase()}|${x.date || ''}|${x.fromCode || ''}`;
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
  uniq.sort((x, y) => `${x.date || ''} ${x.departTime || ''}`.localeCompare(`${y.date || ''} ${y.departTime || ''}`));
  return chainLegs(uniq);
}

/** Two journeys are one when one lands where the other leaves, the same day or the next. */
export function journeysConnect(a?: TransportLeg, b?: TransportLeg): boolean {
  const A = legFlights(a);
  const B = legFlights(b);
  if (!A.length || !B.length) return false;
  const up = (c?: string) => (c || '').toUpperCase();
  const near = (x?: string, y?: string) => !!x && !!y && (x === y || addDaysIso(x, 1) === y);
  const aEnd = A[A.length - 1];
  const bEnd = B[B.length - 1];
  return (!!up(aEnd.toCode) && up(aEnd.toCode) === up(B[0].fromCode) && near(aEnd.date, B[0].date)) ||
    (!!up(bEnd.toCode) && up(bEnd.toCode) === up(A[0].fromCode) && near(bEnd.date, A[0].date));
}

/** Is this journey in the trip's "Getting there" really the way home? */
function arrivalIsReallyHome(m: TripPlanMeta, pts: LatLng[]): boolean {
  const first = legFlights(m.arrivalLeg)[0];
  if (!first || !air(first)) return false;
  const dir = directionOf(first, pts);
  if (dir === 'leaving') return true;
  if (dir === 'coming') return false;
  // no positions to go on: a flight after the trip's first day can't be the one that gets you there
  const start = iso(m.startDate);
  const day = iso(first.date);
  return !!start && !!day && day > start;
}

/** Is this journey in the trip's "Going home" really the way there? (only from the airports, never from dates) */
function departureIsReallyThere(m: TripPlanMeta, pts: LatLng[]): boolean {
  const first = legFlights(m.departureLeg)[0];
  if (!first || !air(first) || !pts.length) return false;
  const last = legFlights(m.departureLeg).slice(-1)[0];
  return directionOf(first, pts) === 'coming' || (directionOf(last, pts) === 'coming' && directionOf(first, pts) !== 'leaving');
}

/**
 * The trip's journeys in their right places. Returns the same object when nothing moves (so callers can tell), else a
 * new plan. pts: where the stays are, when known (the planner knows; readTripMeta doesn't, and uses dates).
 */
export function tidyLegSlots(m: TripPlanMeta, pts: LatLng[] = []): TripPlanMeta {
  if (!m) return m;
  let next = m;
  if (m.arrivalLeg && arrivalIsReallyHome(m, pts)) {
    const journey = m.arrivalLeg;
    if (!m.departureLeg || journeysConnect(m.departureLeg, journey)) {
      next = { ...next, departureLeg: m.departureLeg ? mergeJourneys(m.departureLeg, journey) : journey };
      delete next.arrivalLeg;
      // a start date that only came from this journey goes with it
      if (next.startDate && next.startDate === iso(legFlights(journey)[0]?.date)) delete next.startDate;
    }
  }
  if (next.departureLeg && !next.arrivalLeg && departureIsReallyThere(next, pts)) {
    const journey = next.departureLeg;
    next = { ...next, arrivalLeg: journey };
    delete next.departureLeg;
  }
  return next;
}

const flightNo = (l: TransportLeg) => `${(l.carrier || '').replace(/\s/g, '').toUpperCase().replace(/^([A-Z0-9]{2})0+/, '$1')}|${iso(l.date)}`;
const holds = (journey: TransportLeg | undefined, leg: TransportLeg) => !!leg.carrier && legFlights(journey).some((x) => flightNo(x) === flightNo(leg));

/** An imported flight or boat put into a journey. The same one again takes the old one's place; anything else joins it. Nothing
 *  already there is ever dropped: a transfer used to take the flight's place, and the way home the way there (31 Dec 2026). */
export function joinLeg(old: TransportLeg | undefined, leg: TransportLeg): TransportLeg {
  if (!old) return leg;
  if (holds(old, leg)) return chainLegs(legFlights(old).map((x) => (flightNo(x) === flightNo(leg) ? leg : x)));
  if (leg.date) return chainLegs([old, leg]);
  const [first, ...rest] = legFlights(old);
  return { ...first, connections: [...rest, leg] };
}

/** The same for a trip with no hotels yet: which journey a flight belongs to, there or back. */
export function addToOpenTrip<T extends { arrivalLeg?: TransportLeg; departureLeg?: TransportLeg }>(m: T, leg: TransportLeg): T {
  const { arrivalLeg: there, departureLeg: back } = m;
  if (holds(there, leg)) return { ...m, arrivalLeg: joinLeg(there, leg) };
  if (holds(back, leg)) return { ...m, departureLeg: joinLeg(back, leg) };
  if (!there) return back && leg.date && iso(leg.date) >= iso(legFlights(back)[0]?.date) ? { ...m, departureLeg: joinLeg(back, leg) } : { ...m, arrivalLeg: leg };
  const day = iso(leg.date);
  const out = legFlights(there), first = iso(out[0]?.date), last = iso(out[out.length - 1]?.date);
  if (!day || !first) return { ...m, arrivalLeg: joinLeg(there, leg) };
  const near = (a: string, b: string) => Math.abs(Date.parse(a) - Date.parse(b)) <= 86400000;
  // back to where it all began is the way home, even the same day
  const home = !!leg.toCode && leg.toCode === out[0]?.fromCode && day >= last;
  if (!home && (near(day, first) || near(day, last))) return { ...m, arrivalLeg: joinLeg(there, leg) };
  // the way home was read first
  if (!back && day < first) return { ...m, arrivalLeg: leg, departureLeg: there };
  if (!back) return { ...m, departureLeg: leg };
  const homeDay = iso(legFlights(back)[0]?.date);
  return homeDay && day < homeDay && !near(day, homeDay) ? { ...m, arrivalLeg: joinLeg(there, leg) } : { ...m, departureLeg: joinLeg(back, leg) };
}

/** Every trip in the map, tidied; the same map when nothing moved. */
export function tidyAllLegSlots<T extends Record<string, TripPlanMeta>>(all: T, ptsOf?: (tripId: string) => LatLng[]): T {
  let out: T = all;
  for (const [id, m] of Object.entries(all)) {
    if (!m || typeof m !== 'object') continue;
    const t = tidyLegSlots(m, ptsOf ? ptsOf(id) : []);
    if (t !== m) {
      if (out === all) out = { ...all };
      (out as Record<string, TripPlanMeta>)[id] = t;
    }
  }
  return out;
}

/**
 * The place name of an airport for a weather card: "Warsaw Chopin" is Warsaw, "London Heathrow" is London.
 * Cities of more than one word are kept whole.
 */
export function airportTown(code?: string): string {
  const a = airportByCode(code);
  if (!a) return (code || '').toUpperCase();
  return townName(a.name);
}

let towns: Set<string> | null = null;
/** what to write under a flight, when its trip was named after another one (lib/flightTripName.ts) */
export const tripNameFor = (name: string, leg: { fromCode?: string; toCode?: string }, to: string): string =>
  flightTripName(
    name,
    airportByCode(leg.fromCode) && airportByCode(leg.toCode) ? [airportTown(leg.fromCode), airportTown(leg.toCode)] : null,
    (x) => (towns ??= new Set(airportCodes().map((c) => airportTown(c)))).has(x),
    to,
  );

type Ends = { fromCode?: string; toCode?: string };
/** the name a trip should now have after its flight `was` became `now`; null: it keeps the one it has */
export const tripNameAfter = (name: string, was: Ends | undefined, now: Ends | undefined, to: string): string | null =>
  was && now ? nameAfterChange(name, [airportTown(was.fromCode), airportTown(was.toCode)], [airportTown(now.fromCode), airportTown(now.toCode)], to) : null;
