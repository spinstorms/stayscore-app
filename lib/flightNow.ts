const HOUR = 3600000;

/**
 * The one flight to show out of all of them. One in the air, or leaving within 12 hours, always comes before one that has landed,
 * whichever trip each is in: with a plane over the Atlantic, Home and the watch still said "Welcome to Tokyo" for a flight that
 * landed an hour before (1 Jan 2027). Otherwise a landed flight stays for 3 hours, then the next one to leave.
 */
export function flightNow<T extends { at: number; lands: number }>(list: T[], now = Date.now()): T | null {
  const ahead = list.filter((f) => f.lands > now).sort((a, b) => a.at - b.at)[0];
  if (ahead && ahead.at - now < 12 * HOUR) return ahead;
  const down = list.filter((f) => f.lands <= now && f.lands + 3 * HOUR >= now).sort((a, b) => b.lands - a.lands)[0];
  return down ?? ahead ?? null;
}
