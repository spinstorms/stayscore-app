/**
 * Which trips were deleted, remembered on every device (Oliver 26 Dec 2026: a deleted "Thailand" kept coming back).
 * Without this a missing trip looked like one this device had not fetched yet, so sync brought it back.
 *
 * trip id → when: a plus number is the time it was deleted, a minus number the time it was brought back (joined again
 * from its link). Whichever happened last wins.
 */
export type TripDeletes = Record<string, number>;

const KEEP = 200;

export const isDeleted = (d: TripDeletes, id: string): boolean => (d[id] ?? 0) > 0;

/** Anything that isn't a proper list (an older app, a damaged file) counts as "nothing deleted". */
export function readDeletes(v: unknown): TripDeletes {
  const out: TripDeletes = {};
  if (!v || typeof v !== 'object' || Array.isArray(v)) return out;
  for (const [id, at] of Object.entries(v)) if (typeof at === 'number' && Number.isFinite(at) && at !== 0) out[id] = at;
  return out;
}

export function mergeDeletes(a: TripDeletes, b: TripDeletes): TripDeletes {
  const all: TripDeletes = { ...a };
  for (const [id, at] of Object.entries(b)) if (all[id] == null || Math.abs(at) > Math.abs(all[id])) all[id] = at;
  const rows = Object.entries(all);
  if (rows.length <= KEEP) return all;
  return Object.fromEntries(rows.sort((x, y) => Math.abs(y[1]) - Math.abs(x[1])).slice(0, KEEP));
}

export const withoutDeleted = <T extends { id: string }>(trips: T[], d: TripDeletes): T[] => trips.filter((t) => !isDeleted(d, t.id));

export function dropDeleted<T>(byTrip: Record<string, T>, d: TripDeletes): Record<string, T> {
  return Object.fromEntries(Object.entries(byTrip).filter(([id]) => !isDeleted(d, id)));
}
