import { getLanguage, t } from '../../lib/i18n';

const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** "13 Jul" from "2027-07-13" (month names through the dictionary). */
export function dayMonth(iso: string): string {
  const [, m, d] = iso.split('-').map(Number);
  if (!m || !d) return iso;
  return `${d} ${t(MON[m - 1])}`;
}

/** A stay's dates without a dash: "10 to 13 Jul", or "28 Jul to 2 Aug" across a month. */
export function stayRange(checkIn: string, checkOut: string): string {
  const [, m1, d1] = checkIn.split('-').map(Number);
  const [, m2] = checkOut.split('-').map(Number);
  if (!m1 || !d1 || !m2) return `${checkIn} ${checkOut}`;
  if (checkIn === checkOut) return dayMonth(checkIn); // never "30 to 30 Dec"
  return t('{a} to {b}', { a: m1 === m2 ? String(d1) : dayMonth(checkIn), b: dayMonth(checkOut) });
}

/** "3 nights" / "1 night" */
export function nightsLabel(n: number): string {
  return n === 1 ? t('1 night') : t('{n} nights', { n });
}

/** "Sat" from "2027-01-16", in the app's language */
export function dayShort(iso: string): string {
  try {
    return new Date(`${iso}T12:00:00Z`).toLocaleDateString(getLanguage(), { weekday: 'short', timeZone: 'UTC' });
  } catch {
    return iso.slice(8);
  }
}
