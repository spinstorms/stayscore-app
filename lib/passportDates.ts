/** Passport dates, pure so they can be tested (lib/__tests__/passportDates.test.ts). Dates are "2031-04-09". */
const pad = (n: number) => String(n).padStart(2, '0');
/** the same day n months earlier or later; the 31st becomes the month's last day */
export function addMonths(iso: string, n: number): string {
  const [y, m, d] = iso.split('-').map(Number);
  const first = new Date(Date.UTC(y, m - 1 + n, 1));
  const last = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate();
  return `${first.getUTCFullYear()}-${pad(first.getUTCMonth() + 1)}-${pad(Math.min(d, last))}`;
}
/** what you type, with the slashes put in: "0904" -> "09/04", "09042031" -> "09/04/2031" */
export function typedDate(v: string): string {
  const d = v.replace(/\D/g, '').slice(0, 8);
  return [d.slice(0, 2), d.slice(2, 4), d.slice(4)].filter(Boolean).join('/');
}
/** "09/04/2031" -> "2031-04-09"; null when it is not a real day or not a passport's (up to 15 years ahead) */
export function readTyped(v: string, now: number): string | null {
  const m = v.match(/^(\d\d)\/(\d\d)\/(\d{4})$/);
  if (!m) return null;
  const d = new Date(Date.UTC(+m[3], +m[2] - 1, +m[1]));
  if (d.getUTCDate() !== +m[1] || d.getUTCMonth() !== +m[2] - 1) return null;
  const y = new Date(now).getUTCFullYear();
  return +m[3] >= y - 15 && +m[3] <= y + 15 ? `${m[3]}-${m[2]}-${m[1]}` : null;
}
export const niceExpiry = (iso: string) => iso.split('-').reverse().join('/');
/** 10 in the morning, 9, 6 and 3 months before, for those still to come */
export function reminderDates(iso: string, now: number): { at: number; months: number }[] {
  return [9, 6, 3]
    .map((months) => { const [y, m, d] = addMonths(iso, -months).split('-').map(Number); return { months, at: new Date(y, m - 1, d, 10).getTime() }; })
    .filter((x) => x.at > now);
}
export interface AbroadFlight { country: string; day: string }
export type PassportState =
  | { kind: 'over' }
  | { kind: 'trip'; country: string; day: string; ends: boolean }
  | { kind: 'soon' }
  | { kind: 'fine' };
/** the first trip abroad the passport would not cover, or has under 6 months left for */
export function passportState(iso: string, today: string, abroad: AbroadFlight[]): PassportState {
  if (iso < today) return { kind: 'over' };
  const bad = [...abroad].filter((f) => f.day >= today && addMonths(f.day, 6) > iso).sort((a, b) => a.day.localeCompare(b.day))[0];
  if (bad) return { kind: 'trip', country: bad.country, day: bad.day, ends: iso < bad.day };
  return { kind: addMonths(today, 9) > iso ? 'soon' : 'fine' };
}
