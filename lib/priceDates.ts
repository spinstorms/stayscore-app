/** Plain date sums on YYYY-MM-DD (noon UTC, so clocks changing never move a day). */
const DAY = 86400000;
export const ms = (d: string) => Date.parse(`${d}T12:00:00Z`);
const iso = (t: number) => new Date(t).toISOString().slice(0, 10);
export const addDays = (d: string, n: number) => iso(ms(d) + n * DAY);
/** 0 = Monday */
export const weekday = (d: string) => (new Date(ms(d)).getUTCDay() + 6) % 7;

/** Easter Sunday (Gregorian) */
export function easter(y: number): string {
  const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = b >> 2, e = b % 4, g = Math.floor((8 * b + 13) / 25);
  const h = (19 * a + b - d - g + 15) % 30, i = c >> 2, k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  const mo = Math.floor((h + l - 7 * m + 114) / 31), da = ((h + l - 7 * m + 114) % 31) + 1;
  return `${y}-${String(mo).padStart(2, '0')}-${String(da).padStart(2, '0')}`;
}

/** Easter Sunday as Greece, Cyprus and most of the Balkans keep it (13 days added to the old calendar: right for 1900 to 2099) */
export function orthodoxEaster(y: number): string {
  const d = (19 * (y % 19) + 15) % 30;
  const e = (2 * (y % 4) + 4 * (y % 7) - d + 34) % 7;
  const m = Math.floor((d + e + 114) / 31);
  return addDays(`${y}-${String(m).padStart(2, '0')}-${String(((d + e + 114) % 31) + 1).padStart(2, '0')}`, 13);
}
