/**
 * Minutes from sunrise to sunset on a day of the year (1 to 365), at sea level with the usual bending of light.
 * 1440 where the sun does not set, 0 where it does not rise. The same sum as daylight() in the website's scripts/year_insights.py.
 */
export function daylight(lat: number, day: number): number {
  const g = ((2 * Math.PI) / 365) * (day - 1);
  const d =
    0.006918 - 0.399912 * Math.cos(g) + 0.070257 * Math.sin(g) - 0.006758 * Math.cos(2 * g) + 0.000907 * Math.sin(2 * g) -
    0.002697 * Math.cos(3 * g) + 0.00148 * Math.sin(3 * g);
  const rad = Math.PI / 180;
  const la = lat * rad;
  const c = (Math.sin(-0.833 * rad) - Math.sin(la) * Math.sin(d)) / (Math.cos(la) * Math.cos(d));
  return c >= 1 ? 0 : c <= -1 ? 1440 : Math.round((Math.acos(c) / rad) * 8);
}
