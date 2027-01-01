import type { TripCollection } from './store';

/**
 * Which side changed a trip? Each device remembers what every trip looked like when it last synced. A trip this device
 * hasn't touched since then takes the other device's copy, so a rename there isn't put back by the old name here
 * (Oliver 26 Dec 2026: "Thailand" on the iPad, still "Thailand New Year" on the phone).
 */
export type SyncBase = Record<string, { t: string; m: string }>;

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
  Object.fromEntries(trips.map((t) => [t.id, { t: contentKey(t), m: contentKey(meta[t.id] ?? null) }]));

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
    // both changed it (or nothing is known): keep every hotel, this device's other details win
    else byId.set(t.id, { ...other, ...t, hotelIds: Array.from(new Set([...t.hotelIds, ...other.hotelIds])) });
    const plan = mine.meta[t.id];
    if (plan && !(other && theirs.meta?.[t.id] && was && contentKey(plan) === was.m)) meta[t.id] = plan;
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
