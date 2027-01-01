import type { TripPlanMeta } from './tripExport';

/**
 * Days between one hotel and the next (2 to 5 January, then 10 to 14 January). The planner used to put every stay straight after the
 * one before, so a booking imported with days between showed the wrong dates and its trip went to Past trips too early (1 Jan 2027).
 * Kept as a number of days, so it moves along when the whole trip moves. The first stay of a trip never has one.
 */
type Plan = Partial<Pick<TripPlanMeta, 'gapBefore' | 'nightsByHotel'>> | null | undefined;

export function gapDays(m: Plan, stopId: string): number {
  const n = Number(m?.gapBefore?.[stopId]);
  return Number.isFinite(n) && n > 0 ? Math.min(365, Math.round(n)) : 0;
}

/** from the first check-in to the last check-out, in days */
export function tripDays(m: Plan, stopIds: string[]): number {
  return stopIds.reduce((n, id, i) => n + (i ? gapDays(m, id) : 0) + Math.max(1, m?.nightsByHotel?.[id] ?? 3), 0);
}

/** One hotel a night longer or shorter: a hotel booked for later keeps its own day, one that follows straight on moves along. */
export function gapsForNights(m: Plan, stopIds: string[], stopId: string, change: number): Record<string, number> | undefined {
  const next = stopIds[stopIds.indexOf(stopId) + 1];
  const gap = next ? gapDays(m, next) : 0;
  return gap ? { ...m?.gapBefore, [next]: Math.max(0, gap - change) } : m?.gapBefore;
}

/** the days between, from the check-in day of each stop that has one */
export function gapsFromDates(stopIds: string[], checkIns: Record<string, string>, m: Plan): Record<string, number> {
  const out: Record<string, number> = {};
  let at = NaN;
  stopIds.forEach((id, i) => {
    const own = Date.parse(`${checkIns[id]}T12:00:00Z`) / 86400000;
    if (!i) at = own;
    else if (own > at) {
      out[id] = Math.min(365, Math.round(own - at));
      at = own;
    }
    at += Math.max(1, m?.nightsByHotel?.[id] ?? 3);
  });
  return out;
}
