import type { TripCollection } from './store';

/**
 * Which side changed a trip? Each device remembers what every trip looked like when it last synced. A trip this device
 * hasn't touched since then takes the other device's copy, so a rename there isn't put back by the old name here
 * (Oliver 26 Dec 2026: "Thailand" on the iPad, still "Thailand New Year" on the phone).
 */
export type SyncBase = Record<string, { t: string; m: string; /** the trip and its plan themselves, to tell what was added from what was deleted */ o?: TripCollection; p?: unknown }>;

/** the same for the same content, whatever order the fields come back from the server in */
export function contentKey(value: unknown): string {
  const flat = (v: unknown): unknown => {
    if (Array.isArray(v)) return v.map(flat);
    if (!v || typeof v !== 'object') return v;
    return Object.entries(v).filter(([, x]) => x !== undefined).sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, x]) => [k, flat(x)]);
  };
  const s = JSON.stringify(flat(value)) ?? '';
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
  return `${s.length}:${h >>> 0}`;
}

export const makeBase = (trips: TripCollection[], meta: Record<string, unknown>): SyncBase =>
  Object.fromEntries(trips.map((t) => [t.id, { t: contentKey(t), m: contentKey(meta[t.id] ?? null), o: t, p: meta[t.id] ?? null }]));

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => Boolean(v && typeof v === 'object' && !Array.isArray(v));
/** the parts of a plan that are a list by hotel: two people can each fill in their own line. A flight is always taken whole. */
const BY_LINE = new Set(['nightsByHotel', 'gapBefore', 'rateByHotel', 'legsByPair', 'bookedCheckIn']);

/** field by field: whoever changed it wins, and when both did, this phone. `was` is what both last agreed on (undefined = not known: nothing is dropped). */
function fields(was: unknown, mine: Obj, theirs: Obj, deep: boolean): Obj {
  const out: Obj = {};
  for (const k of new Set([...Object.keys(theirs), ...Object.keys(mine)])) {
    const a = mine[k], b = theirs[k], w = isObj(was) ? was[k] : undefined;
    const known = isObj(was);
    let v: unknown;
    if (contentKey(a) === contentKey(b)) v = a;
    else if (known && contentKey(a) === contentKey(w)) v = b;
    else if (known && contentKey(b) === contentKey(w)) v = a;
    else if (deep && BY_LINE.has(k) && isObj(a) && isObj(b)) v = fields(known ? w ?? {} : undefined, a, b, false);
    else v = a === undefined ? b : a;
    if (v !== undefined) out[k] = v;
  }
  return out;
}

/** a list both sides may have changed: what one added stays, what one took off goes */
export function mergeLists(was: string[] | undefined, mine: string[], theirs: string[]): string[] {
  const all = Array.from(new Set([...mine, ...theirs]));
  return was ? all.filter((x) => !was.includes(x) || (mine.includes(x) && theirs.includes(x))) : all;
}

/** Two copies of a plan that both changed: each person's flight and nights stay (1 Jan 2027: two people each added a flight, and one was gone on both phones). */
export function mergePlans(was: unknown, mine: unknown, theirs: unknown): unknown {
  if (!isObj(mine)) return isObj(theirs) ? theirs : mine ?? theirs;
  return isObj(theirs) ? fields(was, mine, theirs, true) : mine;
}

/** once either side made a flight into a trip, it is a trip for both */
export function asTrip(trip: TripCollection, other?: TripCollection): TripCollection {
  if (!trip.flightOnly || other?.flightOnly) return trip;
  const { flightOnly: _alone, ...rest } = trip;
  return rest;
}

export function mergeTripCopies(was: TripCollection | undefined, mine: TripCollection, theirs: TripCollection): TripCollection {
  const one = fields(was, mine as unknown as Obj, theirs as unknown as Obj, false) as unknown as TripCollection;
  const trip = { ...one, id: mine.id, hotelIds: mergeLists(was?.hotelIds, mine.hotelIds, theirs.hotelIds) };
  return mine.flightOnly && theirs.flightOnly ? trip : asTrip(trip);
}

export function mergeSides(
  mine: { trips: TripCollection[]; meta: Record<string, unknown> },
  theirs: { trips: TripCollection[]; meta: Record<string, unknown> },
  base: SyncBase
): { trips: TripCollection[]; meta: Record<string, unknown> } {
  const byId = new Map(theirs.trips.map((t) => [t.id, t]));
  const meta: Record<string, unknown> = { ...theirs.meta };
  for (const t of mine.trips) {
    const other = byId.get(t.id);
    const was = base[t.id];
    if (!other) byId.set(t.id, t);
    else if (was && contentKey(t) === was.t) byId.set(t.id, other);
    else if (was && contentKey(other) === was.t) byId.set(t.id, t);
    // both changed it (or nothing is known): every change is kept, and where they clash this device's wins
    else byId.set(t.id, mergeTripCopies(was?.o, t, other));
    const plan = mine.meta[t.id], their = theirs.meta?.[t.id];
    if (!plan || (other && their && was && contentKey(plan) === was.m)) continue;
    meta[t.id] = their && !(was && contentKey(their) === was.m) ? mergePlans(was?.p, plan, their) : plan;
  }
  return { trips: [...byId.values()].sort((a, b) => (b.createdAt ?? 0) - (a.createdAt ?? 0)), meta };
}

/**
 * Another device's copy taken as it is, except that a trip only this phone has is never thrown away: nobody deleted it (deleted
 * trips are remembered by name), it just had not reached the other copy. A flight added at 1 in the morning was gone after the
 * next restart (Oliver, 1 Jan 2027). `kept` says our copy has to go out again.
 */
export function takeTheirs(mine: TripCollection[], theirs: TripCollection[]): { trips: TripCollection[]; kept: boolean } {
  const there = new Set(theirs.map((t) => t.id));
  const only = mine.filter((t) => !there.has(t.id));
  return { trips: only.length ? [...theirs, ...only].sort((a, b) => (b.createdAt ?? 0) - (a.createdAt ?? 0)) : theirs, kept: only.length > 0 };
}
