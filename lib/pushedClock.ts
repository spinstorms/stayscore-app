const HOUR = 3600_000;
const utc = (iso: string) => Date.parse(`${iso.slice(0, 16)}Z`);

/**
 * A clock a push put on the card ("00:20") back to a date and time there. The push has no date, and the timetable's own was used: a flight
 * due at 23:50 that lands at 00:20 was taken to have landed a day before, and its card was ended (1 Jan 2027). It is the day on which that
 * clock comes nearest to the timetable plus the delay. Both are the airport's own clock; the seconds and zone of `due` are not kept.
 */
export function pushedClock(due: string | null | undefined, clock: string | null | undefined, delayMin = 0): string | null {
  if (!due || due.length < 16 || !clock || !/^\d{2}:\d{2}$/.test(clock)) return null;
  const aim = utc(due) + Math.max(0, delayMin) * 60_000, same = Date.parse(`${due.slice(0, 11)}${clock}Z`);
  if (!Number.isFinite(aim) || !Number.isFinite(same)) return null;
  const at = same + Math.round((aim - same) / (24 * HOUR)) * 24 * HOUR;
  return new Date(at).toISOString().slice(0, 16);
}
