/**
 * How many minutes a trip's own time has to move to stand on the flight data's timetable.
 *
 * A trip can hold the new time already (added while the flight was in the air, or typed from the airport board). The cards
 * put the early or late minutes on top of it, so they counted twice: Oliver's AM 8 on 29 Dec 2026 printed 03:29 and counted
 * down to 02:19. The Flights page moves to the data's own clock (applyLiveTimes); this is the same rule for the cards.
 *
 * Both times are the clock at the airport, "2026-12-30T04:30". More than 12 hours apart is another flight: 0.
 * The server has a copy: supabase/functions/live-activity-push/dataClock.ts in the website repo.
 */
export function dataClockMove(own: string | null | undefined, data: string | null | undefined): number {
  const mins = (x: string | null | undefined) => {
    const m = x ? /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})/.exec(x) : null;
    return m ? Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]) / 60000 : null;
  };
  const a = mins(own), b = mins(data);
  if (a == null || b == null || Math.abs(b - a) > 720) return 0;
  return b - a;
}
