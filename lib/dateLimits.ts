/**
 * Loops that step a date or a longitude until it fits, always with an end: a broken date ("Invalid Date") never equals
 * anything, and a loop waiting for it would freeze the app for good.
 */

/** the next day (or the same one) that falls on `want`; a date that can't be read comes back as it was */
export function onWeekday(day: string, want: number, weekday: (d: string) => number, addDays: (d: string, n: number) => string): string {
  let d = day;
  for (let i = 0; i < 7; i++) {
    const at = weekday(d);
    if (Number.isNaN(at)) return day;
    if (at === want) return d;
    d = addDays(d, 1);
  }
  return day;
}

/** how many years back until `fits`, at most `max` (nobody plans further ahead than that) */
export function yearsBack(fits: (years: number) => boolean, max = 10): number {
  let n = 1;
  while (n < max && !fits(n)) n++;
  return n;
}

/** a longitude (or an angle) carried on from the one before it, so a line over the date line doesn't jump back round the world */
export function runOn(v: number, before: number | undefined): number {
  if (before == null || !Number.isFinite(v) || !Number.isFinite(before)) return v;
  let x = v;
  for (let i = 0; i < 20 && x - before > 180; i++) x -= 360;
  for (let i = 0; i < 20 && x - before < -180; i++) x += 360;
  return x;
}

/** the same longitude between -180 and 180: Apple's map draws a thick band across the world past that */
export const in180 = (lng: number): number => ((((lng + 180) % 360) + 360) % 360) - 180;
