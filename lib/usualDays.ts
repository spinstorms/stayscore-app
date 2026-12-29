/**
 * Far off, an airline's timetable for that exact day is often not out yet. The flight still goes in, with the times it leaves
 * and lands on that weekday now, marked as usual times and asked again nearer the day (Oliver, 29 Dec 2026: "if I went into
 * Flighty, it would put a time in for 6 months from now ... that's what the calls are for, to check the timing closer to it").
 */
const DAY = 86400_000;
const at = (iso: string) => Date.parse(`${iso}T12:00:00Z`);

/** whole days from today to that day */
export const daysAhead = (date: string, today: string) => Math.round((at(date) - at(today)) / DAY);

/** the days to read the usual times from: that weekday next (two days off or more), then last week's. None for a day this close. */
export function usualDays(date: string, today: string): string[] {
  const ahead = daysAhead(date, today);
  if (!(ahead > 9)) return [];
  let next = ahead % 7;
  if (next < 2) next += 7;
  return [next, next - 7 >= -1 ? next - 14 : next - 7].map((n) => new Date(at(today) + n * DAY).toISOString().slice(0, 10));
}

/** usual times are asked again from three weeks before: every three days, then twice a day for the last two */
export function askAgain(date: string, today: string, lastAsked: number, now: number): boolean {
  const ahead = daysAhead(date, today);
  if (!(ahead >= 0 && ahead <= 21)) return false;
  return now - lastAsked >= (ahead <= 2 ? DAY / 2 : 3 * DAY);
}
